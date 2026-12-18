import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { createKeys, unlockWithPassphrase, unlockWithRecoveryKey, rewrapPassphrase, seal, unseal, rememberKey, recallKey, forgetKey } from './crypto.js';

/* ================= constants & helpers ================= */
const YEAR = 2027;
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const STATUSES = ['someday','planned','active','done','dropped'];
const STATUS_LABEL = {someday:'Someday', planned:'Planned', active:'Active', done:'Done', dropped:'Dropped'};
const PALETTE = ['#c0673f','#7d9a78','#c9a043','#8e6a8a','#5f7a96','#c98b86','#6b8f8a','#a3784f'];
const BOLD = {'#c0673f':'#e0491b','#7d9a78':'#2e9e4a','#c9a043':'#f0a500','#8e6a8a':'#9b2fae','#5f7a96':'#1f6fd1','#c98b86':'#e8457a','#6b8f8a':'#0f9b8e','#a3784f':'#c2621a'};
const DEFAULT_TAGLINE = '';
const TAGLINE_HINT = 'e.g. the year of finishing';
const DEMO_KEY = 'planner-2027-demo';

const bold = c => BOLD[c] || c;
const uuid = () => crypto.randomUUID();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = id => document.getElementById(id);
const clampMonth = m => Math.max(0, Math.min(11, parseInt(m) || 0));

const configured = /^https:\/\//.test(SUPABASE_URL);
let sb = null;
if (configured) {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  sb = createClient(SUPABASE_URL, SUPABASE_KEY);
}
// Is Google sign-in switched on in Supabase? Show the button unless Supabase says it's off,
// so a slow or failed check (e.g. while the project is waking up) never hides it.
async function checkGoogle(){
  if (!sb) return false;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {headers:{apikey:SUPABASE_KEY}, signal:AbortSignal.timeout(4000)});
    const s = await r.json();
    return s.external?.google !== false;
  } catch { return true; }
}

/* ================= app state ================= */
let mode = 'demo';          // 'demo' (signed out, saved in this browser) | 'user' (signed in, saved in Supabase)
let user = null;
let store = null;
let state = null;           // { profile:{displayName,tagline,activeLimit}, categories:[], goals:[] }
let view = location.hash === '#categories' ? 'categories' : 'roadmap';
let openId = null;
let newCatColor = PALETTE[5];
let isAdmin = false;
let dataKey = null;         // this person's decryption key, once unlocked (never leaves the browser)
let profileRow = null;      // raw profile row, including the wrapped keys
let googleEnabled = true;

const cat = id => state.categories.find(c => c.id === id) || {name:'—', color:'#999'};
const goal = id => state.goals.find(g => g.id === id);
const progress = g => g.status === 'done' ? 1 : (g.milestones.length ? g.milestones.filter(m => m.done).length / g.milestones.length : 0);
const activeCount = () => state.goals.filter(g => g.status === 'active').length;
const limit = () => state.profile.activeLimit;
const exTag = g => g.isDemo ? ' <span class="ex">(example)</span>' : '';

/* ================= demo data ================= */
function demoData(){
  const health = {id:uuid(), name:'Health & Fitness', color:'#7d9a78', position:0};
  const learn  = {id:uuid(), name:'Learning',         color:'#c9a043', position:1};
  const ms = (list, done) => list.map((text, i) => ({id:uuid(), text, done: i < done}));
  const g = (title, c, status, start, end, doneMeans, milestones, done, position) =>
    ({id:uuid(), title, categoryId:c.id, status, start, end, doneMeans, milestones:ms(milestones, done), notes:'', isDemo:true, position});
  return {
    categories: [health, learn],
    goals: [
      g('Run a half marathon', health, 'active', 0, 5, 'Cross the finish line of an official 21 km race.',
        ['Run 5 km without stopping','Run 10 km','Sign up for a race','Run 16 km','Race day'], 2, 0),
      g('Learn Italian', learn, 'active', 0, 11, 'Hold a 20-minute conversation entirely in Italian.',
        ['Finish A1','Finish A2','First 10-min conversation','20-min conversation'], 1, 1),
      g('Read 12 books', learn, 'planned', 2, 11, 'Twelve books finished, cover to cover.',
        Array.from({length:12}, (_, i) => `Book ${i+1}`), 0, 2),
    ]
  };
}

/* Turn a backup file (v1 or v2) into clean data with fresh ids. */
function normalize(data){
  const ids = new Map();
  const idFor = old => { if (!ids.has(old)) ids.set(old, uuid()); return ids.get(old); };
  const categories = (data.categories || []).map((c, i) =>
    ({id:idFor(c.id), name:String(c.name || 'Untitled'), color:PALETTE.includes(c.color) ? c.color : PALETTE[i % PALETTE.length], position:i}));
  const goals = (data.goals || []).filter(g => ids.has(g.categoryId)).map((g, i) => {
    const start = clampMonth(g.start), end = Math.max(start, clampMonth(g.end));
    return {id:uuid(), title:String(g.title || ''), categoryId:ids.get(g.categoryId),
      status:STATUSES.includes(g.status) ? g.status : 'planned', start, end,
      doneMeans:String(g.doneMeans || ''), notes:String(g.notes || ''),
      milestones:(g.milestones || []).map(m => ({id:uuid(), text:String(m.text || ''), done:!!m.done})),
      isDemo:!!g.isDemo, position:i};
  });
  const lim = parseInt(data.activeLimit ?? data.profile?.activeLimit);
  return {categories, goals, activeLimit: lim >= 1 && lim <= 20 ? lim : null};
}

/* ================= stores ================= */
// Signed out: everything lives in this browser's localStorage.
const LocalStore = {
  async load(){
    let s; try { s = JSON.parse(localStorage.getItem(DEMO_KEY)); } catch {}
    return s?.goals ? s : {profile:{displayName:'', tagline:DEFAULT_TAGLINE, activeLimit:4}, ...demoData()};
  },
  persist(){ localStorage.setItem(DEMO_KEY, JSON.stringify(state)); },
  async saveGoal(){ this.persist(); },   async deleteGoal(){ this.persist(); },   async deleteGoals(){ this.persist(); },
  async saveCategory(){ this.persist(); }, async deleteCategory(){ this.persist(); },
  async saveProfile(){ this.persist(); }, async replaceAll(){ this.persist(); },
};

// Signed in: rows in Supabase, protected by Row Level Security (see supabase/schema.sql).
// Goal and category contents are end-to-end encrypted: only `secret` (ciphertext) is stored.
// Status, months, colour and order stay readable so the database can keep them consistent.
function SupabaseStore(u){
  const ok = ({error}) => { if (error) throw error; };
  const goalRow = async g => ({id:g.id, category_id:g.categoryId, status:g.status, start_month:g.start, end_month:g.end,
    is_demo:!!g.isDemo, position:g.position || 0, title:'', done_means:'', notes:'', milestones:[],
    secret: await seal(dataKey, {title:g.title, doneMeans:g.doneMeans || '', notes:g.notes || '', milestones:g.milestones})});
  const catRow = async c => ({id:c.id, color:c.color, position:c.position || 0, name:'', secret: await seal(dataKey, {name:c.name})});
  // Rows saved before encryption existed are read as plain text and flagged, so they get encrypted on load.
  const goalFrom = async r => {
    const base = {id:r.id, categoryId:r.category_id, status:r.status, start:r.start_month, end:r.end_month, isDemo:r.is_demo, position:r.position};
    return r.secret ? {...base, ...await unseal(dataKey, r.secret)}
      : {...base, title:r.title, doneMeans:r.done_means, notes:r.notes, milestones:r.milestones || [], plain:true};
  };
  const catFrom = async r => r.secret
    ? {id:r.id, color:r.color, position:r.position, ...await unseal(dataKey, r.secret)}
    : {id:r.id, name:r.name, color:r.color, position:r.position, plain:true};
  return {
    async loadProfile(){
      const p = await sb.from('profiles').select('*').eq('id', u.id).maybeSingle();
      if (p.error) throw p.error;
      return p.data;
    },
    async load(){
      const [c, g] = await Promise.all([
        sb.from('categories').select('*').order('position').order('created_at'),
        sb.from('goals').select('*').order('position').order('created_at'),
      ]);
      for (const r of [c, g]) if (r.error) throw r.error;
      return {categories: await Promise.all(c.data.map(catFrom)), goals: await Promise.all(g.data.map(goalFrom))};
    },
    async saveGoal(g){ ok(await sb.from('goals').upsert(await goalRow(g))); },
    async deleteGoal(id){ ok(await sb.from('goals').delete().eq('id', id)); },
    async deleteGoals(list){ if (list.length) ok(await sb.from('goals').delete().in('id', list)); },
    async saveCategory(c){ ok(await sb.from('categories').upsert(await catRow(c))); },
    async deleteCategory(id){ ok(await sb.from('categories').delete().eq('id', id)); },   // its goals go too (on delete cascade)
    async saveProfile(p, keys = {}){
      ok(await sb.from('profiles').upsert({id:u.id, display_name:p.displayName, tagline:p.tagline, active_limit:p.activeLimit, ...keys}));
    },
    async saveKeys(keys){ ok(await sb.from('profiles').update(keys).eq('id', u.id)); },
    async replaceAll(st){
      ok(await sb.from('goals').delete().eq('user_id', u.id));
      ok(await sb.from('categories').delete().eq('user_id', u.id));
      if (st.categories.length) ok(await sb.from('categories').insert(await Promise.all(st.categories.map(catRow))));
      if (st.goals.length) ok(await sb.from('goals').insert(await Promise.all(st.goals.map(goalRow))));
    },
  };
}

/* ================= saving =================
   Changes update the screen instantly, then save in the background.
   Saves run one at a time, in order; typing is debounced. */
const timers = new Map();
let inflight = 0;
let chain = Promise.resolve();

function sync(key, fn, delay = 0){
  clearTimeout(timers.get(key));
  timers.set(key, setTimeout(() => {
    timers.delete(key); inflight++;
    chain = chain.then(fn)
      .catch(e => { console.error(e); toast("Couldn't save that change — check your connection and try again."); })
      .finally(() => { inflight--; showSaving(); });
  }, delay));
  showSaving();
}
function cancel(key){ clearTimeout(timers.get(key)); timers.delete(key); showSaving(); }
function cancelAll(){ for (const k of [...timers.keys()]) cancel(k); }
function showSaving(){ $('saving').classList.toggle('on', mode === 'user' && (timers.size > 0 || inflight > 0)); }

const saveGoal = (g, delay = 0) => sync('goal:' + g.id, () => store.saveGoal(g), delay);
const saveCat = c => sync('cat:' + c.id, () => store.saveCategory(c));
const saveProfile = (delay = 0) => sync('profile', () => store.saveProfile(state.profile), delay);

window.addEventListener('beforeunload', e => { if (timers.size || inflight) { e.preventDefault(); e.returnValue = ''; } });

/* ================= ui helpers ================= */
function toast(msg){
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 3600);
}
function openModal(html, {closable = true} = {}){
  const m = $('modal'); m.innerHTML = html; m.classList.add('open'); $('modalVeil').classList.add('open');
  $('modalVeil').onclick = closable ? closeModal : null;
  m.dataset.closable = closable ? '1' : '';
  setTimeout(() => m.querySelector('input')?.focus(), 60);
  return m;
}
function closeModal(){ $('modal').classList.remove('open'); $('modalVeil').classList.remove('open'); }

/* ================= header, banners, profile menu ================= */
function renderHeader(){
  const p = state.profile;
  $('owner').textContent = mode === 'user' ? (p.displayName ? `${p.displayName}’s planner` : '') : 'Demo';
  $('tagline').textContent = p.tagline || '';

  const now = new Date(), start = new Date(YEAR, 0, 1);
  // Count calendar days from today (not hours), so it changes once a day at midnight.
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysTo = d => Math.round((d - today) / 864e5);
  const plural = n => `${n} day${n === 1 ? '' : 's'}`;
  $('countdown').textContent = now < start ? `${plural(daysTo(start))} until ${YEAR} — plan it now`
    : now.getFullYear() === YEAR ? `${MONTHS[now.getMonth()]} · ${plural(daysTo(new Date(YEAR + 1, 0, 1)))} left this year`
    : 'a look back';

  const by = s => state.goals.filter(g => g.status === s).length;
  const a = activeCount(), over = a > limit();
  $('stats').innerHTML = `
    <div class="stat limit ${over ? 'over' : ''}"><b>${a}<span style="font-size:22px;color:var(--muted)"> / </span><input id="limit" type="number" min="1" max="20" value="${limit()}" title="Active goal limit"></b><span>Active / limit</span></div>
    <div class="stat"><b>${by('planned')}</b><span>Planned</span></div>
    <div class="stat"><b>${by('done')}</b><span>Done</span></div>`;
  $('limit').onchange = e => {
    state.profile.activeLimit = Math.max(1, Math.min(20, parseInt(e.target.value) || 1));
    saveProfile(); render();
  };
}

function renderBanners(){
  let html = '';
  if (mode === 'demo') {
    html += `<div class="banner"><span>You're exploring a demo — changes only stay in this browser.</span>
      ${configured ? '<span class="hint-inline">Sign in at the top right to plan your own year.</span>' : ''}</div>`;
  } else if (state.goals.some(g => g.isDemo)) {
    html += `<div class="banner soft"><span>These are example goals to show how it works. Make it yours:</span>
      <button class="primary" data-act="clear-demo">Clear examples &amp; start fresh</button></div>`;
  }
  $('banners').innerHTML = html;
}

function renderWho(){
  const who = $('who');
  if (mode === 'demo') {
    who.innerHTML = configured ? `<button class="ghost" data-act="signin">Sign in</button>` : '';
    return;
  }
  const name = state.profile.displayName || user.email;
  who.innerHTML = `<button class="avatar" id="avatarBtn" title="Your profile">${esc((name[0] || '?').toUpperCase())}</button>
    <div class="menu" id="menu">
      <div class="me"><b>${esc(state.profile.displayName || 'You')}</b>${esc(user.email)}</div>
      <button data-act="profile">Edit profile</button>
      <button data-act="passphrase">Change passphrase</button>
      <button data-act="export">Back up (download)</button>
      <button data-act="import">Restore from backup…</button>
      ${isAdmin ? '<button data-act="admin">Admin · manage people</button>' : ''}
      <button data-act="signout">Sign out</button>
    </div>`;
  $('avatarBtn').onclick = e => { e.stopPropagation(); $('menu').classList.toggle('open'); };
}
document.addEventListener('click', () => $('menu')?.classList.remove('open'));

/* ================= roadmap ================= */
function renderRoadmap(){
  if (!state.goals.length) return `<div class="road"><div class="empty">
      <h3>A blank year</h3><div>Add the first thing you want 2027 to be about.</div>
      <button class="primary" data-act="new-goal">+ Add your first goal</button></div></div>`;

  const live = state.goals.filter(g => g.status === 'planned' || g.status === 'active');
  const load = MONTHS.map((_, m) => live.filter(g => g.start <= m && g.end >= m).length);
  const now = new Date();
  let todayPct = null;
  if (now.getFullYear() === YEAR) {
    const dim = new Date(YEAR, now.getMonth() + 1, 0).getDate();
    todayPct = (now.getMonth() + (now.getDate() - 1) / dim) / 12 * 100;
  }
  let html = `<div class="road"><div class="grid">
    <div class="corner"></div><div class="months">${MONTHS.map(m => `<div><span class="m-long">${m}</span><span class="m-short">${m[0]}</span></div>`).join('')}</div>
    <div class="rowlabel" title="Goals planned or active in each month">Load</div>
    <div class="load">${load.map(n => `<div class="${n > limit() ? 'over' : ''}" title="${n} goals running${n > limit() ? ' — more than your limit of ' + limit() : ''}">${'<i></i>'.repeat(Math.min(n, 5))} ${n}</div>`).join('')}</div>`;

  for (const c of state.categories) {
    const gs = state.goals.filter(g => g.categoryId === c.id);
    if (!gs.length) continue;
    html += `<div class="cathead" style="--c:${c.color};--b:${bold(c.color)}"><span class="dot"></span>${esc(c.name)} <small>${gs.length} goal${gs.length > 1 ? 's' : ''}</small></div>`;
    for (const g of gs) {
      const done = g.milestones.filter(m => m.done).length;
      const lbl = g.status === 'done' ? '✓' : (g.milestones.length ? `${done}/${g.milestones.length}` : '');
      const bar = g.status === 'someday'
        ? `<span class="unsched">someday — not scheduled yet</span>`
        : `<div class="bar ${g.status}" data-id="${g.id}" style="left:${g.start / 12 * 100}%;width:${(g.end - g.start + 1) / 12 * 100}%">
             <div class="fill" style="width:${progress(g) * 100}%"></div><span class="lbl">${lbl}</span></div>`;
      html += `<div class="glabel" data-id="${g.id}" style="--c:${c.color};--b:${bold(c.color)}"><span class="bd"></span><span class="t">${esc(g.title || 'Untitled goal')}${exTag(g)}</span>${g.status !== 'planned' ? `<span class="chip ${g.status}">${STATUS_LABEL[g.status]}</span>` : ''}</div>
        <div class="track" style="--c:${c.color}">${bar}${todayPct !== null ? `<div class="today" style="left:${todayPct}%"></div>` : ''}</div>`;
    }
  }
  html += `</div>
    <div class="legend">
      <span><i class="sw" style="background:repeating-linear-gradient(135deg,#ddd 0 4px,#fff 4px 8px);border:1.5px dashed #999"></i>Planned</span>
      <span><i class="sw" style="background:linear-gradient(to right,#7d9a78 40%,#dfe6dc 40%)"></i>Active — fill shows milestone progress</span>
      <span><i class="sw" style="background:#7d9a78"></i>Done</span>
      <span>Load row turns <b style="color:var(--warn);font-weight:500">red</b> when a month has more goals than your active limit</span>
    </div></div>`;
  return html;
}

/* ================= categories ================= */
function renderCategories(){
  let html = '<div class="cards">';
  for (const c of state.categories) {
    const gs = state.goals.filter(g => g.categoryId === c.id && g.status !== 'dropped');
    const pct = gs.length ? Math.round(gs.reduce((s, g) => s + progress(g), 0) / gs.length * 100) : 0;
    html += `<div class="card" style="--c:${c.color}">
      <div class="cover"><h3><span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${bold(c.color)};margin-right:10px;vertical-align:middle"></span>${esc(c.name)}</h3>
        <span><span class="pct">${pct}%</span><button class="edit" data-rename="${c.id}">Rename</button><button class="edit" data-delcat="${c.id}">Delete</button></span></div>
      <ul>${gs.map(g => `<li data-id="${g.id}"><span class="t">${esc(g.title || 'Untitled goal')}${exTag(g)}</span>
        <span class="chip ${g.status}">${STATUS_LABEL[g.status]}</span>
        <span class="mini"><i style="width:${progress(g) * 100}%"></i></span></li>`).join('') || '<li style="cursor:default;color:var(--muted);font-style:italic">No goals yet</li>'}</ul>
      <button class="add" data-cat="${c.id}">+ add a goal here</button>
    </div>`;
  }
  html += `<div class="newcat">
    <input id="newCatName" placeholder="New category…" maxlength="40">
    <div class="swatches">${PALETTE.map(p => `<button data-color="${p}" class="${p === newCatColor ? 'on' : ''}" style="background:${p}" aria-label="Colour ${p}"></button>`).join('')}</div>
    <div><button class="primary" id="newCatBtn">Add category</button></div>
  </div></div>`;
  return html;
}

function addCategory(name, color = newCatColor){
  const c = {id:uuid(), name, color, position:state.categories.length};
  state.categories.push(c); saveCat(c);
  return c;
}

function renameCategory(id){
  const c = cat(id);
  const name = prompt('Rename category', c.name);
  if (name && name.trim()) { c.name = name.trim().slice(0, 40); saveCat(c); render(); }
}

function deleteCategory(id){
  const c = cat(id), gs = state.goals.filter(g => g.categoryId === id);
  if (!confirm(gs.length ? `Delete "${c.name}" and its ${gs.length} goal${gs.length > 1 ? 's' : ''}? This can't be undone.` : `Delete "${c.name}"?`)) return;
  gs.forEach(g => cancel('goal:' + g.id));
  cancel('cat:' + id);
  state.goals = state.goals.filter(g => g.categoryId !== id);
  state.categories = state.categories.filter(x => x.id !== id);
  sync('delcat:' + id, () => store.deleteCategory(id));
  render();
}

/* ================= goal drawer ================= */
function openDrawer(id){ openId = id; renderDrawer(); $('drawer').classList.add('open'); $('veil').classList.add('open'); }
function closeDrawer(){ openId = null; $('drawer').classList.remove('open'); $('veil').classList.remove('open'); }

function setStatus(g, s){
  if (s === 'active' && g.status !== 'active' && activeCount() >= limit()) {
    toast(`You're at your limit of ${limit()} active goals. Finish or pause one before starting this.`);
    return false;
  }
  g.status = s;
  if (s === 'done') g.milestones.forEach(m => m.done = true);
  return true;
}

function renderDrawer(){
  const g = goal(openId); if (!g) return closeDrawer();
  const d = $('drawer');
  d.style.setProperty('--c', cat(g.categoryId).color);
  d.innerHTML = `
    <button class="close" id="dClose" aria-label="Close">×</button>
 ${g.isDemo ? '<div class="hint" style="margin:0 0 6px">Example goal — edit anything and it becomes yours.</div>' : ''}
    <input class="title" id="dTitle" value="${esc(g.title)}" placeholder="Goal name" maxlength="120">
    <div class="field"><label>Status</label>
      <div class="seg" id="dStatus">${STATUSES.map(s => `<button data-s="${s}" class="${g.status === s ? 'on' : ''}">${STATUS_LABEL[s]}</button>`).join('')}</div>
      <div class="hint">${activeCount()} of ${limit()} active slots in use. Pausing = move back to Planned.</div>
    </div>
    <div class="field"><label>Category</label>
      <select id="dCat">${state.categories.map(x => `<option value="${x.id}" ${x.id === g.categoryId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
    <div class="field"><label>When (${YEAR})</label>
      <div class="row2">
        <select id="dStart">${MONTHS.map((m, i) => `<option value="${i}" ${i === g.start ? 'selected' : ''}>From ${m}</option>`).join('')}</select>
        <select id="dEnd">${MONTHS.map((m, i) => `<option value="${i}" ${i === g.end ? 'selected' : ''}>To ${m}</option>`).join('')}</select>
      </div></div>
    <div class="field"><label>Done means…</label>
      <textarea id="dDone" placeholder="What does finished look like, exactly?">${esc(g.doneMeans)}</textarea>
      <div class="hint">Be specific enough that future-you can't argue with it.</div></div>
    <div class="field"><label>Milestones · ${g.milestones.filter(m => m.done).length}/${g.milestones.length}</label>
      <div id="dMs">${g.milestones.map(m => `<div class="ms ${m.done ? 'done' : ''}" data-mid="${m.id}">
        <input type="checkbox" ${m.done ? 'checked' : ''}><input type="text" value="${esc(m.text)}" placeholder="Milestone"><button class="x" title="Remove">×</button></div>`).join('')}</div>
      <button class="ghost" id="dAddMs" style="margin-top:8px">+ milestone</button></div>
    <div class="field"><label>Notes</label>
      <textarea id="dNotes" rows="5" placeholder="Links, ideas, why this matters…">${esc(g.notes)}</textarea></div>
    <button class="danger" id="dDelete">Delete this goal</button>`;

  const touch = (delay = 0) => { g.isDemo = false; saveGoal(g, delay); };   // an edited example becomes your own goal
  $('dClose').onclick = closeDrawer;
  $('dTitle').oninput = e => { g.title = e.target.value; touch(600); renderMain(); renderBanners(); };
  $('dDone').oninput = e => { g.doneMeans = e.target.value; touch(600); };
  $('dNotes').oninput = e => { g.notes = e.target.value; touch(600); };
  $('dCat').onchange = e => { g.categoryId = e.target.value; touch(); render(); renderDrawer(); };
  $('dStart').onchange = e => { g.start = +e.target.value; if (g.end < g.start) g.end = g.start; touch(); render(); renderDrawer(); };
  $('dEnd').onchange = e => { g.end = +e.target.value; if (g.start > g.end) g.start = g.end; touch(); render(); renderDrawer(); };
  $('dStatus').onclick = e => { const s = e.target.dataset.s; if (s && setStatus(g, s)) { touch(); render(); renderDrawer(); } };
  $('dAddMs').onclick = () => {
    g.milestones.push({id:uuid(), text:'', done:false}); touch(); render(); renderDrawer();
    const ins = d.querySelectorAll('.ms input[type=text]'); ins[ins.length - 1]?.focus();
  };
  $('dMs').addEventListener('change', e => {
    if (e.target.type !== 'checkbox') return;
    const m = g.milestones.find(x => x.id === e.target.closest('.ms').dataset.mid);
    m.done = e.target.checked;
    if (g.milestones.every(x => x.done) && g.status !== 'done') toast('All milestones done — mark this goal Done? 🎉');
    touch(); render(); renderDrawer();
  });
  $('dMs').addEventListener('input', e => {
    if (e.target.type !== 'text') return;
    g.milestones.find(x => x.id === e.target.closest('.ms').dataset.mid).text = e.target.value; touch(600);
  });
  $('dMs').addEventListener('click', e => {
    if (!e.target.classList.contains('x')) return;
    g.milestones = g.milestones.filter(x => x.id !== e.target.closest('.ms').dataset.mid); touch(); render(); renderDrawer();
  });
  $('dDelete').onclick = () => {
    if (!confirm(`Delete "${g.title || 'this goal'}"? This can't be undone.`)) return;
    cancel('goal:' + g.id);
    state.goals = state.goals.filter(x => x.id !== g.id);
    sync('delgoal:' + g.id, () => store.deleteGoal(g.id));
    closeDrawer(); render();
  };
}

function newGoal(categoryId){
  const categoryIdToUse = categoryId || state.categories[0]?.id || addCategory('General', PALETTE[4]).id;
  const g = {id:uuid(), title:'New goal', categoryId:categoryIdToUse, status:'planned', start:0, end:2,
    doneMeans:'', milestones:[], notes:'', isDemo:false, position:state.goals.length};
  state.goals.push(g); saveGoal(g); render(); openDrawer(g.id);
  setTimeout(() => { const t = $('dTitle'); t.focus(); t.select(); }, 60);
}

function clearDemo(){
  const ids = state.goals.filter(g => g.isDemo).map(g => g.id);
  ids.forEach(id => cancel('goal:' + id));
  state.goals = state.goals.filter(g => !g.isDemo);
  sync('clear-demo', () => store.deleteGoals(ids));
  render();
  toast('Examples cleared. Your categories are still there — rename, delete or add your own.');
}

/* ================= modals: sign in, onboarding, profile ================= */
async function showSignIn(){
  googleEnabled = await checkGoogle();
  const m = openModal(`
    <h2>Sign in</h2>
    <p>New here? Signing in creates your account.</p>
    ${googleEnabled ? `<button type="button" class="google" id="googleBtn"><span class="g">G</span> Continue with Google</button>
      <div class="or">or get a sign-in link by email</div>` : ''}
    <form id="signinForm">
      <input type="email" id="email" placeholder="you@example.com" required autocomplete="email">
      <div class="actions"><button type="button" class="ghost" id="cancelBtn">Cancel</button><button class="primary" id="sendBtn">Email me a link</button></div>
    </form>`);
  $('cancelBtn').onclick = closeModal;
  if ($('googleBtn')) $('googleBtn').onclick = async () => {
    const { error } = await sb.auth.signInWithOAuth({ provider:'google', options:{ redirectTo: location.origin + location.pathname } });
    if (error) toast(error.message);
  };
  $('signinForm').onsubmit = async e => {
    e.preventDefault();
    const email = $('email').value.trim();
    $('sendBtn').disabled = true; $('sendBtn').textContent = 'Sending…';
    const { error } = await sb.auth.signInWithOtp({ email, options:{ emailRedirectTo: location.origin + location.pathname } });
    if (error) { toast(/fetch/i.test(error.message) ? "Can't reach the server right now — try again in a minute." : error.message); $('sendBtn').disabled = false; $('sendBtn').textContent = 'Email me a link'; return; }
    m.innerHTML = `<h2>Check your inbox</h2><p>We sent a sign-in link to <b>${esc(email)}</b>. Open it on this device and you'll land back here, signed in.</p>
      <div class="actions"><button class="ghost" id="okBtn">Close</button></div>`;
    $('okBtn').onclick = closeModal;
  };
}

const PRIVACY_NOTE = `Your goals are encrypted on this device before they're saved, so nobody else can read them —
  not other people using the planner, and not the app's admin. The admin can see your name and email to manage accounts.`;

const passFields = (label = 'Planner passphrase') => `
  <label class="lab" for="pp1">${label}</label>
  <input type="password" id="pp1" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters">
  <label class="lab" for="pp2">Type it again</label>
  <input type="password" id="pp2" required minlength="8" autocomplete="new-password">`;
function readPass(){
  const a = $('pp1').value, b = $('pp2').value;
  if (a.length < 8) { toast('Use at least 8 characters.'); return null; }
  if (a !== b) { toast("The two passphrases don't match."); return null; }
  return a;
}
const busy = (btn, text) => { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = text; };
const unbusy = btn => { btn.disabled = false; btn.textContent = btn.dataset.label; };

function showOnboarding(){
  openModal(`
    <h2>Welcome</h2>
    <p>Let's set up your ${YEAR}.</p>
    <form id="onbForm">
      <label class="lab" for="onbName">Your name</label>
      <input type="text" id="onbName" required maxlength="40" placeholder="What should we call you?">
      <label class="lab" for="onbTag">Theme for the year (optional)</label>
      <input type="text" id="onbTag" maxlength="60" placeholder="${TAGLINE_HINT}">
      <label class="lab" for="onbLimit">How many goals at once?</label>
      <select id="onbLimit">${[1,2,3,4,5,6,7,8,9,10].map(n => `<option value="${n}"${n === 4 ? ' selected' : ''}>${n}${n === 4 ? ' (suggested)' : ''}</option>`).join('')}</select>
      <p class="fine">Fewer at once means more get finished. You can't start a new goal past this number until you finish or pause one. You can change it any time on your roadmap.</p>
      ${passFields()}
      <p class="fine">${PRIVACY_NOTE}</p>
      <p class="fine">You'll start with 3 example goals to show how it works — clear them whenever you're ready.</p>
      <div class="actions"><button class="primary" id="onbBtn">Start planning</button></div>
    </form>`, {closable:false});
  $('onbForm').onsubmit = async e => {
    e.preventDefault();
    const pass = readPass(); if (!pass) return;
    busy($('onbBtn'), 'Setting up…');
    try {
      const k = await createKeys(pass);
      dataKey = k.key; await rememberKey(user.id, dataKey);
      state.profile = {displayName:$('onbName').value.trim(), tagline:$('onbTag').value.trim() || DEFAULT_TAGLINE, activeLimit:parseInt($('onbLimit').value) || 4};
      await store.saveProfile(state.profile, {dek_pass:k.dekPass, dek_recovery:k.dekRecovery});
      profileRow = {dek_pass:k.dekPass, dek_recovery:k.dekRecovery};
      const seed = demoData();
      state.categories = seed.categories; state.goals = seed.goals;
      await store.replaceAll(state);
      showRecoveryKey(k.recoveryKey, () => { render(); toast(`Welcome, ${state.profile.displayName}!`); });
    } catch (err) {
      console.error(err); toast("Couldn't set up your planner — please try again."); unbusy($('onbBtn'));
    }
  };
}

// Accounts created before encryption: choose a passphrase, then existing goals get encrypted.
function showSetupEncryption(){
  openModal(`
    <h2>Lock your goals</h2>
    <p>The planner now encrypts goals so only you can read them. Choose a passphrase to finish.</p>
    <form id="encForm">
      ${passFields()}
      <p class="fine">${PRIVACY_NOTE}</p>
      <div class="actions"><button class="primary" id="encBtn">Encrypt my goals</button></div>
    </form>`, {closable:false});
  $('encForm').onsubmit = async e => {
    e.preventDefault();
    const pass = readPass(); if (!pass) return;
    busy($('encBtn'), 'Encrypting…');
    try {
      const k = await createKeys(pass);
      await store.saveKeys({dek_pass:k.dekPass, dek_recovery:k.dekRecovery});
      profileRow = {...profileRow, dek_pass:k.dekPass, dek_recovery:k.dekRecovery};
      dataKey = k.key; await rememberKey(user.id, dataKey);
      showRecoveryKey(k.recoveryKey, loadGoals);
    } catch (err) {
      console.error(err); toast("Couldn't set that up — please try again."); unbusy($('encBtn'));
    }
  };
}

function showRecoveryKey(key, then){
  openModal(`
    <h2>Save your recovery key</h2>
    <p>If you forget your passphrase, this key is the only way back into your goals. Nobody can reset it for you — that's what keeps them private.</p>
    <div class="rkey" id="rkey">${key}</div>
    <div class="actions" style="justify-content:flex-start;margin:0 0 14px">
      <button type="button" class="ghost" id="copyKey">Copy</button><button type="button" class="ghost" id="dlKey">Download as a file</button></div>
    <label class="choice"><input type="checkbox" id="savedKey"><span>I've saved my recovery key somewhere safe<small>A password manager is ideal.</small></span></label>
    <div class="actions"><button class="primary" id="doneKey" disabled>Continue</button></div>`, {closable:false});
  $('copyKey').onclick = () => navigator.clipboard.writeText(key).then(() => toast('Copied.'));
  $('dlKey').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`${YEAR} Planner — recovery key\n\nAccount: ${user.email}\nRecovery key: ${key}\n\nUse this if you forget your planner passphrase. Keep it private.\n`], {type:'text/plain'}));
    a.download = `${YEAR}-planner-recovery-key.txt`; a.click();
  };
  $('savedKey').onchange = e => { $('doneKey').disabled = !e.target.checked; };
  $('doneKey').onclick = () => { closeModal(); then(); };
}

function showUnlock(){
  openModal(`
    <h2>Unlock your planner</h2>
    <p>Enter your planner passphrase. You only need to do this once on each device.</p>
    <form id="unlockForm">
      <input type="password" id="unlockPass" required autocomplete="current-password" placeholder="Planner passphrase">
      <label class="check"><input type="checkbox" id="remember" checked> Remember on this device</label>
      <div class="actions" style="justify-content:space-between">
        <button type="button" class="ghost" id="useRecovery">Forgot it? Use recovery key</button>
        <button class="primary" id="unlockBtn">Unlock</button></div>
    </form>`);
  $('useRecovery').onclick = showRecoveryUnlock;
  $('unlockForm').onsubmit = async e => {
    e.preventDefault();
    busy($('unlockBtn'), 'Unlocking…');
    try { dataKey = await unlockWithPassphrase($('unlockPass').value, profileRow.dek_pass); }
    catch { unbusy($('unlockBtn')); return toast("That passphrase didn't work."); }
    if ($('remember').checked) await rememberKey(user.id, dataKey);
    closeModal(); loadGoals();
  };
}

function showRecoveryUnlock(){
  openModal(`
    <h2>Use your recovery key</h2>
    <p>Enter the recovery key you saved when you set up your planner. Then you'll choose a new passphrase.</p>
    <form id="recForm">
      <input type="text" id="recKey" required autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-…" style="font-family:ui-monospace,Menlo,monospace">
      <div class="actions"><button type="button" class="ghost" id="backBtn">Back</button><button class="primary" id="recBtn">Continue</button></div>
    </form>`);
  $('backBtn').onclick = showUnlock;
  $('recForm').onsubmit = async e => {
    e.preventDefault();
    const recoveryKey = $('recKey').value;
    busy($('recBtn'), 'Checking…');
    try { await unlockWithRecoveryKey(recoveryKey, profileRow.dek_recovery); }
    catch { unbusy($('recBtn')); return toast("That recovery key didn't work."); }
    openModal(`
      <h2>Choose a new passphrase</h2>
      <p>Your recovery key worked. Pick a new passphrase for everyday use — your recovery key stays the same.</p>
      <form id="newPassForm">${passFields('New passphrase')}
        <div class="actions"><button class="primary" id="newPassBtn">Save and unlock</button></div></form>`, {closable:false});
    $('newPassForm').onsubmit = async ev => {
      ev.preventDefault();
      const pass = readPass(); if (!pass) return;
      busy($('newPassBtn'), 'Saving…');
      try {
        const r = await rewrapPassphrase({recoveryKey, dekRecovery:profileRow.dek_recovery, newPassphrase:pass});
        await store.saveKeys({dek_pass:r.dekPass});
        profileRow.dek_pass = r.dekPass; dataKey = r.key; await rememberKey(user.id, dataKey);
        closeModal(); loadGoals(); toast('New passphrase saved.');
      } catch (err) { console.error(err); toast("Couldn't save that — please try again."); unbusy($('newPassBtn')); }
    };
  };
}

function showChangePassphrase(){
  openModal(`
    <h2>Change passphrase</h2>
    <p>Your goals stay as they are; only the passphrase that unlocks them changes. Your recovery key keeps working.</p>
    <form id="chgForm">
      <label class="lab" for="oldPass">Current passphrase</label>
      <input type="password" id="oldPass" required autocomplete="current-password">
      ${passFields('New passphrase')}
      <div class="actions"><button type="button" class="ghost" id="cancelBtn">Cancel</button><button class="primary" id="chgBtn">Change</button></div>
    </form>`);
  $('cancelBtn').onclick = closeModal;
  $('chgForm').onsubmit = async e => {
    e.preventDefault();
    const pass = readPass(); if (!pass) return;
    busy($('chgBtn'), 'Saving…');
    try {
      const r = await rewrapPassphrase({oldPassphrase:$('oldPass').value, dekPass:profileRow.dek_pass, newPassphrase:pass});
      await store.saveKeys({dek_pass:r.dekPass});
      profileRow.dek_pass = r.dekPass; dataKey = r.key; await rememberKey(user.id, dataKey);
      closeModal(); toast('Passphrase changed.');
    } catch (err) {
      unbusy($('chgBtn'));
      toast(err?.name === 'OperationError' ? "Your current passphrase isn't right." : "Couldn't change it — please try again.");
    }
  };
}

function showProfile(){
  openModal(`
    <h2>Your profile</h2>
    <p>${esc(user.email)}</p>
    <form id="profForm">
      <label class="lab" for="pName">Name</label>
      <input type="text" id="pName" required maxlength="40" value="${esc(state.profile.displayName)}">
      <label class="lab" for="pTag">Theme for the year (optional)</label>
      <input type="text" id="pTag" maxlength="60" value="${esc(state.profile.tagline)}" placeholder="${TAGLINE_HINT}">
      <div class="actions"><button type="button" class="ghost" id="cancelBtn">Cancel</button><button class="primary">Save</button></div>
    </form>`);
  $('cancelBtn').onclick = closeModal;
  $('profForm').onsubmit = e => {
    e.preventDefault();
    state.profile.displayName = $('pName').value.trim();
    state.profile.tagline = $('pTag').value.trim() || DEFAULT_TAGLINE;
    saveProfile(); closeModal(); render();
  };
}

/* ================= backup & restore ================= */
function exportBackup(){
  const data = {version:2, exportedAt:new Date().toISOString(), activeLimit:limit(), categories:state.categories, goals:state.goals};
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}));
  a.download = `planner-${YEAR}-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
}

$('importFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  let data;
  try { data = normalize(JSON.parse(await f.text())); } catch { return toast("That file doesn't look like a planner backup."); }
  if (!data.categories.length) return toast("That file doesn't look like a planner backup.");
  if (!confirm(`Replace everything in your planner with this backup (${data.goals.length} goals)?`)) return;
  cancelAll();
  state.categories = data.categories; state.goals = data.goals;
  if (data.activeLimit) { state.profile.activeLimit = data.activeLimit; saveProfile(); }
  sync('replace', () => store.replaceAll(state));
  closeDrawer(); render();
  toast(`Restored ${data.goals.length} goals.`);
};

/* ================= render & events ================= */
function renderMain(){
  $('main').innerHTML = view === 'roadmap' ? renderRoadmap() : renderCategories();
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.view === view));
}
function render(){ renderHeader(); renderBanners(); renderWho(); renderMain(); }

// One click handler for everything rendered dynamically.
document.addEventListener('click', e => {
  if (!state) return;
  const t = e.target.closest('[data-id],[data-cat],[data-color],[data-act],[data-rename],[data-delcat]');
  if (!t) return;
  if (t.dataset.rename) return renameCategory(t.dataset.rename);
  if (t.dataset.delcat) return deleteCategory(t.dataset.delcat);
  if (t.dataset.id && t.closest('#main')) return openDrawer(t.dataset.id);
  if (t.dataset.cat) return newGoal(t.dataset.cat);
  if (t.dataset.color) {
    newCatColor = t.dataset.color;
    return document.querySelectorAll('.swatches button').forEach(b => b.classList.toggle('on', b.dataset.color === newCatColor));
  }
  switch (t.dataset.act) {
    case 'signin': return showSignIn();
    case 'clear-demo': return clearDemo();
    case 'new-goal': return newGoal();
    case 'profile': return showProfile();
    case 'export': return exportBackup();
    case 'import': return $('importFile').click();
    case 'signout': return signOut();
    case 'unlock': return showUnlock();
    case 'passphrase': return showChangePassphrase();
    case 'admin': location.href = 'admin.html'; return;
  }
});
$('main').addEventListener('click', e => {
  if (e.target.id !== 'newCatBtn') return;
  const name = $('newCatName').value.trim();
  if (!name) return toast('Give the category a name first.');
  addCategory(name.slice(0, 40)); render();
});
document.querySelectorAll('.tab').forEach(t => t.onclick = () => { view = t.dataset.view; history.replaceState(null, '', '#' + view); renderMain(); });
$('addGoal').onclick = () => state && newGoal();
$('veil').onclick = closeDrawer;
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if ($('modal').classList.contains('open')) { if ($('modal').dataset.closable) closeModal(); }
  else closeDrawer();
});

/* ================= boot ================= */
async function startDemo(){
  mode = 'demo'; user = null; store = LocalStore;
  state = await store.load();
  render();
}

function showLocked(){
  $('main').innerHTML = `<div class="road"><div class="empty"><h3>Your planner is locked</h3>
    <div>Your goals are encrypted. Enter your passphrase to see them.</div>
    <button class="primary" data-act="unlock">Unlock</button></div></div>`;
}

async function loadGoals(){
  lastFetch = Date.now();
  $('main').innerHTML = '<div class="loading">Unlocking your year…</div>';
  const data = await store.load();
  state.categories = data.categories; state.goals = data.goals;
  render();
  // Anything saved before encryption existed gets encrypted now.
  const plainCats = data.categories.filter(c => c.plain), plainGoals = data.goals.filter(g => g.plain);
  plainCats.forEach(c => { delete c.plain; saveCat(c); });
  plainGoals.forEach(g => { delete g.plain; saveGoal(g); });
  if (plainCats.length || plainGoals.length) toast('Encrypting your existing goals…');
}

async function signOut(){
  if (user) await forgetKey(user.id);
  await sb.auth.signOut();
}

async function startUser(u){
  mode = 'user'; user = u; store = SupabaseStore(u); dataKey = null;
  closeModal(); closeDrawer();
  $('main').innerHTML = '<div class="loading">Loading your year…</div>';
  try {
    const [row, adm] = await Promise.all([store.loadProfile(), sb.rpc('is_admin')]);
    isAdmin = adm.data === true;
    profileRow = row;
    state = {
      profile: row ? {displayName:row.display_name, tagline:row.tagline, activeLimit:row.active_limit} : {displayName:'', tagline:DEFAULT_TAGLINE, activeLimit:4},
      categories: [], goals: [],
    };
    renderHeader(); renderBanners(); renderWho();
    if (!row) { showLocked(); return showOnboarding(); }
    if (!row.dek_pass) { showLocked(); return showSetupEncryption(); }
    dataKey = await recallKey(u.id);
    if (dataKey) {
      try { return await loadGoals(); }
      catch (err) { if (err?.name !== 'OperationError') throw err; dataKey = null; await forgetKey(u.id); }   // stale key on this device
    }
    showLocked(); showUnlock();
  } catch (err) {
    console.error(err);
    $('main').innerHTML = `<div class="empty"><h3>Couldn't load your planner</h3><div>${esc(err.message || 'Check your connection.')}</div>
      <button class="primary" onclick="location.reload()">Try again</button></div>`;
  }
}

async function boot(){
  if (!sb) return startDemo();
  let started = false;
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') { location.reload(); return; }
    // Defer: Supabase recommends not awaiting its own calls inside this callback.
    if (session?.user && !started) { started = true; setTimeout(() => startUser(session.user)); }
  });
  const { data:{ session } } = await sb.auth.getSession();
  if (!session && !started) await startDemo();
}

// Keep phone and laptop in step: when you come back to the planner, quietly fetch the latest
// (only when nothing is mid-save or open for editing, at most every 30 seconds).
let lastFetch = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || mode !== 'user' || !dataKey) return;
  if (timers.size || inflight || openId || $('modal').classList.contains('open')) return;
  if (Date.now() - lastFetch < 30_000) return;
  lastFetch = Date.now();
  try {
    const data = await store.load();
    if (timers.size || inflight || openId) return;   // you started editing while it loaded
    state.categories = data.categories; state.goals = data.goals;
    render();
  } catch (err) { console.warn('Refresh skipped:', err); }
});

boot();

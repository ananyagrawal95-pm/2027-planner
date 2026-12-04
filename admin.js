import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate = d => d ? new Date(d).toLocaleDateString(undefined, {day:'numeric', month:'short', year:'numeric'}) : '—';
function ago(d){
  if (!d) return 'never';
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const days = Math.floor(s / 86400);
  return days === 1 ? 'yesterday' : days < 30 ? `${days} days ago` : fmtDate(d);
}
function toast(msg){
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 3600);
}
function message(title, body){
  $('stats').innerHTML = '';
  $('main').innerHTML = `<div class="road"><div class="empty"><h3>${title}</h3><div>${body}</div>
    <a class="primary" href="./" style="display:inline-block;margin-top:14px;text-decoration:none">Go to the planner</a></div></div>`;
}

let users = [];

async function load(){
  const { data, error } = await sb.rpc('admin_list_users');
  if (error) {
    if (error.code === '42501') return message('Admins only', 'This page is only for the planner’s admin.');
    if (error.code === 'PGRST202') return message('Admin tools not set up', 'Run <code>supabase/admin.sql</code> in the Supabase SQL Editor first.');
    return message('Couldn’t load users', esc(error.message));
  }
  users = data;
  render();
}

function render(){
  const week = Date.now() - 7 * 864e5;
  const active = users.filter(u => u.last_sign_in_at && new Date(u.last_sign_in_at) > week).length;
  const newThisWeek = users.filter(u => new Date(u.created_at) > week).length;
  const goals = users.reduce((s, u) => s + Number(u.goal_count), 0);
  $('stats').innerHTML = `
    <div class="stat"><b>${users.length}</b><span>People</span></div>
    <div class="stat"><b>${active}</b><span>Signed in · 7 days</span></div>
    <div class="stat"><b>${newThisWeek}</b><span>New · 7 days</span></div>
    <div class="stat"><b>${goals}</b><span>Goals</span></div>`;

  $('main').innerHTML = `<div class="road"><table class="users">
    <thead><tr><th>Name</th><th>Email</th><th>Joined</th><th>Last sign-in</th><th class="num">Goals</th><th></th></tr></thead>
    <tbody>${users.map(u => `<tr>
      <td>${u.display_name ? esc(u.display_name) : '<span class="ex">not set up yet</span>'}${u.is_admin ? ' <span class="chip active">Admin</span>' : ''}</td>
      <td>${esc(u.email)}</td>
      <td>${fmtDate(u.created_at)}</td>
      <td title="${u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleString() : ''}">${ago(u.last_sign_in_at)}</td>
      <td class="num">${u.goal_count}</td>
      <td class="num">${u.is_admin ? '' : `<button class="ghost del" data-id="${u.id}">Delete</button>`}</td>
    </tr>`).join('')}</tbody></table></div>`;
}

document.addEventListener('click', async e => {
  const b = e.target.closest('.del'); if (!b) return;
  const u = users.find(x => x.id === b.dataset.id);
  if (!confirm(`Permanently delete ${u.email}?\n\nTheir account, profile and ${u.goal_count} goal${u.goal_count == 1 ? '' : 's'} will be removed. This can't be undone.`)) return;
  b.disabled = true; b.textContent = 'Deleting…';
  const { error } = await sb.rpc('admin_delete_user', { target: u.id });
  if (error) { toast(error.message); b.disabled = false; b.textContent = 'Delete'; return; }
  toast(`Deleted ${u.email}.`);
  load();
});

const { data: { session } } = await sb.auth.getSession();
if (!session) message('Sign in first', 'Sign in on the planner with the admin account, then come back to this page.');
else load();

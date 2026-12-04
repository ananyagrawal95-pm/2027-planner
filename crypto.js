// End-to-end encryption for the planner, using the browser's built-in Web Crypto.
//
// Each person has one random data key (AES-256-GCM). Their goals are encrypted with it
// in the browser before anything is saved, so the database only ever stores ciphertext.
//
// The data key is never stored in plain form anywhere. It is saved twice, "wrapped"
// (encrypted) by keys derived from:
//   1. the person's planner passphrase, and
//   2. a random recovery key they save at setup.
// Without one of those two, nobody — including the app's admin — can read the goals.

const te = new TextEncoder(), td = new TextDecoder();
const PASS_ITERATIONS = 600_000;        // PBKDF2-SHA256, OWASP's current recommendation
const RECOVERY_ITERATIONS = 100_000;    // the recovery key is already high-entropy

function b64(bytes){
  bytes = new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rand = n => crypto.getRandomValues(new Uint8Array(n));

async function deriveWrappingKey(secret, salt, iterations){
  const base = await crypto.subtle.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations, hash:'SHA-256'}, base,
    {name:'AES-GCM', length:256}, false, ['wrapKey', 'unwrapKey']);
}

// Wrapped key format: "<iterations>.<salt>.<iv>.<ciphertext>" (base64 parts)
async function wrapWith(secret, dataKey, iterations){
  const salt = rand(16), iv = rand(12);
  const kek = await deriveWrappingKey(secret, salt, iterations);
  const ct = await crypto.subtle.wrapKey('raw', dataKey, kek, {name:'AES-GCM', iv});
  return [iterations, b64(salt), b64(iv), b64(ct)].join('.');
}

async function unwrapWith(secret, wrapped, extractable = false){
  const [iterations, salt, iv, ct] = wrapped.split('.');
  const kek = await deriveWrappingKey(secret, unb64(salt), Number(iterations));
  // Throws if the passphrase / recovery key is wrong (AES-GCM authentication fails).
  return crypto.subtle.unwrapKey('raw', unb64(ct), kek, {name:'AES-GCM', iv:unb64(iv)},
    {name:'AES-GCM', length:256}, extractable, ['encrypt', 'decrypt']);
}

/* ---------- recovery key: 32 characters, shown in groups of 4 ---------- */
const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ0123456789';   // no I, L, O, U to avoid mix-ups
function newRecoveryKey(){
  const bytes = rand(32);
  return Array.from(bytes, b => ALPHABET[b % 32]).join('').match(/.{4}/g).join('-');
}
export const normalizeRecoveryKey = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
// (normalising O→0 and I/L→1 is safe because those letters never appear in a key)

/* ---------- public API ---------- */

// New account: make a data key and wrap it with the passphrase and a fresh recovery key.
export async function createKeys(passphrase){
  const dataKey = await crypto.subtle.generateKey({name:'AES-GCM', length:256}, true, ['encrypt', 'decrypt']);
  const recoveryKey = newRecoveryKey();
  const dekPass = await wrapWith(passphrase, dataKey, PASS_ITERATIONS);
  const dekRecovery = await wrapWith(normalizeRecoveryKey(recoveryKey), dataKey, RECOVERY_ITERATIONS);
  const key = await unwrapWith(passphrase, dekPass);   // a non-extractable copy for everyday use
  return {key, recoveryKey, dekPass, dekRecovery};
}

export const unlockWithPassphrase = (passphrase, dekPass) => unwrapWith(passphrase, dekPass);
export const unlockWithRecoveryKey = (recoveryKey, dekRecovery) => unwrapWith(normalizeRecoveryKey(recoveryKey), dekRecovery);

// Re-wrap the same data key under a new passphrase (after using the recovery key, or to change it).
export async function rewrapPassphrase({oldPassphrase, dekPass, recoveryKey, dekRecovery, newPassphrase}){
  const extractable = recoveryKey
    ? await unwrapWith(normalizeRecoveryKey(recoveryKey), dekRecovery, true)
    : await unwrapWith(oldPassphrase, dekPass, true);
  const newDekPass = await wrapWith(newPassphrase, extractable, PASS_ITERATIONS);
  return {dekPass:newDekPass, key: await unwrapWith(newPassphrase, newDekPass)};
}

// Encrypt / decrypt any JSON value. Format: "v1.<iv>.<ciphertext>"
export async function seal(key, value){
  const iv = rand(12);
  const ct = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, te.encode(JSON.stringify(value)));
  return `v1.${b64(iv)}.${b64(ct)}`;
}
export async function unseal(key, sealed){
  const [, iv, ct] = sealed.split('.');
  return JSON.parse(td.decode(await crypto.subtle.decrypt({name:'AES-GCM', iv:unb64(iv)}, key, unb64(ct))));
}

/* ---------- remember the unlocked key on this device (IndexedDB) ----------
   CryptoKey objects can be stored directly; because the key is non-extractable,
   its raw bytes can't be read back out by scripts. Cleared on sign-out. */
function db(){
  return new Promise((res, rej) => {
    const r = indexedDB.open('planner-keys', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('keys');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn){
  const d = await db();
  return new Promise((res, rej) => {
    const req = fn(d.transaction('keys', mode).objectStore('keys'));
    req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
  });
}
export const rememberKey = (userId, key) => tx('readwrite', s => s.put(key, userId)).catch(() => {});
export const recallKey = userId => tx('readonly', s => s.get(userId)).catch(() => null);
export const forgetKey = userId => tx('readwrite', s => s.delete(userId)).catch(() => {});

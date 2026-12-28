import { DEFAULTS } from './config.js';

// Remembers work in progress in this browser only. Nothing is sent anywhere.
const KEY = 'evergreen-poster-v1', DB = 'evergreen-poster';

export function saveText(state) {
  // Save only what differs from the defaults, so later wording changes reach everyone.
  const rest = Object.fromEntries(Object.keys(DEFAULTS).filter((k) => state[k] !== DEFAULTS[k]).map((k) => [k, state[k]]));
  try { localStorage.setItem(KEY, JSON.stringify(rest)); return true; } catch { return false; }
}
export function loadText() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }

const db = (mode, fn) => new Promise((ok) => {
  let rq;
  try { rq = indexedDB.open(DB, 1); } catch { ok(null); return; }
  rq.onupgradeneeded = () => rq.result.createObjectStore('files');
  rq.onerror = () => ok(null);
  rq.onsuccess = () => {
    try {
      const tx = rq.result.transaction('files', mode), r = fn(tx.objectStore('files'));
      tx.oncomplete = () => { rq.result.close(); ok(r.result ?? null); };
      tx.onerror = tx.onabort = () => { rq.result.close(); ok(null); };
    } catch { ok(null); }
  };
});
export const saveImage = (blob) => db('readwrite', (s) => s.put(blob, 'image'));
export const loadSavedImage = () => db('readonly', (s) => s.get('image'));
export async function clearAll() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
  await db('readwrite', (s) => s.delete('image'));
}

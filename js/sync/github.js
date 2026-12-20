import { migrate, validate } from '../schema.js';

export const SYNC_KEY = 'goals.sync';
export const DEFAULTS = { owner: 'dipolikarpov-cloud', repo: 'goals-data', branch: 'main', path: 'data/state.json' };

/** Настройки sync из storage (с умолчаниями). Токен живёт только здесь. */
export function loadConfig(storage) {
  let saved = {};
  try { saved = JSON.parse(storage.getItem(SYNC_KEY)) ?? {}; } catch { /* битый ключ — начинаем с умолчаний */ }
  return { ...DEFAULTS, token: '', lastSha: null, lastSyncAt: null, dirty: false, ...saved };
}
export function saveConfig(storage, cfg) { storage.setItem(SYNC_KEY, JSON.stringify(cfg)); }

export function toBase64(str) {
  let bin = '';
  for (const b of new TextEncoder().encode(str)) bin += String.fromCharCode(b);
  return btoa(bin);
}
export function fromBase64(b64) {
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

const fail = (kind, status, message) => Object.assign(new Error(message), { kind, status });

function url(cfg) {
  const path = cfg.path.split('/').map(encodeURIComponent).join('/');
  return `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}`;
}
const headers = (cfg) => ({
  Authorization: `Bearer ${cfg.token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
});

async function call(fetchFn, u, init) {
  let res;
  try { res = await fetchFn(u, init); } catch { throw fail('network', 0, 'Нет сети'); }
  return res;
}
function httpError(res) {
  const s = res.status;
  if (s === 401 || s === 403) return fail('auth', s, 'Проверьте токен');
  if (s === 409 || s === 422) return fail('conflict', s, 'Версия на сервере изменилась');
  return fail('server', s, `Ошибка сервера GitHub (${s})`);
}

/** → { state, sha } или null, если файла нет. */
export async function getRemote(cfg, fetchFn = fetch) {
  const res = await call(fetchFn, `${url(cfg)}?ref=${encodeURIComponent(cfg.branch)}`, { headers: headers(cfg), cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw httpError(res);
  const body = await res.json();
  let state;
  try { state = migrate(validate(JSON.parse(fromBase64(body.content)))); } catch (e) {
    throw fail('server', 0, `Файл на сервере повреждён: ${e.message}`);
  }
  return { state, sha: body.sha };
}

/** → новый sha. sha = null при создании файла. */
export async function putRemote(cfg, state, sha, fetchFn = fetch) {
  const payload = { message: `sync: ${new Date().toISOString()}`, content: toBase64(JSON.stringify(state, null, 2)), branch: cfg.branch };
  if (sha) payload.sha = sha;
  const res = await call(fetchFn, url(cfg), { method: 'PUT', headers: { ...headers(cfg), 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (!res.ok) throw httpError(res);
  return (await res.json()).content.sha;
}

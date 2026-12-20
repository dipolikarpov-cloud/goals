import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/store.js';
import { createSync } from '../js/sync/controller.js';
import { emptyState } from '../js/schema.js';
import { toBase64, fromBase64 } from '../js/sync/github.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const SECRET = 'tok-SECRET';

function fakeServer() {
  const srv = { file: null, sha: 0, calls: [], fail: null };
  srv.fetch = async (url, init = {}) => {
    srv.calls.push(init.method || 'GET');
    if (srv.hook) srv.hook(init);
    const res = (status, body) => ({ status, ok: status < 300, json: async () => body });
    if (srv.fail) return res(srv.fail, {});
    if (!init.method) return srv.file === null ? res(404, {}) : res(200, { content: toBase64(srv.file), sha: 's' + srv.sha });
    const b = JSON.parse(init.body);
    if (srv.file !== null && b.sha !== 's' + srv.sha) return res(409, {});
    srv.file = fromBase64(b.content); srv.sha++;
    return res(200, { content: { sha: 's' + srv.sha } });
  };
  return srv;
}
function setup(srv, choice = 'local', debounceMs = 0) {
  const storage = mem();
  storage.setItem('goals.sync', JSON.stringify({ token: SECRET }));
  const store = createStore(storage);
  const sync = createSync({ store, storage, fetchFn: srv.fetch, onConflict: async () => choice, debounceMs });
  return { store, sync, storage };
}
const addGoal = (store, title) => store.mutate((d) => d.goals.push({ id: 'g' + title, title, order: 0 }));
const wait = () => new Promise((r) => setTimeout(r, 20));

test('base64 кириллица туда и обратно', () => {
  assert.equal(fromBase64(toBase64('Цель A — ✓')), 'Цель A — ✓');
});

test('push, затем pull на втором устройстве', async () => {
  const srv = fakeServer();
  const a = setup(srv);
  await a.sync.syncNow();
  a.store.mutate((d) => { d.settings.appTitle = 'Цели Ё'; });
  await wait();
  assert.equal(JSON.parse(srv.file).settings.appTitle, 'Цели Ё');
  assert.equal(a.sync.getStatus().status, 'ok');
  const b = setup(srv);
  await b.sync.syncNow();
  assert.equal(b.store.getState().settings.appTitle, 'Цели Ё');
  assert.equal(b.store.isDirty(), false);
});

test('конфликт: оставить мою и взять с сервера', async () => {
  for (const choice of ['local', 'remote']) {
    const srv = fakeServer();
    const a = setup(srv); const b = setup(srv, choice, 100000);
    a.store.mutate((d) => { d.settings.appTitle = 'A'; }); await wait();
    await b.sync.syncNow();
    b.store.mutate((d) => { d.settings.appTitle = 'B'; d.goals.push({ id: 'gA', title: 'Цель A', order: 0 }); });
    a.store.mutate((d) => { d.settings.appTitle = 'A2'; }); await wait();
    await b.sync.syncNow();
    const expected = choice === 'local' ? 'B' : 'A2';
    assert.equal(JSON.parse(srv.file).settings.appTitle, choice === 'local' ? 'B' : 'A2');
    assert.equal(b.store.getState().settings.appTitle, expected);
  }
});

test('401 → ошибка про токен; токен не в state и не в getConfig', async () => {
  const srv = fakeServer(); srv.fail = 401;
  const a = setup(srv);
  await a.sync.syncNow();
  assert.equal(a.sync.getStatus().status, 'error');
  assert.match(a.sync.getStatus().error, /токен/);
  assert.ok(!JSON.stringify(a.sync.getConfig()).includes(SECRET));
  assert.ok(!a.storage.getItem('goals.state')?.includes(SECRET));
});

test('сеть пропала: статус error, dirty сохраняется', async () => {
  const srv = fakeServer();
  const a = setup({ fetch: async () => { throw new TypeError('x'); } });
  a.store.mutate((d) => { d.settings.appTitle = 'Z'; }); await wait();
  assert.equal(a.sync.getStatus().status, 'error');
  assert.equal(JSON.parse(a.storage.getItem('goals.sync')).dirty, true);
});

test('первая синхронизация с непустыми локальными данными спрашивает, а не затирает', async () => {
  const srv = fakeServer();
  const a = setup(srv); addGoal(a.store, 'Сервер'); await a.sync.syncNow();
  // устройство B: данные введены до токена → sync не настроен
  const storage = mem(); const store = createStore(storage);
  addGoal(store, 'Локальная');
  storage.setItem('goals.sync', JSON.stringify({ token: SECRET }));
  let asked = false;
  const sync = createSync({ store, storage, fetchFn: srv.fetch, onConflict: async () => { asked = true; return 'local'; }, debounceMs: 0 });
  await sync.syncNow();
  assert.equal(asked, true);
  assert.equal(store.getState().goals[0].title, 'Локальная');
  assert.equal(JSON.parse(srv.file).goals[0].title, 'Локальная');
});

test('изменение во время push не теряется', async () => {
  const srv = fakeServer();
  const a = setup(srv, 'local', 5);
  await a.sync.syncNow();
  srv.hook = (init) => {
    if (init.method === 'PUT' && !srv.mutated) { srv.mutated = true; a.store.mutate((d) => { d.settings.appTitle = 'Во время push'; }); }
  };
  a.store.mutate((d) => { d.settings.appTitle = 'Первое'; });
  await wait(); await wait(); await wait();
  assert.equal(JSON.parse(srv.file).settings.appTitle, 'Во время push');
  assert.equal(a.sync.getStatus().status, 'ok');
});

test('нетронутый seed молча заменяется версией с сервера, без диалога конфликта', async () => {
  const srv = fakeServer();
  const a = setup(srv); addGoal(a.store, 'Сервер'); await a.sync.syncNow();
  // устройство B: только что загружен seed (pristine), токен уже настроен
  const storage = mem();
  storage.setItem('goals.state', JSON.stringify(emptyState()));
  const seedGoal = { id: 'g_seed', title: 'Из seed', icon: '', order: 0, groups: [], metrics: null, income: null };
  storage.setItem('goals.state', JSON.stringify({ ...emptyState(), goals: [seedGoal] }));
  storage.setItem('goals.pristine', '1');
  const pristineStore = createStore(storage);
  assert.equal(pristineStore.isPristine(), true);
  storage.setItem('goals.sync', JSON.stringify({ token: SECRET }));
  let asked = false;
  const sync = createSync({ store: pristineStore, storage, fetchFn: srv.fetch, onConflict: async () => { asked = true; return 'local'; }, debounceMs: 0 });
  await sync.syncNow();
  assert.equal(asked, false);
  assert.equal(pristineStore.getState().goals[0].title, 'Сервер');
  assert.equal(pristineStore.isPristine(), false);
});

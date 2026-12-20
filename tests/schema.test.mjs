import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, validate, migrate, SCHEMA_VERSION } from '../js/schema.js';
import { createStore } from '../js/store.js';
import { uid } from '../js/ids.js';

test('emptyState проходит validate', () => {
  const s = emptyState();
  assert.deepEqual(validate(s), s);
  assert.equal(s.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(s.settings, { appTitle: 'Цели', incomeBasis: null });
});

test('битый объект бросает ошибку', () => {
  assert.throws(() => validate(null), /объект/);
  assert.throws(() => validate({}), /schemaVersion/);
  assert.throws(() => validate({ ...emptyState(), goals: 'x' }), /goals/);
  assert.throws(() => validate({ ...emptyState(), goals: [{ id: 'g_1' }] }), /title/);
  assert.throws(() => validate({ ...emptyState(), settings: { appTitle: 5, incomeBasis: null } }), /appTitle/);
  assert.throws(() => validate({ ...emptyState(), schemaVersion: 99 }), /новой/);
});

test('неизвестные поля отбрасываются, дефолты подставляются', () => {
  const s = { ...emptyState(), extra: 1, goals: [{ id: 'g_1', title: 'Цель A', zzz: true }] };
  const v = validate(s);
  assert.equal('extra' in v, false);
  assert.equal('zzz' in v.goals[0], false);
  assert.equal(v.goals[0].status, 'active');
  assert.deepEqual(v.goals[0].groups, []);
  assert.equal(v.goals[0].metrics, null);
});

test('migrate для v1 — без изменений', () => {
  const s = emptyState();
  assert.equal(migrate(s), s);
});

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
}

test('store: mutate сохраняет, уведомляет и ставит dirty', () => {
  const st = fakeStorage();
  const store = createStore(st);
  let calls = 0;
  store.subscribe(() => calls++);
  store.mutate((d) => d.areas.push({ id: 'a_1', name: 'Область A', archived: false, order: 0 }));
  assert.equal(calls, 1);
  assert.equal(store.isDirty(), true);
  assert.equal(JSON.parse(st.getItem('goals.state')).areas.length, 1);
  assert.equal(createStore(st).getState().areas[0].name, 'Область A');
});

test('store: повреждённые данные → копия в broken, пустое состояние', () => {
  const st = fakeStorage({ 'goals.state': '{oops' });
  const store = createStore(st);
  assert.equal(st.getItem('goals.state.broken'), '{oops');
  assert.ok(store.getLoadError());
  assert.equal(store.getState().goals.length, 0);
});

test('uid: префикс и 10 символов', () => {
  assert.match(uid('g'), /^g_[a-z0-9]{10}$/);
  assert.notEqual(uid('g'), uid('g'));
});

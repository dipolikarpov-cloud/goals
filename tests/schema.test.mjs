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

test('миграция v1 → v2: target сбрасывается, у задач и отметок появляются новые поля', () => {
  const v1 = {
    schemaVersion: 1, updatedAt: '2026-12-20T10:00:00.000Z',
    settings: { appTitle: 'Цели', incomeBasis: null }, areas: [], stages: [], incomes: [], occurrences: { 't_1#0': { due: null, done: false, doneAt: null, progress: 2, skipped: false } },
    goals: [{ id: 'g_1', title: 'Цель A', order: 0 }],
    tasks: [{ id: 't_1', title: 'Задача A', areaId: null, goalId: 'g_1', stageId: null, note: '', start: '2027-01-31', repeat: 'none', monthDay: null, endIndex: null, target: 40, unit: 'задач', createdAt: '' }],
  };
  const v2 = migrate(validate(v1));
  assert.equal(v2.schemaVersion, 7);
  assert.equal(v2.goals[0].icon, '');
  assert.equal(v2.tasks[0].target, null);
  assert.deepEqual(v2.tasks[0].subtasks, []);
  assert.deepEqual(v2.occurrences['t_1#0'].subDone, []);
  assert.deepEqual(validate(v2), v2, 'v2 проходит validate без изменений');
});

test('validate принимает подзадачи и отметки; битый subDone отклоняется', () => {
  const s = { ...emptyState(), tasks: [{ id: 't_1', title: 'Курсач', start: '2027-01-10', subtasks: [{ id: 'st_1', title: 'Глава 1' }] }],
    occurrences: { 't_1#0': { subDone: ['st_1'] } } };
  const v = validate(s);
  assert.deepEqual(v.tasks[0].subtasks, [{ id: 'st_1', title: 'Глава 1' }]);
  assert.deepEqual(v.occurrences['t_1#0'].subDone, ['st_1']);
  assert.throws(() => validate({ ...s, occurrences: { 't_1#0': { subDone: 'st_1' } } }), /subDone/);
});

test('миграция v2 → v3: новый порядок исходных целей, без иконок, названия не меняются', async () => {
  const { migrate, emptyState } = await import('../js/schema.js');
  const ids = ['g_elhxg61ag9', 'g_iesjnrf4nr', 'g_l532jqaifv', 'g_se5alcg39c', 'g_hwveulnu6a', 'g_csgj0jy18z'];
  const v2 = { ...emptyState(), schemaVersion: 2, goals: ids.map((id, i) => ({ id, title: 'Цель ' + i, icon: '🎯', order: i })) };
  const v3 = migrate(v2);
  const sorted = [...v3.goals].sort((a, b) => a.order - b.order);
  assert.deepEqual(sorted.map((g) => g.title), ['Цель 1', 'Цель 2', 'Цель 3', 'Цель 0', 'Цель 4', 'Цель 5']);
  assert.ok(v3.goals.every((g) => g.icon === ''));
});

test('миграция v3 → v4: областям без цвета — палитра по порядку, свой цвет сохраняется', async () => {
  const { migrate, emptyState, AREA_COLORS, nextAreaColor } = await import('../js/schema.js');
  const v3 = { ...emptyState(), schemaVersion: 3, areas: [
    { id: 'a1', name: 'B', archived: false, order: 1 },
    { id: 'a2', name: 'A', archived: false, order: 0 },
    { id: 'a3', name: 'C', color: '#123456', archived: false, order: 2 },
  ] };
  const v4 = migrate(v3);
  const c = Object.fromEntries(v4.areas.map((a) => [a.id, a.color]));
  assert.equal(v4.schemaVersion, 7);
  assert.equal(c.a2, AREA_COLORS[0]);
  assert.equal(c.a1, AREA_COLORS[1]);
  assert.equal(c.a3, '#123456');
  assert.equal(nextAreaColor(v4.areas), AREA_COLORS[2]);
});

test('миграция v4 → v5: пустой шаг, цвета областей не меняются', async () => {
  const { migrate, emptyState, AREA_COLORS } = await import('../js/schema.js');
  const v4 = { ...emptyState(), schemaVersion: 4, areas: [{ id: 'a1', name: 'Область A', color: AREA_COLORS[0], archived: false, order: 0 }] };
  assert.equal(migrate(v4).areas[0].color, AREA_COLORS[0]);
});

test('миграция v5 → v6: цель — только описание и этапы; исходные лишние этапы удалены, свои остаются', async () => {
  const { migrate, emptyState } = await import('../js/schema.js');
  const st = (id, goalId, order) => ({ id, goalId, groupId: 'sg_x', title: id, description: '', dueHint: 'Май', optional: true, done: false, doneAt: null, order });
  const v5 = { ...emptyState(), schemaVersion: 5,
    goals: [{ id: 'g_elhxg61ag9', title: 'Цель A', outcome: 'описание', criterion: 'к', min: 'м', max: 'М', note: 'н', resultNote: '', status: 'partial', order: 0,
      groups: [{ id: 'sg_x', title: 'Г', order: 0 }], metrics: { columns: [], rows: [] }, income: null }],
    stages: [st('s_irw0n527ed', 'g_elhxg61ag9', 5), st('s_03l7gerp1j', 'g_elhxg61ag9', 1), st('s_mine000001', 'g_elhxg61ag9', 7)] };
  const v6 = migrate(v5);
  const g = v6.goals[0];
  assert.equal(v6.schemaVersion, 7);
  assert.equal(g.outcome, 'описание');
  assert.deepEqual([g.criterion, g.min, g.max, g.note, g.status, g.groups.length, g.metrics], ['', '', '', '', 'active', 0, null]);
  assert.deepEqual(v6.stages.map((s) => s.id), ['s_irw0n527ed', 's_mine000001']);
  assert.equal(v6.stages[0].order, 3);
  assert.ok(v6.stages.every((s) => s.groupId === null && s.dueHint === '' && s.optional === false));
});

test('v7: dayItems — пустой список у старых данных, битое дело дня отклоняется', async () => {
  const { migrate, validate, emptyState } = await import('../js/schema.js');
  const old = { ...emptyState(), schemaVersion: 6 };
  delete old.dayItems;
  const v7 = migrate(validate(old));
  assert.equal(v7.schemaVersion, 7);
  assert.deepEqual(v7.dayItems, []);
  const ok = validate({ ...emptyState(), dayItems: [{ id: 'd_1', date: '2026-12-22', title: 'Сходить в зал' }] });
  assert.deepEqual(ok.dayItems[0], { id: 'd_1', date: '2026-12-22', title: 'Сходить в зал', done: false, doneAt: null, order: 0 });
  assert.throws(() => validate({ ...emptyState(), dayItems: [{ id: 'd_2', date: 'завтра', title: 'x' }] }));
});

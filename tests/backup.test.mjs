import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, SCHEMA_VERSION } from '../js/schema.js';
import { backupJSON, parseBackup, summarize, importConfirmText } from '../js/io/backup.js';

// Данные нейтральные: «Цель A», без личных сумм и имён.
function sampleState() {
  const s = emptyState();
  s.areas.push({ id: 'a_1', name: 'Область A', color: '#3E7CB1', archived: false, order: 0 });
  s.goals.push({
    id: 'g_1', title: 'Цель A', icon: '', outcome: '', criterion: '', min: '', max: '', note: '', resultNote: '',
    status: 'active', order: 0, groups: [{ id: 'sg_1', title: 'Направление 1', order: 0 }],
    metrics: null, income: null,
  });
  s.stages.push({
    id: 's_1', goalId: 'g_1', groupId: null, title: 'Этап 1', description: '', dueHint: '',
    optional: false, done: false, doneAt: null, order: 0,
  });
  s.tasks.push({
    id: 't_1', title: 'Задача A', areaId: 'a_1', goalId: 'g_1', stageId: 's_1', note: '',
    start: '2027-01-31', repeat: 'none', monthDay: null, endIndex: null, target: null, unit: '',
    subtasks: [{ id: 'st_1', title: 'Подзадача A' }],
    createdAt: '2026-12-20T10:00:00.000Z',
  });
  s.occurrences['t_1#0'] = { due: null, done: true, doneAt: '2027-01-30T09:00:00.000Z', progress: 0, skipped: false, subDone: ['st_1'] };
  return s;
}

test('экспорт и импорт возвращают те же данные', () => {
  const s = sampleState();
  const back = parseBackup(backupJSON(s));
  assert.deepEqual(back, s);
});

test('копия не содержит настроек sync и токена', () => {
  const text = backupJSON(sampleState());
  assert.doesNotMatch(text, /token|goals\.sync|lastSha/);
  assert.equal(JSON.parse(text).schemaVersion, SCHEMA_VERSION);
});

test('битый JSON даёт понятную ошибку', () => {
  assert.throws(() => parseBackup('{не json'), /не JSON/);
});

test('чужой JSON отклоняется', () => {
  assert.throws(() => parseBackup('{"foo": 1}'), /не похож на резервную копию/);
  assert.throws(() => parseBackup('[]'), /не похож на резервную копию/);
});

test('из копии с неверным типом поля ничего не импортируется', () => {
  const obj = JSON.parse(backupJSON(sampleState()));
  obj.goals[0].order = 'первый';
  assert.throws(() => parseBackup(JSON.stringify(obj)), /не похож на резервную копию/);
});

test('сводка и текст подтверждения', () => {
  const s = sampleState();
  assert.deepEqual(summarize(s), { goals: 1, stages: 1, tasks: 1, incomes: 0 });
  assert.equal(
    importConfirmText(s),
    'Цели: 1, этапы: 1, задачи: 1, поступления: 0. Заменить текущие данные?',
  );
});

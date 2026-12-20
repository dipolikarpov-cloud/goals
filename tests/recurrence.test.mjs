import test from 'node:test';
import assert from 'node:assert/strict';
import {
  baseDate, occurrence, listOccurrences, listOverdue, repeatLabel, createTask, updateTaskFields,
  setDone, setProgress, setSubDone, moveOne, moveFuture, deleteOne, deleteFuture, deleteSeries,
} from '../js/recurrence.js';

const empty = () => ({ tasks: [], occurrences: {} });
const mk = (fields) => { const s = empty(); const t = createTask(s, { title: 'Задача A', ...fields }); return [s, t]; };
const dues = (s, from, to) => listOccurrences(s, from, to).map((o) => o.due);

test('разовая задача: один экземпляр; просрочка со следующего дня', () => {
  const [s, t] = mk({ start: '2027-02-10' });
  assert.equal(baseDate(t, 0), '2027-02-10');
  assert.equal(baseDate(t, 1), null);
  assert.deepEqual(dues(s, '2027-01-01', '2027-12-31'), ['2027-02-10']);
  assert.equal(listOverdue(s, '2027-02-10').length, 0);
  assert.equal(listOverdue(s, '2027-02-11').length, 1);
});

test('monthly last: 31.01, 28.02, 31.03, 30.04', () => {
  const [, t] = mk({ start: '2027-01-31', repeat: 'monthly', monthDay: 'last' });
  assert.deepEqual([0, 1, 2, 3].map((n) => baseDate(t, n)), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});

test('monthly 31: 31.01 → 28.02 → 31.03', () => {
  const [, t] = mk({ start: '2027-01-31', repeat: 'monthly', monthDay: 31 });
  assert.deepEqual([0, 1, 2].map((n) => baseDate(t, n)), ['2027-01-31', '2027-02-28', '2027-03-31']);
});

test('biweekly: шаг 14 дней, в неделе 0 или 1 экземпляр', () => {
  const [s, t] = mk({ start: '2027-01-04', repeat: 'biweekly' });
  assert.equal(baseDate(t, 1), '2027-01-18');
  assert.equal(listOccurrences(s, '2027-01-04', '2027-01-10').length, 1);
  assert.equal(listOccurrences(s, '2027-01-11', '2027-01-17').length, 0);
  assert.equal(listOccurrences(s, '2027-01-18', '2027-01-24').length, 1);
});

test('количественная: 40 из 40 → done, 39 → нет, январь не влияет на февраль', () => {
  const [s, t] = mk({ start: '2027-01-31', repeat: 'monthly', target: 40, unit: 'задач' });
  setProgress(s, `${t.id}#0`, 40);
  assert.equal(occurrence(s, t, 0).done, true);
  assert.ok(occurrence(s, t, 0).doneAt);
  assert.equal(occurrence(s, t, 1).done, false);
  setProgress(s, `${t.id}#0`, 39);
  assert.equal(occurrence(s, t, 0).done, false);
  assert.equal(occurrence(s, t, 0).doneAt, null);
  setDone(s, `${t.id}#1`, true);
  assert.equal(occurrence(s, t, 1).progress, 40);
  setDone(s, `${t.id}#1`, false);
  assert.equal(occurrence(s, t, 1).progress, 39);
  assert.equal(occurrence(s, t, 1).done, false);
});

test('moveOne: виден на новой дате, не на старой', () => {
  const [s, t] = mk({ start: '2027-01-04', repeat: 'weekly' });
  moveOne(s, `${t.id}#1`, '2027-03-03');
  assert.ok(!dues(s, '2027-01-11', '2027-01-17').includes('2027-01-11'));
  assert.equal(listOccurrences(s, '2027-01-11', '2027-01-17').length, 0);
  assert.ok(dues(s, '2027-03-02', '2027-03-05').includes('2027-03-03'));
});

test('moveFuture(n = 3): старая серия 0–2, выполненные сохранены, новая с новой даты', () => {
  const [s, t] = mk({ start: '2027-01-04', repeat: 'weekly' });
  setDone(s, `${t.id}#4`, true);
  moveOne(s, `${t.id}#5`, '2027-06-01');
  const copy = moveFuture(s, t.id, 3, '2027-02-01');
  assert.equal(t.endIndex, 2);
  assert.equal(copy.start, '2027-02-01');
  assert.equal(copy.endIndex, null);
  assert.notEqual(copy.id, t.id);
  assert.deepEqual(dues(s, '2027-01-01', '2027-01-31').length, 3);
  assert.ok(s.occurrences[`${t.id}#4`].done);
  assert.equal(s.occurrences[`${t.id}#5`], undefined);
  assert.deepEqual(dues(s, '2027-02-01', '2027-02-14').filter((d) => d), ['2027-02-01', '2027-02-08']);
});

test('moveFuture(n = 0) сдвигает старт той же серии', () => {
  const [s, t] = mk({ start: '2027-01-04', repeat: 'weekly' });
  moveOne(s, `${t.id}#0`, '2027-01-06');
  moveFuture(s, t.id, 0, '2027-01-11');
  assert.equal(s.tasks.length, 1);
  assert.equal(t.start, '2027-01-11');
  assert.deepEqual(s.occurrences, {});
});

test('deleteOne скрывает экземпляр; deleteSeries удаляет записи', () => {
  const [s, t] = mk({ start: '2027-01-04', repeat: 'weekly' });
  deleteOne(s, `${t.id}#1`);
  assert.equal(listOccurrences(s, '2027-01-11', '2027-01-17').length, 0);
  assert.equal(listOccurrences(s, '2027-01-18', '2027-01-24').length, 1);
  setDone(s, `${t.id}#0`, true);
  deleteSeries(s, t.id);
  assert.equal(s.tasks.length, 0);
  assert.deepEqual(s.occurrences, {});
});

test('deleteFuture ограничивает серию', () => {
  const [s, t] = mk({ start: '2027-01-04', repeat: 'weekly' });
  deleteFuture(s, t.id, 2);
  assert.equal(t.endIndex, 1);
  assert.equal(listOccurrences(s, '2027-01-01', '2027-12-31').length, 2);
});

test('endIndex ограничивает серию', () => {
  const [s] = mk({ start: '2027-01-04', repeat: 'weekly', endIndex: 2 });
  assert.equal(listOccurrences(s, '2027-01-01', '2027-12-31').length, 3);
});

test('listOverdue не включает выполненные и skipped', () => {
  const [s, t] = mk({ start: '2027-01-04', repeat: 'weekly' });
  setDone(s, `${t.id}#0`, true);
  deleteOne(s, `${t.id}#1`);
  assert.deepEqual(listOverdue(s, '2027-01-20').map((o) => o.due), ['2027-01-18']);
});

test('updateTaskFields применяется ко всей серии', () => {
  const [s, t] = mk({ start: '2027-01-04', repeat: 'weekly' });
  updateTaskFields(s, t.id, { title: 'Задача B', note: 'x', start: '2030-01-01' });
  assert.equal(t.title, 'Задача B');
  assert.equal(t.start, '2027-01-04');
  assert.equal(occurrence(s, t, 2).due, '2027-01-18');
});

test('repeatLabel', () => {
  assert.equal(repeatLabel({ repeat: 'none' }), '');
  assert.equal(repeatLabel({ repeat: 'weekly' }), 'каждую неделю');
  assert.equal(repeatLabel({ repeat: 'biweekly' }), 'раз в две недели');
  assert.equal(repeatLabel({ repeat: 'monthly', monthDay: 15 }), 'каждый месяц, 15-го');
  assert.equal(repeatLabel({ repeat: 'monthly', monthDay: 'last' }), 'каждый месяц, в последний день');
});

test('у соседних повторов независимые отметки подзадач', () => {
  const s = empty();
  const t = createTask(s, { title: 'Курсач', start: '2027-01-04', repeat: 'weekly', subtasks: [{ id: 'st_1', title: 'Глава 1' }] });
  const k0 = `${t.id}#0`;
  const k1 = `${t.id}#1`;
  setSubDone(s, k0, 'st_1', true);
  assert.deepEqual(occurrence(s, t, 0).subDone, ['st_1']);
  assert.deepEqual(occurrence(s, t, 1).subDone, []);
  setSubDone(s, k1, 'st_1', true);
  setSubDone(s, k0, 'st_1', false);
  assert.deepEqual(occurrence(s, t, 0).subDone, []);
  assert.deepEqual(occurrence(s, t, 1).subDone, ['st_1']);
  assert.equal(occurrence(s, t, 0).done, false, 'отметки подзадач не закрывают задачу');
});

test('удаление этапа убирает его отметки у экземпляров', () => {
  const s = empty();
  const t = createTask(s, { title: 'Курсач', start: '2027-01-04', repeat: 'weekly', subtasks: [{ id: 'st_1', title: 'A' }, { id: 'st_2', title: 'B' }] });
  setSubDone(s, `${t.id}#0`, 'st_1', true);
  setSubDone(s, `${t.id}#0`, 'st_2', true);
  updateTaskFields(s, t.id, { subtasks: [{ id: 'st_2', title: 'B' }] });
  assert.deepEqual(occurrence(s, t, 0).subDone, ['st_2']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  todayMSK, addDays, diffDays, addMonthsClamped, startOfWeek, monthGrid, relativeLabel, plural,
  formatShort, formatMonth, lastDayOfMonth,
} from '../js/dates.js';

test('todayMSK: формат и часовой пояс', () => {
  assert.match(todayMSK(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(todayMSK(new Date('2027-01-01T22:00:00Z')), '2027-01-02'); // 01:00 МСК
});

test('addDays через границы месяца и года', () => {
  assert.equal(addDays('2027-01-31', 1), '2027-02-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
});

test('diffDays = b − a', () => {
  assert.equal(diffDays('2027-01-01', '2027-01-31'), 30);
  assert.equal(diffDays('2027-01-31', '2027-01-01'), -30);
  assert.equal(diffDays('2026-12-31', '2027-01-01'), 1);
});

test('addMonthsClamped: 31 янв → 28 фев → 31 мар', () => {
  assert.equal(addMonthsClamped('2027-01-31', 1, 31), '2027-02-28');
  assert.equal(addMonthsClamped('2027-01-31', 2, 31), '2027-03-31');
  assert.equal(addMonthsClamped('2028-01-31', 1, 31), '2028-02-29');
  assert.equal(addMonthsClamped('2027-01-31', 1, 'last'), '2027-02-28');
  assert.equal(addMonthsClamped('2026-11-15', 3, 15), '2027-02-15');
  assert.equal(addMonthsClamped('2027-01-15', 12, null), '2028-01-15');
});

test('lastDayOfMonth', () => {
  assert.equal(lastDayOfMonth(2027, 2), 28);
  assert.equal(lastDayOfMonth(2028, 2), 29);
});

test('startOfWeek: воскресенье относится к неделе с понедельником', () => {
  assert.equal(startOfWeek('2027-01-10'), '2027-01-04'); // вс
  assert.equal(startOfWeek('2027-01-04'), '2027-01-04'); // пн
  assert.equal(startOfWeek('2027-01-06'), '2027-01-04');
});

test('monthGrid: февраль 2027', () => {
  const g = monthGrid(2027, 2);
  assert.equal(g.length, 4); // 1 фев — пн, 28 фев — вс
  assert.equal(g[0][0], '2027-02-01');
  assert.equal(g[3][6], '2027-02-28');
  const g2 = monthGrid(2027, 1); // 1 янв — пт
  assert.equal(g2[0][0], '2026-12-28');
  assert.equal(g2.at(-1)[6], '2027-01-31');
  assert.ok(g2.every((w) => w.length === 7));
});

test('форматирование', () => {
  assert.equal(formatShort('2027-01-12'), 'вт, 12 янв');
  assert.equal(formatMonth(2027, 1), 'Январь 2027');
});

test('plural: 1, 2, 5, 11, 21, 22', () => {
  const f = ['день', 'дня', 'дней'];
  assert.deepEqual([1, 2, 5, 11, 21, 22, 12, 111].map((n) => plural(n, f)),
    ['день', 'дня', 'дней', 'дней', 'день', 'дня', 'дней', 'дней']);
});

test('relativeLabel: все варианты', () => {
  const t = '2027-01-10';
  assert.equal(relativeLabel('2027-01-01', t, true), 'Выполнено');
  assert.equal(relativeLabel(t, t, false), 'Сегодня');
  assert.equal(relativeLabel('2027-01-11', t, false), 'Завтра');
  assert.equal(relativeLabel('2027-01-12', t, false), 'Осталось 2 дня');
  assert.equal(relativeLabel('2027-01-15', t, false), 'Осталось 5 дней');
  assert.equal(relativeLabel('2027-01-21', t, false), 'Осталось 11 дней');
  assert.equal(relativeLabel('2027-01-31', t, false), 'Осталось 21 день');
  assert.equal(relativeLabel('2027-02-01', t, false), 'Осталось 22 дня');
  assert.equal(relativeLabel('2027-01-09', t, false), 'Просрочено на 1 день');
  assert.equal(relativeLabel('2027-01-08', t, false), 'Просрочено на 2 дня');
  assert.equal(relativeLabel('2027-01-05', t, false), 'Просрочено на 5 дней');
  assert.equal(relativeLabel('2026-12-30', t, false), 'Просрочено на 11 дней');
});

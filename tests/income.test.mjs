import test from 'node:test';
import assert from 'node:assert/strict';
import { incomeSummary } from '../js/selectors.js';

const state = (incomes, targets, year = 2027) => ({
  goals: [{ id: 'g1', income: { year, targets } }],
  incomes: incomes.map((i, n) => ({ id: 'i' + n, goalId: 'g1', note: '', ...i })),
});
const ALL = ['salary', 'bonus', 'freelance', 'other'];

test('incomeSummary: пример из T03 — 90 000, январь–март 0, сегодня 1 апреля → 10 000 в месяц', () => {
  const s = state([], [{ id: 't1', label: 'Ориентир A', amount: 90000, sources: ALL }]);
  const [r] = incomeSummary(s, 'g1', '2027-04-01');
  assert.equal(r.fact, 0);
  assert.equal(r.left, 90000);
  assert.equal(r.perMonth, 10000);
  assert.equal(r.percent, 0);
});

test('incomeSummary: два ориентира с разными источниками дают разный факт', () => {
  const s = state(
    [
      { date: '2027-01-10', amount: 30000, source: 'salary' },
      { date: '2027-02-10', amount: 20000, source: 'freelance' },
    ],
    [
      { id: 't1', label: 'Ориентир A', amount: 100000, sources: ALL },
      { id: 't2', label: 'Ориентир B', amount: 50000, sources: ['freelance'] },
    ],
  );
  const [all, free] = incomeSummary(s, 'g1', '2027-03-01');
  assert.equal(all.fact, 50000);
  assert.equal(free.fact, 20000);
  assert.equal(free.percent, 40);
  assert.equal(free.left, 30000);
});

test('incomeSummary: поступления другого года не учитываются', () => {
  const s = state(
    [{ date: '2026-12-31', amount: 5000, source: 'salary' }],
    [{ id: 't1', label: 'Ориентир A', amount: 10000, sources: ALL }],
  );
  const [r] = incomeSummary(s, 'g1', '2027-01-15');
  assert.equal(r.fact, 0);
});

test('incomeSummary: год ещё не начался — остаток делится на 12 месяцев', () => {
  const s = state([], [{ id: 't1', label: 'Ориентир A', amount: 120000, sources: ALL }]);
  const [r] = incomeSummary(s, 'g1', '2026-06-01');
  assert.equal(r.perMonth, 10000);
});

test('incomeSummary: год уже прошёл — perMonth = null', () => {
  const s = state([], [{ id: 't1', label: 'Ориентир A', amount: 120000, sources: ALL }]);
  const [r] = incomeSummary(s, 'g1', '2028-01-05');
  assert.equal(r.perMonth, null);
  assert.equal(r.left, 120000);
});

test('incomeSummary: факт выше цели — остаток 0, процент больше 100, в месяц 0', () => {
  const s = state(
    [{ date: '2027-01-10', amount: 150000, source: 'bonus' }],
    [{ id: 't1', label: 'Ориентир A', amount: 100000, sources: ALL }],
  );
  const [r] = incomeSummary(s, 'g1', '2027-05-01');
  assert.equal(r.left, 0);
  assert.equal(r.percent, 150);
  assert.equal(r.perMonth, 0);
});

test('incomeSummary: у цели без учёта денег — пустой список', () => {
  const s = { goals: [{ id: 'g1', income: null }], incomes: [] };
  assert.deepEqual(incomeSummary(s, 'g1', '2027-01-01'), []);
});

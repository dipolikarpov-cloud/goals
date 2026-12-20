import test from 'node:test';
import assert from 'node:assert/strict';
import { goalProgress, goalsSorted, stagesOf, moveItem } from '../js/selectors.js';

const stage = (id, goalId, groupId, extra = {}) =>
  ({ id, goalId, groupId, order: 0, optional: false, done: false, ...extra });

test('goalProgress считает только обязательные этапы', () => {
  const state = {
    stages: [
      stage('s1', 'g1', null, { done: true }),
      stage('s2', 'g1', null, { done: true }),
      stage('s3', 'g1', null),
      stage('s4', 'g1', null, { optional: true, done: true }),
    ],
  };
  assert.deepEqual(goalProgress(state, 'g1'), { done: 2, total: 3, percent: 67 });
});

test('цель без этапов: 0 из 0, 0%', () => {
  assert.deepEqual(goalProgress({ stages: [] }, 'g1'), { done: 0, total: 0, percent: 0 });
});

test('цель только с опциональными этапами: 0 из 0, 0%', () => {
  const state = { stages: [stage('s1', 'g1', null, { optional: true, done: true })] };
  assert.deepEqual(goalProgress(state, 'g1'), { done: 0, total: 0, percent: 0 });
});

test('goalsSorted сортирует по order без мутации', () => {
  const state = { goals: [{ id: 'g2', order: 1 }, { id: 'g1', order: 0 }] };
  assert.deepEqual(goalsSorted(state).map((g) => g.id), ['g1', 'g2']);
  assert.deepEqual(state.goals.map((g) => g.id), ['g2', 'g1']);
});

test('stagesOf: без группы первыми, затем группы по order', () => {
  const state = {
    goals: [{ id: 'g1', groups: [{ id: 'sg2', order: 1 }, { id: 'sg1', order: 0 }] }],
    stages: [
      stage('a', 'g1', 'sg2', { order: 0 }),
      stage('b', 'g1', null, { order: 1 }),
      stage('c', 'g1', 'sg1', { order: 0 }),
      stage('d', 'g1', null, { order: 0 }),
    ],
  };
  assert.deepEqual(stagesOf(state, 'g1').map((s) => s.id), ['d', 'b', 'c', 'a']);
});

test('moveItem меняет порядок и не выходит за края', () => {
  const items = [{ id: 'x', order: 0 }, { id: 'y', order: 1 }, { id: 'z', order: 2 }];
  moveItem(items, 'z', -1);
  assert.deepEqual(items.map((i) => [i.id, i.order]), [['x', 0], ['y', 2], ['z', 1]]);
  moveItem(items, 'x', -1);
  assert.deepEqual(items.map((i) => i.order), [0, 2, 1]);
  moveItem(items, 'x', 1);
  assert.deepEqual(items.map((i) => [i.id, i.order]), [['x', 1], ['y', 2], ['z', 0]]);
});

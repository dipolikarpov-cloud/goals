// Производные данные. Чистые функции, без DOM.

/** Счётчик и процент цели: учитываются только этапы с optional: false. */
export function goalProgress(state, goalId) {
  const required = state.stages.filter((s) => s.goalId === goalId && !s.optional);
  const total = required.length;
  const done = required.filter((s) => s.done).length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

export function goalsSorted(state) {
  return [...state.goals].sort((a, b) => a.order - b.order);
}

/** Сначала этапы без группы, затем по группам в порядке group.order; внутри — по order. */
export function stagesOf(state, goalId) {
  const goal = state.goals.find((g) => g.id === goalId);
  const rank = new Map((goal?.groups ?? []).map((g) => [g.id, g.order + 1]));
  const groupRank = (s) => (s.groupId === null ? 0 : rank.get(s.groupId) ?? 1e9);
  return state.stages
    .filter((s) => s.goalId === goalId)
    .sort((a, b) => groupRank(a) - groupRank(b) || a.order - b.order);
}

/**
 * Сдвигает элемент на одну позицию (dir: -1 вверх, 1 вниз) среди соседей.
 * Переписывает поле order у переданных объектов (это объекты черновика store).
 */
export function moveItem(items, id, dir) {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const i = sorted.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sorted.length) return;
  [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
  sorted.forEach((x, k) => { x.order = k; });
}

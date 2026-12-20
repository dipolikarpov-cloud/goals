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

/**
 * Итоги учёта денег по ориентирам цели. today — 'YYYY-MM-DD' (по Москве).
 * Учитываются поступления цели за goal.income.year с источником из target.sources.
 * perMonth = остаток / оставшиеся месяцы года включая текущий; null, если год уже прошёл.
 */
export function incomeSummary(state, goalId, today) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal?.income) return [];
  const { year, targets } = goal.income;
  const incomes = state.incomes.filter((i) => i.goalId === goalId && i.date.startsWith(`${year}-`));
  const curYear = Number(today.slice(0, 4));
  const curMonth = Number(today.slice(5, 7));
  const monthsLeft = curYear > year ? 0 : curYear < year ? 12 : 12 - curMonth + 1;
  return targets.map((t) => {
    const fact = incomes
      .filter((i) => t.sources.includes(i.source))
      .reduce((sum, i) => sum + i.amount, 0);
    const left = Math.max(0, t.amount - fact);
    return {
      id: t.id,
      fact,
      amount: t.amount,
      left,
      percent: t.amount ? Math.round((fact / t.amount) * 100) : 0,
      perMonth: monthsLeft === 0 ? null : left / monthsLeft,
    };
  });
}

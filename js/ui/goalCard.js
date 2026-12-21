import { h, confirmDialog, keepFocus, menu, plural, ring } from './dom.js';
import { goalProgress, moveItem } from '../selectors.js';
import { openGoalForm, openStageForm } from './goalForm.js';

const change = (ui, fn) => keepFocus(() => ui.store.mutate(fn));
const byId = (list, id) => list.find((x) => x.id === id);

/** Пункты «Выше» / «Ниже» для элемента среди соседей, которых возвращает pick(draft). */
function arrows(ui, pick, id) {
  return [
    ['Выше', () => change(ui, (d) => moveItem(pick(d), id, -1))],
    ['Ниже', () => change(ui, (d) => moveItem(pick(d), id, 1))],
  ];
}

async function removeGoal(ui, goal, stageCount) {
  const text = `Удалить цель «${goal.title}» и ${stageCount} ${plural(stageCount, 'этап', 'этапа', 'этапов')}? Это нельзя отменить.`;
  if (!(await confirmDialog(text, { danger: true, okLabel: 'Удалить' }))) return;
  ui.expanded.delete(goal.id);
  change(ui, (d) => {
    const dead = new Set(d.stages.filter((s) => s.goalId === goal.id).map((s) => s.id));
    d.goals = d.goals.filter((g) => g.id !== goal.id);
    d.stages = d.stages.filter((s) => s.goalId !== goal.id);
    d.incomes = d.incomes.filter((i) => i.goalId !== goal.id);
    for (const t of d.tasks) {
      if (t.goalId === goal.id) t.goalId = null;
      if (dead.has(t.stageId)) t.stageId = null;
    }
  });
}

async function removeStage(ui, s) {
  if (!(await confirmDialog(`Удалить этап «${s.title}»?`, { danger: true, okLabel: 'Удалить' }))) return;
  change(ui, (d) => {
    d.stages = d.stages.filter((x) => x.id !== s.id);
    for (const t of d.tasks) if (t.stageId === s.id) t.stageId = null;
  });
}

function stageRow(s, goal, ui, siblings) {
  return h('div', { class: 'stage' },
    h('div', { class: 'stage-head' },
      h('label', { class: 'stage-main' + (s.done ? ' is-done' : '') },
        h('input', {
          type: 'checkbox', checked: s.done, 'data-fk': 'stage:' + s.id,
          onChange: (e) => change(ui, (d) => {
            const st = byId(d.stages, s.id);
            st.done = e.target.checked;
            st.doneAt = st.done ? new Date().toISOString() : null;
          }),
        }),
        h('span', { class: 'stage-title' }, s.title)),
      menu('stage:' + s.id, [
        ['Изменить', () => openStageForm(ui, goal.id, s.id)],
        ...arrows(ui, siblings, s.id),
        ['Удалить', () => removeStage(ui, s), true],
      ])),
    s.description ? h('p', { class: 'stage-desc' }, s.description) : null);
}

// Цель — это только название, описание и этапы (с описанием каждого).
function goalBody(state, goal, ui, pos) {
  const stages = state.stages.filter((s) => s.goalId === goal.id).sort((a, b) => a.order - b.order);
  const siblings = (d) => d.stages.filter((x) => x.goalId === goal.id);
  return h('div', { class: 'goal-body' },
    goal.outcome ? h('p', { class: 'goal-desc' }, goal.outcome) : null,
    stages.length ? h('div', { class: 'group' }, stages.map((s) => stageRow(s, goal, ui, siblings))) : null,
    h('div', { class: 'body-actions' },
      h('button', { class: 'add-stage', onClick: () => openStageForm(ui, goal.id, null) }, '＋ Этап'),
      (pos.first && pos.last) ? null : menu('goal:' + goal.id, [
        ...(pos.first ? [] : [['Цель выше', () => change(ui, (d) => moveItem(d.goals, goal.id, -1))]]),
        ...(pos.last ? [] : [['Цель ниже', () => change(ui, (d) => moveItem(d.goals, goal.id, 1))]]),
      ])),
    h('div', { class: 'goal-footer' },
      h('button', { onClick: () => openGoalForm(ui, goal.id) }, 'Изменить цель'),
      h('button', { class: 'danger', onClick: () => removeGoal(ui, goal, stages.length) }, 'Удалить цель')));
}

export function goalCard(state, goal, ui, pos = {}) {
  const open = ui.expanded.has(goal.id);
  const p = goalProgress(state, goal.id);
  const head = h('button', {
    class: 'goal-head', 'aria-expanded': String(open), 'data-fk': 'goal:' + goal.id,
    onClick: () => keepFocus(() => {
      if (open) ui.expanded.delete(goal.id);
      else ui.expanded.add(goal.id);
      ui.rerender();
    }),
  },
  h('span', { class: 'goal-num', 'aria-hidden': 'true' }, String(pos.index + 1)),
  h('span', { class: 'goal-text' },
    h('span', { class: 'goal-title' }, goal.title),
  ),
  p.total ? ring(p.done, p.total) : null);

  return h('section', { class: 'card goal' }, head, open ? goalBody(state, goal, ui, pos) : null);
}

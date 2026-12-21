import { h, confirmDialog, keepFocus, menu, plural, ring } from './dom.js';
import { goalProgress, stagesOf, moveItem } from '../selectors.js';
import { openGoalForm, openStageForm, openGroupForm } from './goalForm.js';
import { metricsBlock, addMetrics } from './metrics.js';
import { incomeBlock, addIncome } from './income.js';

export const STATUS_LABELS = {
  active: 'В работе', done: 'Выполнена', partial: 'Частично выполнена', postponed: 'Отложена',
};

const change = (ui, fn) => keepFocus(() => ui.store.mutate(fn));
const byId = (list, id) => list.find((x) => x.id === id);

const field = (label, value, pre = false) =>
  value ? h('p', { class: pre ? 'pre' : null }, h('span', { class: 'muted' }, label + ': '), value) : null;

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

async function removeGroup(ui, goal, g) {
  if (!(await confirmDialog(`Удалить группу «${g.title}»? Её этапы останутся без группы`, { danger: true, okLabel: 'Удалить' }))) return;
  change(ui, (d) => {
    const dg = byId(d.goals, goal.id);
    dg.groups = dg.groups.filter((x) => x.id !== g.id);
    for (const s of d.stages) if (s.groupId === g.id) s.groupId = null;
  });
}

async function removeStage(ui, s) {
  if (!(await confirmDialog(`Удалить этап «${s.title}»? Задачи останутся без привязки к этапу`, { danger: true, okLabel: 'Удалить' }))) return;
  change(ui, (d) => {
    d.stages = d.stages.filter((x) => x.id !== s.id);
    for (const t of d.tasks) if (t.stageId === s.id) t.stageId = null;
  });
}

function stageRow(s, goal, ui) {
  const siblings = (d) => d.stages.filter((x) => x.goalId === s.goalId && x.groupId === s.groupId);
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
        h('span', { class: 'stage-title' }, s.title),
        s.optional ? h('span', { class: 'chip' }, 'опциональный') : null),
      menu('stage:' + s.id, [
        ['Изменить', () => openStageForm(ui, goal.id, s.id)],
        ...arrows(ui, siblings, s.id),
        ['Удалить', () => removeStage(ui, s), true],
      ])),
    s.dueHint ? h('p', { class: 'stage-due' }, s.dueHint) : null,
    s.description ? h('p', { class: 'stage-desc' }, s.description) : null);
}

function goalBody(state, goal, ui, pos) {
  const groups = [...goal.groups].sort((a, b) => a.order - b.order);
  const stages = stagesOf(state, goal.id);
  const ungrouped = stages.filter((s) => s.groupId === null);

  const groupEls = groups.map((g) => h('div', { class: 'group' },
    h('div', { class: 'group-head' },
      h('h3', {}, g.title),
      menu('grp:' + g.id, [
        ['Переименовать', () => openGroupForm(ui, goal.id, g.id)],
        ...arrows(ui, (d) => byId(d.goals, goal.id).groups, g.id),
        ['Удалить', () => removeGroup(ui, goal, g), true],
      ])),
    stages.filter((s) => s.groupId === g.id).map((s) => stageRow(s, goal, ui))));

  const statusSelect = h('select', {
    'data-fk': 'status:' + goal.id,
    onChange: (e) => change(ui, (d) => { byId(d.goals, goal.id).status = e.target.value; }),
  }, Object.entries(STATUS_LABELS).map(([v, l]) => h('option', { value: v, selected: v === goal.status }, l)));

  const crit = (label, v) => (v ? h('div', {}, h('span', { class: 'caps' }, label), h('p', {}, v)) : null);
  const criteria = (goal.criterion || goal.min || goal.max)
    ? h('div', { class: 'criteria' }, crit('Критерий результата', goal.criterion), crit('Минимум', goal.min), crit('Максимум', goal.max))
    : null;

  return h('div', { class: 'goal-body' },
    ungrouped.length ? h('div', { class: 'group' }, ungrouped.map((s) => stageRow(s, goal, ui))) : null,
    groupEls,
    stages.length === 0 ? h('p', { class: 'empty' }, '📝 Этапов пока нет') : null,
    h('div', { class: 'body-actions' }, h('button', { class: 'add-stage', onClick: () => openStageForm(ui, goal.id, null) }, '＋ Этап'), menu('goal:' + goal.id, [
      ['Изменить цель', () => openGoalForm(ui, goal.id)],
      ['Добавить группу', () => openGroupForm(ui, goal.id, null)],
      ...(goal.metrics ? [] : [['Таблица показателей', () => addMetrics(ui, goal.id)]]),
      ...(goal.income ? [] : [['Учёт денег', () => addIncome(ui, goal.id)]]),
      ...(pos.first ? [] : [['Цель выше', () => change(ui, (d) => moveItem(d.goals, goal.id, -1))]]),
      ...(pos.last ? [] : [['Цель ниже', () => change(ui, (d) => moveItem(d.goals, goal.id, 1))]]),
      ['Удалить цель', () => removeGoal(ui, goal, stages.length), true],
    ])),
    criteria,
    goal.metrics ? metricsBlock(goal, ui) : null,
    goal.income ? incomeBlock(state, goal, ui) : null,
    field('Заметка', goal.note, true),
    field('Итог года', goal.resultNote, true),
    h('label', {}, 'Статус цели', statusSelect),
    h('div', { class: 'goal-footer' },
      h('button', { onClick: () => openGoalForm(ui, goal.id) }, 'Изменить цель'),
      h('button', { class: 'danger', onClick: () => removeGoal(ui, goal, stages.length) }, 'Удалить цель')));
}

/** Карточка цели: закрытая (заголовок с прогрессом) или раскрытая (с этапами). pos: { first, last } */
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
    goal.status !== 'active' ? h('span', { class: 'chip s-' + goal.status }, STATUS_LABELS[goal.status]) : null),
  ring(p.done, p.total));

  return h('section', { class: 'card goal' }, head, open ? goalBody(state, goal, ui, pos) : null);
}

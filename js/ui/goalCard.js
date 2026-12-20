import { h, confirmDialog, keepFocus, menu, plural, getToday } from './dom.js';
import { goalProgress, stagesOf, moveItem } from '../selectors.js';
import { openGoalForm, openStageForm, openGroupForm } from './goalForm.js';
import { metricsBlock, addMetrics } from './metrics.js';
import { incomeBlock, addIncome } from './income.js';
import { openTaskForm, openTaskCard } from './taskForm.js';
import { listOccurrences, listOverdue } from '../recurrence.js';
import { addDays, formatShort, relativeLabel } from '../dates.js';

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
  const text = `Удалить цель и ${stageCount} ${plural(stageCount, 'этап', 'этапа', 'этапов')}? Задачи останутся без привязки`;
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
      h('label', { class: 'stage-main' },
        h('input', {
          type: 'checkbox', checked: s.done, 'data-fk': 'stage:' + s.id,
          onChange: (e) => change(ui, (d) => {
            const st = byId(d.stages, s.id);
            st.done = e.target.checked;
            st.doneAt = st.done ? new Date().toISOString() : null;
          }),
        }),
        h('span', {}, s.title),
        s.optional ? h('span', { class: 'chip' }, 'опциональный') : null),
      menu('stage:' + s.id, [
        ['Изменить', () => openStageForm(ui, goal.id, s.id)],
        ...arrows(ui, siblings, s.id),
        ['Удалить', () => removeStage(ui, s), true],
      ])),
    s.dueHint ? h('p', { class: 'muted meta' }, s.dueHint) : null,
    s.description ? h('p', { class: 'muted meta' }, s.description) : null);
}

/** Ближайшие 5 открытых экземпляров задач с этой целью (только список, без отметок). */
function goalTasksBlock(state, goal, ui) {
  const today = getToday();
  const tasks = new Map(state.tasks.filter((t) => t.goalId === goal.id).map((t) => [t.id, t]));
  // просроченные (по дате) идут раньше: listOverdue и listOccurrences не пересекаются по датам
  const open = [...listOverdue(state, today), ...listOccurrences(state, today, addDays(today, 365))]
    .filter((o) => !o.done && tasks.has(o.taskId))
    .slice(0, 5);
  return h('div', { class: 'module' },
    h('div', { class: 'group-head' },
      h('h3', {}, 'Задачи по цели'),
      h('button', { onClick: () => ui.goToTactics() }, 'Все')),
    open.length
      ? open.map((o) => h('div', { class: 'row-mini' },
        h('span', { class: 'muted' }, `${formatShort(o.due)} · ${relativeLabel(o.due, today, false)}`),
        h('button', { class: 'linkish', onClick: () => openTaskCard(ui, o.key) }, tasks.get(o.taskId).title)))
      : h('p', { class: 'muted' }, tasks.size ? 'Открытых задач нет' : 'Задач по цели пока нет'));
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

  return h('div', { class: 'goal-body' },
    field('Критерий результата', goal.criterion),
    field('Минимум', goal.min),
    field('Максимум', goal.max),
    ungrouped.length ? h('div', { class: 'group' }, ungrouped.map((s) => stageRow(s, goal, ui))) : null,
    groupEls,
    stages.length === 0 ? h('p', { class: 'muted' }, 'Этапов пока нет') : null,
    goalTasksBlock(state, goal, ui),
    goal.metrics ? metricsBlock(goal, ui) : null,
    goal.income ? incomeBlock(state, goal, ui) : null,
    field('Заметка', goal.note, true),
    field('Итог года', goal.resultNote, true),
    h('label', {}, 'Статус цели', statusSelect),
    h('div', { class: 'actions-row' },
      goal.metrics ? null : h('button', { onClick: () => addMetrics(ui, goal.id) }, '+ Таблица показателей'),
      goal.income ? null : h('button', { onClick: () => addIncome(ui, goal.id) }, '+ Учёт денег'),
      h('button', { onClick: () => openStageForm(ui, goal.id, null) }, 'Добавить этап'),
      h('button', { onClick: () => openGroupForm(ui, goal.id, null) }, 'Добавить группу'),
      h('button', { onClick: () => openTaskForm(ui, { goalId: goal.id }) }, 'Добавить задачу'),
      h('button', { onClick: () => openGoalForm(ui, goal.id) }, 'Изменить цель'),
      h('button', {
        'aria-label': 'Переместить цель выше', disabled: !!pos.first,
        onClick: () => change(ui, (d) => moveItem(d.goals, goal.id, -1)),
      }, '↑'),
      h('button', {
        'aria-label': 'Переместить цель ниже', disabled: !!pos.last,
        onClick: () => change(ui, (d) => moveItem(d.goals, goal.id, 1)),
      }, '↓'),
      h('button', { class: 'danger', onClick: () => removeGoal(ui, goal, stages.length) }, 'Удалить цель')));
}

/** Карточка цели: закрытая (заголовок с прогрессом) или раскрытая (с этапами). pos: { first, last } */
export function goalCard(state, goal, ui, pos = {}) {
  const open = ui.expanded.has(goal.id);
  const p = goalProgress(state, goal.id);
  const fill = h('span', { class: 'fill' });
  fill.style.setProperty('width', p.percent + '%');

  const head = h('button', {
    class: 'goal-head', 'aria-expanded': String(open), 'data-fk': 'goal:' + goal.id,
    onClick: () => keepFocus(() => {
      if (open) ui.expanded.delete(goal.id);
      else ui.expanded.add(goal.id);
      ui.rerender();
    }),
  },
  h('span', { class: 'goal-title' }, goal.title),
  goal.outcome ? h('span', { class: 'goal-outcome muted' }, goal.outcome) : null,
  h('span', { class: 'muted' }, `${p.done} из ${p.total} ${plural(p.total, 'этап', 'этапа', 'этапов')}`),
  h('span', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(p.percent) }, fill),
  h('span', { class: 'chip s-' + goal.status }, STATUS_LABELS[goal.status]));

  return h('section', { class: 'card goal' }, head, open ? goalBody(state, goal, ui, pos) : null);
}

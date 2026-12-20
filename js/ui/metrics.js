import { h, menu, confirmDialog, keepFocus } from './dom.js';
import { openForm } from './goalForm.js';
import { uid } from '../ids.js';

const change = (ui, fn) => keepFocus(() => ui.store.mutate(fn));
const byId = (list, id) => list.find((x) => x.id === id);
const metricsOf = (d, goalId) => byId(d.goals, goalId).metrics;

/** Сдвиг элемента массива на одну позицию (порядок массива = порядок на экране). */
function shift(list, id, dir) {
  const i = list.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
}

export function addMetrics(ui, goalId) {
  ui.store.mutate((d) => {
    byId(d.goals, goalId).metrics = {
      columns: [{ id: uid('mc'), label: 'Старт' }],
      rows: [],
    };
  });
}

async function removeMetrics(ui, goalId) {
  if (!(await confirmDialog('Удалить таблицу показателей? Все строки и значения будут удалены', { danger: true, okLabel: 'Удалить' }))) return;
  ui.store.mutate((d) => { byId(d.goals, goalId).metrics = null; });
}

function openRow(ui, goalId, row = null) {
  openForm({
    title: row ? 'Показатель' : 'Новый показатель',
    values: row ?? {},
    fields: [
      { name: 'name', label: 'Название', required: true },
      { name: 'method', label: 'Метод или условия замера', type: 'textarea' },
    ],
    onSave: (data) => ui.store.mutate((d) => {
      const m = metricsOf(d, goalId);
      if (row) Object.assign(byId(m.rows, row.id), data);
      else m.rows.push({ id: uid('mr'), ...data, cells: {} });
    }),
    actions: row ? [
      { label: 'Выше', onClick: () => change(ui, (d) => shift(metricsOf(d, goalId).rows, row.id, -1)) },
      { label: 'Ниже', onClick: () => change(ui, (d) => shift(metricsOf(d, goalId).rows, row.id, 1)) },
      {
        label: 'Удалить', danger: true, onClick: async () => {
          if (!(await confirmDialog(`Удалить показатель «${row.name}»?`, { danger: true, okLabel: 'Удалить' }))) return;
          change(ui, (d) => { metricsOf(d, goalId).rows = metricsOf(d, goalId).rows.filter((r) => r.id !== row.id); });
        },
      },
    ] : [],
  });
}

function openColumn(ui, goalId, col = null) {
  openForm({
    title: col ? 'Столбец' : 'Новый столбец',
    values: col ?? {},
    fields: [{ name: 'label', label: 'Название столбца', required: true }],
    onSave: (data) => ui.store.mutate((d) => {
      const m = metricsOf(d, goalId);
      if (col) Object.assign(byId(m.columns, col.id), data);
      else m.columns.push({ id: uid('mc'), ...data });
    }),
    actions: col ? [
      { label: 'Левее', onClick: () => change(ui, (d) => shift(metricsOf(d, goalId).columns, col.id, -1)) },
      { label: 'Правее', onClick: () => change(ui, (d) => shift(metricsOf(d, goalId).columns, col.id, 1)) },
      {
        label: 'Удалить', danger: true, onClick: async () => {
          if (!(await confirmDialog(`Удалить столбец «${col.label}» и его значения?`, { danger: true, okLabel: 'Удалить' }))) return;
          change(ui, (d) => {
            const m = metricsOf(d, goalId);
            m.columns = m.columns.filter((c) => c.id !== col.id);
            for (const r of m.rows) delete r.cells[col.id];
          });
        },
      },
    ] : [],
  });
}

function openCell(ui, goalId, rowId, colId, cell) {
  openForm({
    title: 'Значения',
    values: cell,
    fields: [
      { name: 'plan', label: 'План' },
      { name: 'fact', label: 'Факт' },
    ],
    onSave: (data) => ui.store.mutate((d) => {
      const row = byId(metricsOf(d, goalId).rows, rowId);
      row.cells ??= {};
      row.cells[colId] = { plan: data.plan, fact: data.fact };
    }),
  });
}

/** Блок таблицы показателей внутри раскрытой карточки цели. goal — объект из state. */
export function metricsBlock(goal, ui) {
  const m = goal.metrics;
  const gid = goal.id;
  const head = h('tr', {},
    h('th', { class: 'sticky' }, h('span', { class: 'muted' }, 'Показатель')),
    m.columns.map((c) => h('th', {},
      h('button', { class: 'cell-btn', 'data-fk': 'mcol:' + c.id, onClick: () => openColumn(ui, gid, c) }, c.label))));

  const body = m.rows.map((r) => h('tr', {},
    h('th', { class: 'sticky', scope: 'row' },
      h('button', { class: 'cell-btn', 'data-fk': 'mrow:' + r.id, onClick: () => openRow(ui, gid, r) }, r.name)),
    m.columns.map((c) => {
      const cell = r.cells?.[c.id] ?? { plan: '', fact: '' };
      return h('td', {},
        h('button', { class: 'cell-btn cell', 'data-fk': `mcell:${r.id}:${c.id}`, onClick: () => openCell(ui, gid, r.id, c.id, cell) },
          h('span', {}, h('span', { class: 'muted' }, 'план: '), cell.plan || '—'),
          h('span', {}, h('span', { class: 'muted' }, 'факт: '), cell.fact || '—')));
    })));

  return h('div', { class: 'module' },
    h('div', { class: 'group-head' },
      h('h3', {}, 'Таблица показателей'),
      menu('mod:metrics:' + gid, [['Удалить модуль', () => removeMetrics(ui, gid), true]])),
    h('div', { class: 'table-wrap' },
      h('table', { class: 'metrics' }, h('thead', {}, head), h('tbody', {}, body))),
    h('div', { class: 'actions-row' },
      h('button', { onClick: () => openRow(ui, gid) }, '+ Строка'),
      h('button', { onClick: () => openColumn(ui, gid) }, '+ Столбец')));
}

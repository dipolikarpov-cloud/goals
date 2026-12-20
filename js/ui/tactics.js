import { h, getToday } from './dom.js';
import { addDays, addMonthsClamped, startOfWeek, lastDayOfMonth, formatShort, formatMonth, relativeLabel } from '../dates.js';
import { listOccurrences, listOverdue, occurrence, repeatLabel } from '../recurrence.js';
import { openTaskForm, openTaskCard, toggleDone, setCount, askNumber } from './taskForm.js';
import { calendarGrid, dayLabel } from './calendar.js';

const MON_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const pad = (n) => String(n).padStart(2, '0');
const parts = (d) => d.split('-').map(Number);

/** «12–18 января», «28 января – 3 февраля» (с годом, если не текущий). */
function rangeLabel(from, to, today) {
  const [y1, m1, d1] = parts(from);
  const [y2, m2, d2] = parts(to);
  const yr = (y) => (String(y) === today.slice(0, 4) ? '' : ` ${y}`);
  if (y1 !== y2) return `${d1} ${MON_GEN[m1 - 1]} ${y1} – ${d2} ${MON_GEN[m2 - 1]} ${y2}`;
  if (m1 === m2) return `${d1}–${d2} ${MON_GEN[m1 - 1]}${yr(y1)}`;
  return `${d1} ${MON_GEN[m1 - 1]} – ${d2} ${MON_GEN[m2 - 1]}${yr(y1)}`;
}

function period(t) {
  if (t.mode === 'month') {
    const [y, m] = parts(t.anchor);
    return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDayOfMonth(y, m))}` };
  }
  const from = startOfWeek(t.anchor);
  return { from, to: addDays(from, 6) };
}

function taskRow(ui, state, o, today) {
  const task = state.tasks.find((t) => t.id === o.taskId);
  const area = state.areas.find((a) => a.id === task.areaId);
  const overdue = !o.done && o.due < today;
  const cb = h('input', {
    type: 'checkbox', checked: o.done, 'data-fk': 'cb:' + o.key,
    'aria-label': (o.done ? 'Вернуть в работу: ' : 'Выполнить: ') + task.title,
    onChange: (e) => toggleDone(ui, o.key, e.target.checked),
  });
  const counter = task.target != null ? h('div', { class: 'counter' },
    h('button', { 'aria-label': 'Уменьшить', disabled: o.progress <= 0, onClick: () => setCount(ui, o.key, o.progress - 1) }, '−'),
    h('button', {
      class: 'count', 'aria-label': 'Ввести число',
      onClick: async () => { const v = await askNumber('Сколько сделано?', o.progress); if (v !== null) setCount(ui, o.key, v); },
    }, `${o.progress} из ${task.target} ${task.unit}`.trim()),
    h('button', { 'aria-label': 'Увеличить', onClick: () => setCount(ui, o.key, o.progress + 1) }, '+')) : null;
  return h('div', { class: 'task' + (o.done ? ' is-done' : ''), onClick: (e) => { if (!e.target.closest('input,button')) openTaskCard(ui, o.key); } },
    h('div', { class: 'task-top' },
      h('span', { class: 'cbwrap' }, cb),
      h('div', { class: 'task-main' },
        h('button', { class: 'task-title', onClick: () => openTaskCard(ui, o.key) }, task.title),
        h('div', { class: 'task-meta' },
          area ? h('span', { class: 'muted' }, area.name) : null,
          h('span', {}, formatShort(o.due)),
          h('span', { class: overdue ? 'danger' : o.done ? 'ok' : 'muted' }, relativeLabel(o.due, today, o.done)),
          task.repeat !== 'none' ? h('span', { class: 'muted' }, '🔁 ' + repeatLabel(task)) : null))),
    counter);
}

export function render(container, state, ui) {
  const today = getToday();
  const t = ui.tactics || (ui.tactics = { mode: 'week', anchor: today, doneOpen: false });
  const { from, to } = period(t);

  const step = (dir) => {
    t.anchor = t.mode === 'month' ? addMonthsClamped(t.anchor, dir) : addDays(t.anchor, 7 * dir);
    t.day = null;
    ui.rerender();
  };
  const label = t.mode === 'month' ? formatMonth(...parts(t.anchor).slice(0, 2)) : rangeLabel(from, to, today);
  const seg = (mode, text) => h('button', {
    class: 'seg' + (t.mode === mode ? ' active' : ''), 'aria-pressed': t.mode === mode,
    onClick: () => { t.mode = mode; t.day = null; ui.rerender(); },
  }, text);
  const panel = h('div', { class: 'tpanel' },
    h('div', { class: 'segs' }, seg('week', 'Неделя'), seg('month', 'Месяц')),
    h('div', { class: 'nav' },
      h('button', { class: 'icon', 'aria-label': 'Назад', onClick: () => step(-1) }, '‹'),
      h('strong', { class: 'plabel', 'aria-live': 'polite' }, label),
      h('button', { class: 'icon', 'aria-label': 'Вперёд', onClick: () => step(1) }, '›'),
      h('button', { onClick: () => { t.anchor = today; t.day = null; ui.rerender(); } }, 'Сегодня')));

  const overdue = listOverdue(state, today).map((o) => occurrence(state, state.tasks.find((x) => x.id === o.taskId), o.n));
  const dayFilter = t.mode === 'month' && t.day ? t.day : null;
  const inPeriod = listOccurrences(state, from, to).filter((o) => !dayFilter || o.due === dayFilter);
  const open = inPeriod.filter((o) => !o.done && o.due >= today);
  const done = inPeriod.filter((o) => o.done);
  const row = (o) => taskRow(ui, state, o, today);

  const blocks = [];
  if (overdue.length) blocks.push(h('section', {}, h('h2', { class: 'danger' }, `Просрочено (${overdue.length})`), overdue.map(row)));
  if (dayFilter) {
    blocks.push(h('div', { class: 'dayfilter' },
      h('span', {}, `Показан ${dayLabel(dayFilter)}`),
      h('button', { class: 'linkish', onClick: () => { t.day = null; ui.rerender(); } }, 'Весь месяц ✕')));
  }
  if (t.mode === 'month') {
    const weeks = new Map();
    for (const o of open) {
      const ws = startOfWeek(o.due);
      if (!weeks.has(ws)) weeks.set(ws, []);
      weeks.get(ws).push(o);
    }
    for (const [ws, list] of weeks) blocks.push(h('section', {}, h('h3', { class: 'weekhead' }, rangeLabel(ws, addDays(ws, 6), today)), list.map(row)));
  } else if (open.length) blocks.push(h('section', {}, open.map(row)));
  if (done.length) {
    blocks.push(h('details', { class: 'donebox', open: t.doneOpen, onToggle: (e) => { t.doneOpen = e.target.open; } },
      h('summary', {}, `Выполнено (${done.length})`), done.map(row)));
  }
  if (!open.length && !done.length) {
    blocks.push(h('div', { class: 'empty' },
      h('p', { class: 'muted' }, 'На этот период задач нет'),
      h('button', { class: 'primary', onClick: () => openTaskForm(ui) }, 'Добавить задачу')));
  }

  container.replaceChildren(h('div', { class: 'tactics' },
    panel,
    t.mode === 'month' ? calendarGrid(state, ui, t, today) : null,
    blocks),
  h('button', { class: 'fab primary', 'aria-label': 'Добавить задачу', onClick: () => openTaskForm(ui) }, '+'));
}

// Вкладка «Тактика» (T11, SPEC §6): один экран — просрочка, неделя, календарь месяца, день.
import { h, getToday } from './dom.js';
import { addDays, addMonthsClamped, startOfWeek, formatMonth, formatShort, relativeLabel } from '../dates.js';
import { listOccurrences, listOverdue, repeatLabel } from '../recurrence.js';
import { openTaskForm, openTaskCard, toggleDone } from './taskForm.js';
import { calendarGrid, dayLabel, dayTitle } from './calendar.js';
import { areaColor } from '../schema.js';

// Тап в любое место, кроме календаря, списка выбранного дня, «+» и окон, снимает выбор дня.
let outsideBound = false;
function bindOutsideDeselect(ui) {
  if (outsideBound) return;
  outsideBound = true;
  document.addEventListener('click', (e) => {
    const t = ui.tactics;
    if (!t?.day || !document.querySelector('.tactics')) return;
    if (e.target.closest?.('.cal-grid, .day-panel, dialog, .fab')) return;
    t.day = null;
    ui.rerender();
  });
}

const MON_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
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

/** Строка задачи: чекбокс, название, область, дата, подпись, повтор, «2/5» по этапам. */
function taskRow(ui, state, o, today) {
  const task = state.tasks.find((t) => t.id === o.taskId);
  const area = state.areas.find((a) => a.id === task.areaId);
  const overdue = !o.done && o.due < today;
  const subDone = task.subtasks.filter((s) => o.subDone.includes(s.id)).length;
  const cb = h('input', {
    type: 'checkbox', checked: o.done, 'data-fk': 'cb:' + o.key,
    'aria-label': (o.done ? 'Вернуть в работу: ' : 'Выполнить: ') + task.title,
    onChange: (e) => toggleDone(ui, o.key, e.target.checked),
  });
  const rel = relativeLabel(o.due, today, o.done);
  const pillCls = o.done ? 'pill ok' : overdue ? 'pill bad' : o.due === today ? 'pill hot' : 'pill';
  const meta = [area?.name, formatShort(o.due), task.repeat !== 'none' ? '🔁 ' + repeatLabel(task) : null].filter(Boolean).join(' · ');
  const areaDot = area ? h('i', { class: 'adot', 'aria-hidden': 'true' }) : null;
  if (areaDot) areaDot.style.setProperty('--c', areaColor(area));
  return h('div', { class: 'task' + (o.done ? ' is-done' : ''), onClick: (e) => { if (!e.target.closest('input,button')) openTaskCard(ui, o.key); } },
    h('span', { class: 'cbwrap' }, cb),
    h('div', { class: 'task-main' },
      h('button', { class: 'task-title', onClick: () => openTaskCard(ui, o.key) }, task.title),
      h('div', { class: 'task-meta' }, areaDot, meta)),
    h('div', { class: 'task-side' },
      h('span', { class: pillCls }, rel),
      task.subtasks.length ? h('span', { class: 'subcount' }, `${subDone}/${task.subtasks.length}`) : null));
}

export function render(container, state, ui) {
  const today = getToday();
  const t = ui.tactics || (ui.tactics = { mode: 'week', week: startOfWeek(today), anchor: today, day: null, doneOpen: false });
  bindOutsideDeselect(ui);
  const row = (o) => taskRow(ui, state, o, today);
  const go = (patch) => { Object.assign(t, patch); ui.rerender(); };

  // Переключатель «Неделя / Месяц»: на неделе смотрим дедлайны, в месяце их расставляем.
  const seg = h('div', { class: 'seg', role: 'tablist' },
    [['week', 'Неделя'], ['month', 'Месяц']].map(([mode, label]) => h('button', {
      role: 'tab', 'aria-selected': String(t.mode === mode), class: t.mode === mode ? 'on' : null,
      onClick: () => go({ mode, day: null }),
    }, label)));

  const blocks = [seg];
  let fabDate = today;

  if (t.mode === 'week') {
    // Просрочка — всегда сверху, на любой неделе. В списке недели — только открытые с сегодняшнего дня.
    const overdue = listOverdue(state, today);
    if (overdue.length) {
      blocks.push(h('section', { class: 'tpanel' }, h('h2', { class: 'danger' }, `Просрочено (${overdue.length})`), overdue.map(row)));
    }
    const from = t.week;
    const to = addDays(from, 6);
    const isCurrent = from === startOfWeek(today);
    const items = listOccurrences(state, from, to);
    const open = items.filter((o) => !o.done && o.due >= today);
    const done = items.filter((o) => o.done);
    const weekNav = h('div', { class: 'nav' },
      h('button', { class: 'icon', 'aria-label': 'Предыдущая неделя', onClick: () => go({ week: addDays(t.week, -7) }) }, '‹'),
      h('strong', { class: 'plabel wk', 'aria-live': 'polite' }, rangeLabel(from, to, today)),
      h('button', { class: 'icon', 'aria-label': 'Следующая неделя', onClick: () => go({ week: addDays(t.week, 7) }) }, '›'),
      h('button', { disabled: isCurrent, onClick: () => go({ week: startOfWeek(today) }) }, 'Сегодня'));
    blocks.push(h('section', { class: 'tpanel' },
      h('h2', {}, isCurrent ? 'На этой неделе' : 'Неделя'),
      weekNav,
      open.length ? open.map(row) : h('p', { class: 'empty' }, isCurrent ? '☀️ На этой неделе дедлайнов нет' : '☀️ На эту неделю дедлайнов нет'),
      done.length ? h('details', {
        class: 'donebox', open: t.doneOpen, onToggle: (e) => { t.doneOpen = e.target.open; },
      }, h('summary', {}, `Выполнено (${done.length})`), done.map(row)) : null));
    if (!isCurrent && from > today) fabDate = from;
  } else {
    const [y, m] = parts(t.anchor);
    const monthNav = h('div', { class: 'nav' },
      h('button', { class: 'icon', 'aria-label': 'Предыдущий месяц', onClick: () => go({ anchor: addMonthsClamped(t.anchor, -1), day: null }) }, '‹'),
      h('strong', { class: 'plabel', 'aria-live': 'polite' }, formatMonth(y, m)),
      h('button', { class: 'icon', 'aria-label': 'Следующий месяц', onClick: () => go({ anchor: addMonthsClamped(t.anchor, 1), day: null }) }, '›'),
      h('button', { onClick: () => go({ anchor: today, day: null }) }, 'Сегодня'));
    blocks.push(h('section', { class: 'tpanel cardlike' }, monthNav, calendarGrid(state, ui, t, today)));
    if (t.day) {
      const dayList = listOccurrences(state, t.day, t.day);
      blocks.push(h('section', { class: 'tpanel day-panel' },
        h('h2', {}, dayTitle(t.day)),
        dayList.length ? dayList.map(row) : h('p', { class: 'empty' }, '🍃 На этот день задач нет'),
        h('button', { class: 'primary', onClick: () => openTaskForm(ui, { date: t.day }) }, `＋ Дедлайн на ${dayLabel(t.day)}`)));
      fabDate = t.day;
    } else {
      blocks.push(h('p', { class: 'muted hint-tap' }, 'Нажмите на день, чтобы поставить дедлайн'));
    }
  }

  container.replaceChildren(h('div', { class: 'tactics' }, blocks),
    h('button', { class: 'fab primary', 'aria-label': 'Добавить задачу', onClick: () => openTaskForm(ui, { date: fabDate }) }, '+'));
}

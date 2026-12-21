// Вкладка «Тактика»: «День» (дедлайны дня + свои дела), «Неделя» (дедлайны недели), «Месяц» (календарь, расстановка дедлайнов).
import { h, getToday, keepFocus, menu, confirmDialog } from './dom.js';
import { uid } from '../ids.js';
import { openForm } from './goalForm.js';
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
  const t = ui.tactics || (ui.tactics = { mode: 'day', date: today, week: startOfWeek(today), anchor: today, day: null, doneOpen: false });
  bindOutsideDeselect(ui);
  const row = (o) => taskRow(ui, state, o, today);
  const go = (patch) => { Object.assign(t, patch); ui.rerender(); };

  // Переключатель «Неделя / Месяц»: на неделе смотрим дедлайны, в месяце их расставляем.
  const seg = h('div', { class: 'seg', role: 'tablist' },
    [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц']].map(([mode, label]) => h('button', {
      role: 'tab', 'aria-selected': String(t.mode === mode), class: t.mode === mode ? 'on' : null,
      onClick: () => go({ mode, day: null }),
    }, label)));

  const blocks = [seg];
  let fabDate = today;

  if (t.mode === 'day') {
    blocks.push(...dayView(ui, state, t, today, row, go));
    fabDate = null; // «+» на дне — фокус в поле нового дела
  } else if (t.mode === 'week') {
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
    h('button', {
      class: 'fab primary', 'aria-label': fabDate ? 'Добавить задачу' : 'Добавить дело',
      onClick: () => (fabDate ? openTaskForm(ui, { date: fabDate }) : document.querySelector('.add-item input')?.focus()),
    }, '+'));
}

const dayCaption = (d, today) => (d === today ? 'Сегодня' : d === addDays(today, 1) ? 'Завтра' : d === addDays(today, -1) ? 'Вчера' : '');

/** «День»: дедлайны с недели/месяца на эту дату (с той же галочкой) и свои дела дня. */
function dayView(ui, state, t, today, row, go) {
  const d = t.date;
  const out = [];
  const cap = dayCaption(d, today);
  out.push(h('div', { class: 'nav' },
    h('button', { class: 'icon', 'aria-label': 'Предыдущий день', onClick: () => go({ date: addDays(d, -1) }) }, '‹'),
    h('strong', { class: 'plabel wk', 'aria-live': 'polite' }, cap ? `${cap}, ${formatShort(d)}` : dayTitle(d)),
    h('button', { class: 'icon', 'aria-label': 'Следующий день', onClick: () => go({ date: addDays(d, 1) }) }, '›'),
    h('button', { disabled: d === today, onClick: () => go({ date: today }) }, 'Сегодня')));

  // Просроченные дедлайны — только на сегодняшнем дне.
  if (d === today) {
    const overdue = listOverdue(state, today);
    if (overdue.length) out.push(h('section', { class: 'tpanel' }, h('h2', { class: 'danger' }, `Просрочено (${overdue.length})`), overdue.map(deadlineRow(state, row))));
  }
  const deadlines = listOccurrences(state, d, d);
  if (deadlines.length) {
    out.push(h('section', { class: 'tpanel' }, h('h2', {}, 'Дедлайны'), deadlines.map(deadlineRow(state, row))));
  }

  const items = state.dayItems.filter((x) => x.date === d)
    .sort((a, b) => (a.done - b.done) || (a.order - b.order));
  const input = h('input', {
    type: 'text', placeholder: 'Новое дело…', enterkeyhint: 'done', 'data-fk': 'dayitem-new', 'aria-label': 'Новое дело',
    onKeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } },
  });
  const add = () => {
    const title = input.value.trim();
    if (!title) return;
    keepFocus(() => ui.store.mutate((s) => {
      const order = s.dayItems.filter((x) => x.date === d).reduce((m, x) => Math.max(m, x.order + 1), 0);
      s.dayItems.push({ id: uid('d'), date: d, title, done: false, doneAt: null, order });
    }));
  };
  out.push(h('section', { class: 'tpanel' },
    h('h2', {}, 'Дела на день'),
    items.length ? items.map((x) => dayItemRow(ui, x, today)) : null,
    h('div', { class: 'add-item' }, input, h('button', { class: 'primary', 'aria-label': 'Добавить дело', onClick: add }, '＋'))));
  return out;
}

/** Строка дедлайна на «Дне»: та же строка задачи (та же галочка), с цветной меткой области и плашкой «Дедлайн». */
function deadlineRow(state, row) {
  return (o) => {
    const el = row(o);
    const task = state.tasks.find((x) => x.id === o.taskId);
    el.classList.add('is-deadline');
    el.style.setProperty('--c', areaColor(state.areas.find((a) => a.id === task?.areaId)));
    el.querySelector('.task-main')?.prepend(h('span', { class: 'dl-tag' }, 'Дедлайн'));
    return el;
  };
}

function dayItemRow(ui, x, today) {
  const set = (fn) => keepFocus(() => ui.store.mutate((s) => fn(s.dayItems.find((i) => i.id === x.id), s)));
  const rename = () => openForm({
    title: 'Изменить дело', values: { title: x.title },
    fields: [{ name: 'title', label: 'Дело', required: true }],
    onSave: ({ title }) => set((i) => { i.title = title; }),
  });
  const next = addDays(x.date, 1);
  return h('div', { class: 'task dayitem' + (x.done ? ' is-done' : '') },
    h('span', { class: 'cbwrap' }, h('input', {
      type: 'checkbox', checked: x.done, 'data-fk': 'di:' + x.id,
      'aria-label': (x.done ? 'Вернуть: ' : 'Сделано: ') + x.title,
      onChange: (e) => set((i) => { i.done = e.target.checked; i.doneAt = i.done ? new Date().toISOString() : null; }),
    })),
    h('div', { class: 'task-main' }, h('button', { class: 'task-title', onClick: rename }, x.title)),
    menu('di:' + x.id, [
      ['Изменить', rename],
      [next === addDays(today, 1) ? 'Перенести на завтра' : 'Перенести на следующий день', () => set((i, s) => {
        i.date = next; i.done = false; i.doneAt = null;
        i.order = s.dayItems.filter((y) => y.date === next).reduce((m, y) => Math.max(m, y.order + 1), 0);
      })],
      ['Удалить', async () => {
        if (await confirmDialog(`Удалить «${x.title}»?`, { danger: true, okLabel: 'Удалить' })) {
          ui.store.mutate((s) => { s.dayItems = s.dayItems.filter((i) => i.id !== x.id); });
        }
      }, true],
    ]));
}

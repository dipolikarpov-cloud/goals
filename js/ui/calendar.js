// Календарная сетка месяца на вкладке «Тактика» (SPEC §6): день можно выбрать и снять выбор.
import { h, plural } from './dom.js';
import { monthGrid } from '../dates.js';
import { areaColor } from '../schema.js';
import { listOccurrences, listOverdue } from '../recurrence.js';

const MON_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WD_HEAD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const WD_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const parts = (d) => d.split('-').map(Number);

/** «12 января» */
export function dayLabel(d) {
  const [, m, day] = parts(d);
  return `${day} ${MON_GEN[m - 1]}`;
}

/** «Пн, 12 января» */
export function dayTitle(d) {
  const [y, m, day] = parts(d);
  return `${WD_SHORT[new Date(Date.UTC(y, m - 1, day)).getUTCDay()]}, ${dayLabel(d)}`;
}

/** Равные секторы по часовой стрелке от 12 часов. */
function sectors(colors) {
  const step = 360 / colors.length;
  return `conic-gradient(${colors.map((c, i) => `${c} ${i * step}deg ${(i + 1) * step}deg`).join(', ')})`;
}

/**
 * Сетка месяца. t — ui.tactics: { anchor, day|null }. Тап по дню выбирает его, повторный — снимает выбор.
 * Тап по дню соседнего месяца переходит к его месяцу и выбирает его.
 */
export function calendarGrid(state, ui, t, today) {
  const [y, m] = parts(t.anchor);
  const weeks = monthGrid(y, m);
  const from = weeks[0][0];
  const to = weeks[weeks.length - 1][6];
  const occs = listOccurrences(state, from, to);
  const tasks = new Map(state.tasks.map((x) => [x.id, x]));
  const areas = new Map(state.areas.map((a) => [a.id, a]));
  const areaOrder = (task) => areas.get(task.areaId)?.order ?? 1e9;
  // По дню: разовые дедлайны (открытые и выполненные) и повторы — по задачам, в порядке областей.
  const byDay = new Map();
  for (const o of occs) {
    const task = tasks.get(o.taskId);
    if (!task) continue;
    const e = byDay.get(o.due) || { open: [], done: [], repeat: [] };
    if (task.repeat !== 'none') e.repeat.push(task);
    else (o.done ? e.done : e.open).push(task);
    byDay.set(o.due, e);
  }
  const colorsOf = (list) => [...new Set([...list].sort((a, b) => areaOrder(a) - areaOrder(b))
    .map((task) => areaColor(areas.get(task.areaId))))];
  const overdueDays = new Set(listOverdue(state, today).map((o) => o.due));

  // Повторный тап по выбранному дню снимает выбор.
  const onDay = (d) => () => {
    const [dy, dm] = parts(d);
    if (dm !== m || dy !== y) t.anchor = d;
    t.day = t.day === d ? null : d;
    ui.rerender();
  };
  const withColor = (el, c) => { el.style.setProperty('--c', c); return el; };

  const cells = [];
  for (const wk of weeks) {
    for (const d of wk) {
      const [dy, dm, dd] = parts(d);
      const inMonth = dm === m && dy === y;
      const e = byDay.get(d) || { open: [], done: [], repeat: [] };
      const n = e.open.length + e.done.length + e.repeat.length;
      const openColors = colorsOf(e.open);
      const doneColors = colorsOf(e.done);
      const classes = ['day'];
      if (!inMonth) classes.push('other');
      if (d === today) classes.push('today');
      if (overdueDays.has(d)) classes.push('over');
      if (t.day === d) classes.push('picked');
      if (openColors.length) classes.push('deadline');
      else if (doneColors.length) classes.push('deadline-done');
      const label = `${dayLabel(d)}${n ? `, ${n} ${plural(n, 'задача', 'задачи', 'задач')}` : ''}`
        + (e.open.length ? `, дедлайнов: ${e.open.length}` : '');
      const cell = h('button', {
        class: classes.join(' '), 'aria-label': label, 'aria-pressed': t.day === d,
        onClick: onDay(d),
      },
      h('span', { class: 'dnum' }, String(dd)),
      // Повторы — неявно: маленькие точки цвета области.
      h('span', { class: 'dots', 'aria-hidden': 'true' },
        colorsOf(e.repeat).slice(0, 3).map((c) => withColor(h('i', {}), c))));
      // Несколько областей в разовых дедлайнах дня — круг делится на равные секторы их цветов.
      const fill = openColors.length ? openColors : doneColors;
      if (fill.length) cell.style.setProperty('--c', fill[0]);
      if (fill.length > 1) cell.style.setProperty('--sectors', sectors(fill));
      cells.push(cell);
    }
  }
  return h('div', { class: 'calendar' },
    h('div', { class: 'cal-head', 'aria-hidden': 'true' }, WD_HEAD.map((x) => h('span', {}, x))),
    h('div', { class: 'cal-grid' }, cells));
}

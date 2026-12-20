// Календарная сетка месяца на вкладке «Тактика» (SPEC §6, T11: день всегда выбран).
import { h, plural } from './dom.js';
import { monthGrid } from '../dates.js';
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

/**
 * Сетка месяца. t — ui.tactics: { anchor, day }. Тап по дню выбирает его (день всегда выбран).
 * Тап по дню соседнего месяца переходит к его месяцу и выбирает его.
 */
export function calendarGrid(state, ui, t, today) {
  const [y, m] = parts(t.anchor);
  const weeks = monthGrid(y, m);
  const from = weeks[0][0];
  const to = weeks[weeks.length - 1][6];
  const occs = listOccurrences(state, from, to);
  const counts = new Map();
  for (const o of occs) counts.set(o.due, (counts.get(o.due) || 0) + 1);
  const overdueDays = new Set(listOverdue(state, today).map((o) => o.due));

  const onDay = (d) => () => {
    const [dy, dm] = parts(d);
    if (dm !== m || dy !== y) t.anchor = d;
    t.day = d;
    ui.rerender();
  };

  const cells = [];
  for (const wk of weeks) {
    for (const d of wk) {
      const [dy, dm, dd] = parts(d);
      const inMonth = dm === m && dy === y;
      const n = counts.get(d) || 0;
      const classes = ['day'];
      if (!inMonth) classes.push('other');
      if (d === today) classes.push('today');
      if (overdueDays.has(d)) classes.push('over');
      if (t.day === d) classes.push('picked');
      const dots = Math.min(n, 3);
      const label = `${dayLabel(d)}${n ? `, ${n} ${plural(n, 'задача', 'задачи', 'задач')}` : ''}`;
      cells.push(h('button', {
        class: classes.join(' '), 'aria-label': label, 'aria-pressed': t.day === d,
        onClick: onDay(d),
      },
      h('span', { class: 'dnum' }, String(dd)),
      h('span', { class: 'dots', 'aria-hidden': 'true' },
        Array.from({ length: dots }, () => h('i', {})),
        n > 3 ? h('b', {}, '+') : null)));
    }
  }
  return h('div', { class: 'calendar' },
    h('div', { class: 'cal-head', 'aria-hidden': 'true' }, WD_HEAD.map((x) => h('span', {}, x))),
    h('div', { class: 'cal-grid' }, cells));
}

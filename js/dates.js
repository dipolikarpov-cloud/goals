// Даты по Москве. Арифметика только через UTC.
const MS_DAY = 86400000;
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const MON_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MON_FULL = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

const pad = (n) => String(n).padStart(2, '0');
const parse = (d) => { const [y, m, day] = d.split('-').map(Number); return Date.UTC(y, m - 1, day); };
const fmt = (ms) => { const x = new Date(ms); return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`; };

export function todayMSK(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(now);
}
export function addDays(d, n) { return fmt(parse(d) + n * MS_DAY); }
export function diffDays(a, b) { return Math.round((parse(b) - parse(a)) / MS_DAY); }
/** m — месяц 1–12 */
export function lastDayOfMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

export function addMonthsClamped(d, n, monthDay) {
  const [y, m, day] = d.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = lastDayOfMonth(ny, nm);
  const want = monthDay === 'last' ? last : (monthDay ?? day);
  return `${ny}-${pad(nm)}-${pad(Math.min(want, last))}`;
}

export function startOfWeek(d) {
  const wd = new Date(parse(d)).getUTCDay(); // 0 = вс
  return addDays(d, -((wd + 6) % 7));
}

/** Недели Пн–Вс, включая хвосты соседних месяцев. m — 1–12. */
export function monthGrid(y, m) {
  const first = `${y}-${pad(m)}-01`;
  const last = `${y}-${pad(m)}-${pad(lastDayOfMonth(y, m))}`;
  const weeks = [];
  for (let s = startOfWeek(first); diffDays(s, last) >= 0; s = addDays(s, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(s, i)));
  }
  return weeks;
}

export function formatShort(d) {
  const [, m, day] = d.split('-').map(Number);
  return `${WD[new Date(parse(d)).getUTCDay()]}, ${day} ${MON_SHORT[m - 1]}`;
}
export function formatMonth(y, m) { return `${MON_FULL[m - 1]} ${y}`; }

export function plural(n, forms) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b === 1) return forms[0];
  if (b >= 2 && b <= 4) return forms[1];
  return forms[2];
}

export function relativeLabel(due, today, done) {
  if (done) return 'Выполнено';
  const n = diffDays(today, due);
  if (n === 0) return 'Сегодня';
  if (n === 1) return 'Завтра';
  const days = (k) => `${k} ${plural(k, ['день', 'дня', 'дней'])}`;
  return n > 0 ? `Осталось ${days(n)}` : `Просрочено на ${days(-n)}`;
}

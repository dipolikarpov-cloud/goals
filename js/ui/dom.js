import { todayMSK } from '../dates.js';

/** h(tag, attrs, ...children): текст — только через textContent / текстовые узлы. */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  const add = (c) => {
    if (Array.isArray(c)) c.forEach(add);
    else if (c === null || c === undefined || c === false) return;
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  };
  children.forEach(add);
  return el;
}

const NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  target: ['M12 3a9 9 0 1 0 9 9', 'M12 8a4 4 0 1 0 4 4', 'M12 12l7-7', 'M17 3v4h4'],
  calendar: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3v4', 'M16 3v4'],
  gear: ['M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.3 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z'],
};
/** Inline SVG-иконка из набора ICONS (создаётся через createElementNS, без innerHTML). */
export function svgIcon(name) {
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  for (const d of ICONS[name]) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

/** Кольцо прогресса с числом «done/total» внутри. */
export function ring(done, total, size = 44) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const frac = total ? Math.min(1, done / total) : 0;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('class', 'ring-svg');
  svg.setAttribute('aria-hidden', 'true');
  const circle = (cls, extra = {}) => {
    const el = document.createElementNS(NS, 'circle');
    el.setAttribute('class', cls);
    el.setAttribute('cx', size / 2); el.setAttribute('cy', size / 2); el.setAttribute('r', r);
    for (const [k, v] of Object.entries(extra)) el.setAttribute(k, v);
    return el;
  };
  svg.append(circle('ring-bg'));
  // При 0 дуга не рисуется: иначе round-linecap даёт точку вверху кольца.
  if (frac > 0) svg.append(circle('ring-fg', {
    'stroke-dasharray': `${(c * frac).toFixed(2)} ${c.toFixed(2)}`,
    transform: `rotate(-90 ${size / 2} ${size / 2})`,
  }));
  return h('span', { class: 'ring', role: 'img', 'aria-label': `${done} из ${total}` }, svg,
    h('span', { class: 'ring-num' }, `${done}/${total}`));
}

export function openDialog(contentEl, { title } = {}) {
  const dlg = h('dialog', {}, h('div', { class: 'grab', 'aria-hidden': 'true' }), title ? h('h2', {}, title) : null, contentEl);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  const close = () => { if (dlg.open) dlg.close(); };
  dlg.addEventListener('close', () => dlg.remove());
  document.body.appendChild(dlg);
  dlg.showModal();
  const first = dlg.querySelector('input,select,textarea');
  if (first) first.focus();
  return { close };
}

export function confirmDialog(text, { danger = false, okLabel = 'Да', cancelLabel = 'Отмена' } = {}) {
  return new Promise((resolve) => {
    let result = false;
    const ok = h('button', { class: danger ? 'primary danger' : 'primary', onClick: () => { result = true; handle.close(); } }, okLabel);
    const cancel = h('button', { onClick: () => handle.close() }, cancelLabel);
    const body = h('div', {}, h('p', {}, text), h('div', { class: 'actions' }, cancel, ok));
    const handle = openDialog(body);
    body.closest('dialog').addEventListener('close', () => resolve(result));
  });
}

/** «Сегодня» по Москве. На localhost можно подменить параметром ?today=YYYY-MM-DD (только dev). */
export function getToday() {
  if (location.hostname === 'localhost') {
    const p = new URLSearchParams(location.search).get('today');
    if (p && /^\d{4}-\d\d-\d\d$/.test(p)) return p;
  }
  return todayMSK();
}

/** Выполняет fn (обычно store.mutate с перерисовкой) и возвращает фокус на элемент с тем же data-fk. */
export function keepFocus(fn) {
  const key = document.activeElement?.dataset?.fk;
  fn();
  if (!key) return;
  [...document.querySelectorAll('[data-fk]')].find((e) => e.dataset.fk === key)?.focus();
}

/** Меню «⋯» на <details>: работает с клавиатуры без JS-логики. items: [подпись, действие, опасное?] */
export function menu(key, items) {
  const el = h('details', {
    class: 'menu',
    onToggle: () => { if (el.open) closeMenus(el); },
  },
  h('summary', { 'aria-label': 'Действия', 'data-fk': 'menu:' + key }, '⋯'),
  h('div', { class: 'items' }, items.map(([label, fn, danger]) =>
    h('button', { class: danger ? 'danger' : null, 'data-fk': key + ':' + label, onClick: (e) => { el.open = false; fn(e); } }, label))));
  return el;
}

/** Закрывает все открытые меню «⋯», кроме except. */
export function closeMenus(except = null) {
  document.querySelectorAll('details.menu[open]').forEach((m) => { if (m !== except) m.open = false; });
}

if (typeof document !== 'undefined') {
  // Тап мимо открытого меню закрывает его. Тап по «⋯» другого меню закрывает первое и открывает второе.
  document.addEventListener('click', (e) => {
    document.querySelectorAll('details.menu[open]').forEach((m) => { if (!m.contains(e.target)) m.open = false; });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });
}

const moneyFmt = new Intl.NumberFormat('ru-RU');
/** 1234567 → «1 234 567 ₽» */
export function formatMoney(n) { return `${moneyFmt.format(Math.round(n))} ₽`; }

/** Русская форма слова: plural(2, 'этап', 'этапа', 'этапов') → 'этапа'. */
export function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

let toastEl = null;
let toastTimer = null;
export function toast(text, ms = 3000) {
  if (!toastEl) {
    toastEl = h('div', { class: 'toast', role: 'status' });
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = text;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}

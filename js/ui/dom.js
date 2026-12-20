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

export function openDialog(contentEl, { title } = {}) {
  const dlg = h('dialog', {}, title ? h('h2', {}, title) : null, contentEl);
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
  return h('details', { class: 'menu' },
    h('summary', { 'aria-label': 'Действия', 'data-fk': 'menu:' + key }, '⋯'),
    h('div', { class: 'items' }, items.map(([label, fn, danger]) =>
      h('button', { class: danger ? 'danger' : null, 'data-fk': key + ':' + label, onClick: fn }, label))));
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

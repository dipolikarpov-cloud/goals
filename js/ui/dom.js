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

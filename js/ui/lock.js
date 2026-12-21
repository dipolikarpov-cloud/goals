// Код-пароль из 6 цифр на вкладку «Стратегия», как на iPhone.
// Хранится только на этом устройстве (localStorage['goals.lock'] = { salt, hash }), SHA-256 с солью;
// не синхронизируется и не попадает в экспорт. Спрашивается один раз за запуск
// и снова, если приложение было в фоне дольше AWAY_MS.
import { h, confirmDialog } from './dom.js';

const KEY = 'goals.lock';
const LEN = 6;
const AWAY_MS = 5 * 60 * 1000;
const MAX_TRIES = 5;
const PAUSE_MS = 30 * 1000;

let unlocked = false;
let changing = false; // смена кода из настроек
let stage = null; // 'enter' | 'create' | 'confirm'
let entry = '';
let first = '';
let error = '';
let fails = 0;
let pausedUntil = 0;
let busy = false;
let host = null; // { container, onDone }

const readCfg = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const hasCode = () => Boolean(readCfg()?.hash);
export const isUnlocked = () => unlocked;
/** Нужен ли экран кода вместо «Стратегии». */
export const needsScreen = () => !unlocked || changing;

async function digest(salt, code) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${code}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function randomSalt() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Блокировка после долгого фона. onLock — перерисовать приложение. */
export function initLock(onLock) {
  let hiddenAt = null;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt > AWAY_MS && unlocked) { unlocked = false; reset(); onLock(); }
    hiddenAt = null;
  });
  // Ввод с клавиатуры компьютера: цифры и Backspace, пока виден экран кода и не открыт диалог.
  document.addEventListener('keydown', (e) => {
    if (!document.querySelector('.lock') || document.querySelector('dialog[open]')) return;
    if (/^[0-9]$/.test(e.key)) { press(e.key); e.preventDefault(); }
    else if (e.key === 'Backspace') { erase(); e.preventDefault(); }
  });
}

/** Начать смену кода (из настроек, только когда «Стратегия» уже открыта кодом). */
export function startChange() {
  changing = true;
  stage = 'create';
  entry = ''; first = ''; error = '';
}

function reset() {
  stage = null; entry = ''; first = ''; error = '';
}

function title() {
  if (stage === 'create') return changing ? 'Новый код' : 'Придумайте код';
  if (stage === 'confirm') return 'Повторите код';
  return 'Введите код';
}

function paint(shake = false) {
  if (!host) return;
  const dots = h('div', { class: 'lock-dots' + (shake ? ' shake' : ''), 'aria-hidden': 'true' },
    Array.from({ length: LEN }, (_, i) => h('i', { class: i < entry.length ? 'on' : null })));
  const key = (label, fn, cls = '') => h('button', { class: 'lock-key ' + cls, 'aria-label': label === '⌫' ? 'Стереть' : label, onClick: fn }, label);
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => key(d, () => press(d)));
  keys.push(h('span', {}), key('0', () => press('0')), key('⌫', erase, 'lock-erase'));
  const hint = stage === 'create' && !changing ? 'Код из 6 цифр будет защищать раздел «Стратегия» на этом устройстве' : '';
  host.container.replaceChildren(h('div', { class: 'lock' },
    h('div', { class: 'lock-icon', 'aria-hidden': 'true' }, '🔒'),
    h('h2', { class: 'lock-title', 'aria-live': 'polite' }, title()),
    hint ? h('p', { class: 'muted lock-hint' }, hint) : null,
    dots,
    h('p', { class: 'lock-error', role: 'alert' }, error),
    h('div', { class: 'lock-pad' }, keys),
    stage === 'enter' ? h('button', { class: 'lock-forgot', onClick: forgot }, 'Забыли код?') : null,
    changing ? h('button', { class: 'lock-forgot', onClick: () => { changing = false; reset(); host.onDone(); } }, 'Отмена') : null));
}

/** Нарисовать экран кода в container; onDone — когда раздел открыт (перерисовать приложение). */
export function render(container, onDone) {
  host = { container, onDone };
  if (!stage) stage = hasCode() ? 'enter' : 'create';
  paint();
}

function press(d) {
  if (busy || entry.length >= LEN) return;
  entry += d;
  error = '';
  paint();
  if (entry.length === LEN) submit();
}
function erase() {
  if (busy) return;
  entry = entry.slice(0, -1);
  paint();
}

async function submit() {
  busy = true;
  try {
    if (stage === 'create') {
      first = entry; entry = ''; stage = 'confirm';
      return paint();
    }
    if (stage === 'confirm') {
      if (entry !== first) {
        stage = 'create'; first = ''; entry = ''; error = 'Коды не совпали, попробуйте ещё раз';
        return paint(true);
      }
      const salt = randomSalt();
      localStorage.setItem(KEY, JSON.stringify({ salt, hash: await digest(salt, entry) }));
      return open();
    }
    // stage === 'enter'
    const now = Date.now();
    if (now < pausedUntil) {
      entry = ''; error = `Подождите ${Math.ceil((pausedUntil - now) / 1000)} с`;
      return paint(true);
    }
    const cfg = readCfg();
    if (cfg && (await digest(cfg.salt, entry)) === cfg.hash) return open();
    fails += 1;
    entry = '';
    if (fails >= MAX_TRIES) {
      fails = 0; pausedUntil = Date.now() + PAUSE_MS;
      error = 'Слишком много попыток. Подождите 30 секунд';
    } else {
      error = 'Неверный код';
    }
    return paint(true);
  } finally {
    busy = false;
  }
}

function open() {
  unlocked = true; changing = false; fails = 0;
  reset();
  host.onDone();
}

// Код восстановить нельзя: можно только стереть его вместе с данными на этом устройстве.
// Данные вернутся из синхронизации с GitHub, если она настроена.
async function forgot() {
  const syncOn = (() => { try { return Boolean(JSON.parse(localStorage.getItem('goals.sync'))?.token); } catch { return false; } })();
  const text = 'Код хранится только на этом устройстве, восстановить его нельзя. Можно стереть код вместе с данными приложения на этом устройстве. '
    + (syncOn ? 'Цели и задачи затем загрузятся из синхронизации с GitHub.' : 'Синхронизация не настроена — задачи и отметки на этом устройстве пропадут.');
  if (!(await confirmDialog(text, { danger: true, okLabel: 'Стереть и начать заново' }))) return;
  localStorage.removeItem(KEY);
  localStorage.removeItem('goals.state');
  localStorage.removeItem('goals.pristine');
  try {
    // Без lastSha первая синхронизация заново заберёт данные с сервера.
    const s = JSON.parse(localStorage.getItem('goals.sync'));
    if (s) localStorage.setItem('goals.sync', JSON.stringify({ ...s, lastSha: null, dirty: false }));
  } catch { /* настроек синхронизации нет */ }
  location.reload();
}

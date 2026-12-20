import { createStore } from './store.js';
import { h, toast, openDialog } from './ui/dom.js';
import { createSync } from './sync/controller.js';
import * as strategy from './ui/strategy.js';
import * as tactics from './ui/tactics.js';
import * as settings from './ui/settings.js';

// Должна совпадать с VERSION в sw.js при каждом релизе.
export const APP_VERSION = '0.9.0';

const TAB_KEY = 'goals.ui.tab';
const VIEWS = { strategy, tactics, settings };
const store = createStore(localStorage);

function askConflict(remoteState) {
  return new Promise((resolve) => {
    let choice = 'local';
    const pick = (c) => () => { choice = c; handle.close(); };
    const body = h('div', {},
      h('p', {}, `На сервере другая версия (изменена ${remoteState.updatedAt}).`),
      h('div', { class: 'actions' },
        h('button', { onClick: pick('remote') }, 'Взять с сервера'),
        h('button', { class: 'primary', onClick: pick('local') }, 'Оставить мою и перезаписать сервер')));
    const handle = openDialog(body, { title: 'Конфликт версий' });
    body.closest('dialog').addEventListener('close', () => resolve(choice));
  });
}
const sync = createSync({ store, storage: localStorage, onConflict: askConflict });
// эфемерное состояние интерфейса (не в state); store и rerender нужны видам для действий
const ui = { store, rerender: () => renderAll(), goToTactics: () => setTab('tactics'), version: APP_VERSION, sync };

// Service worker: на localhost только с ?sw=1, чтобы не мешать разработке.
if ('serviceWorker' in navigator &&
    (location.hostname !== 'localhost' || new URLSearchParams(location.search).has('sw'))) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

let tab = localStorage.getItem(TAB_KEY);
if (!(tab in VIEWS)) tab = 'strategy';

function setTab(next) {
  tab = next;
  localStorage.setItem(TAB_KEY, tab);
  renderAll();
}

const SYNC_ICON = { ok: '✓', syncing: '⟳', dirty: '●', error: '⚠' };

function syncIndicator() {
  const { status, error, lastSyncAt } = sync.getStatus();
  if (status === 'off') return null;
  const showInfo = () => {
    const text = error ? error : lastSyncAt ? `Последняя синхронизация: ${new Date(lastSyncAt).toLocaleString('ru-RU')}` : 'Ещё не синхронизировано';
    const body = h('div', {}, h('p', {}, text), h('div', { class: 'actions' },
      h('button', { onClick: () => handle.close() }, 'Закрыть'),
      h('button', { class: 'primary', onClick: () => { handle.close(); sync.syncNow(); } }, 'Синхронизировать сейчас')));
    const handle = openDialog(body, { title: 'Синхронизация' });
  };
  return h('button', { class: 'icon sync-' + status, 'aria-label': 'Синхронизация', onClick: showInfo }, SYNC_ICON[status]);
}

function renderHeader() {
  const state = store.getState();
  const tabBtn = (id, label) =>
    h('button', { class: 'tab' + (tab === id ? ' active' : ''), onClick: () => setTab(id) }, label);
  document.getElementById('header').replaceChildren(
    h('span', { class: 'title' }, state.settings.appTitle),
    h('nav', { class: 'tabs' }, tabBtn('strategy', 'Стратегия'), tabBtn('tactics', 'Тактика')),
    ...[syncIndicator()].filter(Boolean),
    h('button', {
      class: 'icon' + (tab === 'settings' ? ' active' : ''), 'aria-label': 'Настройки',
      onClick: () => setTab('settings'),
    }, '⚙'),
  );
}

function renderAll() {
  const state = store.getState();
  document.title = state.settings.appTitle;
  renderHeader();
  VIEWS[tab].render(document.getElementById('view'), state, ui);
}

store.subscribe(renderAll);
sync.subscribe(renderHeader);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync.syncNow(); });
sync.syncNow();
renderAll();
if (store.getLoadError()) toast('Данные повреждены: копия сохранена, начато с пустого состояния');

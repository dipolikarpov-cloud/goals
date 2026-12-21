import { createStore } from './store.js';
import { h, toast, openDialog, svgIcon } from './ui/dom.js';
import { createSync } from './sync/controller.js';
import * as strategy from './ui/strategy.js';
import * as tactics from './ui/tactics.js';
import * as settings from './ui/settings.js';
import * as lock from './ui/lock.js';

// Должна совпадать с VERSION в sw.js при каждом релизе.
export const APP_VERSION = '0.17.0';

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
const ui = { store, rerender: () => renderAll(), goToTactics: () => setTab('tactics'), goToStrategy: () => setTab('strategy'), version: APP_VERSION, sync, lock };

// Service worker: на localhost только с ?sw=1, чтобы не мешать разработке.
if ('serviceWorker' in navigator &&
    (location.hostname !== 'localhost' || new URLSearchParams(location.search).has('sw'))) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Приложение всегда открывается на «Тактике» — это основной экран.
let tab = 'tactics';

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

const TABS = [['tactics', 'Тактика', 'calendar'], ['strategy', 'Стратегия', 'target'], ['settings', 'Настройки', 'gear']];

function renderHeader() {
  const state = store.getState();
  const tabBtn = ([id, label]) =>
    h('button', { class: 'tab' + (tab === id ? ' active' : ''), onClick: () => setTab(id) }, label);
  document.getElementById('header').replaceChildren(
    h('span', { class: 'app-name' }, state.settings.appTitle),
    h('nav', { class: 'tabs', 'aria-label': 'Разделы' }, tabBtn(TABS[0]), tabBtn(TABS[1]), tabBtn(TABS[2])),
    h('span', { class: 'large-title' }, TABS.find((t) => t[0] === tab)[1]),
    ...[syncIndicator()].filter(Boolean),
  );
  document.getElementById('tabbar').replaceChildren(...TABS.map(([id, label, icon]) =>
    h('button', { class: 'tabbtn' + (tab === id ? ' active' : ''), 'aria-current': tab === id ? 'page' : null, onClick: () => setTab(id) },
      svgIcon(icon), h('span', {}, label))));
}

function renderAll() {
  const state = store.getState();
  document.title = state.settings.appTitle;
  renderHeader();
  const view = document.getElementById('view');
  // «Стратегия» открывается только после ввода кода (один раз за запуск).
  if (tab === 'strategy' && lock.needsScreen()) lock.render(view, () => renderAll());
  else VIEWS[tab].render(view, state, ui);
}
lock.initLock(() => renderAll());

store.subscribe(renderAll);
// iOS Safari отдаёт click по пустому месту в document, только если у контейнера есть свой обработчик клика.
// Нужно для закрытия меню «⋯» и снятия выбора дня тапом мимо.
for (const id of ['header', 'view']) document.getElementById(id)?.addEventListener('click', () => {});
sync.subscribe(renderHeader);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync.syncNow(); });
renderAll();
// пустое состояние заполняется исходными целями из data/seed.json; синхронизация — после загрузки
store.init().then(() => {
  renderAll();
  sync.syncNow();
  if (store.getLoadError()) toast('Данные повреждены: копия сохранена, начато с пустого состояния');
});

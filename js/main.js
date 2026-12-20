import { createStore } from './store.js';
import { h, toast } from './ui/dom.js';
import * as strategy from './ui/strategy.js';
import * as tactics from './ui/tactics.js';
import * as settings from './ui/settings.js';

// Должна совпадать с VERSION в sw.js при каждом релизе.
export const APP_VERSION = '0.7.0';

const TAB_KEY = 'goals.ui.tab';
const VIEWS = { strategy, tactics, settings };
const store = createStore(localStorage);
// эфемерное состояние интерфейса (не в state); store и rerender нужны видам для действий
const ui = { store, rerender: () => renderAll(), goToTactics: () => setTab('tactics'), version: APP_VERSION };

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

function renderAll() {
  const state = store.getState();
  document.title = state.settings.appTitle;
  const tabBtn = (id, label) =>
    h('button', { class: 'tab' + (tab === id ? ' active' : ''), onClick: () => setTab(id) }, label);
  document.getElementById('header').replaceChildren(
    h('span', { class: 'title' }, state.settings.appTitle),
    h('nav', { class: 'tabs' }, tabBtn('strategy', 'Стратегия'), tabBtn('tactics', 'Тактика')),
    h('button', {
      class: 'icon' + (tab === 'settings' ? ' active' : ''), 'aria-label': 'Настройки',
      onClick: () => setTab('settings'),
    }, '⚙'),
  );
  VIEWS[tab].render(document.getElementById('view'), state, ui);
}

store.subscribe(renderAll);
renderAll();
if (store.getLoadError()) toast('Данные повреждены: копия сохранена, начато с пустого состояния');

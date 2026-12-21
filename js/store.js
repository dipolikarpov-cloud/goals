import { emptyState, validate, migrate } from './schema.js';

export const STATE_KEY = 'goals.state';
export const BROKEN_KEY = 'goals.state.broken';
/** '1' — состояние нетронуто (исторически: исходные цели); сейчас не выставляется, флаг только снимается. */
export const PRISTINE_KEY = 'goals.pristine';

export function createStore(storage) {
  const subs = new Set();
  let dirty = false;
  let loadError = null;
  let state = load();
  let pristine = storage.getItem(PRISTINE_KEY) === '1';

  function load() {
    const raw = storage.getItem(STATE_KEY);
    if (raw === null) return emptyState();
    try {
      return migrate(validate(JSON.parse(raw)));
    } catch (e) {
      storage.setItem(BROKEN_KEY, raw);
      loadError = e.message;
      return emptyState();
    }
  }

  const notify = () => subs.forEach((cb) => cb(state));
  const save = () => storage.setItem(STATE_KEY, JSON.stringify(state));
  const clearPristine = () => {
    if (!pristine) return;
    pristine = false;
    storage.setItem(PRISTINE_KEY, '0');
  };

  return {
    getState: () => state,
    /** Ошибка загрузки (данные повреждены) — для toast; null, если всё хорошо. */
    getLoadError: () => loadError,
    isDirty: () => dirty,
    /** Состояние — нетронутый seed: синхронизация заменяет его версией с сервера без вопросов. */
    isPristine: () => pristine,
    markClean() { dirty = false; },
    /** Цели в приложение не вшиты: на новом устройстве они приходят из синхронизации с goals-data. */
    async init() {},
    mutate(fn) {
      const draft = structuredClone(state);
      fn(draft);
      draft.updatedAt = new Date().toISOString();
      state = draft;
      clearPristine();
      save();
      dirty = true;
      notify();
    },
    replaceState(next, { fromRemote = false } = {}) {
      state = migrate(validate(next));
      clearPristine();
      save();
      dirty = !fromRemote;
      notify();
    },
    subscribe(cb) { subs.add(cb); return () => subs.delete(cb); },
  };
}

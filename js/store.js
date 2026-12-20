import { emptyState, validate, migrate } from './schema.js';

export const STATE_KEY = 'goals.state';
export const BROKEN_KEY = 'goals.state.broken';

export function createStore(storage) {
  const subs = new Set();
  let dirty = false;
  let loadError = null;
  let state = load();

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

  return {
    getState: () => state,
    /** Ошибка загрузки (данные повреждены) — для toast; null, если всё хорошо. */
    getLoadError: () => loadError,
    isDirty: () => dirty,
    markClean() { dirty = false; },
    mutate(fn) {
      const draft = structuredClone(state);
      fn(draft);
      draft.updatedAt = new Date().toISOString();
      state = draft;
      save();
      dirty = true;
      notify();
    },
    replaceState(next, { fromRemote = false } = {}) {
      state = migrate(validate(next));
      save();
      dirty = !fromRemote;
      notify();
    },
    subscribe(cb) { subs.add(cb); return () => subs.delete(cb); },
  };
}

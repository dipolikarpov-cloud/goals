import { loadConfig, saveConfig, getRemote, putRemote } from './github.js';

const DEBOUNCE_MS = 3000;
const isEmpty = (s) => s.goals.length === 0 && s.tasks.length === 0;

/**
 * Контроллер синхронизации (ARCHITECTURE §7).
 * onConflict(remoteState) → Promise<'remote' | 'local'>. Статусы: off | ok | syncing | dirty | error.
 */
export function createSync({ store, storage, fetchFn = (...a) => fetch(...a), onConflict, debounceMs = DEBOUNCE_MS }) {
  let cfg = loadConfig(storage);
  let status = cfg.token ? (cfg.dirty ? 'dirty' : 'ok') : 'off';
  let error = null;
  let timer = null;
  let running = Promise.resolve();
  const subs = new Set();

  const persist = () => saveConfig(storage, cfg);
  const emit = () => subs.forEach((cb) => cb());
  const set = (s, err = null) => { status = s; error = err; emit(); };
  const configured = () => Boolean(cfg.token);

  async function applyRemote(remote) {
    store.replaceState(remote.state, { fromRemote: true });
    cfg = { ...cfg, lastSha: remote.sha, dirty: false, lastSyncAt: new Date().toISOString() };
    persist();
  }

  async function push(sha = cfg.lastSha) {
    const snapshot = store.getState();
    const newSha = await putRemote(cfg, snapshot, sha, fetchFn);
    // Если во время запроса были изменения — они ещё не на сервере: dirty остаётся, таймер push уже взведён.
    const changedMeanwhile = store.getState() !== snapshot;
    if (!changedMeanwhile) store.markClean();
    cfg = { ...cfg, lastSha: newSha, dirty: changedMeanwhile, lastSyncAt: new Date().toISOString() };
    persist();
  }

  async function resolve(remote) {
    const choice = await onConflict(remote.state);
    if (choice === 'remote') await applyRemote(remote);
    else await push(remote.sha);
  }

  async function cycle() {
    if (!configured()) return set('off');
    set('syncing');
    try {
      const remote = await getRemote(cfg, fetchFn);
      if (!remote) {
        if (cfg.dirty || !isEmpty(store.getState())) await push(null);
      } else if (remote.sha !== cfg.lastSha) {
        // Первая синхронизация (lastSha нет) с непустыми локальными данными — спросить, а не затирать молча.
        const firstSync = !cfg.lastSha;
        // Нетронутый seed заменяется версией с сервера молча (T11), без диалога конфликта.
        if (isEmpty(store.getState()) || store.isPristine() || (!cfg.dirty && !firstSync)) await applyRemote(remote);
        else await resolve(remote);
      } else if (cfg.dirty) {
        await push();
      }
      set(cfg.dirty ? 'dirty' : 'ok');
    } catch (e) {
      if (e.kind === 'conflict') {
        try {
          const remote = await getRemote(cfg, fetchFn);
          if (remote) await resolve(remote); else await push(null);
          return set('ok');
        } catch (e2) { e = e2; }
      }
      set('error',e.kind === 'auth' ? 'Проверьте токен' : e.message || 'Ошибка синхронизации');
    }
  }

  const syncNow = () => {
    clearTimeout(timer);
    running = running.then(cycle);
    return running;
  };

  store.subscribe(() => {
    if (!store.isDirty() || !configured()) return;
    if (!cfg.dirty) { cfg = { ...cfg, dirty: true }; persist(); }
    if (status !== 'syncing') set('dirty');
    clearTimeout(timer);
    timer = setTimeout(syncNow, debounceMs);
  });

  return {
    syncNow,
    getStatus: () => ({ status, error, lastSyncAt: cfg.lastSyncAt }),
    getConfig: () => ({ ...cfg, token: cfg.token ? '***' : '' }),
    hasToken: configured,
    subscribe(cb) { subs.add(cb); return () => subs.delete(cb); },
    /** Сохраняет настройки подключения; смена адреса сбрасывает lastSha. */
    configure(patch) {
      const moved = ['owner', 'repo', 'branch', 'path'].some((k) => k in patch && patch[k] !== cfg[k]);
      cfg = { ...cfg, ...patch, ...(moved ? { lastSha: null } : {}) };
      persist();
      set(configured() ? (cfg.dirty ? 'dirty' : 'ok') : 'off');
    },
    forgetToken() { cfg = { ...cfg, token: '' }; persist(); set('off'); },
    /** Проверка подключения: { exists, updatedAt } или бросает ошибку с kind. */
    async check(patch = {}) {
      const probe = { ...cfg, ...patch };
      const remote = await getRemote(probe, fetchFn);
      return remote ? { exists: true, updatedAt: remote.state.updatedAt } : { exists: false };
    },
  };
}

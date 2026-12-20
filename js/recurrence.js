// Экземпляры повторяющихся задач и мутации над черновиком состояния (ARCHITECTURE §6). Без DOM.
import { addDays, addMonthsClamped } from './dates.js';
import { uid } from './ids.js';

const keyOf = (taskId, n) => `${taskId}#${n}`;
export function parseKey(key) {
  const i = key.lastIndexOf('#');
  return { taskId: key.slice(0, i), n: Number(key.slice(i + 1)) };
}
const isEmptyRec = (r) => r.due == null && !r.done && !r.progress && !r.skipped && !r.subDone.length;
const isoNow = () => new Date().toISOString();

export function baseDate(task, n) {
  switch (task.repeat) {
    case 'weekly': return addDays(task.start, 7 * n);
    case 'biweekly': return addDays(task.start, 14 * n);
    case 'monthly': return addMonthsClamped(task.start, n, task.monthDay ?? undefined);
    default: return n === 0 ? task.start : null;
  }
}

function lastIndex(task) {
  if (task.repeat === 'none' || !task.repeat) return 0;
  return task.endIndex ?? Infinity;
}

export function occurrence(state, task, n) {
  const key = keyOf(task.id, n);
  const rec = state.occurrences[key] || {};
  return {
    key, taskId: task.id, n,
    due: rec.due ?? baseDate(task, n),
    done: !!rec.done, doneAt: rec.doneAt ?? null,
    progress: rec.progress ?? 0, skipped: !!rec.skipped,
    subDone: rec.subDone ?? [],
  };
}

function* candidates(state, task, upTo) {
  const seen = new Set();
  const last = lastIndex(task);
  for (let n = 0; n <= last; n++) {
    const b = baseDate(task, n);
    if (b == null || b > upTo) break;
    seen.add(n);
    yield n;
  }
  const prefix = `${task.id}#`;
  for (const key of Object.keys(state.occurrences)) {
    if (!key.startsWith(prefix) || state.occurrences[key].due == null) continue;
    const { n } = parseKey(key);
    if (!seen.has(n)) yield n;
  }
}

function collect(state, upTo, pred) {
  const out = [];
  for (const task of state.tasks) {
    for (const n of candidates(state, task, upTo)) {
      const o = occurrence(state, task, n);
      if (!o.skipped && o.due != null && pred(o)) out.push(o);
    }
  }
  return out.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

export function listOccurrences(state, from, to) {
  return collect(state, to, (o) => o.due >= from && o.due <= to);
}

export function listOverdue(state, today) {
  return collect(state, addDays(today, -1), (o) => !o.done && o.due < today);
}

export function repeatLabel(task) {
  switch (task.repeat) {
    case 'weekly': return 'каждую неделю';
    case 'biweekly': return 'раз в две недели';
    case 'monthly':
      return task.monthDay === 'last'
        ? 'каждый месяц, в последний день'
        : `каждый месяц, ${task.monthDay ?? Number(task.start.slice(8))}-го`;
    default: return '';
  }
}

// ---- мутации (изменяют переданный черновик) ----

function putRec(draft, key, patch) {
  const rec = { due: null, done: false, doneAt: null, progress: 0, skipped: false, subDone: [], ...(draft.occurrences[key] || {}), ...patch };
  if (isEmptyRec(rec)) delete draft.occurrences[key];
  else draft.occurrences[key] = rec;
}
const findTask = (draft, id) => draft.tasks.find((t) => t.id === id);
const seriesKeys = (draft, taskId) => Object.keys(draft.occurrences).filter((k) => k.startsWith(`${taskId}#`));

export function createTask(draft, fields) {
  const start = fields.start;
  const repeat = fields.repeat || 'none';
  const task = {
    id: uid('t'),
    title: fields.title ?? '',
    areaId: fields.areaId ?? null,
    goalId: fields.goalId ?? null,
    stageId: fields.stageId ?? null,
    note: fields.note ?? '',
    start,
    repeat,
    monthDay: repeat === 'monthly' ? (fields.monthDay ?? Number(start.slice(8))) : null,
    endIndex: fields.endIndex ?? null,
    target: fields.target ?? null,
    unit: fields.unit ?? '',
    subtasks: fields.subtasks ?? [],
    createdAt: isoNow(),
  };
  draft.tasks.push(task);
  return task;
}

const SERIES_FIELDS = ['title', 'areaId', 'goalId', 'stageId', 'note', 'target', 'unit'];
export function updateTaskFields(draft, taskId, fields) {
  const task = findTask(draft, taskId);
  if (!task) return;
  for (const f of SERIES_FIELDS) if (f in fields) task[f] = fields[f];
  if (fields.subtasks) {
    // этапы, которых больше нет в задаче, убираем и из отметок экземпляров
    task.subtasks = fields.subtasks;
    const alive = new Set(task.subtasks.map((s) => s.id));
    for (const key of seriesKeys(draft, taskId)) {
      const rec = draft.occurrences[key];
      if (rec.subDone.some((id) => !alive.has(id))) putRec(draft, key, { subDone: rec.subDone.filter((id) => alive.has(id)) });
    }
  }
  // экземпляры могли стать выполненными/невыполненными при смене цели
  if (task.target != null) {
    for (const key of seriesKeys(draft, taskId)) {
      const rec = draft.occurrences[key];
      if (rec.done && !(rec.progress >= task.target)) putRec(draft, key, { done: false, doneAt: null });
    }
  }
}

export function setDone(draft, key, bool) {
  const task = findTask(draft, parseKey(key).taskId);
  if (!task) return;
  const rec = draft.occurrences[key] || {};
  if (bool) {
    putRec(draft, key, {
      done: true, doneAt: rec.done ? rec.doneAt : isoNow(),
      progress: task.target != null ? task.target : (rec.progress ?? 0),
    });
  } else {
    const progress = task.target != null && (rec.progress ?? 0) >= task.target ? task.target - 1 : (rec.progress ?? 0);
    putRec(draft, key, { done: false, doneAt: null, progress });
  }
}

/** Отметка подзадачи (этапа задачи) у конкретного экземпляра. Главная отметка задачи не меняется. */
export function setSubDone(draft, key, subId, bool) {
  const cur = draft.occurrences[key]?.subDone ?? [];
  const subDone = bool ? [...new Set([...cur, subId])] : cur.filter((id) => id !== subId);
  putRec(draft, key, { subDone });
}

export function setProgress(draft, key, v) {
  const task = findTask(draft, parseKey(key).taskId);
  if (!task || task.target == null) return;
  const progress = Math.max(0, Math.floor(Number(v) || 0));
  const done = progress >= task.target;
  const rec = draft.occurrences[key] || {};
  putRec(draft, key, { progress, done, doneAt: done ? (rec.done ? rec.doneAt : isoNow()) : null });
}

export function moveOne(draft, key, date) {
  putRec(draft, key, { due: date });
}

export function deleteOne(draft, key) {
  putRec(draft, key, { skipped: true });
}

// Удаляет невыполненные записи серии с индексом ≥ n.
function dropOpenFrom(draft, taskId, n) {
  for (const key of seriesKeys(draft, taskId)) {
    if (parseKey(key).n >= n && !draft.occurrences[key].done) delete draft.occurrences[key];
  }
}

export function moveFuture(draft, taskId, n, date) {
  const task = findTask(draft, taskId);
  if (!task) return null;
  if (task.repeat === 'none' || n === 0) {
    dropOpenFrom(draft, taskId, 0);
    task.start = date;
    if (task.repeat === 'monthly' && task.monthDay !== 'last') task.monthDay = Number(date.slice(8));
    return task;
  }
  const oldEnd = task.endIndex;
  task.endIndex = n - 1;
  dropOpenFrom(draft, taskId, n);
  const copy = {
    ...task, id: uid('t'), start: date,
    monthDay: task.repeat === 'monthly' && task.monthDay !== 'last' ? Number(date.slice(8)) : task.monthDay,
    endIndex: oldEnd == null ? null : oldEnd - n,
    createdAt: isoNow(),
  };
  draft.tasks.push(copy);
  return copy;
}

export function deleteFuture(draft, taskId, n) {
  const task = findTask(draft, taskId);
  if (!task) return;
  if (task.repeat === 'none' || n === 0) { deleteSeries(draft, taskId); return; }
  task.endIndex = n - 1;
  dropOpenFrom(draft, taskId, n);
}

export function deleteSeries(draft, taskId) {
  draft.tasks = draft.tasks.filter((t) => t.id !== taskId);
  for (const key of seriesKeys(draft, taskId)) delete draft.occurrences[key];
}

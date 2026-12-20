// Форма задачи, карточка задачи и общие действия над экземплярами (T05).
import { h, openDialog, confirmDialog, getToday } from './dom.js';
import { formatShort, relativeLabel } from '../dates.js';
import { stagesOf } from '../selectors.js';
import {
  parseKey, occurrence, repeatLabel, createTask, updateTaskFields, setDone, setProgress,
  moveOne, moveFuture, deleteFuture, deleteSeries, deleteOne,
} from '../recurrence.js';

/** Диалог выбора. options: [[значение, подпись, опасное?]]. Отмена → null. */
export function scopeDialog(text, options) {
  return new Promise((resolve) => {
    let result = null;
    const pick = (v) => () => { result = v; handle.close(); };
    const body = h('div', {}, h('p', {}, text),
      h('div', { class: 'actions' },
        options.map(([v, label, danger]) => h('button', { class: danger ? 'danger' : null, onClick: pick(v) }, label)),
        h('button', { onClick: () => handle.close() }, 'Отмена')));
    const handle = openDialog(body);
    body.closest('dialog').addEventListener('close', () => resolve(result));
  });
}

/** Ввод целого числа ≥ 0. Отмена → null. */
export function askNumber(text, def = 0) {
  return new Promise((resolve) => {
    let result = null;
    const input = h('input', { type: 'number', inputmode: 'numeric', min: '0', step: '1', value: String(def), 'aria-label': text });
    const body = h('form', {
      onSubmit: (e) => {
        e.preventDefault();
        const v = Number(input.value);
        if (input.value === '' || !Number.isFinite(v) || v < 0) { input.focus(); return; }
        result = Math.floor(v);
        handle.close();
      },
    }, h('p', {}, text), input,
    h('div', { class: 'actions' },
      h('button', { type: 'button', onClick: () => handle.close() }, 'Отмена'),
      h('button', { type: 'submit', class: 'primary' }, 'Сохранить')));
    const handle = openDialog(body);
    body.closest('dialog').addEventListener('close', () => resolve(result));
    input.select();
  });
}

/** Отметка/снятие отметки. У количественной выполненной — вопрос «Сколько сделано?». */
export async function toggleDone(ui, key, wantDone) {
  const state = ui.store.getState();
  const task = state.tasks.find((t) => t.id === parseKey(key).taskId);
  if (!task) return;
  if (!wantDone && task.target != null && occurrence(state, task, parseKey(key).n).done) {
    const v = await askNumber('Сколько сделано?', Math.max(0, task.target - 1));
    if (v === null) { ui.rerender(); return; }
    ui.store.mutate((d) => setProgress(d, key, v));
    return;
  }
  ui.store.mutate((d) => setDone(d, key, wantDone));
}

export async function setCount(ui, key, v) {
  ui.store.mutate((d) => setProgress(d, key, v));
}

/** Удаление экземпляра/серии с нужными вопросами. Возвращает true, если удалено. */
export async function deleteTaskFlow(ui, key) {
  const { taskId, n } = parseKey(key);
  const task = ui.store.getState().tasks.find((t) => t.id === taskId);
  if (!task) return false;
  if (task.repeat === 'none') {
    if (!await confirmDialog(`Удалить задачу «${task.title}»?`, { danger: true, okLabel: 'Удалить' })) return false;
    ui.store.mutate((d) => deleteSeries(d, taskId));
    return true;
  }
  const scope = await scopeDialog(`Удалить повторяющуюся задачу «${task.title}»:`,
    [['one', 'Только этот'], ['future', 'Этот и следующие'], ['all', 'Всю серию', true]]);
  if (!scope) return false;
  ui.store.mutate((d) => {
    if (scope === 'one') deleteOne(d, key);
    else if (scope === 'future') deleteFuture(d, taskId, n);
    else deleteSeries(d, taskId);
  });
  return true;
}

const field = (label, value) => (value ? h('p', {}, h('span', { class: 'muted' }, label + ': '), value) : null);

/** Карточка задачи (просмотр). */
export function openTaskCard(ui, key) {
  const state = ui.store.getState();
  const { taskId, n } = parseKey(key);
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  const o = occurrence(state, task, n);
  const today = getToday();
  const area = state.areas.find((a) => a.id === task.areaId);
  const goal = state.goals.find((g) => g.id === task.goalId);
  const stage = state.stages.find((s) => s.id === task.stageId);
  const overdue = !o.done && o.due < today;
  let handle;
  const act = (fn) => () => { handle.close(); fn(); };
  const body = h('div', {},
    h('p', { class: 'pre' }, task.title),
    h('p', {}, formatShort(o.due), ' · ', h('span', { class: overdue ? 'danger' : o.done ? 'ok' : null }, relativeLabel(o.due, today, o.done))),
    task.target != null ? h('p', {}, `${o.progress} из ${task.target} ${task.unit}`.trim()) : null,
    task.repeat !== 'none' ? h('p', {}, '🔁 ' + repeatLabel(task)) : null,
    field('Область', area?.name),
    field('Цель', goal?.title),
    field('Этап', stage?.title),
    task.note ? h('p', { class: 'pre' }, h('span', { class: 'muted' }, 'Заметка: '), task.note) : null,
    h('div', { class: 'actions' },
      h('button', { class: 'danger', onClick: async () => { if (await deleteTaskFlow(ui, key)) handle.close(); } }, 'Удалить'),
      h('button', { onClick: act(() => openTaskForm(ui, { key })) }, 'Изменить'),
      h('button', { class: 'primary', onClick: act(() => toggleDone(ui, key, !o.done)) }, o.done ? 'Вернуть в работу' : 'Выполнено'),
      h('button', { onClick: () => handle.close() }, 'Закрыть')));
  handle = openDialog(body, { title: 'Задача' });
}

const REPEATS = [['none', 'Не повторять'], ['weekly', 'Каждую неделю'], ['biweekly', 'Раз в две недели'], ['monthly', 'Каждый месяц']];

/** Создание (по умолчанию) или редактирование экземпляра (key). goalId — предвыбранная цель. */
export function openTaskForm(ui, { goalId = null, key = null } = {}) {
  const state = ui.store.getState();
  const task = key ? state.tasks.find((t) => t.id === parseKey(key).taskId) : null;
  if (key && !task) return;
  const n = key ? parseKey(key).n : 0;
  const occ = task ? occurrence(state, task, n) : null;
  const today = getToday();

  const opts = (list, cur) => list.map(([v, l]) => h('option', { value: v, selected: v === cur }, l));
  const areaList = state.areas.filter((a) => !a.archived || a.id === task?.areaId).sort((a, b) => a.order - b.order);
  const title = h('input', { type: 'text', name: 'title', value: task?.title ?? '', required: true });
  const due = h('input', { type: 'date', name: 'due', value: occ?.due ?? today, required: true });
  const area = h('select', { name: 'area' }, opts([['', 'Без области'], ...areaList.map((a) => [a.id, a.name])], task?.areaId ?? ''));
  const goal = h('select', { name: 'goal' }, opts([['', 'Без цели'], ...state.goals.map((g) => [g.id, g.title])], task?.goalId ?? goalId ?? ''));
  const stage = h('select', { name: 'stage' });
  const fillStages = (cur) => {
    const list = goal.value ? stagesOf(state, goal.value) : [];
    stage.replaceChildren(...opts([['', 'Без этапа'], ...list.map((s) => [s.id, s.title])], cur));
    stage.disabled = !goal.value;
  };
  fillStages(task?.stageId ?? '');
  goal.addEventListener('change', () => fillStages(''));
  const repeat = h('select', { name: 'repeat' }, opts(REPEATS, task?.repeat ?? 'none'));
  const monthMode = h('select', { name: 'monthMode' },
    opts([['same', 'Того же числа'], ['last', 'В последний день месяца']], task?.monthDay === 'last' ? 'last' : 'same'));
  const monthLabel = h('label', {}, 'Повтор по месяцам', monthMode);
  const syncMonth = () => { monthLabel.hidden = repeat.value !== 'monthly'; };
  repeat.addEventListener('change', syncMonth);
  syncMonth();
  const target = h('input', { type: 'number', inputmode: 'numeric', min: '1', step: '1', name: 'target', value: task?.target != null ? String(task.target) : '' });
  const unit = h('input', { type: 'text', name: 'unit', value: task?.unit ?? '', placeholder: 'например, задач' });
  const note = h('textarea', { name: 'note', value: task?.note ?? '' });
  const err = h('p', { class: 'danger', role: 'alert' });
  let handle;

  const save = async (e) => {
    e.preventDefault();
    const t = title.value.trim();
    if (!t) { err.textContent = 'Заполните поле «Название»'; title.focus(); return; }
    if (!/^\d{4}-\d\d-\d\d$/.test(due.value)) { err.textContent = 'Укажите дедлайн'; due.focus(); return; }
    const tgtRaw = target.value.trim();
    const tgt = tgtRaw === '' ? null : Number(tgtRaw);
    if (tgt !== null && !(Number.isInteger(tgt) && tgt > 0)) { err.textContent = 'Количество — целое число больше нуля'; target.focus(); return; }
    const fields = {
      title: t, areaId: area.value || null, goalId: goal.value || null, stageId: stage.value || null,
      note: note.value.trim(), target: tgt, unit: unit.value.trim(),
    };
    if (!task) {
      ui.store.mutate((d) => {
        createTask(d, {
          ...fields, start: due.value, repeat: repeat.value,
          monthDay: repeat.value === 'monthly' && monthMode.value === 'last' ? 'last' : undefined,
        });
      });
      handle.close();
      return;
    }
    let scope = 'one';
    if (due.value !== occ.due && task.repeat !== 'none') {
      scope = await scopeDialog('Перенести срок:', [['one', 'Только этот'], ['future', 'Этот и следующие']]);
      if (!scope) return;
    }
    ui.store.mutate((d) => {
      updateTaskFields(d, task.id, fields);
      const tk = d.tasks.find((x) => x.id === task.id);
      if (tk.repeat !== repeat.value) tk.endIndex = null;
      tk.repeat = repeat.value;
      tk.monthDay = repeat.value !== 'monthly' ? null
        : monthMode.value === 'last' ? 'last'
          : (typeof tk.monthDay === 'number' ? tk.monthDay : Number(tk.start.slice(8)));
      if (due.value !== occ.due) {
        if (scope === 'future') moveFuture(d, task.id, n, due.value);
        else moveOne(d, key, due.value);
      }
    });
    handle.close();
  };

  const form = h('form', { onSubmit: save },
    h('label', {}, 'Название *', title),
    h('label', {}, task && task.repeat !== 'none' ? 'Дедлайн этого повтора *' : 'Дедлайн *', due),
    h('label', {}, 'Область', area),
    h('label', {}, 'Цель', goal),
    h('label', {}, 'Этап цели', stage),
    h('label', {}, 'Повтор', repeat),
    monthLabel,
    h('div', { class: 'row top' },
      h('label', { class: 'grow' }, 'Плановое количество', target),
      h('label', { class: 'grow' }, 'Единица', unit)),
    h('label', {}, 'Заметка', note),
    err,
    h('div', { class: 'actions' },
      h('button', { type: 'button', onClick: () => handle.close() }, 'Отмена'),
      h('button', { type: 'submit', class: 'primary' }, 'Сохранить')));
  handle = openDialog(form, { title: task ? 'Изменить задачу' : 'Новая задача' });
}

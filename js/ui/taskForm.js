// Форма задачи, карточка задачи и общие действия над экземплярами (T05, T11).
import { h, openDialog, confirmDialog, getToday } from './dom.js';
import { openForm } from './goalForm.js';
import { formatShort, relativeLabel } from '../dates.js';
import { uid } from '../ids.js';
import { nextAreaColor } from '../schema.js';
import {
  parseKey, occurrence, repeatLabel, createTask, updateTaskFields, setDone, setSubDone,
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

/** Отметка/снятие отметки задачи. Этапы на неё не влияют. */
export function toggleDone(ui, key, wantDone) {
  ui.store.mutate((d) => setDone(d, key, wantDone));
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

/** Карточка задачи: чек-лист этапов у экземпляра, комментарий, действия. */
export function openTaskCard(ui, key) {
  const state = ui.store.getState();
  const { taskId, n } = parseKey(key);
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  const o = occurrence(state, task, n);
  const today = getToday();
  const area = state.areas.find((a) => a.id === task.areaId);
  const overdue = !o.done && o.due < today;
  let handle;
  const act = (fn) => () => { handle.close(); fn(); };
  // отметка этапа сразу сохраняется; карточку переоткрываем, чтобы показать свежее состояние
  const subBox = (st) => h('label', { class: 'sub' },
    h('input', {
      type: 'checkbox', checked: o.subDone.includes(st.id), 'data-fk': 'sub:' + key + ':' + st.id,
      onChange: (e) => {
        ui.store.mutate((d) => setSubDone(d, key, st.id, e.target.checked));
        handle.close();
        openTaskCard(ui, key);
      },
    }),
    h('span', {}, ' ' + st.title));
  const allSubs = task.subtasks.length > 0 && task.subtasks.every((st) => o.subDone.includes(st.id));
  const hint = allSubs && !o.done
    ? h('div', { class: 'hint' },
      h('p', {}, 'Все этапы готовы — отметить задачу выполненной?'),
      h('button', { class: 'primary', onClick: act(() => toggleDone(ui, key, true)) }, 'Отметить выполненной'))
    : null;
  const body = h('div', {},
    h('p', { class: 'pre' }, task.title),
    h('p', {}, formatShort(o.due), ' · ', h('span', { class: overdue ? 'danger' : o.done ? 'ok' : null }, relativeLabel(o.due, today, o.done))),
    field('Область', area?.name),
    task.repeat !== 'none' ? h('p', {}, '🔁 ' + repeatLabel(task)) : null,
    task.subtasks.length ? h('div', { class: 'subs' }, h('p', { class: 'muted' }, 'Этапы'), task.subtasks.map(subBox)) : null,
    hint,
    task.note ? h('p', { class: 'pre' }, h('span', { class: 'muted' }, 'Комментарий: '), task.note) : null,
    h('div', { class: 'actions' },
      h('button', { class: 'danger', onClick: async () => { if (await deleteTaskFlow(ui, key)) handle.close(); } }, 'Удалить'),
      h('button', { onClick: act(() => openTaskForm(ui, { key })) }, 'Изменить'),
      h('button', { class: 'primary', onClick: act(() => toggleDone(ui, key, !o.done)) }, o.done ? 'Вернуть в работу' : 'Выполнено'),
      h('button', { onClick: () => handle.close() }, 'Закрыть')));
  handle = openDialog(body, { title: 'Задача' });
}

const REPEATS = [['none', 'Не повторять'], ['weekly', 'Каждую неделю'], ['biweekly', 'Раз в две недели'], ['monthly', 'Каждый месяц']];
const NEW_AREA = '__new__';

/**
 * Создание (по умолчанию, дедлайн — date или сегодня) или редактирование экземпляра (key).
 */
export function openTaskForm(ui, { key = null, date = null } = {}) {
  const state = ui.store.getState();
  const task = key ? state.tasks.find((t) => t.id === parseKey(key).taskId) : null;
  if (key && !task) return;
  const n = key ? parseKey(key).n : 0;
  const occ = task ? occurrence(state, task, n) : null;
  const today = getToday();

  const opts = (list, cur) => list.map(([v, l]) => h('option', { value: v, selected: v === cur }, l));
  const areaList = state.areas.filter((a) => !a.archived || a.id === task?.areaId).sort((a, b) => a.order - b.order);
  const title = h('input', { type: 'text', name: 'title', value: task?.title ?? '', required: true });
  const due = h('input', { type: 'date', name: 'due', value: occ?.due ?? date ?? today, required: true });
  const area = h('select', { name: 'area' },
    opts([['', 'Без области'], ...areaList.map((a) => [a.id, a.name]), [NEW_AREA, '＋ Новая область…']], task?.areaId ?? ''));
  // «＋ Новая область…» спрашивает имя, создаёт область и выбирает её; до ответа выбор возвращается назад
  let prevArea = area.value;
  area.addEventListener('change', () => {
    if (area.value !== NEW_AREA) { prevArea = area.value; return; }
    area.value = prevArea;
    openForm({
      title: 'Новая область',
      fields: [{ name: 'name', label: 'Название', required: true }],
      onSave: ({ name }) => {
        const id = uid('a');
        ui.store.mutate((d) => {
          const order = d.areas.filter((a) => !a.archived).reduce((m, a) => Math.max(m, a.order + 1), 0);
          d.areas.push({ id, name, color: nextAreaColor(d.areas), archived: false, order });
        });
        area.insertBefore(h('option', { value: id }, name), area.querySelector(`option[value="${NEW_AREA}"]`));
        area.value = id;
        prevArea = id;
      },
    });
  });

  const repeat = h('select', { name: 'repeat' }, opts(REPEATS, task?.repeat ?? 'none'));
  const monthMode = h('select', { name: 'monthMode' },
    opts([['same', 'Того же числа'], ['last', 'В последний день месяца']], task?.monthDay === 'last' ? 'last' : 'same'));
  const monthLabel = h('label', {}, 'Повтор по месяцам', monthMode);
  const syncMonth = () => { monthLabel.hidden = repeat.value !== 'monthly'; };
  repeat.addEventListener('change', syncMonth);
  syncMonth();

  // этапы задачи: строки с полем и кнопкой ✕; порядок — порядок добавления
  const subRows = (task?.subtasks ?? []).map((s) => ({ id: s.id, title: s.title }));
  const subsEl = h('div', { class: 'subs-edit' });
  const paintSubs = () => {
    subsEl.replaceChildren(...subRows.map((r, i) => h('div', { class: 'row' },
      h('input', { type: 'text', value: r.title, 'aria-label': 'Этап задачи', onInput: (e) => { r.title = e.target.value; } }),
      h('button', { type: 'button', 'aria-label': 'Убрать этап', onClick: () => { subRows.splice(i, 1); paintSubs(); } }, '✕'))));
  };
  paintSubs();
  const addSub = h('button', {
    type: 'button',
    onClick: () => {
      subRows.push({ id: uid('st'), title: '' });
      paintSubs();
      [...subsEl.querySelectorAll('input')].at(-1)?.focus();
    },
  }, '＋ Добавить этап');

  const note = h('textarea', { name: 'note', value: task?.note ?? '' });
  const err = h('p', { class: 'danger', role: 'alert' });
  let handle;

  const save = async (e) => {
    e.preventDefault();
    const t = title.value.trim();
    if (!t) { err.textContent = 'Заполните поле «Название»'; title.focus(); return; }
    if (!/^\d{4}-\d\d-\d\d$/.test(due.value)) { err.textContent = 'Укажите дедлайн'; due.focus(); return; }
    const fields = {
      title: t, areaId: area.value || null, note: note.value.trim(),
      subtasks: subRows.map((r) => ({ id: r.id, title: r.title.trim() })).filter((r) => r.title),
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
    h('label', {}, 'Повтор', repeat),
    monthLabel,
    h('div', { class: 'field' }, h('span', {}, 'Этапы задачи'), subsEl, addSub),
    h('label', {}, 'Комментарий', note),
    err,
    h('div', { class: 'actions' },
      h('button', { type: 'button', onClick: () => handle.close() }, 'Отмена'),
      h('button', { type: 'submit', class: 'primary' }, 'Сохранить')));
  handle = openDialog(form, { title: task ? 'Изменить задачу' : 'Новая задача' });
}

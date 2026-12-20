import { h, openDialog } from './dom.js';
import { uid } from '../ids.js';

const nextOrder = (items) => items.reduce((m, x) => Math.max(m, x.order + 1), 0);

/**
 * Универсальная форма в <dialog>.
 * fields: [{ name, label, type: 'text'|'textarea'|'select'|'checkbox', required, value, options: [[val, label]] }]
 * onSave(data) получает строки (checkbox — boolean).
 * validate(data) → текст ошибки или null. actions: [{ label, onClick, danger }] — доп. кнопки (закрывают форму).
 */
export function openForm({ title, fields, values = {}, onSave, validate, actions = [] }) {
  const inputs = fields.map((f) => {
    const v = values[f.name] ?? f.value ?? '';
    let input;
    if (f.type === 'textarea') input = h('textarea', { name: f.name, value: v });
    else if (f.type === 'select') {
      input = h('select', { name: f.name },
        f.options.map(([val, label]) => h('option', { value: val, selected: val === v }, label)));
    } else if (f.type === 'checkbox') input = h('input', { type: 'checkbox', name: f.name, checked: v === true });
    else input = h('input', { type: 'text', name: f.name, value: v, required: !!f.required });
    return [f, input];
  });

  const err = h('p', { class: 'danger', role: 'alert' });
  let handle;
  const form = h('form', {
    onSubmit: (e) => {
      e.preventDefault();
      const data = {};
      for (const [f, input] of inputs) {
        data[f.name] = f.type === 'checkbox' ? input.checked : input.value.trim();
      }
      const bad = inputs.find(([f]) => f.required && !data[f.name]);
      if (bad) {
        err.textContent = `Заполните поле «${bad[0].label}»`;
        bad[1].focus();
        return;
      }
      const problem = validate?.(data);
      if (problem) {
        err.textContent = problem;
        return;
      }
      onSave(data);
      handle.close();
    },
  },
  inputs.map(([f, input]) => h('label', {}, f.label, input)),
  err,
  h('div', { class: 'actions' },
    actions.map((a) => h('button', {
      type: 'button', class: a.danger ? 'danger' : null,
      onClick: () => { handle.close(); a.onClick(); },
    }, a.label)),
    h('button', { type: 'button', onClick: () => handle.close() }, 'Отмена'),
    h('button', { type: 'submit', class: 'primary' }, 'Сохранить')));

  handle = openDialog(form, { title });
  return handle;
}

export function openGoalForm(ui, goalId = null) {
  const g = goalId ? ui.store.getState().goals.find((x) => x.id === goalId) : null;
  openForm({
    title: g ? 'Изменить цель' : 'Новая цель',
    values: g ?? {},
    fields: [
      { name: 'title', label: 'Название', required: true },
      { name: 'icon', label: 'Иконка (эмодзи)' },
      { name: 'outcome', label: 'Ожидаемый итог (одна строка)' },
      { name: 'criterion', label: 'Критерий итогового результата' },
      { name: 'min', label: 'Минимум' },
      { name: 'max', label: 'Максимум' },
      { name: 'note', label: 'Заметка', type: 'textarea' },
      { name: 'resultNote', label: 'Итог года', type: 'textarea' },
    ],
    onSave: (data) => ui.store.mutate((d) => {
      if (g) {
        Object.assign(d.goals.find((x) => x.id === g.id), data);
        return;
      }
      d.goals.push({
        id: uid('g'), ...data, status: 'active', order: nextOrder(d.goals),
        groups: [], metrics: null, income: null,
      });
    }),
  });
}

export function openStageForm(ui, goalId, stageId = null) {
  const st = ui.store.getState();
  const s = stageId ? st.stages.find((x) => x.id === stageId) : null;
  const groups = [...(st.goals.find((g) => g.id === goalId)?.groups ?? [])].sort((a, b) => a.order - b.order);
  openForm({
    title: s ? 'Изменить этап' : 'Новый этап',
    values: { ...(s ?? {}), groupId: s?.groupId ?? '' },
    fields: [
      { name: 'title', label: 'Название', required: true },
      { name: 'description', label: 'Описание (1–2 предложения)', type: 'textarea' },
      { name: 'dueHint', label: 'Ориентир срока, например «Март–май»' },
      {
        name: 'groupId', label: 'Группа', type: 'select',
        options: [['', 'Без группы'], ...groups.map((g) => [g.id, g.title])],
      },
      { name: 'optional', label: 'Опциональный (не входит в счётчик)', type: 'checkbox' },
    ],
    onSave: ({ groupId: rawGroup, title, description, dueHint, optional }) => ui.store.mutate((d) => {
      const groupId = rawGroup || null;
      if (s) {
        const cur = d.stages.find((x) => x.id === s.id);
        if (cur.groupId !== groupId) {
          cur.order = nextOrder(d.stages.filter((x) => x.goalId === goalId && x.groupId === groupId));
        }
        Object.assign(cur, { groupId, title, description, dueHint, optional });
        return;
      }
      d.stages.push({
        id: uid('s'), goalId, groupId, title, description, dueHint, optional,
        done: false, doneAt: null,
        order: nextOrder(d.stages.filter((x) => x.goalId === goalId && x.groupId === groupId)),
      });
    }),
  });
}

export function openGroupForm(ui, goalId, groupId = null) {
  const goal = ui.store.getState().goals.find((x) => x.id === goalId);
  const g = groupId ? goal?.groups.find((x) => x.id === groupId) : null;
  openForm({
    title: g ? 'Переименовать группу' : 'Новая группа',
    values: g ?? {},
    fields: [{ name: 'title', label: 'Название группы', required: true }],
    onSave: ({ title }) => ui.store.mutate((d) => {
      const dg = d.goals.find((x) => x.id === goalId);
      if (g) dg.groups.find((x) => x.id === groupId).title = title;
      else dg.groups.push({ id: uid('sg'), title, order: nextOrder(dg.groups) });
    }),
  });
}

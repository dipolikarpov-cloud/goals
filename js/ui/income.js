import { h, menu, confirmDialog, keepFocus, formatMoney, plural } from './dom.js';
import { openForm } from './goalForm.js';
import { incomeSummary } from '../selectors.js';
import { todayMSK, formatShort } from '../dates.js';
import { uid } from '../ids.js';

export const SOURCE_LABELS = { salary: 'Зарплата', bonus: 'Премия', freelance: 'Фриланс', other: 'Другое' };
const SOURCE_KEYS = Object.keys(SOURCE_LABELS);
const BASIS_LABELS = { net: 'На руки', gross: 'До налогов' };

const change = (ui, fn) => keepFocus(() => ui.store.mutate(fn));
const byId = (list, id) => list.find((x) => x.id === id);

/** «1 234» → 1234; целое > 0, иначе null. */
const parseAmount = (s) => {
  const n = Number(String(s).replace(/[\s ]/g, '').replace(',', '.'));
  return Number.isInteger(n) && n > 0 ? n : null;
};

export function addIncome(ui, goalId) {
  ui.store.mutate((d) => {
    byId(d.goals, goalId).income = { year: Number(todayMSK().slice(0, 4)), targets: [] };
  });
}

async function removeIncomeModule(ui, goal) {
  const n = ui.store.getState().incomes.filter((i) => i.goalId === goal.id).length;
  const text = `Удалить учёт денег? Удалятся ориентиры и ${n} ${plural(n, 'поступление', 'поступления', 'поступлений')}`;
  if (!(await confirmDialog(text, { danger: true, okLabel: 'Удалить' }))) return;
  ui.store.mutate((d) => {
    byId(d.goals, goal.id).income = null;
    d.incomes = d.incomes.filter((i) => i.goalId !== goal.id);
  });
}

function openYear(ui, goalId, year) {
  openForm({
    title: 'Год учёта',
    values: { year },
    fields: [{ name: 'year', label: 'Год', required: true }],
    validate: ({ year: y }) => (/^\d{4}$/.test(y) ? null : 'Год — четыре цифры'),
    onSave: ({ year: y }) => ui.store.mutate((d) => { byId(d.goals, goalId).income.year = Number(y); }),
  });
}

function openTarget(ui, goalId, t = null) {
  openForm({
    title: t ? 'Ориентир' : 'Новый ориентир',
    values: t
      ? { label: t.label, amount: t.amount, ...Object.fromEntries(SOURCE_KEYS.map((k) => [k, t.sources.includes(k)])) }
      : { label: '', amount: '', ...Object.fromEntries(SOURCE_KEYS.map((k) => [k, true])) },
    fields: [
      { name: 'label', label: 'Название', required: true },
      { name: 'amount', label: 'Сумма за год, ₽', required: true },
      ...SOURCE_KEYS.map((k) => ({ name: k, label: 'Учитывать: ' + SOURCE_LABELS[k], type: 'checkbox' })),
    ],
    validate: (data) => {
      if (parseAmount(data.amount) === null) return 'Сумма — целое число больше 0';
      if (!SOURCE_KEYS.some((k) => data[k])) return 'Выберите хотя бы один источник';
      return null;
    },
    onSave: (data) => ui.store.mutate((d) => {
      const payload = {
        label: data.label,
        amount: parseAmount(data.amount),
        sources: SOURCE_KEYS.filter((k) => data[k]),
      };
      const target = d.goals.find((g) => g.id === goalId).income;
      if (t) Object.assign(byId(target.targets, t.id), payload);
      else target.targets.push({ id: uid('it'), ...payload });
    }),
    actions: t ? [{
      label: 'Удалить', danger: true, onClick: async () => {
        if (!(await confirmDialog(`Удалить ориентир «${t.label}»?`, { danger: true, okLabel: 'Удалить' }))) return;
        change(ui, (d) => {
          const target = d.goals.find((g) => g.id === goalId).income;
          target.targets = target.targets.filter((x) => x.id !== t.id);
        });
      },
    }] : [],
  });
}

function openIncome(ui, goalId, entry = null) {
  const inc = entry ?? { date: todayMSK(), amount: '', source: 'salary', note: '' };
  openForm({
    title: entry ? 'Поступление' : 'Новое поступление',
    values: inc,
    fields: [
      { name: 'date', label: 'Дата, ГГГГ-ММ-ДД', required: true },
      { name: 'amount', label: 'Сумма, ₽', required: true },
      {
        name: 'source', label: 'Источник', type: 'select',
        options: SOURCE_KEYS.map((k) => [k, SOURCE_LABELS[k]]),
      },
      { name: 'note', label: 'Заметка', type: 'textarea' },
    ],
    validate: (data) => {
      const d = data.date;
      const real = /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
      if (!real) return 'Дата в формате ГГГГ-ММ-ДД';
      if (parseAmount(data.amount) === null) return 'Сумма — целое число больше 0';
      return null;
    },
    onSave: (data) => ui.store.mutate((d) => {
      const payload = { date: data.date, amount: parseAmount(data.amount), source: data.source, note: data.note };
      if (entry) Object.assign(byId(d.incomes, entry.id), payload);
      else d.incomes.push({ id: uid('i'), goalId, ...payload });
    }),
    actions: entry ? [{
      label: 'Удалить', danger: true, onClick: async () => {
        if (!(await confirmDialog('Удалить поступление?', { danger: true, okLabel: 'Удалить' }))) return;
        change(ui, (d) => { d.incomes = d.incomes.filter((i) => i.id !== entry.id); });
      },
    }] : [],
  });
}

/** Блок учёта денег внутри раскрытой карточки цели. state — полный state, goal — объект цели. */
export function incomeBlock(state, goal, ui) {
  const inc = goal.income;
  const summary = incomeSummary(state, goal.id, todayMSK());
  const basis = BASIS_LABELS[state.settings.incomeBasis] ?? 'Не выбрано';

  const targets = inc.targets.map((t) => {
    const s = summary.find((x) => x.id === t.id);
    const pct = Math.min(100, s.percent);
    const fill = h('span', { class: 'fill' });
    fill.style.setProperty('width', pct + '%');
    return h('div', { class: 'target' },
      h('div', { class: 'group-head' },
        h('strong', {}, t.label),
        menu('it:' + t.id, [
          ['Изменить', () => openTarget(ui, goal.id, t)],
          ['Удалить', async () => {
            if (!(await confirmDialog(`Удалить ориентир «${t.label}»?`, { danger: true, okLabel: 'Удалить' }))) return;
            change(ui, (d) => {
              const target = d.goals.find((g) => g.id === goal.id).income;
              target.targets = target.targets.filter((x) => x.id !== t.id);
            });
          }, true],
        ])),
      h('p', { class: 'muted meta' }, t.sources.map((k) => SOURCE_LABELS[k]).join(', ')),
      h('span', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) }, fill),
      h('p', {}, `${formatMoney(s.fact)} из ${formatMoney(s.amount)} · ${s.percent}%`),
      h('p', {}, `Остаток: ${formatMoney(s.left)}`),
      s.perMonth === null
        ? h('p', { class: 'muted' }, 'Год уже прошёл')
        : h('p', {}, `в среднем ${formatMoney(Math.ceil(s.perMonth))}/мес`));
  });

  const entries = state.incomes
    .filter((i) => i.goalId === goal.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  return h('div', { class: 'module' },
    h('div', { class: 'group-head' },
      h('h3', {}, 'Учёт денег'),
      menu('mod:income:' + goal.id, [
        ['Изменить год', () => openYear(ui, goal.id, inc.year)],
        ['Удалить модуль', () => removeIncomeModule(ui, goal), true],
      ])),
    h('p', { class: 'muted' }, `Год: ${inc.year} · Основа учёта: ${basis}`),
    targets.length ? targets : h('p', { class: 'muted' }, 'Ориентиров пока нет'),
    h('div', { class: 'actions-row' },
      h('button', { onClick: () => openTarget(ui, goal.id) }, '+ Ориентир')),
    h('h3', { class: 'sub' }, 'Поступления'),
    entries.length
      ? entries.map((i) => h('button', { class: 'row-btn', onClick: () => openIncome(ui, goal.id, i) },
        `${formatShort(i.date)} · ${formatMoney(i.amount)} · ${SOURCE_LABELS[i.source]}`,
        i.note ? h('span', { class: 'muted meta' }, i.note) : null))
      : h('p', { class: 'muted' }, 'Поступлений пока нет'),
    h('div', { class: 'actions-row' },
      h('button', { onClick: () => openIncome(ui, goal.id) }, '+ Поступление')));
}

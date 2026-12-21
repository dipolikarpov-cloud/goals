import { h } from './dom.js';
import { goalsSorted } from '../selectors.js';
import { goalCard } from './goalCard.js';
import { openGoalForm } from './goalForm.js';

export function render(container, state, ui) {
  if (!ui.expanded) ui.expanded = new Set();
  const goals = goalsSorted(state);
  const list = goals.length
    ? goals.map((g, i) => goalCard(state, g, ui, { index: i, first: i === 0, last: i === goals.length - 1 }))
    : h('p', { class: 'empty' }, '🌱 Целей пока нет. Добавьте первую — с неё всё начнётся');
  container.replaceChildren(
    ...(Array.isArray(list) ? list : [list]), // replaceChildren не принимает массив как узел
    h('div', { class: 'actions-row' },
      h('button', { class: 'primary', onClick: () => openGoalForm(ui) }, 'Добавить цель')),
  );
}

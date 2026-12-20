import { h } from './dom.js';

const BASIS_OPTIONS = [['', 'Не выбрано'], ['net', 'На руки'], ['gross', 'До налогов']];

export function render(container, state, ui) {
  const current = state.settings.incomeBasis ?? '';
  container.replaceChildren(
    h('h1', {}, 'Настройки'),
    h('label', {}, 'Основа учёта денег',
      h('select', {
        onChange: (e) => ui.store.mutate((d) => { d.settings.incomeBasis = e.target.value || null; }),
      }, BASIS_OPTIONS.map(([v, l]) => h('option', { value: v, selected: v === current }, l)))));
}

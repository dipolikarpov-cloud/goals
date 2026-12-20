import { h } from './dom.js';

export function render(container, state, ui) {
  container.replaceChildren(h('h1', {}, 'Стратегия'));
}

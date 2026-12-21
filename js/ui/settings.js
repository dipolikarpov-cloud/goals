import { h, menu, confirmDialog, toast } from './dom.js';
import { openForm } from './goalForm.js';
import { moveItem } from '../selectors.js';
import { uid } from '../ids.js';
import { areaColor, nextAreaColor } from '../schema.js';
import { exportBackup, pickBackupFile, parseBackup, importConfirmText } from '../io/backup.js';


const nextOrder = (items) => items.reduce((m, x) => Math.max(m, x.order + 1), 0);
const byId = (list, id) => list.find((x) => x.id === id);

function openAreaForm(ui, area = null) {
  openForm({
    title: area ? 'Переименовать область' : 'Новая область',
    fields: [{ name: 'name', label: 'Название', required: true }],
    values: { name: area?.name ?? '' },
    onSave: ({ name }) => ui.store.mutate((d) => {
      if (area) byId(d.areas, area.id).name = name;
      else d.areas.push({ id: uid('a'), name, color: nextAreaColor(d.areas), archived: false, order: nextOrder(d.areas.filter((a) => !a.archived)) });
    }),
  });
}

async function removeArea(ui, state, area) {
  const used = state.tasks.filter((t) => t.areaId === area.id).length;
  if (used) {
    const text = `У области «${area.name}» есть задачи (${used}). Удалить её нельзя. Архивировать?`;
    if (await confirmDialog(text, { okLabel: 'Архивировать' })) setArchived(ui, area.id, true);
    return;
  }
  if (!(await confirmDialog(`Удалить область «${area.name}»?`, { danger: true, okLabel: 'Удалить' }))) return;
  ui.store.mutate((d) => { d.areas = d.areas.filter((a) => a.id !== area.id); });
}

function setArchived(ui, id, archived) {
  ui.store.mutate((d) => {
    const a = byId(d.areas, id);
    a.archived = archived;
    // при возврате из архива область встаёт в конец активного списка
    if (!archived) a.order = nextOrder(d.areas.filter((x) => !x.archived && x.id !== id));
  });
}

function areaRow(ui, state, area, siblingsOf, archived) {
  const items = [['Переименовать', () => openAreaForm(ui, area)]];
  if (archived) items.push(['Вернуть', () => setArchived(ui, area.id, false)]);
  else items.push(['Архивировать', () => setArchived(ui, area.id, true)]);
  items.push(['Удалить', () => removeArea(ui, state, area), true]);
  const arrows = archived ? null : h('span', { class: 'arrows' },
    h('button', { class: 'icon', 'aria-label': 'Выше: ' + area.name, onClick: () => ui.store.mutate((d) => moveItem(siblingsOf(d), area.id, -1)) }, '↑'),
    h('button', { class: 'icon', 'aria-label': 'Ниже: ' + area.name, onClick: () => ui.store.mutate((d) => moveItem(siblingsOf(d), area.id, 1)) }, '↓'));
  // Нативный выбор цвета, оформленный кружком: на iPhone открывает системную палитру.
  const swatch = h('input', {
    type: 'color', class: 'swatch', value: areaColor(area), 'aria-label': 'Цвет области ' + area.name,
    onChange: (e) => ui.store.mutate((d) => { byId(d.areas, area.id).color = e.target.value; }),
  });
  return h('div', { class: 'area-row' },
    swatch,
    h('span', { class: 'grow' + (archived ? ' muted' : '') }, area.name),
    arrows,
    menu('area:' + area.id, items));
}

function areasBlock(state, ui) {
  const active = state.areas.filter((a) => !a.archived).sort((a, b) => a.order - b.order);
  const archived = state.areas.filter((a) => a.archived).sort((a, b) => a.order - b.order);
  const activeOf = (d) => d.areas.filter((a) => !a.archived);
  return h('section', { class: 'card' },
    h('h2', {}, 'Области'),
    active.length ? active.map((a) => areaRow(ui, state, a, activeOf, false)) : h('p', { class: 'muted' }, 'Областей пока нет'),
    h('div', { class: 'actions-row' }, h('button', { onClick: () => openAreaForm(ui) }, '+ Область')),
    archived.length ? h('div', { class: 'archived' },
      h('h3', { class: 'muted' }, `Архив (${archived.length})`),
      archived.map((a) => areaRow(ui, state, a, activeOf, true))) : null);
}

async function importBackup(ui) {
  const file = await pickBackupFile();
  if (!file) return;
  let next;
  try {
    next = parseBackup(await file.text());
  } catch (e) {
    toast(e.message, 6000);
    return;
  }
  if (!(await confirmDialog(importConfirmText(next), { danger: true, okLabel: 'Заменить' }))) return;
  ui.store.replaceState(next);
  toast('Данные импортированы');
}

/** Заменяет только цели, этапы и поступления исходными (из seed). Задачи и области не трогает. */
async function resetGoals(ui) {
  const text = 'Заменить цели, этапы и поступления исходными? Задачи и области останутся.';
  if (!(await confirmDialog(text, { danger: true, okLabel: 'Сбросить' }))) return;
  let seed;
  try {
    seed = await ui.store.loadSeed();
  } catch {
    toast('Не удалось загрузить исходные цели', 5000);
    return;
  }
  ui.store.mutate((d) => { d.goals = seed.goals; d.stages = seed.stages; d.incomes = seed.incomes; });
  toast('Цели сброшены к исходным');
}

function goalsBlock(ui) {
  return h('section', { class: 'card' },
    h('h2', {}, 'Цели'),
    h('p', { class: 'muted' }, 'Исходные цели из приложения. Задачи и области при сбросе сохраняются.'),
    h('div', { class: 'actions-row' },
      h('button', { class: 'danger', onClick: () => resetGoals(ui) }, 'Сбросить к исходным целям')));
}

function syncBlock(ui) {
  const sync = ui.sync;
  const cfg = sync.getConfig();
  const msg = h('p', { class: 'muted' });
  const f = {};
  const field = (name, label, type = 'text') => {
    f[name] = h('input', { type, value: name === 'token' ? '' : cfg[name], autocomplete: 'off', placeholder: name === 'token' ? (sync.hasToken() ? 'Токен сохранён' : '') : null });
    return h('label', {}, label, f[name]);
  };
  const patch = () => {
    const p = { owner: f.owner.value.trim(), repo: f.repo.value.trim(), branch: f.branch.value.trim(), path: f.path.value.trim() };
    if (f.token.value.trim()) p.token = f.token.value.trim();
    return p;
  };
  const check = async () => {
    msg.textContent = 'Проверяю…';
    try {
      const r = await sync.check(patch());
      msg.textContent = r.exists ? `Файл найден, изменён ${r.updatedAt}` : 'Файла нет, будет создан';
    } catch (e) { msg.textContent = e.message; }
  };
  return h('section', { class: 'card' },
    h('h2', {}, 'Синхронизация'),
    h('p', { class: 'muted' }, 'GitHub → Settings → Developer settings → Fine-grained tokens → Only select repositories: goals-data → Contents: Read and write.'),
    field('owner', 'Владелец'), field('repo', 'Репозиторий'), field('branch', 'Ветка'), field('path', 'Путь к файлу'),
    field('token', 'Токен', 'password'),
    h('div', { class: 'actions-row' },
      h('button', { onClick: check }, 'Проверить подключение'),
      h('button', { class: 'primary', onClick: () => { sync.configure(patch()); f.token.value = ''; msg.textContent = 'Сохранено'; sync.syncNow(); } }, 'Сохранить'),
      h('button', { onClick: () => { sync.forgetToken(); msg.textContent = 'Токен удалён'; } }, 'Забыть токен')),
    msg);
}

function backupBlock(state, ui) {
  return h('section', { class: 'card' },
    h('h2', {}, 'Резервная копия'),
    h('p', { class: 'muted' }, 'Экспорт сохраняет цели, задачи и поступления в файл JSON. Настройки синхронизации в файл не входят.'),
    h('div', { class: 'actions-row' },
      h('button', { onClick: () => exportBackup(state) }, 'Экспорт'),
      h('button', { onClick: () => importBackup(ui) }, 'Импорт')));
}

function lockBlock(ui) {
  return h('section', { class: 'card' },
    h('h2', {}, 'Код для «Стратегии»'),
    h('p', { class: 'muted' }, 'Код из 6 цифр хранится только на этом устройстве.'),
    h('div', { class: 'actions-row' }, h('button', { onClick: () => { ui.lock.startChange(); ui.goToStrategy(); } }, 'Сменить код')));
}

export function render(container, state, ui) {
  container.replaceChildren(
    ...(ui.lock.isUnlocked()
      ? [goalsBlock(ui), lockBlock(ui)]
      : [h('section', { class: 'card' }, h('h2', {}, 'Цели и код'),
        h('p', { class: 'muted' }, 'Сброс целей, смена кода и резервная копия доступны после входа в «Стратегию» по коду.'))]),
    areasBlock(state, ui),
    syncBlock(ui),
    ui.lock.isUnlocked() ? backupBlock(state, ui) : null,
    h('p', { class: 'muted version' }, `Версия ${ui.version}`));
}

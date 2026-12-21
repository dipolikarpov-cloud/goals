export const SCHEMA_VERSION = 6;

export function emptyState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    settings: { appTitle: 'Цели', incomeBasis: null },
    areas: [], goals: [], stages: [], incomes: [], tasks: [],
    occurrences: {},
  };
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Тип поля: 's' строка, 'n' число, 'i' целое, 'b' булево, 'd' дата YYYY-MM-DD,
// суффикс '?' — допускает null, массив — допустимые значения (enum).
// Второй элемент пары — значение по умолчанию (поле можно не передавать).
function checkType(v, t) {
  if (Array.isArray(t)) return t.includes(v);
  if (t.endsWith('?')) return v === null || checkType(v, t.slice(0, -1));
  switch (t) {
    case 's': return typeof v === 'string';
    case 'n': return typeof v === 'number' && Number.isFinite(v);
    case 'i': return Number.isInteger(v);
    case 'b': return typeof v === 'boolean';
    case 'd': return typeof v === 'string' && DATE_RE.test(v);
    default: return false;
  }
}

function clean(obj, spec, where) {
  if (!isObj(obj)) throw new Error(`${where}: ожидался объект`);
  const out = {};
  for (const [key, [type, def]] of Object.entries(spec)) {
    let v = obj[key];
    if (v === undefined) {
      if (def === undefined) throw new Error(`${where}: нет поля «${key}»`);
      v = def;
    }
    if (!checkType(v, type)) throw new Error(`${where}: поле «${key}» имеет неверный тип`);
    out[key] = v;
  }
  return out;
}

/** Массив строк (id отмеченных подзадач); отсутствие поля — пустой массив. */
function strings(v, where) {
  if (v === undefined) return [];
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) throw new Error(`${where}: ожидался массив строк`);
  return [...v];
}

function list(arr, where, fn) {
  if (!Array.isArray(arr)) throw new Error(`${where}: ожидался массив`);
  return arr.map((x, i) => fn(x, `${where}[${i}]`));
}

const STATUSES = ['active', 'done', 'partial', 'postponed'];
const SOURCES = ['salary', 'bonus', 'freelance', 'other'];

const AREA = { id: ['s'], name: ['s'], color: ['s', ''], archived: ['b', false], order: ['i', 0] };

// Цвета областей по умолчанию: различимы между собой, на светлом и тёмном фоне, не похожи на красный цвет просрочки.
export const AREA_COLORS = ['#3E7CB1', '#E08A1E', '#2E9E6E', '#8E5CC2', '#D6578F', '#1F9AA6', '#A0782D', '#6C7A89'];
export const NO_AREA_COLOR = '#8A857B';
const HEX = /^#[0-9a-f]{6}$/i;
/** Цвет области для календаря и списков; без области или с битым цветом — нейтральный. */
export function areaColor(area) { return area && HEX.test(area.color) ? area.color : NO_AREA_COLOR; }
/** Следующий цвет палитры для новой области: первый не занятый, иначе по кругу. */
export function nextAreaColor(areas) {
  const used = new Set(areas.map((a) => (a.color || '').toLowerCase()));
  return AREA_COLORS.find((c) => !used.has(c.toLowerCase())) ?? AREA_COLORS[areas.length % AREA_COLORS.length];
}
const GROUP = { id: ['s'], title: ['s'], order: ['i', 0] };
const GOAL = {
  id: ['s'], title: ['s'], icon: ['s', ''], outcome: ['s', ''], criterion: ['s', ''], min: ['s', ''], max: ['s', ''],
  note: ['s', ''], resultNote: ['s', ''], status: [STATUSES, 'active'], order: ['i', 0],
};
const SUBTASK = { id: ['s'], title: ['s'] };
const STAGE = {
  id: ['s'], goalId: ['s'], groupId: ['s?', null], title: ['s'], description: ['s', ''], dueHint: ['s', ''],
  optional: ['b', false], done: ['b', false], doneAt: ['s?', null], order: ['i', 0],
};
const INCOME = { id: ['s'], goalId: ['s'], date: ['d'], amount: ['n'], source: [SOURCES, 'other'], note: ['s', ''] };
const TASK = {
  id: ['s'], title: ['s'], areaId: ['s?', null], goalId: ['s?', null], stageId: ['s?', null], note: ['s', ''],
  start: ['d'], repeat: [['none', 'weekly', 'biweekly', 'monthly'], 'none'],
  monthDay: [null, null], endIndex: ['i?', null], target: ['i?', null], unit: ['s', ''], createdAt: ['s', ''],
};
const OCC = { due: ['d?', null], done: ['b', false], doneAt: ['s?', null], progress: ['n', 0], skipped: ['b', false] };

function cleanMetrics(m, where) {
  if (m === null || m === undefined) return null;
  if (!isObj(m)) throw new Error(`${where}: ожидался объект или null`);
  return {
    columns: list(m.columns, `${where}.columns`, (c, w) => clean(c, { id: ['s'], label: ['s', ''] }, w)),
    rows: list(m.rows, `${where}.rows`, (r, w) => {
      const row = clean(r, { id: ['s'], name: ['s', ''], method: ['s', ''] }, w);
      if (!isObj(r.cells)) throw new Error(`${w}: нет cells`);
      row.cells = {};
      for (const [cid, cell] of Object.entries(r.cells)) {
        row.cells[cid] = clean(cell, { plan: ['s', ''], fact: ['s', ''] }, `${w}.cells.${cid}`);
      }
      return row;
    }),
  };
}

function cleanIncome(inc, where) {
  if (inc === null || inc === undefined) return null;
  const out = clean(inc, { year: ['i'] }, where);
  out.targets = list(inc.targets, `${where}.targets`, (t, w) => {
    const x = clean(t, { id: ['s'], label: ['s', ''], amount: ['n', 0] }, w);
    if (!Array.isArray(t.sources) || !t.sources.every((s) => SOURCES.includes(s))) {
      throw new Error(`${w}: неверное поле «sources»`);
    }
    x.sources = [...t.sources];
    return x;
  });
  return out;
}

function cleanTask(t, where) {
  const { monthDay, ...rest } = TASK;
  const out = clean(t, rest, where);
  const md = t.monthDay ?? null;
  if (!(md === null || md === 'last' || (Number.isInteger(md) && md >= 1 && md <= 31))) {
    throw new Error(`${where}: неверное поле «monthDay»`);
  }
  out.monthDay = md;
  if (out.target !== null && out.target <= 0) throw new Error(`${where}: «target» должен быть > 0`);
  out.subtasks = t.subtasks === undefined ? [] : list(t.subtasks, `${where}.subtasks`, (x, w) => clean(x, SUBTASK, w));
  return out;
}

/** Проверяет типы, отбрасывает неизвестные поля, возвращает чистый объект. */
export function validate(obj) {
  if (!isObj(obj)) throw new Error('Данные: ожидался объект');
  if (!Number.isInteger(obj.schemaVersion)) throw new Error('Данные: нет schemaVersion');
  if (obj.schemaVersion > SCHEMA_VERSION) throw new Error('Данные созданы более новой версией приложения');
  const s = obj.settings;
  if (!isObj(s)) throw new Error('settings: ожидался объект');
  const settings = clean(s, { appTitle: ['s', 'Цели'], incomeBasis: [['net', 'gross', null], null] }, 'settings');
  if (!isObj(obj.occurrences)) throw new Error('occurrences: ожидался объект');
  const occurrences = {};
  for (const [k, v] of Object.entries(obj.occurrences)) {
    occurrences[k] = { ...clean(v, OCC, `occurrences.${k}`), subDone: strings(v.subDone, `occurrences.${k}.subDone`) };
  }
  return {
    schemaVersion: obj.schemaVersion,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    settings,
    areas: list(obj.areas, 'areas', (a, w) => clean(a, AREA, w)),
    goals: list(obj.goals, 'goals', (g, w) => {
      const out = clean(g, GOAL, w);
      out.groups = list(g.groups ?? [], `${w}.groups`, (x, ww) => clean(x, GROUP, ww));
      out.metrics = cleanMetrics(g.metrics, `${w}.metrics`);
      out.income = cleanIncome(g.income, `${w}.income`);
      return out;
    }),
    stages: list(obj.stages, 'stages', (x, w) => clean(x, STAGE, w)),
    incomes: list(obj.incomes, 'incomes', (x, w) => clean(x, INCOME, w)),
    tasks: list(obj.tasks, 'tasks', cleanTask),
    occurrences,
  };
}

// Цепочка миграций: MIGRATIONS[n] переводит vN → vN+1.
// v1 → v2: поля icon, subtasks и subDone подставлены validate по умолчанию; количественные задачи
// больше не ведутся в UI, поэтому target сбрасывается.
const MIGRATIONS = {
  1: (o) => ({ ...o, schemaVersion: 2, tasks: o.tasks.map((t) => ({ ...t, target: null })) }),
  2: v2to3,
  3: (o) => {
    // v3 → v4: областям без цвета — цвета палитры по порядку.
    const sorted = [...o.areas].sort((a, b) => a.order - b.order);
    const color = new Map(sorted.map((a, i) => [a.id, AREA_COLORS[i % AREA_COLORS.length]]));
    return { ...o, schemaVersion: 4, areas: o.areas.map((a) => ({ ...a, color: a.color || color.get(a.id) })) };
  },
  // v4 → v5: исходным областям — цвета по смыслу. Цвет, выбранный пользователем вручную, не трогаем.
  4: (o) => ({
    ...o, schemaVersion: 5,
    areas: o.areas.map((a) => (AREA_MEANING[a.name] && AREA_COLORS.some((c) => c.toLowerCase() === (a.color || '').toLowerCase())
      ? { ...a, color: AREA_MEANING[a.name] } : a)),
  }),
  5: v5to6,
};

// v5 → v6: цель — только название, описание (поле outcome) и этапы с описанием.
// У всех целей убираются критерий, минимум, максимум, заметки, статус, группы и модули (таблица, деньги).
// Исходные этапы удаляются, кроме четырёх этапов цели «Найти девушку»; этапы, добавленные пользователем, остаются.
const V6_DESCRIPTIONS = {
  g_iesjnrf4nr: '1 500 000 ₽ суммарных поступлений за год: зарплата, премии и фриланс с ИИ (вайбкодинг).',
  g_l532jqaifv: 'Защитить диплом бакалавриата и поступить на бюджет в магистратуру МГУ на «Финансовую аналитику».',
  g_se5alcg39c: 'Стать заметно суше (14–15% жира при исходных ~21%) и при этом прибавить в силовых.',
  g_elhxg61ag9: 'Научиться знакомиться и войти в 2028 год в устойчивых отношениях — около трёх месяцев или дольше.',
  g_hwveulnu6a: 'Побывать на концерте. Зависит от бюджета, визы и планов друзей.',
  g_csgj0jy18z: 'Войти в 2028 год с Audi A4. Самый низкий приоритет: концерт важнее машины.',
};
const V6_GIRL_STAGES = ['s_3fk3bps8wq', 's_7hjmy7hnjx', 's_i996bgi0dy', 's_irw0n527ed'];
const V6_DROP_STAGES = new Set(['s_03l7gerp1j', 's_1794uhbnjv', 's_28pxv3dvc6', 's_55t5iz07w1', 's_5apiprcwhf', 's_5ci9vip7dq',
  's_87lmjmudy9', 's_bjnxqghzyr', 's_bvxfd313pb', 's_c32v3sly51', 's_cef6mq8q3f', 's_cozr4dsvsk', 's_cueelimubm', 's_eupcjaladv',
  's_gn7929bu7y', 's_ieebjyer1l', 's_iva9k0uyo6', 's_j4rjpqxvae', 's_ogd1kx5xbh', 's_p7kogbisqr', 's_plbgjecdiz', 's_pswknf85o2',
  's_ta9hpdzbh2', 's_vs8x2j58i5', 's_zeu07uoltp']);
function v5to6(o) {
  const goals = o.goals.map((g) => ({
    ...g,
    outcome: V6_DESCRIPTIONS[g.id] ?? g.outcome,
    criterion: '', min: '', max: '', note: '', resultNote: '', status: 'active',
    groups: [], metrics: null, income: null,
  }));
  const stages = o.stages
    .filter((s) => !V6_DROP_STAGES.has(s.id))
    .map((s) => ({ ...s, groupId: null, dueHint: '', optional: false }));
  // Этапы цели «Найти девушку» — в порядке ТЗ: переписка, свидания, близость, отношения.
  for (const s of stages) {
    const i = V6_GIRL_STAGES.indexOf(s.id);
    if (i >= 0) s.order = i;
  }
  return { ...o, schemaVersion: 6, goals, stages };
}

// Цвета исходных областей по ассоциации.
const AREA_MEANING = {
  'Диплом': '#2F4A8A', // тёмно-синий — академическое, серьёзная наука
  'Подготовка к МГУ': '#7B4FC9', // фиолетовый — амбиции, интеллект
  'Текущая учёба': '#3A9BD9', // голубой — тоже учёба, но лёгкая, повседневная
  'Зал и питание': '#2E9E5B', // зелёный — здоровье, тело, еда
  'Основная работа': '#5E6B7A', // графитовый — офис, рутина, стабильность
  'Вайбкодинг и фриланс': '#C9921A', // золотой — деньги, путь к цели по доходу
  'Знакомства и отношения': '#E0559A', // розовый — романтика
  'Друзья': '#EE7B30', // оранжевый — тепло, веселье
};

// v2 → v3: цели нумеруются вместо иконок; короткие названия и новый порядок исходных целей.
// Переименование — только если пользователь не менял название; порядок — только если все исходные цели на месте.
const V3_TITLES = {
  'Найти девушку и построить отношения': 'Найти девушку',
  'Заработать 1,5 млн ₽ за 2027 год': 'Заработать 1,5 млн ₽',
};
const V3_ORDER = ['g_iesjnrf4nr', 'g_l532jqaifv', 'g_se5alcg39c', 'g_elhxg61ag9', 'g_hwveulnu6a', 'g_csgj0jy18z'];
function v2to3(o) {
  const goals = o.goals.map((g) => ({ ...g, icon: '', title: V3_TITLES[g.title] ?? g.title }));
  if (V3_ORDER.every((id) => goals.some((g) => g.id === id))) {
    const rest = goals.filter((g) => !V3_ORDER.includes(g.id)).sort((a, b) => a.order - b.order);
    [...V3_ORDER.map((id) => goals.find((g) => g.id === id)), ...rest].forEach((g, i) => { g.order = i; });
  }
  return { ...o, schemaVersion: 3, goals };
}

export function migrate(obj) {
  let cur = obj;
  while (cur.schemaVersion < SCHEMA_VERSION) {
    const step = MIGRATIONS[cur.schemaVersion];
    if (!step) throw new Error(`Нет миграции с версии ${cur.schemaVersion}`);
    cur = step(cur);
  }
  return cur;
}

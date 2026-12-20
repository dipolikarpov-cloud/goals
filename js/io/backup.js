import { validate, migrate } from '../schema.js';
import { todayMSK } from '../dates.js';
import { h } from '../ui/dom.js';

// Чистые функции (без DOM), их тестирует tests/backup.test.mjs.

/** Текст резервной копии: только state. Настройки sync (токен и т.п.) сюда не попадают. */
export function backupJSON(state) {
  return JSON.stringify(state, null, 2);
}

/** Разбирает и проверяет текст копии. Бросает Error с понятным текстом; данные не меняет. */
export function parseBackup(text) {
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Файл повреждён: это не JSON');
  }
  try {
    return migrate(validate(json));
  } catch (e) {
    throw new Error(`Файл не похож на резервную копию «Цели»: ${e.message}`);
  }
}

/** Сводка для диалога подтверждения импорта. */
export function summarize(state) {
  return {
    goals: state.goals.length,
    stages: state.stages.length,
    tasks: state.tasks.length,
    incomes: state.incomes.length,
  };
}

export function importConfirmText(state) {
  const s = summarize(state);
  return `Цели: ${s.goals}, этапы: ${s.stages}, задачи: ${s.tasks}, поступления: ${s.incomes}. Заменить текущие данные?`;
}

// DOM-часть.

/** Скачивает копию текущего состояния. */
export function exportBackup(state) {
  const blob = new Blob([backupJSON(state)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: `goals-backup-${todayMSK()}.json` });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Открывает выбор файла. Возвращает Promise<File | null>.
 * Input создаётся заново при каждом вызове, поэтому один и тот же файл можно выбрать повторно.
 */
export function pickBackupFile() {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: 'application/json,.json' });
    input.addEventListener('change', () => resolve(input.files[0] ?? null));
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}


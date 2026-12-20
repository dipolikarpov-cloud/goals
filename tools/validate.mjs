// Проверка файла состояния: node tools/validate.mjs <path/to/state.json>
import { readFileSync } from 'node:fs';
import { validate } from '../js/schema.js';

const path = process.argv[2];
if (!path) {
  console.error('Использование: node tools/validate.mjs <path/to/state.json>');
  process.exit(2);
}

try {
  const data = validate(JSON.parse(readFileSync(path, 'utf8')));
  console.log(`OK: целей ${data.goals.length}, этапов ${data.stages.length}, областей ${data.areas.length}`);
} catch (e) {
  console.error(`Ошибка: ${e.message}`);
  process.exit(1);
}

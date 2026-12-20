# T04 — Движок повторов и мутации задач

Только логика, без UI. Читать: SPEC §7. ARCHITECTURE §3 (tasks, occurrences), §6.

## Сделать
1. `js/recurrence.js` — чистые функции из §6: `baseDate`, `occurrence`, `listOccurrences`, `listOverdue`, а также `repeatLabel(task)` → «каждую неделю» / «раз в две недели» / «каждый месяц, 15-го» / «каждый месяц, в последний день» / "".
2. Чистые функции-мутации над черновиком состояния (тоже в `recurrence.js` или `js/taskOps.js`): `createTask(draft, fields)`, `updateTaskFields(draft, taskId, fields)` (на всю серию), `setDone`, `setProgress`, `moveOne`, `moveFuture`, `deleteOne`, `deleteFuture`, `deleteSeries`. Все записи `occurrences` создаются и чистятся по §3.
3. `tests/recurrence.test.mjs`:
   - разовая задача: один экземпляр; попадает в просрочку на следующий день после дедлайна, но не в сам день;
   - monthly, monthDay = 'last', старт 31.01.2027: даты 31.01, 28.02, 31.03, 30.04;
   - monthly, monthDay = 31: 31.01 → 28.02 → 31.03;
   - biweekly: шаг 14 дней, `listOccurrences` недели содержит 0 или 1 экземпляр;
   - количественная: progress 40 из 40 → done; 39 → не done; январский done не влияет на февральский;
   - moveOne переносит экземпляр в другой диапазон, и он виден там (а не на старой дате);
   - moveFuture(n = 3): экземпляры 0–2 у старой серии, выполненные сохранены, новая серия начинается с новой даты;
   - deleteOne скрывает экземпляр; deleteSeries удаляет записи;
   - endIndex ограничивает серию;
   - `listOverdue` не включает выполненные и skipped.

## Готово, когда
- `node --test tests/` зелёный, функции не используют DOM и `Date` в локальной зоне (только `dates.js`).

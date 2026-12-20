# ARCHITECTURE

## 1. Стек
- Чистые HTML, CSS и JS (ES-модули). **Без сборки, фреймворков, npm и CDN.**
- Хостинг — GitHub Pages из ветки `main`, корень репозитория. Адрес: `https://dipolikarpov-cloud.github.io/goals/`. Все пути **относительные** (`./js/main.js`).
- PWA: `manifest.webmanifest` и `sw.js` для офлайн-работы.
- Тесты чистой логики — `node --test tests/` (Node 20, встроенный раннер). Модули `dates.js`, `recurrence.js`, `schema.js` и `selectors.js` не трогают DOM, поэтому импортируются в Node.

## 2. Структура файлов
```
index.html              оболочка, <meta CSP>, подключает css/app.css и js/main.js
manifest.webmanifest
sw.js
data/seed.json          исходные цели (schemaVersion 2), грузятся при пустом состоянии (T11)
icons/                  icon-180.png (apple-touch-icon), icon-192.png, icon-512.png
css/app.css
js/
  main.js               инициализация, шапка, вкладки, перерисовка по store.subscribe
  store.js              состояние: load/save/mutate/subscribe, флаг dirty для sync
  schema.js             SCHEMA_VERSION, emptyState(), migrate(), validate()
  ids.js                uid(prefix)
  dates.js              даты по Москве (§5)
  recurrence.js         экземпляры повторяющихся задач (§6)
  selectors.js          производные данные: счётчики целей, суммы денег, списки тактики
  ui/dom.js             h(), openDialog(), confirmDialog(), toast()
  ui/strategy.js        список целей
  ui/goalCard.js        карточка, этапы, группы
  ui/goalForm.js        форма цели и этапа
  ui/metrics.js         модуль «таблица показателей»
  ui/income.js          модуль «учёт денег»
  ui/tactics.js         неделя/месяц, список, просрочка
  ui/calendar.js        сетка месяца
  ui/taskForm.js        форма задачи и карточка задачи
  ui/settings.js        области, основа учёта, sync, экспорт/импорт
  sync/github.js        GitHub Contents API (§7)
  io/backup.js          экспорт и импорт JSON
tests/
  dates.test.mjs
  recurrence.test.mjs
  selectors.test.mjs
```

## 3. Модель данных (`schemaVersion: 2`)
Одно JSON-состояние. Все id — строки вида `g_x8k2…` из `uid(prefix)`: префикс + 10 символов из `crypto.getRandomValues`. Даты — строки `YYYY-MM-DD`, моменты времени — ISO-строки.

```json
{
  "schemaVersion": 2,
  "updatedAt": "2027-01-05T10:00:00.000Z",
  "settings": {
    "appTitle": "Цели",
    "incomeBasis": null
  },
  "areas": [
    { "id": "a_…", "name": "Область A", "archived": false, "order": 0 }
  ],
  "goals": [
    {
      "id": "g_…",
      "title": "Цель A",
      "icon": "🎓",
      "outcome": "Короткий ожидаемый итог",
      "criterion": "Критерий итогового результата",
      "min": "Минимум (текст, может быть пустым)",
      "max": "Максимум (текст, может быть пустым)",
      "note": "",
      "resultNote": "",
      "status": "active",
      "order": 0,
      "groups": [ { "id": "sg_…", "title": "Направление 1", "order": 0 } ],
      "metrics": null,
      "income": null
    }
  ],
  "stages": [
    {
      "id": "s_…",
      "goalId": "g_…",
      "groupId": null,
      "title": "Этап 1",
      "description": "1–2 предложения о результате",
      "dueHint": "Январь–февраль",
      "optional": false,
      "done": false,
      "doneAt": null,
      "order": 0
    }
  ],
  "incomes": [
    { "id": "i_…", "goalId": "g_…", "date": "2027-01-25", "amount": 60000, "source": "salary", "note": "" }
  ],
  "tasks": [
    {
      "id": "t_…",
      "title": "Задача",
      "areaId": null,
      "goalId": null,
      "stageId": null,
      "note": "",
      "start": "2027-01-31",
      "repeat": "none",
      "monthDay": null,
      "endIndex": null,
      "target": null,
      "unit": "",
      "subtasks": [ { "id": "st_…", "title": "Этап задачи" } ],
      "createdAt": "…"
    }
  ],
  "occurrences": {
    "t_…#0": { "due": null, "done": false, "doneAt": null, "progress": 0, "skipped": false, "subDone": [] }
  }
}
```

Значения полей:
- `goal.status`: `active` | `done` | `partial` | `postponed` → «В работе» / «Выполнена» / «Частично выполнена» / «Отложена».
- `goal.metrics`: `null` или
  `{ "columns": [{ "id": "mc_…", "label": "Старт" }], "rows": [{ "id": "mr_…", "name": "Показатель", "method": "", "cells": { "mc_…": { "plan": "", "fact": "" } } }] }`.
  Первый столбец по смыслу — исходный уровень. Порядок столбцов и строк задаётся порядком в массивах.
- `goal.income`: `null` или `{ "year": 2027, "targets": [{ "id": "it_…", "label": "Общий доход", "amount": 100000, "sources": ["salary","bonus","freelance","other"] }] }`.
- `income.source`: `salary` | `bonus` | `freelance` | `other` → «Зарплата» / «Премия» / «Фриланс» / «Другое».
- `settings.incomeBasis`: `null` | `"net"` | `"gross"` → «Не выбрано» / «На руки» / «До налогов».
- `stage.groupId`: `null` — этап вне группы (показывается первым), иначе id из `goal.groups`.
- `task.repeat`: `none` | `weekly` | `biweekly` | `monthly`. `task.monthDay`: для `monthly` — число 1–31 (по умолчанию день из `start`) или `"last"`, иначе `null`.
- `task.endIndex`: `null` — бесконечная серия, иначе индекс последнего экземпляра включительно.
- `task.target`: в v2 не используется UI (количественные задачи сняты, T11); миграция v1 → v2 ставит `null`. `unit` — свободный текст, тоже не используется в UI.
- `goal.icon`: эмодзи перед названием цели, по умолчанию `""`.
- `task.subtasks`: этапы задачи `[{ id: "st_…", title }]`, порядок — порядок добавления. Главная отметка задачи от них не зависит.
- `occurrence.subDone`: id выполненных этапов этого экземпляра (у каждого повтора свои отметки).
- `occurrences`: ключ `${taskId}#${n}`. Запись появляется только если у экземпляра есть состояние. Нет записи — значит `{ due: null, done: false, progress: 0, skipped: false }`. `due` ≠ null — перенос этого экземпляра. `skipped: true` — экземпляр удалён.

Правила целостности:
- Удаление цели удаляет её этапы и поступления. У задач `goalId` и `stageId` становятся `null`, а сами задачи остаются. Перед удалением — подтверждение с перечнем последствий.
- Удаление этапа: у задач `stageId = null`. Удаление группы: у её этапов `groupId = null`.
- Удаление серии задачи удаляет её записи из `occurrences`.
- Порядок элементов хранится в поле `order` (целые числа). Перестановка — кнопками ↑↓, без drag-and-drop.

## 4. Store (`store.js`)
- `localStorage['goals.state']` — состояние, `localStorage['goals.sync']` — настройки sync (§7). Ключи раздельные: токен никогда не попадает в состояние, экспорт и sync-файл.
- API: `getState()`, `mutate(fn)` (fn меняет черновик: `structuredClone`, затем `fn(draft)`; потом `updatedAt = now`, сохранение, `dirty = true`, уведомление подписчиков), `replaceState(next, {fromRemote})`, `subscribe(cb)`.
- При загрузке: `migrate(validate(json))`. Если данных нет — `emptyState()`. Если данные повреждены — сохранить копию в `goals.state.broken`, начать с `emptyState()` и показать toast.
- `migrate` прогоняет цепочку `v1→v2→…` по `schemaVersion`. v1 → v2: `target` задач сбрасывается в `null` (поля `icon`, `subtasks`, `subDone` подставляет `validate`).
- Пустое состояние (нет целей и задач) при старте: `init()` загружает `data/seed.json` (validate → migrate), сохраняет и ставит `goals.pristine = '1'`. Флаг снимается при первом изменении или замене данными с сервера. Пока флаг стоит, синхронизация заменяет состояние версией с сервера без диалога конфликта. «Сбросить к исходным целям» (Настройки) заменяет только `goals`, `stages`, `incomes`.
- UI перерисовывает активную вкладку целиком на каждое изменение (данных мало). Раскрытые карточки, выбранный период и фильтр дня хранятся в отдельном объекте `ui` в памяти, не в state.

## 5. Даты (`dates.js`)
- `todayMSK()` → `YYYY-MM-DD` через `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' })`.
- Арифметика только через `Date.UTC` и `getUTC*` (никакого локального времени): `addDays(d, n)`, `diffDays(a, b)` (b − a в днях), `addMonthsClamped(d, n, monthDay)`, `lastDayOfMonth(y, m)`, `startOfWeek(d)` (понедельник), `monthGrid(y, m)` (недели Пн–Вс, включая хвосты соседних месяцев).
- `formatShort(d)` → «пн, 12 янв», `formatMonth(y, m)` → «Январь 2027».
- `relativeLabel(due, today, done)` → «Выполнено» | «Сегодня» | «Завтра» | «Осталось N дней» | «Просрочено на N дней» с правильным склонением `plural(n, ['день','дня','дней'])`.

## 6. Повторы (`recurrence.js`, чистые функции)
- `baseDate(task, n)`:
  - `none` → только n = 0 → `start`;
  - `weekly` → `start + 7n`, `biweekly` → `start + 14n`;
  - `monthly` → месяц `start` + n, день = `monthDay === 'last'` ? последний день : `min(monthDay, последний день)`.
- `occurrence(state, task, n)` → `{ key, taskId, n, due, done, doneAt, progress, skipped }`, где `due = rec.due ?? baseDate(task, n)`.
- `listOccurrences(state, from, to)` — все непропущенные экземпляры с `due` в `[from, to]`. Кандидаты: все n ≥ 0, пока `baseDate ≤ to` (и n ≤ endIndex), плюс n из записей `occurrences` этой задачи с непустым `due` (экземпляр могли перенести в диапазон извне).
- `listOverdue(state, today)` — все незакрытые непропущенные экземпляры с `due < today` (кандидаты так же, до `today − 1`).
- Операции (в store-мутациях, через функции из recurrence.js):
  - `setDone(key, bool)`. Для количественной задачи `true` ставит `progress = target`.
  - `setProgress(key, v)`: `done = v >= target`, при переходе в done ставит `doneAt`.
  - `moveOne(key, date)`: `rec.due = date`.
  - `moveFuture(task, n, date)`: если n = 0, то `task.start = date` и удаляются невыполненные записи серии. Иначе `task.endIndex = n − 1`, создаётся копия серии с новым id, `start = date`, `endIndex` = прежний остаток (или null), и удаляются невыполненные записи старой серии с индексом ≥ n. Выполненные записи остаются.
  - `deleteOne(key)`: `rec.skipped = true`. `deleteFuture(task, n)`: как `moveFuture`, но без новой серии (при n = 0 — удаление всей серии).
- Для `none` вопрос «только этот / этот и следующие» не задаётся.

## 7. Синхронизация (`sync/github.js`)
- `localStorage['goals.sync'] = { owner, repo, branch: "main", path: "data/state.json", token, lastSha, lastSyncAt, dirty }`. По умолчанию owner = `dipolikarpov-cloud`, repo = `goals-data`.
- API: `GET https://api.github.com/repos/{owner}/{repo}/contents/{path}?ref={branch}` и `PUT` того же адреса с `{ message, content, sha, branch }`. Заголовки: `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`.
- Base64 с UTF-8 (кириллица): кодирование `TextEncoder` → bytes → `btoa`, декодирование `atob` → bytes → `TextDecoder`. Голый `btoa(str)` нельзя.
- Алгоритм:
  - **Pull при старте и при возврате в приложение** (`visibilitychange`): GET. Если 404 и `dirty` — первичный push. Если remote sha ≠ `lastSha`: при `!dirty` — `replaceState(remote, {fromRemote:true})`, при `dirty` — диалог конфликта.
  - **Push после изменений:** debounce 3 с, затем PUT с `sha = lastSha`. Успех → `lastSha` из ответа, `dirty = false`. 409/422 (sha устарел) → GET и диалог конфликта.
  - **Диалог конфликта:** «На сервере другая версия (изменена <updatedAt>). Взять с сервера / Оставить мою и перезаписать сервер».
  - Нет сети или 5xx → индикатор «не синхронизировано», повтор при следующем изменении или возврате в приложение. 401/403 → сообщение «Проверьте токен».
- Индикатор в шапке: ✓ синхронизировано / ⟳ идёт / ● есть несохранённое на сервере / ⚠ ошибка (тап — подробности).
- Коммиты в goals-data: сообщение `sync: <ISO>`.

## 8. PWA
- `index.html`: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style: default`, `<link rel="apple-touch-icon" href="icons/icon-180.png">`, `theme-color`.
- manifest: `start_url: "./"`, `scope: "./"`, `display: "standalone"`, иконки 192 и 512.
- `sw.js`: константа `VERSION`, precache оболочки (index, css, все js, иконки). Стратегия network-first с откатом на кэш для файлов своего origin. Запросы к `api.github.com` не кэшировать и не перехватывать. При каждом релизе поднимать `VERSION`.
- CSS: `padding: env(safe-area-inset-*)`, `font: -apple-system, system-ui`, поля ввода `font-size: 16px`, кнопки высотой от 44px.

## 9. UI-соглашения
- `h(tag, attrs, ...children)` создаёт элементы. Строковые дети — через `textContent`. Атрибуты `on*` навешиваются как listeners.
- Модальные окна — `<dialog>` (`showModal()`, Esc закрывает, фокус на первом поле). `confirmDialog(text, {danger})` возвращает Promise<boolean>.
- Цвета: фон `#F7F7F5`, карточки `#FFFFFF`, текст `#1F2328`, вторичный `#6B7280`, акцент `#2F6FEB`, просрочка `#D93025`, успех `#1A7F37`. Используются CSS-переменные.
- Чекбоксы — нативные `<input type="checkbox">`, увеличенные до 24px, с `<label>`.

## 10. Безопасность
- В публичном репозитории нет личных данных (включая тесты и фикстуры).
- CSP в `<meta>`: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://api.github.com; manifest-src 'self'; base-uri 'none'; form-action 'none'`. Никаких inline-скриптов и стилей в атрибутах `style="…"`. Динамические стили — через `el.style.setProperty`: CSSOM-присваивание не блокируется CSP.
- Пользовательский текст — только через `textContent`. Импорт и pull проходят `validate()`: проверяются типы полей, неизвестные поля отбрасываются, при ошибке показывается сообщение без применения.
- Токен: fine-grained PAT **только на репозиторий goals-data**, права Contents: Read and write, срок — 1 год. Поле `type="password"`, кнопка «Забыть токен». Токен не логируется и не входит в экспорт.

# T01 — Каркас, store, даты

Читать: ARCHITECTURE §1–5, §8 (только про viewport и CSS), §9, §10.

## Сделать
1. `index.html`: мета-теги из §8 (без manifest и SW — это T07), CSP из §10, `<link>` на `css/app.css`, `<script type="module" src="./js/main.js">`, контейнеры `#header` и `#view`.
2. `css/app.css`: CSS-переменные цветов из §9, базовая типографика, safe-area, кнопки и поля (44px и 16px), карточки, чекбоксы 24px, вкладки в шапке, утилиты `.muted` и `.danger`, стили `<dialog>`.
3. `js/ids.js`: `uid(prefix)`.
4. `js/schema.js`: `SCHEMA_VERSION = 1`, `emptyState()` (пустые массивы, `occurrences: {}`, `settings: { appTitle: 'Цели', incomeBasis: null }`), `validate(obj)` (бросает `Error` с понятным текстом; проверяет типы полей §3; неизвестные поля отбрасывает; возвращает чистый объект), `migrate(obj)`.
5. `js/store.js` по §4. `localStorage` передаётся параметром `createStore(storage)`, чтобы модуль можно было тестировать.
6. `js/dates.js` по §5.
7. `js/ui/dom.js`: `h`, `openDialog(contentEl, {title})` → `{ close }`, `confirmDialog`, `toast(text)`.
8. `js/main.js`: шапка (название из settings, вкладки «Стратегия»/«Тактика», кнопка ⚙). Пока заглушки видов: `ui/strategy.js`, `ui/tactics.js` и `ui/settings.js` экспортируют `render(container, state, ui)` и показывают заголовок. Последняя открытая вкладка запоминается в `localStorage['goals.ui.tab']`.
9. Тесты: `tests/dates.test.mjs` (todayMSK в формате YYYY-MM-DD; addDays через границы месяца и года; diffDays; addMonthsClamped: 31 янв → 28 фев → 31 мар при monthDay = 31, високосный 2028; startOfWeek для воскресенья; monthGrid для февраля 2027; relativeLabel для всех вариантов и склонения 1, 2, 5, 11, 21, 22) и `tests/schema.test.mjs` (emptyState проходит validate; битый объект бросает ошибку).

## Готово, когда
- `node --test tests/` зелёный.
- На `localhost:8000` вкладки переключаются, после перезагрузки открыта та же вкладка, в консоли нет ошибок CSP.
- При ширине 375px нет горизонтального скролла.

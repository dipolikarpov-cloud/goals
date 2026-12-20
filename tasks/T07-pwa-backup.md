# T07 — PWA, иконки, экспорт/импорт

Читать: ARCHITECTURE §8, §10, §4 (validate). SPEC §9.

## Сделать
1. Иконки `icons/icon-180.png`, `icon-192.png`, `icon-512.png`: акцентный фон `#2F6FEB`, белая галочка или мишень, без текста. Сгенерируй скриптом (например, Python без сторонних библиотек: модули `zlib` и `struct` пишут PNG). Скрипт положи в `tools/make-icons.py`.
2. `manifest.webmanifest` по §8: name «Цели», short_name «Цели», `lang: "ru"`, цвета из §9. Подключить в `index.html` вместе с apple-touch-icon.
3. `sw.js` по §8, регистрация в `main.js` (`navigator.serviceWorker.register('./sw.js')`, только если не localhost или есть `?sw=1`). Добавить в CSP `worker-src 'self'`, если нужно.
4. `js/io/backup.js` и раздел «Резервная копия» в настройках:
   - «Экспорт» — скачать `goals-backup-YYYY-MM-DD.json` (только state, без `goals.sync`).
   - «Импорт» — `<input type="file" accept="application/json">` → `validate` + `migrate` → диалог «Цели: N, этапы: N, задачи: N, поступления: N. Заменить текущие данные?» → `replaceState`. При ошибке — понятное сообщение, данные не меняются.
5. В настройках внизу — версия приложения (константа `APP_VERSION` в `main.js`, совпадает с `VERSION` в `sw.js`).

## Готово, когда
- В Chrome DevTools → Application манифест без ошибок, SW активен, после отключения сети приложение открывается.
- Экспорт и импорт обратно дают те же данные. Импорт битого файла ничего не ломает.
- Приложение опубликовано на GitHub Pages и открывается по адресу из README (Pages уже включён архитектором; проверь, что после push сайт обновился).

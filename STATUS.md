# STATUS

Исполнитель берёт первую задачу со статусом `todo`. Порядок важен: каждая задача опирается на предыдущие.

| # | Задача | Рекоменд. модель | Статус | Отчёт |
|---|---|---|---|---|
| T01 | [Каркас, store, даты](tasks/T01-core.md) | Sonnet | done | [отчёт](reports/T01.md) |
| T02 | [Стратегия: цели, группы, этапы](tasks/T02-strategy.md) | Haiku | done | [отчёт](reports/T02.md) |
| T03 | [Модули: таблица показателей и деньги](tasks/T03-modules.md) | Haiku | done | [отчёт](reports/T03.md) |
| T04 | [Движок повторов и мутации задач](tasks/T04-recurrence.md) | Sonnet | done | [отчёт](reports/T04.md) |
| T05 | [Тактика: список, форма, просрочка](tasks/T05-tactics.md) | Sonnet | done | [отчёт](reports/T05.md) |
| T06 | [Календарь месяца, области, связь с целями](tasks/T06-calendar-areas.md) | Haiku | done | [отчёт](reports/T06.md) |
| T07 | [PWA, иконки, экспорт/импорт](tasks/T07-pwa-backup.md) | Haiku | done | [отчёт](reports/T07.md) |
| T08 | [Начальные данные в goals-data](tasks/T08-seed.md) | Sonnet | done | [отчёт](reports/T08.md) |
| T09 | [Синхронизация с GitHub](tasks/T09-sync.md) | Sonnet | done | [отчёт](reports/T09.md) |
| T10 | Приёмка по SPEC §10, полировка — **исполняет архитектор** (Opus) | Opus | todo | |

## Журнал решений архитектора
- 2026-12-20: стек — vanilla JS без сборки, GitHub Pages, PWA. Данные: localStorage + sync с приватным `goals-data` через GitHub Contents API. Личные данные только в `goals-data`.
- 2026-12-20: всё редактируемое, поэтому разделение «исходный план / пользовательское состояние» из исходного ТЗ заменено одним состоянием с `schemaVersion` и миграциями. Начальные цели — это seed в `goals-data`.
- 2026-12-20: месячный вид тактики — календарная сетка и список по неделям (по просьбе пользователя нужен календарь дедлайнов).

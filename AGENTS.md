# Работа в NeurCreo App Studio

Рабочие требования находятся в PRODUCT_REQUIREMENTS.md, текущая приёмка — в IMPLEMENTATION_STATUS.md. Основная ветка этой реализации — codex/app-studio. Тестовую базу и платные аккаунты отделяйте от рабочей среды.

- Изменение схемы оформляйте новой нумерованной SQL-миграцией. Приложенные миграции проверяются по контрольной сумме.
- HTTP-команды проверяют членство и роль на сервере. Объектные чтения выполняйте в tenant/brand scope. Добавляйте проверку другого tenant при расширении доступа.
- Критичные изменения текста и изображений сохраняйте новой версией. Проверяйте вызовы через UI и API, успешный и ошибочный путь worker.
- Для новых типов генерации опишите возможности провайдера, вход, структурированный выход, стоимость и поведение без ключа. Тесты поставщиков работают на явно помеченных фикстурах.
- Используйте npm run check и браузерный тест в отдельной базе. Команды и подготовка окружения описаны в DEPLOYMENT.md.
- После успешных проверок публикуйте обновления в GitHub в ветку `main` и разворачивайте тот же коммит на `neurcreo.online`, если пользователь не указал иное. Перед переключением проверьте очередь и резервную копию. После выпуска проверьте HTTPS, вход, работу фонового обработчика и изменённый сценарий.
- Сохраняйте лицензионные уведомления перенесённых модулей в vendor. Обновляйте документацию вместе с поведением.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

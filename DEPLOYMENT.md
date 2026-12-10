# Запуск и обслуживание

## Нативная разработка

Требуются Node.js 24, npm и PostgreSQL 16. В каталоге должен быть отдельный файл `.env`. Создайте базу под отдельным пользователем с правом миграций. Для локального доступа на уже настроенном PostgreSQL:

```sh
createdb app_studio
cp .env.example .env
openssl rand -hex 32
```

Укажите в `.env` свой `DATABASE_URL` и поместите полученное случайное значение в `STUDIO_SECRET`. Оставьте `STORAGE_DRIVER=local` для локального каталога. На loopback HTTP поставьте `COOKIE_SECURE=false`. При самостоятельной регистрации администратора задайте `REGISTRATION_OPEN=true`. Затем:

```sh
npm ci
npm run migrate
npm run dev
```

В другом терминале запустите `npm run worker`. Для оптимизированной сборки выполните `npm run build`, затем `npm start -- --hostname 127.0.0.1`. Web и worker должны использовать одну базу, хранилище и ключ шифрования. Перезапускайте оба процесса при изменении окружения или кода worker.

## Docker Compose

Заполните в `.env` отдельные случайные `POSTGRES_PASSWORD`, `MINIO_PASSWORD` и `STUDIO_SECRET`. Удобно генерировать каждое значение через `openssl rand -hex 32`. Для POSTGRES_PASSWORD используйте URL-безопасные символы. При локальном HTTP оставьте Secure cookie выключенным. Файл Compose переопределяет DATABASE_URL и S3 endpoint адресами контейнеров.

```sh
docker compose config --quiet
docker compose up --build -d
docker compose ps
docker compose logs --tail=100 worker
```

Web слушает на хосте 127.0.0.1:3000. PostgreSQL и MinIO доступны в сети Compose. Зависимости обеспечивают порядок создания приватного bucket, миграций, запуска интерфейса и worker. Хранилище и база используют именованные тома. `docker compose stop` сохраняет данные.

MinIO собирается отдельным образом из проверяемого коммита исходного проекта. В образ включается его AGPL-лицензия. Начальная сборка требует сети и времени на Go-модули. Публичные образы minio/minio и minio/mc на момент проверки реестра потребовали авторизации. Bucket инициализирует AWS SDK. Для промышленного хранилища можно использовать существующий приватный S3 bucket с отдельными ограниченными IAM credentials. [Исходники MinIO](https://github.com/minio/minio/tree/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a)

## Сервер neurcreo.online

На VPS `187.126.9.22` работает нативная установка с Node.js 24 и PostgreSQL 16. Nginx принимает трафик для `neurcreo.online` и передаёт HTTPS-запросы веб-процессу на `127.0.0.1:3471`. Процессы `neurcreo-web` и `neurcreo-worker` запускаются через systemd от пользователя `neurcreo-studio`.

- Текущий релиз доступен через `/opt/neurcreo-studio/current`. Версии лежат в `/opt/neurcreo-studio/releases/`.
- Окружение хранится в `/etc/neurcreo-studio/production.env`, приватные файлы — в `/var/lib/neurcreo-studio/assets/`, рабочая база — `neurcreo_studio`. Самостоятельная регистрация закрыта. Администратор приглашает коллег из студии.
- При настройке systemd добавьте обратную зависимость командой `systemctl add-wants postgresql@16-main.service neurcreo-web.service neurcreo-worker.service`. Она запускает веб-процесс и обработчик задач при новом старте кластера, в том числе после обновления пакетов PostgreSQL.
- Для выпуска сертификата корневая A-запись должна указывать на VPS, а HTTP-путь `/.well-known/acme-challenge/` должен быть доступен извне. Таймер `neurcreo-tls.timer` проверяет DNS и срок сертификата каждые 15 минут. После выпуска включаются HTTPS и перенаправление с HTTP. Проверку можно запустить сразу после обновления DNS.
- Начальная резервная копия базы и файлов хранится на этом VPS в `/var/backups/neurcreo-studio/`. Восстановление начального снимка проверено в отдельной временной базе.

```sh
systemctl status neurcreo-web neurcreo-worker neurcreo-tls.timer
systemctl start neurcreo-tls.service
journalctl -u neurcreo-tls.service -n 15 --no-pager
curl -fsSI https://neurcreo.online/
```

## Перед предоставлением доступа команде

Поместите web за HTTPS reverse proxy, выставьте `COOKIE_SECURE=true`, закройте самостоятельную регистрацию после создания пространства, приглашайте сотрудников по email-токену. Ключи можно внести в настройках организации. Для Google Play смонтируйте service-account JSON только для чтения, задайте `GOOGLE_APPLICATION_CREDENTIALS` и `PLAY_ORGANIZATION_ID`. Для рабочего контура используйте минимальные разрешения приложения в Play Console. Штатный режим — preview. Экспорт доступен независимо от Play. Отправка текстовых изменений возможна только при `PLAY_ALLOW_PUBLISH=true` и явном подтверждении уполномоченного пользователя.

## Резервная копия и восстановление

Запустите `scripts/backup.sh /новый/каталог` с экспортированными переменными DATABASE_URL и STORAGE_DRIVER. Для local также используйте ASSET_DIR, для S3 — AWS CLI и те же AWS-переменные, S3_ENDPOINT и S3_BUCKET. Скрипт создаёт pg_dump custom format, оглавление и копию объектов. При наличии активных записей остановите web и worker на время согласованного снимка. Храните STUDIO_SECRET отдельно в менеджере секретов.

Проверьте восстановление на независимой пустой базе через `pg_restore --no-owner --dbname=… database.dump`, восстановите оригиналы и миниатюры по прежним ключам, настройте тот же STUDIO_SECRET. Проверяйте вход, доступ к приватному файлу и экспорт версии. Файлы резервной копии содержат командные данные и требуют ограниченного доступа.

## Проверка сборки

```sh
npm run check
npm run test:e2e
```

Unit-тестам база не требуется. Integration-тесты используют отдельную случайную PostgreSQL-схему и временное хранилище, устанавливают там миграции и удаляют собственную схему. Для Playwright соберите проект. Обёртка создаёт собственную случайную схему и временный каталог изображений, выполняет миграции и очищает свои данные по завершении. При необходимости установите браузер `npx playwright install chromium` или укажите `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. В тестовой схеме организации маркируются префиксом TEST. Проверенные комбинации и границы приёмки приведены в [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).


Для тестов на отдельной БД задайте TEST_DATABASE_URL с доступом к пустой тестовой базе. Интеграционные и браузерные тесты создают и удаляют внутри неё отдельные временные схемы. ASO_CAPTURES задаёт каталог PNG браузерной матрицы. При заданном ASO_AXE с путём к локальному axe.min.js в том же каталоге сохраняются результаты проверки выбранных правил WCAG.

Матрица входа, шапки и меню использует отдельные переменные SHELL_CAPTURES и SHELL_AXE. Пример запуска и снимки доступны в [приёмке оболочки](qa/SHELL_ACCEPTANCE.md).

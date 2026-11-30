# HTTP API

Все маршруты начинаются с `/api/`. JSON с ошибкой имеет вид `{"error":{"code":422,"message":"…"}}`. Чтение и скачивание проверяют cookie-сессию. Изменяющие запросы передают `X-Studio-Request: 1`, тот же Origin и `Content-Type: application/json`. Загрузка изображения и маски использует multipart/form-data. Максимальный JSON — 512 000 байт. Произвольные внешние URL в API не принимаются.

## Чтение

| GET | Результат |
|---|---|
| me, settings | Пользователь, список доступных организаций, роль, возможности интеграций, правила и лимиты. |
| dashboard?days=7, analytics | Производство за период, очередь, решения, агрегаты фактических данных. Периоды dashboard — 7, 14, 30, 90 дней. |
| brands, brand?id=UUID, brand-versions?brand=UUID, keywords?brand=UUID | Бренды, профиль, версии, семантический каталог. |
| applications, application?app=UUID, app-history?app=UUID | Приложения, параметры карточки и привязанная история. |
| materials, detail?id=UUID | Версии с фильтрами, отчёты, комментарии, хронология, использование и похожие материалы. |
| file?id=UUID | Приватный оригинал. Параметр thumb запрашивает WebP-миниатюру. format=png/jpeg/webp выполняет преобразование. При настроенном публичном S3 endpoint возможен redirect на короткую подписанную ссылку. |
| jobs, tasks?job=UUID, presets | Пакеты, задачи с параметрами, usage, длительность, ошибки и настройки запуска. |
| knowledge, members, notifications, history | Документы, участники (администратор), уведомления, журнал организации. |

Списки возвращают `{"items":[],"more":false,"page":1}`. Параметры page и size управляют серверной пагинацией, до 100 объектов за запрос. Каталоги поддерживают q. Материалы поддерживают app, brand, kind, status. Приложения поддерживают brand, status, category, owner, market, locale, errors=1. Параметры проверяются перед выполнением параметризованных запросов.

## Запись

| POST | Основные поля и эффект |
|---|---|
| register, login, logout, switch | email, password, name, organization для регистрации. Необязательный invite привязывает нового или существующего сотрудника. switch принимает org_id. |
| member-access | Администратор обновляет роль и ограничения по брендам. Система сохраняет как минимум одного администратора. |
| invite | Email, role, необязательный список brands. Возвращает одноразовый секрет приглашения на 48 часов. |
| brands | name, profile. Редактирование требует id и ожидаемую version. |
| applications, import-apps | brand_id, name, package, facts, locales, category, status. Для CSV передайте brand_id и csv с заголовками. Весь импорт выполняется одной транзакцией. |
| keywords | brand_id, format (csv/txt/json), locale, content. До 500 ключей за импорт. |
| upload | file, brand_id, kind, опциональные app_id, parent, tags, rights, role. Сохраняет приватный оригинал, миниатюру и версию. |
| reference, reference-analysis, mask | Для reference передайте id версии и изменённые свойства. Для анализа — id, provider. Маска принимает multipart source_id и PNG file той же геометрии. |
| metadata | app_id, locale, fields с title, short, full, опциональным clarifications. parent привязывает следующую версию. Некорректная длина допускается в черновиках. |
| recheck, assessment | id версии. Заключение специалиста содержит facts и locale как логические значения и текст reason. |
| jobs, job-action | Составной запрос ниже. Для повторения/отмены — id пакета, action retry/cancel. Завершённые задачи сохраняются. |
| review | ids, decision (pending, approved, rejected, changes, comment, listed), comment, опциональная область region с x/y от 0 до 1. Массовое решение атомарно. |
| knowledge, presets | Документ с источником, типом, телом, enabled и необязательным brand_id. Пресет хранит name и settings в схеме задания. |
| integrations, rules | Настройки провайдера, модели, возможности и тарифы либо версия весов, daily_tasks и необязательный monthly_usd. Только администратор. |
| exports | app_id, format (zip, csv, json), draft. Успешный ответ содержит файл и Content-Disposition. |
| play-preview, play-images | app_id. Для изображений также locale, type (icon, featureGraphic, phoneScreenshots), необязательный image_id для импорта. Временный Google edit закрывается. |
| play-publish | change_id из актуального предпросмотра и confirm_package. Требует утверждённую версию, администратора, отдельное разрешение сервера и совпадение удалённого состояния. |
| notifications | Отметить доступные уведомления прочитанными. |

Пример тела задания. UUID заменяются реальными идентификаторами:

```json
{
  "apps": ["11111111-1111-4111-8111-111111111111"],
  "types": ["icon", "banner", "metadata", "quality"],
  "locales": ["ru-RU", "en-US"],
  "count": 2,
  "provider": "openai",
  "useBrandRefs": true,
  "strength": 70,
  "review": true,
  "requestKey": "22222222-2222-4222-8222-222222222222"
}
```

Повтор POST с тем же requestKey в организации возвращает исходный пакет. Генерация и анализ возвращают ID задания. Результат появится в tasks и materials. Для изменения визуала передайте source, для локального редактирования также mask. visual-check запрашивает мультимодальный отчёт по исходному креативу, intent-analysis сопоставляет текст с функциями продукта. Остальные типы задач и точные ограничения описаны в `lib/schema.ts`. Платные операции с отсутствующей конфигурацией возвращают осмысленную ошибку. Коды включают 401 для входа, 403 для прав, 404 для недоступного объекта, 409 для конфликта, 413 для размера, 422 для ввода и 429 для частоты.


## Портфель ASO

GET /api/aso-applications использует серверную область доступа текущего сотрудника и ту же пагинацию, что applications. Поддерживает q, brand, status, locale, market, owner, category и analysis (issues, missing, without-nlp). Без locale берётся последняя текстовая версия приложения. С locale рассматриваются целевые приложения и только материалы указанной локали.

В строке latest_id, latest_locale, latest_version и latest_status относятся к одному материалу. latest_quality содержит компактную локальную сводку. aso содержит категорию и сущности NLP, covered, terms, peak, entityHits, mismatch и наиболее близкий видимый match при наличии исходных данных. latest_nlp_task относится к проверке этой версии, generation — к ожидающей или выполняемой генерации текста приложения. Полный отчёт и тело доступны через GET /api/detail?id. Значение null означает отсутствие измерения. Версии с историческим форматом отчёта остаются доступны.

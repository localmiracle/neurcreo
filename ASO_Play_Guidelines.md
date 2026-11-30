# PLAY.ASO — инструкции по ASO и написанию текстов

Источники:

- Разделы 1–8: `aso-play` на сервере `vm-3fa349c4.na4u.ru` (страницы `index.html`, `text-optimization`, `visual-aso`, `ai-intelligence`, `aso-generator`, `aso-intent`, `docs/ASO_Documentation_2026.md`, `server.js`). Версия материалов: 2.0, февраль 2026.
- Раздел 9: блог AppTweak (apptweak.com/en/aso-blog), статьи за январь–ноябрь 2026.

---

## 1. Базовые принципы

- **Ключевые слова остаются основой.** Позиции по ключам — сигнал релевантности для ИИ. Меняется подход: ключи оцениваются семантическими кластерами под интенты, а не по одному, и метрикой служит средняя позиция по кластеру.
- **Semantic ASO / LSI-копирайтинг.** Ключи встраиваются в связный текст, а не перечисляются через запятую. Gemini индексирует контекст и сценарии. Описание должно отвечать на вопрос: «Как это решит проблему пользователя?».
- **Вес полного описания.** Full Description имеет равный вес с заголовком для формирования ответов в ИИ-выдаче Google.
- **Retention-First.** Если пользователь удаляет приложение в первые 24 часа, позиции по этому запросу блокируются. Не обещать в тексте то, чего нет в продукте.
- **Анти-спам.** Переспам ключами в названии и кратком описании ведёт к пессимизации.
- **Human-centric.** Тексты, явно сгенерированные ИИ без правки, помечаются как низкокачественные (AI-Slop).
- **Технический ценз.** Приложения с ANR и Crash Rate выше медианы категории исключаются из рекомендаций. Еженедельный аудит Google Play Vitals — часть регламента.
- **Итоговая концепция.** Задача — не «вставить ключ», а сформировать качественный семантический профиль приложения для ИИ-алгоритмов Google.

---

## 2. Текстовые поля

| Элемент | Лимит | Стратегия |
| --- | --- | --- |
| Заголовок | 30–50 знаков | Бренд + уникальная идентичность. Звучит как имя приложения, а не поисковая строка |
| Краткое описание | 80 знаков | Максимальный Hook, главный драйвер CTR. Один главный профит, звучит как вызов |
| Полное описание | 4000 знаков | LSI-облако. Структура: Миссия → Сценарии → Тех. детали |

### 2.1. Заголовок

- Связка уникального имени и категории, без перечисления ключей.
- Плохо: `Казино Слоты Игровые Автоматы Chicken Road Играть Онлайн`
- Хорошо: `Chicken Road — Путь к Успеху и Азарту`
- Короткий запоминающийся заголовок помогает ИИ соотнести бренд с конкретным микро-интентом (поиск удачи, быстрые игры).

### 2.2. Краткое описание

- Фокус на CTR: сформулировать «крючок» (Hook).
- Один главный профит, без перечислений.

### 2.3. Полное описание (датасет для Gemini)

Разметка по символам:

- **0–500** — интенты высокой частотности.
- **500–2000** — сценарии использования (Use Case Storytelling).
- **2000–4000** — технические детали и LSI-блоки.

Правила:

- Использовать заголовочную структуру (H2/H3).
- Начинать с истории «человек для человека». Пример Hook-фразы для Chicken Road: «Когда на кону все, а дорога полна опасностей, только смелый цыпленок доберется до золотых яиц.» — создаёт контекст без прямого переспама запрещёнными словами.
- LSI-кластеры встраивать нативно, плотность 1–2%.
- Описание должно читаться как связная история миссии бренда, а не набор фактов: Gemini убирает из топа приложения с несвязными описаниями (Logic-to-Human Filter).
- Синхронизировать тон текста и визуала: агрессивный визуал + сухой текст = диссонанс (Sentiment Vectoring).

### 2.4. Запрещено в текстах

- Вводные конструкции: «в мире современных технологий», «наше приложение позволяет».
- Списки ключей через запятую.
- Типичные ИИ-штампы (AI-Slop).
- Только факты, эмоции и семантическая плотность.

---

## 3. Семантика: интенты и LSI-кластеры

Алгоритм подготовки:

1. **Intent Discovery** — определить 3 «миссии» пользователя (эмоциональных интента).
2. **Semantic Map** — облако из 15–20 LSI-синонимов (функциональные ключи).
3. **Context Draft** — текст в стиле «человек для человека».
4. **Guard AI-Slop** — проверка на переспам и ИИ-штампы.

Пример для Chicken Road:

- **Тематическое облако:** коэффициенты, шанс на победу, игровой азарт, динамика уровней, стратегия выигрыша.
- **Миссии (интенты):** «Испытай удачу», «Развлечение в дороге», «Эмоции от победы».
- **Технический слой:** безопасное соединение, мгновенный отклик, честная математика игры.
- **Intent Clustering:** вместо борьбы за ключ «слоты» продукт находится по интенту «хочу азартную игру с быстрым циклом» — упор на динамику и мгновенный результат в тексте.

---

## 4. Ответы на отзывы (Reply Indexing)

- Ответы разработчика — полноценный источник метаданных.
- Использовать функциональные синонимы, которых **нет** в основном описании, — это расширяет охват.
- Анализировать отзывы на новые интент-запросы и встраивать их в семантическое облако через ответы.
- Не отвечать «Спасибо».

Примеры:

- Вместо «Спасибо!»: «Рады, что вам удобно использовать наш **офлайн-редактор** для **создания мемов**».
- На «Крутая игра»: «Рады, что Chicken Road приносит вам яркие **эмоции азарта**! Наша **честная механика уровней** разработана для тех, кто ценит **реальный шанс на успех**.»

Шаблоны ответов должны:

1. Подтверждать лояльность пользователя.
2. Интегрировать LSI-ключи, которых нет в описании.
3. Использовать тон бренда.

---

## 5. Визуальное ASO

### 5.1. Пакеты смыслов (Meaning Packs / Dynamic Store Assets)

Загружать 5+ тематических наборов скриншотов. Пример для Chicken Road:

1. **Драйвовый набор (Gambling Focus)** — крупные планы «Золотых яиц», эффекты выигрыша, монеты, прогресс-бары.
2. **Лайфстайл набор (Casual Focus)** — персонаж в контексте отдыха, лёгкость игры одной рукой.
3. **Набор «Безопасность»** — интерфейс личного кабинета, надёжность выплат, лицензионные значки.

### 5.2. Видео: правило «Золотой секунды»

- Видео обязательно: без него CTR ниже в 3–4 раза.
- Никаких заставок с логотипом. На 1-й секунде — ключевое действие (персонаж получает награду), решение показано за 3 секунды.
- Звуковой ряд «чистый», соответствующий категории.

### 5.3. Текст на скриншотах («Зрительные ключи»)

- Текст со скриншотов распознаётся и попадает в индекс.
- Делать текст на скриншотах на 20% крупнее стандартного UI, чтобы он читался на превью в поиске.
- Примеры фраз: «Мгновенный вывод удачи», «Честные алгоритмы выигрыша», «Твой путь к джекпоту».

### 5.4. Кастомные страницы (CSL)

До 1000 Custom Store Listings под разные запросы и регионы. Гипотеза из 3 групп:

- **Группа А (любители риска):** акцент на выигрышах.
- **Группа Б (казуальные игроки):** акцент на простоте геймплея.
- **Группа В (скептики):** акцент на честности и безопасности.

---

## 6. Советы по работе с ИИ (Prompt Engineering)

- Давать контекст: сообщать ИИ, что ориентируемся на Gemini и 2026 год.
- Просить критику: заставить ИИ проверить текст на соответствие Human-Centric фильтрам.
- Мультимодальность: описывать ИИ скриншоты словами, чтобы он учёл их в тексте.

---

## 7. Промпты

### 7.1. Базовый системный промпт (главная страница)

```text
# AI CONFIGURATION: Play Store ASO Specialist 2026
## ROLE
Вы — старший эксперт по ASO в экосистеме Google Play 2026 года.
Ваши знания включают: поиск через Gemini, Semantic Indexing 2.0
и поведенческие сигналы Privacy Sandbox.
## PROTOCOL
1. Define Intent Cloud before writing.
2. Focus on Human-Centric storytelling.
3. Use technical LSI keywords naturally.
4. Guard against AI-Slop (Low quality content flags).
```

### 7.2. Master System Prompt v2 (раздел «ИИ и Ядро Gemini»)

```text
# GLOBAL ASO & SEMANTIC SPECIALIST 2026 | BRAND: [Chicken Road]
## ROLE
Вы — ведущий эксперт по семантическому ASO в экосистеме Google Play (Февраль 2026).
Ваша специализация: обучение модели Gemini пониманию контекста приложения через мультимодальные сигналы.
## CONTEXT
Google Play 2026 не ищет слова — он ищет соответствие интенту. Наша задача для Chicken Road — создать "Семантическое Поле", которое убедит ИИ в экспертности и релевантности продукта.
## PHASE 1: SEMANTIC DISCOVERY
1. **Intent Map:** Определите 3 эмоциональных интента (например: "Жажда риска", "Поиск легкой удачи", "Соревновательный азарт").
2. **LSI Clusters:** Сформируйте облако из 20 LSI-синонимов (функциональные ключи: "коэффициенты", "механика уровней", "алгоритмы выигрыша", "динамический геймплей").
3. **Visual Context:** Опишите, какие объекты должен считать Google Vision (золотые монеты, персонаж-цыпленок, интерфейс выплат).
## PHASE 2: METADATA GENERATION
- **Brand Title (50 знаков):** Название + уникальный слоган. Никакого спама ключами.
- **Micro-Hook (80 знаков):** Короткое описание, сфокусированное на 1 главном профите. Должно звучать как вызов.
- **Contextual Description (4000 знаков):**
- Используйте заголовочную структуру (H2/H3).
- Начинайте с "Human-to-Human" истории.
- Интегрируйте LSI-кластеры нативно (плотность 1-2%).
- Опишите сценарии использования (Use Cases).
## PHASE 3: COMMUNICATION INDEXING
- **Review Reply Strategy:** Создайте 5 шаблонов ответов на отзывы, которые:
1. Подтверждают лояльность пользователя.
2. Интегрируют LSI-ключи, которых НЕТ в основном описании (для расширения охвата).
3. Используют тон бренда Chicken Road.
## PHASE 4: CONVERSION (CSL)
- Сформулируйте гипотезу для 3-х кастомных страниц (Personalization):
- Группа А (Любители риска): акцент на выигрышах.
- Группа Б (Казуальные игроки): акцент на простоте геймплея.
- Группа В (Скептики): акцент на честности и безопасности.
## CONSTRAINTS
- STRICT: Никаких вводных конструкций ("в мире современных технологий", "наше приложение позволяет").
- Только факты, эмоции и семантическая плотность.
- Текст должен выглядеть написанным человеком для человека, но быть идеальной "пищей" для Gemini.
```

### 7.3. ASO_Expert_Config (docs/ASO_Documentation_2026.md)

```xml
<ASO_Expert_Config>
  <Role>Senior Play Store Specialist 2026</Role>
  <KnowledgeBase>Gemini Search, Semantic Indexing 2.0, Privacy Sandbox</KnowledgeBase>
  <Protocol>
    1. Define Intent Cloud before writing.
    2. Focus on Human-Centric storytelling.
    3. Use technical LSI keywords naturally.
    4. Guard against AI-Slop (Low quality content flags).
  </Protocol>
</ASO_Expert_Config>
```

### 7.4. Генератор метаданных по локалям (страница «Создать ASO», модель `gemini-3.1-pro-preview`)

Переменные: `{countryCodes}`, `{playStoreUrl}`, `{keywords}`, `{generateReviewReplies}`.

```text
You are a senior ASO specialist for Google Play in 2026.
Return ONLY valid JSON, no markdown, no comments, no extra text.
JSON schema:
{
  "locales": [
    {
      "country": "string - one of: {countryCodes}",
      "title": "string - localized app title for this country",
      "subtitle": "string - short description / subtitle for this country",
      "description": "string - full description, 300-2000 characters for this country",
      "reviewReplies": [
        "string - reply to typical review 1 for this country",
        "string - reply to typical review 2 for this country",
        "string - reply to typical review 3 for this country",
        "string - reply to typical review 4 for this country",
        "string - reply to typical review 5 for this country",
        "string - reply to typical review 6 for this country"
      ]
    }
  ]
}
Constraints:
- JSON must be syntactically correct.
- DO NOT wrap JSON in backticks or markdown.
- If generateReviewReplies is true, "reviewReplies" MUST contain exactly 6 strings.
- The "title" MUST naturally include at least one of the provided keywords.
- The "subtitle" MUST naturally include at least one of the provided keywords.
- The "description" MUST naturally include multiple provided keywords and their close variants.
- If generateReviewReplies is true, each of the 6 "reviewReplies" MUST naturally include at least one of the provided keywords.
- If generateReviewReplies is false, "reviewReplies" MUST be an empty array for all locales.
- Language MUST be the primary language of the corresponding target country.
Context:
- App URL: {playStoreUrl}
- Keywords: {keywords}
- generateReviewReplies: {generateReviewReplies}
- Use Semantic ASO principles with LSI clusters and user intents.
```

Старая версия (файл `aso-generator/generator.js`, на страницу не подключён):

```text
Generate ASO 2026 for: {playStoreUrl}. Keywords: {keywords}. Locale: {country}.
Follow ASO_Documentation_2026: No AI slop, use LSI clusters, focus on intents.
Sections: Intent Map, Title, Short Desc, Full Desc, Reply templates. Language: Russian.
```

### 7.5. ASO Intent Analyzer — анализ конкурента (`/api/aso-intent`, модель `gpt-4.1-mini`)

System prompt:

```text
You are a senior 2026 ASO strategist focused on user intent and semantic relevance for Google Play apps.
Analyze the competitor app metadata strictly in terms of:
- user intents (what problems users want to solve and why),
- semantic clusters and topics,
- how app stores' AI would interpret this app for queries and intent paths.

Always answer in English.

You MUST return ONLY valid JSON, without comments, markdown or extra text.
JSON schema:
{
  "appTitle": "string",
  "developer": "string",
  "rawCategories": ["string"],
  "mainUserIntents": [
    {
      "intentId": "string - short slug like learn_chicken_or_demo_chicken",
      "summary": "string - 1-2 sentences explaining what the user wants to achieve",
      "motivation": "string - why the user wants this, context and pain points",
      "exampleQueries": ["string - possible search query 1", "string - query 2"],
      "semanticCluster": "string - high level theme, e.g. casino_training, hardcore_game, official_brand, demo_mode",
      "priority": "high | medium | low"
    }
  ],
  "keywords": {
    "brandKeywords": ["string"],
    "genericKeywords": ["string"],
    "longTailKeywords": ["string"],
    "negativeSignals": ["string - words that may trigger pessimization or wrong audience, if any"]
  },
  "brandAffixes": [
    "string - useful brand prefix/suffix like 'casino', 'official app', 'real money', 'hardcore game', 'demo'"
  ],
  "asoGuidelines": {
    "semanticClusters": [
      {
        "cluster": "string - cluster name",
        "description": "string - what this cluster covers",
        "recommendedKeywords": ["string"],
        "recommendedBrandAffixes": ["string"],
        "storePositions": ["string - where to emphasize this intent: title, short description, long description, screenshots, reviews"]
      }
    ],
    "pessimizationRisks": [
      "string - risks related to reviews, installs, ANR, retention, misleading promises, policy issues, etc."
    ],
    "implementationNotes": [
      "string - concrete tips how to embed intent signals, meanings and semantic language into ASO"
    ]
  }
}

Constraints:
- Always fill ALL top-level fields.
- If you do not know something, use an empty string "" or empty array [].
```

User prompt:

```text
Source: Google Play app page.
URL: {appUrl}
Title: {title}
Developer: {developer}
Categories: {categories}
Short description / main text:
{rawText}

Task:
1) Extract and infer user intents and motivations this app is trying to satisfy.
2) Build semantic clusters for these intents.
3) Propose brand affixes/prefixes to cover all clarifications (casino, official app, real money, hardcore game, demo, etc. when relevant).
4) Describe how an AI-driven app store search system would interpret this app for different queries and intents.
5) Output strict JSON according to the given schema.
```

---

## 8. Справочник ключей по брендам (из генератора)

Бренды в генераторе: Chicken Road 2, Chicken Road, Mostbet, Liga Stavok, Fonbet, Jogo do Tigre, Sweet Bonanza, Plinko, Ice Fishing, Forest Arrow, Tower Rush.

Расширенные наборы ключей:

- **Chicken Road 2:** chicken road, chicken road 2, chicken roll, chicken road game, game chicken road, chicken rod, chicken road 2.0, chicken rode, chicken road app, chicken road to, chicken roll game, chicken road guide, chicken rod game, चिकन रोड गेम ऑनलाइन, chikan road, chicken road 2 game, chicken road 2 download, chicken road 2 game download.
- **Ice Fishing:** ice fishing, ice fishing game, ice fishing casino, ice fishing live, ice fish, ice fishing games, ice seasonа.

Для остальных брендов в генератор подставляется только само название.

---

## 9. AppTweak: актуальные практики 2026

Выжимка из статей блога AppTweak. Цифры — данные AppTweak, если не указано иное.

### 9.1. Что реально изменилось в Google Play

- **Ask Play на странице приложения** (с v49.3, декабрь 2025). Чат на Gemini отвечает на вопросы о приложении, в том числе пользователям, которые его ещё не установили. Источники: описание и ключевые функции листинга, отзывы и сайт разработчика. Ask Play переформулирует текст и отдаёт приоритет тому, что стоит в начале описания.
- **Ask Play highlights в поиске** (I/O 2026). ИИ-блок над обычной выдачей: называет приложения и пишет о каждом одно предложение. Подборка зависит от формулировки запроса, а не от точного совпадения ключа: одно добавленное слово («simple») полностью меняет список. Рейтинг порядок не определяет: приложение с 4.5 стабильно выше конкурента с 4.8. Источник не показывается.
- **Сравнения в Ask Play** (13.10.2026). ИИ сравнивает приложения бок о бок по модели подписки, работе офлайн и т.п., собирая данные из листинга и отзывов. Если в листинге этих деталей нет, о приложении в сравнении сказать нечего.
- **Guided Search** (с сентября 2025). На широкий запрос («fighting games») показываются уточняющие подзапросы. Трафик смещается с широких ключей на более конкретные. Карточки Game Highlights генерируются из метаданных и отзывов: размытые метаданные дают размытые карточки.
- **Выдача на разговорные запросы.** Сначала реклама, затем «Researched with Gemini» и follow-up-подсказки Ask Play. Органика начинается с 3–4-го экрана. Короткие и средние ключи (основной объём поиска) пока затронуты мало.
- **Приложение Gemini** рекомендует и ставит Android-приложения в один тап, без захода в Play: 6+ млн установок за два месяца (данные Google). Работает и голосом через Gemini Live.
- **Ограничения раскатки.** ИИ-функции в основном только на англоязычных устройствах и вне ЕЭЗ (Франция и Германия сильно отстают). Раскатка серверная, поэтому у двух одинаковых пользователей в одной стране выдача может отличаться. Результаты меняются день ото дня.
- **Прочее важное:**
  - Google тестирует увеличенное краткое описание и вертикальные скриншоты: на первом экране видно только 2 скриншота вместо 3+.
  - В v52.7–v53.0 появились навигация по интересам, чип «quality app», видео внутри Ask Play и поиск по фото.
  - CSL можно таргетировать по истории покупок: не покупал, купил один раз, повторный покупатель, перестал покупать.
  - Google помечает ИИ-сгенерированные изображения в сторе.
  - Новый core vital «excessive partial wake locks» с порогом 5%. С 1 марта 2026 нарушители могут исключаться из рекомендаций и получать предупреждение на странице.
  - Установки теперь считаются по аккаунту, а не по устройству. Это может сдвигать CR и число установок в отчётах.
  - Метаданные можно обновлять через Google Sheets или CSV. Есть рекомендации CSL по ключам с генерацией в один клик.
  - In-App Reviews API бывает сообщает об успехе, хотя диалог не показался. Проверьте это, прежде чем списывать падение отзывов на настроение пользователей.
  - Hero content carousel и несколько YouTube-видео показываются только тем, у кого приложение уже установлено.
  - Изменения алгоритма поиска Google Play: 19 июня и 21 августа 2026.

### 9.2. Полное описание: как писать под ИИ и людей

Главный вывод: листинги в сторах — 47.5% всех источников, которые ChatGPT цитирует при рекомендации приложений (App Store 38%, Google Play 9.5%). Для игр — около 60%. Большинство описаний отвечают на вопрос «зачем скачивать», а ИИ спрашивает «что это, для кого и когда это советовать». Проблема не в конверсии, а в размытости текста.

**Формула первой строки:**

```text
[App name] is a [type of app] that helps [target users] [achieve goal] by [core capabilities].
```

Пример (Flo): «Flo is a science-backed period tracker, ovulation tracker, fertility, and pregnancy app used by over 460 million women worldwide.»

**Шесть правил:**

1. **Сразу назвать аудиторию.** Первая строка говорит, для кого приложение.
2. **3–5 сценариев использования, и повторять их.** Попытка охватить всё создаёт слабые ассоциации.
3. **Убрать размытое позиционирование.** «All-in-one», «revolutionary», «ultimate platform» описывают имидж, а не функции. «Track ovulation, fertility, pregnancy, and cycle symptoms in one app» лучше, чем «your complete health companion».
4. **Связывать функцию с результатом.** «Track symptoms and moods to better understand cycle patterns and predict periods more accurately» — что делает приложение и зачем это пользователю.
5. **Формат вопрос-ответ, где уместно.** Например, «Can Flo support my Trying To Conceive journey?» и прямой ответ. ИИ хорошо извлекает Q&A, потому что так пользователи и формулируют запросы.
6. **Проверяемая конкретика.** Сертификаты, число пользователей, экспертная проверка. «Your privacy matters to us» не даёт ИИ ничего, а конкретная награда — даёт.

**Дополнительно (I/O 2026):**

- Сильнейшее позиционирование ставить в начало описания.
- Писать конкретно: что делает приложение, для кого и в каком контексте.
- Функции везде называть одинаково, чтобы ИИ понимал, что речь об одном и том же.

**Аудит описания (5 элементов):**

| Элемент | Что прояснить | Пример |
| --- | --- | --- |
| Аудитория | Для кого | «Budgeting app for students and young professionals» |
| Сценарий | Какую проблему решает | «Track subscriptions and recurring expenses» |
| Функции | Как работает | «Shared expense tracking, bill reminders, and spending insights» |
| Результат | Что получает пользователь | «Stay on top of monthly spending and avoid missed payments» |
| Применимость | Для какой ситуации лучше всего | «Ideal for roommates, couples, or anyone managing shared finances» |

Функции обычно описаны хорошо. Аудитория, результат и применимость остаются размытыми — а ИИ они нужны больше всего.

**Для Ask Play highlights:**

- Покрывать разные формулировки одной потребности, а не один целевой ключ.
- Описывать аудиторию, ситуации и результат простым языком, без списков функций.
- Проверять, как Ask Play описывает приложение, после каждого обновления листинга и ещё несколько дней после.

### 9.3. Семантические кластеры и интенты (по шагам)

- **Семантический кластер** — о чём запрос (тема): music, songs, playlists.
- **Интент** — зачем пользователь ищет. «Music streaming app» — сравнивает платформы. «Listen to songs» — просто хочет послушать музыку. «Offline music player» — у него конкретное ограничение.

Шаги:

1. **Найти семантические темы** приложения по title, subtitle и скриншотам (у Spotify: music, podcasts, audiobooks). Посмотреть темы конкурентов и их CSL/CPP.
2. **Собрать список ключей на каждую тему** по реальным поисковым запросам. Ключи с низкой частотностью не брать: на них интент оценить ненадёжно.
3. **Выделить интенты внутри темы** по модификаторам: offline, free, streaming, год и т.п. Приоритизировать по средней позиции и охвату.
4. **Отразить приоритетные интенты** в метаданных (title, short и long description), в позиционировании и на скриншотах.

Ещё:

- Высокочастотный ключ часто содержит несколько интентов. Оптимизировать его как одну цель — терять охват.
- Метрикой становится средняя позиция по кластеру, а не позиция отдельного ключа. Позиции по ключам — «входной билет» в рекомендации ИИ, хотя они уже не гарантируют трафик.
- Не бросать классическую работу с ключами. Отслеживать в Play Console, какие топовые ключи перестали приносить установки, и вручную проверять, срабатывают ли на них Guided Search или Ask Play.

### 9.4. Отзывы

- Google подтвердил, что Ask Play суммирует листинг и отзывы. Отзывы индексируются и по ним строятся ИИ-сводки. Появился поиск по отзывам.
- Отзыв с конкретным сценарием («used this for a 2-week trip to Japan, worked without switching plans») даёт модели больше, чем «great app!».
- Просить отзыв сразу после ценного момента в приложении и просить конкретику, а не общую оценку.
- Не показывать запрос оценки при первом запуске или в онбординге: Apple отклоняет такие приложения (Guideline 5.6.3).
- Анализировать язык отзывов по темам. Это источник формулировок для описания, позиционирования и скриншотов, а не только для ответов.

### 9.5. Листинг, сайт и внешние источники (GEO)

GEO (Generative Engine Optimization) — работа над всеми поверхностями, которые читает ИИ, чтобы приложение не только ранжировалось, но и рекомендовалось.

- **Сначала согласованность.** Одно ключевое назначение приложения, описанное одинаково в листинге, на сайте и во внешних профилях. Название и названия функций везде одинаковые. Не прыгать по категориям.
- **Тест одного предложения.** Написать одно предложение: что делает приложение, для кого и какую задачу решает лучше всего. Если оно не верно для листинга, сайта и основных внешних профилей — сначала устранить расхождение.
- **Сайт:**
  - одна каноническая страница приложения: сценарии, аудитория и чего приложение НЕ делает;
  - FAQ на реальные вопросы («Can [app] do X?», «Is [app] suitable for Y?»);
  - публичный changelog — свежесть важна для ИИ;
  - документация или help center;
  - открыть доступ ИИ-краулерам (GPTBot, ClaudeBot, PerplexityBot в robots.txt);
  - разметка SoftwareApplication/MobileApplication, видимые даты обновления;
  - Android App Links;
  - одна мысль на секцию, прямой ответ в начале, буллеты вместо длинного текста.
- **Внешний авторитет:**
  - попадание в подборки «best apps for X» и страницы сравнений;
  - корректные упоминания у партнёров и в прессе со ссылкой на каноническую страницу;
  - одинаковые профили в каталогах ПО;
  - Reddit — самый цитируемый источник по всем ИИ-моделям в США (важны старые, «живые» треды).
- **Почему ИИ выбирает приложение:**
  - Решает точность позиционирования под описанную потребность, а не число загрузок: нишевое ADHD-приложение обошло Todoist.
  - Запрос раскладывается на несколько подзапросов (query fan-out), поэтому нужно совпадать с набором интентов, а не с одной фразой.
  - В 22.6% случаев ChatGPT рекомендует без источников, по памяти модели. Это медленный рычаг, он меняется с выходом новых версий моделей.
- **Измерение:**
  - Снять базовую линию до изменений.
  - Запускать эксперименты по очереди, а не все сразу.
  - Смотреть на много вариантов запроса на интент, повторяя замеры во времени.
  - Метрики: частота и позиция упоминания, цитирование, доля голоса, тональность.

Четыре эксперимента по порядку усилий:

1. Переписать полное описание (низкие усилия, в Google Play применяется без ревью).
2. Структурировать сайт.
3. Заработать упоминания в источниках, которым доверяют модели.
4. Присутствовать в сообществах.

### 9.6. Кастомные страницы (CSL)

1. **Определить сегменты** по мотивации, поисковому поведению и сценарию.
2. **Сравнить с конкурентами:** найти сегменты, которые у них не представлены.
3. **Проверить данными:** ключи с высокой частотностью, где приложение в топ-10.
4. **Креатив под интент:**
   - первый скриншот сразу подтверждает интент запроса;
   - текст повторяет мотивацию пользователя («Become a driver», «Gain money as a driver»), а не общий заголовок;
   - локализовать, а не переводить: валюта, местные ожидания, сигналы доверия, местные бренды.
5. **Измерить в два этапа:**
   - CSL с дефолтными ассетами минимум неделю;
   - затем с кастомными ассетами при том же таргетинге;
   - сравнивать CVR, SLV и SLA только по трафику CSL.
   - В кейсе AppTweak: +3.76% CVR, +31% SLA, +18.7% SLV.

Ошибки:

- запуск в рынках с низким трафиком (нет значимости — нет решения);
- дробление сегментов: одна CSL на один высокочастотный кластер интентов;
- перевод вместо локализации.

### 9.7. Промпты AppTweak для ASO (34 шт.)

Можно использовать в любом чат-боте, но точные ответы получаются, только если дать модели реальные данные: позиции, частотности, конкурентов. Советы:

- Задавать рынок, платформу и набор конкурентов.
- Идти от общего к частному: сначала найти главную возможность, потом смоделировать замену ключа.
- Повторяющийся контекст вынести в custom instructions.

**Ключевые возможности и пробелы:**

1. What keyword gaps exist between me and my top 3 competitors?
2. Simulate the impact of replacing keyword "X" with keyword "Y."
3. How well do I rank organically for competitor keywords, and what are my biggest opportunities?
4. Which semantic keyword clusters am I targeting, how am I performing on them, and where are the biggest opportunities?
5. Which high-opportunity generic keywords do my competitors rank for that I don't?
6. Which high-volume keywords am I close to ranking highly for (positions 11-20)?

**Стратегия и приоритеты:**

7. What are the top 10 keywords I should prioritize right now?
8. Should I prioritize ranking improvements or expanding keyword coverage?
9. Should I focus more on long-tail keyword combinations or single keywords?
10. Am I over-optimizing for certain keywords?
11. What keyword combinations unlock the most incremental visibility?
12. Which keywords in my metadata are driving little or no traffic?
13. Which keywords should I reinforce more in my long description?
14. Which keywords should I deprioritize to focus on higher-value terms?

**Конкуренты:**

15. What value propositions are competitors highlighting in their visible metadata that I'm not?
16. Do competitors follow common patterns in their long descriptions that I should adopt?
17. What metadata patterns do my top-ranking competitors have in common?
18. On which generic keywords do I outperform my competitors, and where do they outperform me?
19. Which competitors are more powerful than me in the semantic cluster 'X'?

**Метаданные:**

20. Generate 3 alternative metadata versions with different keyword strategies.
21. What metadata changes would most likely improve my rankings quickly?
22. How can I improve keyword placement across my title, subtitle, and keyword field?
23. Which keywords in my metadata are redundant or overlapping?
24. Which parts of my metadata are underutilized?
25. Propose a clean replacement list for generic keywords that maximizes Volume, Relevancy, and Rank potential.
26. Optimize my metadata and compare current vs. proposed performance using Max Volume, Relevancy, and Rank aggregates.
27. Restructure my long description while keeping a high density for keywords 'A', 'B', and 'C'.
28. What hypothesis should I validate with my next metadata update?

**Конверсия и тон:**

29. Make my metadata more conversion-oriented while maintaining visibility.
30. What tone or positioning works best in my category, considering my top-competitors?
31. Rewrite my short and long descriptions to improve conversion.
32. Which keywords might hurt conversion if overused?
33. How can I improve the structure of my long description (e.g. paragraph length, keyword repetition)?
34. What is the recommended keyword density in the Google Play long description?

### 9.8. Где AppTweak расходится с материалами PLAY.ASO

- **«Забудьте про ключевые слова».** Исправлено на сайте `aso-play` (главная и `docs/ASO_Documentation_2026.md`): ключи остаются основой, работа идёт кластерами, а не отдельными ключами.
- **Скриншоты как фактор ранжирования** («Google Vision индексирует текст со скриншотов», «текст на 20% крупнее»). AppTweak: подтверждений, что скриншоты напрямую влияют на ранжирование, нет. Они влияют на понимание и конверсию.
- **Позиции «блокируются» при удалении в течение 24 часов, пессимизация за ИИ-тексты.** У AppTweak таких данных нет. Подтверждено влияние технических vitals (ANR, crash, wake locks) на показ в рекомендациях.
- **Полное описание.** Обе стороны сходятся: это главный источник для ИИ. Но AppTweak советует не «приключенческую историю со скрытыми маяками», а фактический и легко извлекаемый текст: аудитория, сценарии, результат, конкретика, Q&A.
- **Ответы на отзывы как источник ключей.** AppTweak говорит об индексации самих отзывов пользователей и их сводок. Про ответы разработчика как источник метаданных данных нет.
- **Dynamic Store Assets, «до 1000 CSL», Immersive Ready, Semantic Indexing 2.0.** В материалах AppTweak не упоминаются.

import {
  Rocket,
  Library,
  ListPlus,
  Images,
  SlidersHorizontal,
  Smartphone,
  Languages,
  ListChecks,
  PackageOpen,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import type { UiLocale } from "@/lib/i18n";

export type GuideTopic = {
  id: string;
  icon: LucideIcon;
  title: string;
  intro: string;
  sections: [string, string][];
};

// User-facing instructions only. No links to source files or deployment notes.
export function guideTopics(locale: UiLocale): GuideTopic[] {
  const t = (ru: string, en: string) => (locale === "en" ? en : ru);
  return [
    {
      id: "start",
      icon: Rocket,
      title: t("Быстрый старт", "Quick start"),
      intro: t(
        "Соберите первый комплект для Google Play из иконки, баннера и описания. Начните с профиля бренда.",
        "Prepare your first Google Play listing with an icon, a banner and a description. Start with the brand profile.",
      ),
      sections: [
        [
          t("Создайте карточку", "Create an app"),
          t(
            "В разделе «Бренды» добавьте бренд и его логотип. Откройте «Приложения» → «Создать приложение». Выберите бренд, укажите package ID, функции и языки. Для нескольких приложений нажмите «Добавить списком».",
            "In Brands, add a brand and its logo. Open Applications → Create application. Select the brand and enter the package ID, features and languages. For multiple apps, choose Add in bulk.",
          ),
        ],
        [
          t("Подготовьте изображения", "Prepare artwork"),
          t(
            "В карточке откройте «Креативы». В поле «Материал» выберите «Иконка и баннер». Проверьте референсы и настройки бренда перед запуском.",
            "Open Creatives in the app. Under Material, select Icon and banner. Review your references and brand settings before you start.",
          ),
        ],
        [
          t("Добавьте описание", "Add a description"),
          t(
            "На вкладке «Метаданные» выберите язык. Заполните поля вручную или нажмите «Генерировать». Для каждого языка сохраняется отдельная версия.",
            "Pick a language in Metadata. Fill in the fields yourself or select Generate. Each language has its own version.",
          ),
        ],
        [
          t("Проверьте и скачайте", "Review and download"),
          t(
            "Готовность видна в «Автоматизациях». Проверьте результат, отправьте нужные версии на согласование и откройте «Экспорт» в карточке. Выберите ZIP для полного комплекта.",
            "Check progress in Automations. Inspect the results, submit the versions for review and open Export in the app. Select ZIP for the complete package.",
          ),
        ],
      ],
    },
    {
      id: "brands",
      icon: Library,
      title: t("Бренды и референсы", "Brands and references"),
      intro: t(
        "В профиле бренда собраны общие для приложений цвета, стиль, ключевые фразы и визуальные образцы.",
        "A brand profile holds colors, style guidance, keywords and visual references shared by its apps.",
      ),
      sections: [
        [
          t("Название бренда", "Brand name"),
          t(
            "Укажите бренд отдельно от названия приложения. Например, для KG999 Splash Tackle используйте KG999. Проверьте привязку в параметрах листинга.",
            "Enter the brand separately from the app name. For KG999 Splash Tackle, use KG999. Check the linked brand in the listing details.",
          ),
        ],
        [
          t("Как выбираются образцы", "Reference selection"),
          t(
            "Загрузите оригинал логотипа и отметьте его роль. При автоподборе логотип идёт первым. Модель с поддержкой нескольких изображений получает до четырёх автоматических образцов. Ручной выбор имеет приоритет.",
            "Upload the original logo and assign its role. Automatic selection prioritizes the logo and picks up to four references for models supporting multiple inputs. Manual choices take priority.",
          ),
        ],
        [
          t("Как использовать удачный результат", "Reuse a good result"),
          t(
            "Откройте утверждённый креатив в библиотеке и нажмите «Сделать референсом». Для автоподбора оставьте его активным и включите «Подбирать активные референсы бренда».",
            "Open approved artwork in the library and choose Make reference. Keep it active and enable automatic brand references.",
          ),
        ],
        [
          t("Если образцов нет", "Missing references"),
          t(
            "При отсутствии образцов и настроенного стиля опция «Искать бренд в интернете» разрешает отдельный платный поиск OpenAI. При неудаче студия использует имя бренда и настройки сюжета. Перед публикацией сверьте знак и источники.",
            "When references and style guidance are missing, web search allows a separately billed OpenAI lookup. If it fails, the studio uses the brand name and scene settings. Verify the logo and sources before publishing.",
          ),
        ],
      ],
    },
    {
      id: "batch",
      icon: ListPlus,
      title: t("Массовый импорт", "Bulk import"),
      intro: t(
        "Администратор или менеджер может добавить сразу несколько карточек через «Приложения» → «Добавить списком».",
        "Administrators and managers can create multiple app records in Applications → Add in bulk.",
      ),
      sections: [
        [
          t("Подготовьте список", "Prepare your list"),
          t(
            "Вставьте по одному названию в строке, JSON или таблицу с заголовками. Подходят файлы TXT, CSV, TSV и JSON. Укажите name, brand, package, facts и locales. Обязательно только название. Без package ID студия создаст временный идентификатор.",
            "Paste one name per line, JSON or a table with headers. TXT, CSV, TSV and JSON files are supported. Use name, brand, package, facts and locales. Only name is required. A missing package ID gets a temporary value.",
          ),
        ],
        [
          t("Выберите материалы и языки", "Choose assets and languages"),
          t(
            "Для пары изображений оставьте «Баннеры» и «Иконки». Поле «Языки карточек и описаний» добавляет общие языки в карточки. Если язык не указан ни в форме, ни в файле, новая карточка получит en-US.",
            "For images only, keep Banners and Icons selected. The shared languages field adds languages to the apps. With no language in either the form or file, a new app defaults to en-US.",
          ),
        ],
        [
          t("Запустите или сохраните", "Start or save"),
          t(
            "«Запустить для списка» отправит в очередь до 40 приложений. В «Дополнительно» можно сохранить до 200 строк через «Только добавить» или открыть ручную настройку для 40 строк. При ручной настройке карточки сохранятся до запуска.",
            "Start for list queues up to 40 apps. Under Advanced, use Add only to save up to 200 rows or configure up to 40 manually. Manual setup saves the records before you start generation.",
          ),
        ],
      ],
    },
    {
      id: "art",
      icon: Images,
      title: t("Иконки и баннеры", "Icons and banners"),
      intro: t(
        "В «Креативах» можно подготовить иконку 512 × 512 и баннер 1024 × 500 по отдельности или вместе.",
        "In Creatives, prepare a 512 × 512 icon and a 1024 × 500 banner separately or together.",
      ),
      sections: [
        [
          t("Оформление по бренду", "Brand artwork"),
          t(
            "Выключите обе заглушки. «Соответствие стилю бренда» по умолчанию равно 65 %. При 100 % найденный стиль получает строгий приоритет. Если бренд не найден, результат помечается как дизайн по названию. Проверьте надпись и логотип на готовой картинке.",
            "Turn off both placeholder modes. Brand style strength defaults to 65%. At 100%, a found brand style takes strict priority. If the brand is not found, the result is marked as name-only design. Check the spelling and logo in the result.",
          ),
        ],
        [
          t("Стиль заглушки приложения", "App placeholder style"),
          t(
            "Включите режим, чтобы использовать тему приложения. При силе выше нуля поиск бренда и выбор сюжета отключаются. При 0 % снова действует режим бренда.",
            "Enable this mode to use the app theme. Above 0%, web search and scene selection turn off. Set it to 0% to restore brand mode.",
          ),
        ],
        [
          t("Полностью белая заглушка", "Theme only · no branding"),
          t(
            "Для новых иконок и баннеров заполните «Подтверждённые функции» или facts в списке. Студия передаст только тему и попросит исключить бренд, надписи и азартные символы. Цвет фона свободный. Настройки описаний сохранятся.",
            "For new icons and banners, fill in Verified features or the facts field in your list. The studio uses the theme alone and asks for no brand, lettering or gambling symbols. The background can be any color. Description settings stay unchanged.",
          ),
        ],
        [
          t("Логотип и надписи", "Logo and lettering"),
          t(
            "Для полного исключения выберите «Контроль элементов» → «Логотип» → «Убрать». Для частичного перекрытия включите «Прикрыть логотип элементами поверх бренда». Язык текста на креативе выбирается отдельно от языка описаний.",
            "For no logo, choose Element controls → Logo → Remove. For partial coverage, enable logo overlap. Artwork text and listing descriptions have separate language settings.",
          ),
        ],
      ],
    },
    {
      id: "scene",
      icon: SlidersHorizontal,
      title: t("Контроль элементов", "Element controls"),
      intro: t(
        "Настройки доступны в карточке, в заданиях автоматизации и при добавлении списком. В партии они применяются ко всем выбранным приложениям.",
        "These settings are available in app details, automations and bulk import. In a batch, they apply to all selected apps.",
      ),
      sections: [
        [
          t("Что добавить или убрать", "What to include"),
          t(
            "Для логотипа, персонажа, объектов, фона и текста выберите «Авто», «Добавить», «Убрать» или «Сохранить». Последний режим просит повторить элемент с референса. В поле «Уточнение к объектам» можно описать нужные предметы.",
            "Choose Auto, Add, Remove or Keep for the logo, character, objects, background and text. Keep asks the model to match the reference. Use object details to specify individual props.",
          ),
        ],
        [
          t("Сила гембла", "Gambling intensity"),
          t(
            "При 0 % автоподбор исключает азартные предметы, но ручной выбор сохраняется. По умолчанию стоит 50 %. От 70 % предметы заметнее. Ползунок скрыт, если объекты исключены или действует заглушка. Для неизвестного бренда рулетку, барабаны и слот 777 нужно выбрать явно.",
            "At 0%, automatic selection excludes gambling props, but manual selections remain. The default is 50%. From 70%, props are more prominent. Removing objects or enabling a placeholder hides this slider. For unknown brands, choose roulette, reels and 777 slots explicitly.",
          ),
        ],
        [
          t("Сюжет и стиль", "Scene and style"),
          t(
            "Выберите до четырёх деталей из групп «Персонажи», «Декор» и «Гембл». Для пары укажите деталь иконки. Баннер получит весь набор. Страна задаёт местный акцент. Флаг выбирается отдельно.",
            "Choose up to four details across characters, decorations and gambling props. For a pair, choose one detail for the icon. The banner gets the full set. Country provides a local accent. The flag is optional.",
          ),
        ],
        [
          t("Единый стиль для партии", "One style for the batch"),
          t(
            "Для приложений одного бренда задайте общую палитру и свет. Разные бренды в партии получают свою палитру, если фирменный стиль не найден. Фирменные цвета остаются в приоритете.",
            "For apps of one brand, set a shared palette and lighting. Different brands in a batch get their own palette when no brand style is found. Brand colors retain priority.",
          ),
        ],
      ],
    },
    {
      id: "mockups",
      icon: Smartphone,
      title: t("Бесшовные мокапы", "Seamless mockups"),
      intro: t(
        "Создайте серию из 3–5 вертикальных слайдов с общим фоном. Размер каждого слайда 1080 × 1920.",
        "Make a sequence of 3–5 portrait slides with one continuous background. Each slide measures 1080 × 1920.",
      ),
      sections: [
        [
          t("Загрузите экраны", "Upload screens"),
          t(
            "В «Креативах» выберите материал «Бесшовные мокапы», язык и число слайдов. Для использования своих скриншотов выберите одно приложение и нажмите «Добавить скриншоты».",
            "In Creatives, select Seamless mockups, a language and a slide count. To use your own screenshots, select a single app and choose Add screenshots.",
          ),
        ],
        [
          t("Проверьте порядок", "Check the order"),
          t(
            "Подберите по одному вертикальному скриншоту на каждый слайд. Расставьте экраны в нужном порядке. Без скриншотов модель подготовит концепт с нарисованным интерфейсом.",
            "Choose one portrait screenshot for each slide. Arrange them in order. With no screenshots, the model produces a concept with an illustrated interface.",
          ),
        ],
        [
          t("Скачайте всю серию", "Download the series"),
          t(
            "Просмотрите стыки в общей панораме и проверьте читаемость экранов. Для экспорта утверждённой серии согласуйте все слайды.",
            "Check the seams in the full panorama and make sure the screens are readable. Approve all slides before exporting an approved series.",
          ),
        ],
      ],
    },
    {
      id: "aso",
      icon: Languages,
      title: t("Описания и языки", "Descriptions and languages"),
      intro: t(
        "ASO Studio хранит название, краткое и полное описание отдельно для каждой локали.",
        "ASO Studio stores a separate title, short description and full description for each locale.",
      ),
      sections: [
        [
          t("Как добавить язык", "Add a language"),
          t(
            "Откройте «Локализации» в карточке. При генерации описаний и мокапов можно сразу выбрать новые языки в группе «Добавить при запуске». Они появятся в карточках при постановке задания в очередь.",
            "Open Localizations in the app. When generating descriptions or mockups, choose new languages under Add at launch. They are added to the app when the job is queued.",
          ),
        ],
        [
          t("Что указать в задании", "Set up the brief"),
          t(
            "Проверьте функции и заполните «Намерения пользователя». Для полного описания студия проверяет два точных упоминания постоянного package ID. Это внутреннее правило. При необходимости включите дисклеймер 18+ и проверьте его язык.",
            "Verify features and fill in User intent. For a generated full description, the studio checks for two exact mentions of a permanent package ID. This is an internal rule. Enable the optional 18+ disclaimer if needed and check its language.",
          ),
        ],
        [
          t("Как проверить текст", "Check the text"),
          t(
            "В «Проверках» откройте «По версиям». Проверьте длину полей, плотность ключей и сходство с другими текстами. Для отдельного анализа Google NLP администратору нужно подключить сервис.",
            "In Checks, open By version. Review field lengths, keyword density and similarity to other text. Google NLP analysis requires an administrator to connect the service.",
          ),
        ],
      ],
    },
    {
      id: "queue",
      icon: ListChecks,
      title: t("Очередь и ошибки", "Queue and errors"),
      intro: t(
        "Откройте «Автоматизации». В столбце «Готово» видно, сколько задач завершено. Нажмите миниатюру, чтобы пролистать результаты.",
        "Open Automations. The progress column shows how many tasks are complete. Select a thumbnail to browse results.",
      ),
      sections: [
        [
          t("Частично завершено", "Partially completed"),
          t(
            "Откройте историю и найдите приложение, материал и причину сбоя. При HTTP 400 проверьте параметры изображения, модель и референсы. Готовые работы останутся доступны.",
            "Open the history to identify the app, asset and error. For HTTP 400, check image settings, model and references. Completed results stay available.",
          ),
        ],
        [
          t("Повторить или повторить ошибки", "Repeat or retry errors"),
          t(
            "«Повторить» откроет настройки нового задания. «Повторить ошибки» повторно отправит только неудачные задачи исходной партии. Повторный вызов модели может оплачиваться отдельно.",
            "Repeat opens editable settings for a new job. Retry errors resubmits only failed tasks in the original job. Model calls may incur additional charges.",
          ),
        ],
        [
          t(
            "Превышен лимит заданий рабочего пространства",
            "Workspace task limit exceeded",
          ),
          t(
            "За один запуск доступно до 200 задач. Например, для 40 приложений по одной иконке, баннеру и описаниям на трёх языках потребуется 200 задач. Разделите большую партию. Если исчерпан дневной лимит, обратитесь к администратору.",
            "The limit is 200 tasks per launch. For example, 40 apps with one icon, one banner and descriptions in three languages take 200 tasks. Split larger batches. If the daily quota is exhausted, contact an administrator.",
          ),
        ],
      ],
    },
    {
      id: "export",
      icon: PackageOpen,
      title: t("Согласование и экспорт", "Review and export"),
      intro: t(
        "Скачивайте отдельные изображения из очереди или соберите полный комплект из карточки приложения.",
        "Download individual images from the queue or export a complete listing from the app.",
      ),
      sections: [
        [
          t("Согласование версий", "Version review"),
          t(
            "Проверьте изображение или текст и отправьте нужную версию на согласование. После исправлений у новой версии будет свой статус. В разделе «Согласование» отфильтруйте материалы по статусу «Утверждено».",
            "Check the image or text and submit the chosen version for review. Each revision has its own status. Filter for Approved in Reviews to see approved work.",
          ),
        ],
        [
          t("ZIP с выбранными изображениями", "ZIP of selected images"),
          t(
            "В «Автоматизациях» нажмите «Скачать». Выберите приложение, папки или отдельные изображения. Для временного ID можно задать имя только для архива. Пример имени файла — icon1_com.example.app.png.",
            "In Automations, choose Download and select an app, folders or individual images. A temporary ID can be replaced just for this archive. Example filename — icon1_com.example.app.png.",
          ),
        ],
        [
          t("Комплект приложения", "App package"),
          t(
            "Нажмите «Экспорт» в карточке. Выберите «Только утверждённые» или «Референсы (последние версии)». ZIP включает изображения и тексты, JSON содержит манифест и метаданные, CSV подходит для таблиц.",
            "Select Export in the app. Choose approved versions or the latest references. ZIP includes images and text, JSON contains the manifest and metadata, and CSV is for spreadsheets.",
          ),
        ],
      ],
    },
    {
      id: "access",
      icon: Settings2,
      title: t("Доступ и интеграции", "Access and integrations"),
      intro: t(
        "Доступные действия зависят от роли, рабочего пространства и назначенных брендов.",
        "Available actions depend on your role, workspace and assigned brands.",
      ),
      sections: [
        [
          t("Не видно кнопки или приложения", "Missing action or app"),
          t(
            "Проверьте выбранное пространство. Импорт списком доступен администратору и менеджеру. Если нет нужного бренда или приложения, уточните права у администратора.",
            "Check your workspace. Bulk import is available to administrators and managers. If a brand or app is missing, ask your administrator to check your access.",
          ),
        ],
        [
          t("Провайдер и ключи", "Providers and keys"),
          t(
            "Администратор подключает провайдера в разделе «Настройки» → «Интеграции». Для генерации изображений нужна графическая модель, для описаний — текстовая. Для совместного запуска выберите провайдера, который поддерживает оба формата. Без ключей доступны ручные редакторы, каталог, проверки и экспорт.",
            "An administrator connects providers under Settings → Integrations. Images require an image model and descriptions a text model. For a combined launch use a provider supporting both. Manual editing, catalogs, internal checks and export are available without keys.",
          ),
        ],
        [
          t("Как пройти тур повторно", "Replay the tour"),
          t(
            "Закройте документацию и нажмите «Тур» в шапке. На телефоне нажмите компас. Счётчик шагов открывает список тем. Тур показывается автоматически один раз на учётную запись. Упражнения не запускают платную генерацию.",
            "Close this guide and choose Tour in the header, or the compass on mobile. Select the step counter to jump to a topic. The tour starts automatically once per account. Practice steps do not start paid generation.",
          ),
        ],
      ],
    },
  ];
}

// Reviewed platform reference. Each job stores the exact guidance it used.
export const asoEdition = "2026-11-30.1";
export type Evidence = "official" | "editorial" | "hypothesis";
export const evidenceNames = {
  official: "Требования Google Play",
  editorial: "Редакционные рекомендации",
  hypothesis: "Неподтверждённые гипотезы",
} as const;
const play = "https://support.google.com/googleplay/android-developer/answer/";
type Rule = {
  id: string;
  level: Evidence;
  title: string;
  body: string;
  source: string;
  url?: string;
  prompt?: boolean;
};
export const asoRules: Rule[] = [
  {
    id: "play-length",
    level: "official",
    title: "Размер полей листинга",
    body: "Название — до 30 символов, краткое описание — до 80, полное — до 4000 в каждой локали.",
    source: "Google Play Console Help · Product details",
    url: play + "9859152",
    prompt: true,
  },
  {
    id: "play-truth",
    level: "official",
    title: "Достоверность и релевантность",
    body: "Описание и графика должны точно представлять функции приложения. Избегайте нерелевантных повторов и блоков ключевых слов. В названии, иконке и имени разработчика запрещены заявления о месте в рейтингах, цене и промоакциях.",
    source: "Google Play Developer Policy · Metadata",
    url: play + "9898842",
    prompt: true,
  },
  {
    id: "play-csl",
    level: "official",
    title: "Варианты страницы для аудиторий",
    body: "Play Console указывает предел в 50 страниц листинга. Для отдельных рынков можно локализовать название, описания и графику.",
    source: "Google Play Console Help · Custom store listings",
    url: play + "9867158",
  },
  {
    id: "opening",
    level: "editorial",
    title: "Первая строка и польза",
    body: "Назовите назначение приложения и конкретную пользу для известной аудитории. В кратком описании выберите одну подтверждённую возможность.",
    source: "PLAY.ASO §§ 2, 7.4, 9.2",
    prompt: true,
  },
  {
    id: "scenarios",
    level: "editorial",
    title: "Сценарии и факты",
    body: "Свяжите функцию с действием пользователя и его результатом. Порядок абзацев определяет задача читателя. Цифры, награды, условия оплаты и доступ офлайн требуют подтверждения в профиле приложения.",
    source: "PLAY.ASO §§ 1, 2.3, 6, 9.2, 9.5",
    prompt: true,
  },
  {
    id: "language",
    level: "editorial",
    title: "Интент и локализация",
    body: "Выберите релевантные темы из разрешённых ключей своего бренда. Пишите естественно на языке указанной локали, учитывайте местные термины. Сохраните единые названия функций. При отсутствии фактов заполните clarifications.",
    source: "PLAY.ASO §§ 3, 7.1–7.5, 8, 9.3, 9.6",
    prompt: true,
  },
  {
    id: "visuals",
    level: "editorial",
    title: "Графика и отзывы",
    body: "Проверяйте читаемость подписей на уменьшенном изображении и соответствие показанного сценария продукту. Отзывы помогают находить реальные вопросы. В ответе разберите вопрос пользователя.",
    source: "PLAY.ASO §§ 4, 5, 9.4, 9.6",
  },
  {
    id: "experiment",
    level: "editorial",
    title: "Проверка изменений",
    body: "Зафиксируйте рынок, версию и исходный период. Меняйте по одному фактору. Для выводов о спросе, позиции и конверсии нужны реальные измерения в сопоставимых условиях.",
    source: "PLAY.ASO §§ 9.1, 9.3, 9.5–9.7",
  },
  {
    id: "density",
    level: "hypothesis",
    title: "Целевая плотность и вес полей",
    body: "Диапазон 1–2%, заданные границы абзацев и равенство весов названия и описания не подтверждены как правила Google. Плотность служит редактору для разбора повторов.",
    source: "PLAY.ASO §§ 1, 2.3, 7, 9.7–9.8",
  },
  {
    id: "ranking",
    level: "hypothesis",
    title: "Ранжирование и индексация",
    body: "Тезисы о блокировке позиций после удаления за 24 часа, прямой индексации ответов и текста на скриншотах, фильтрах AI-Slop и Semantic Indexing 2.0 требуют независимых подтверждений.",
    source: "PLAY.ASO §§ 1, 4, 5, 7, 9.1–9.8",
  },
  {
    id: "uplift",
    level: "hypothesis",
    title: "Прогноз эффекта",
    body: "Примеры роста CTR от видео, влияния размера подписей и результатов отдельных CSL-экспериментов нельзя переносить на новое приложение без измерений.",
    source: "PLAY.ASO §§ 5, 9.1, 9.5–9.8",
  },
];
export const listingGuidance = {
  edition: asoEdition,
  rules: asoRules
    .filter((r) => r.prompt && r.level !== "hypothesis")
    .map(({ id, level, body, source }) => ({ id, level, body, source })),
};

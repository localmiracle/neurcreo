import type { ReactNode } from "react";
import type { Action, Entity } from "@/lib/client";
import { roles } from "@/lib/roles";
import { tr } from "@/lib/i18n";
import { localeName } from "@/lib/locales";

export type TourRenderer = (
  route: string,
  navigate: (route: string) => void,
  action: Action,
  search?: string,
) => ReactNode;
// Keep the seven original storage keys so a saved step survives role and order changes.
const chapters = [
  { id: "0", title: "Профиль бренда" },
  { id: "1", title: "Карточка приложения" },
  { id: "batch", title: "Добавление списком" },
  { id: "2", title: "Графика для листинга" },
  { id: "controls", title: "Настройка креативов" },
  { id: "3", title: "Тексты по локалям" },
  { id: "4", title: "Проверка метаданных" },
  { id: "5", title: "Согласование версий" },
  { id: "6", title: "Экспорт комплекта" },
] as const;
type ChapterId = (typeof chapters)[number]["id"];

export function tourChapters(role: string) {
  return chapters.filter(({ id }) => {
    if (id === "batch") return roles.manage.includes(role);
    if (id === "controls")
      return roles.visual.includes(role) || role === "operator";
    return true;
  });
}

type Exercise =
  | { kind: "navigate"; destination: string }
  | { kind: "click" | "search" | "export" | "batch" | "controls" }
  | { kind: "choose"; value: string };
type Lesson = {
  route: string;
  target: string;
  instruction: string;
  outcome: string;
  exercise: Exercise;
  search?: string;
};
export const formatInstruction =
  "Выберите JSON в поле формата, чтобы подготовить манифест и метаданные.";
export function tourLessons(app?: Entity): Record<ChapterId, Lesson> {
  const base = app ? "application/" + app.id : "";
  const locales = app?.locales ?? [];
  const nextLocale = locales[1] ?? locales[0];
  const format: Lesson = {
    route: "export-options",
    target: "export-format",
    instruction: tr(formatInstruction),
    outcome: tr(
      "JSON содержит манифест и метаданные. Для изображений выберите ZIP. Тур не создаёт файлы.",
    ),
    exercise: { kind: "choose", value: "json" },
  };
  return {
    "0": app
      ? {
          route: base,
          target: "brand-profile",
          instruction: tr(
            "Нажмите на название бренда в параметрах листинга, чтобы открыть его профиль.",
          ),
          outcome: tr(
            "Профиль открыт. Здесь можно сверить тон текстов, ключевые слова и визуальные референсы.",
          ),
          exercise: { kind: "navigate", destination: "brand/" + app.brand_id },
        }
      : {
          route: "brands",
          target: "catalog-search",
          instruction: tr(
            "Введите название бренда в строке поиска и нажмите Enter.",
          ),
          outcome: tr(
            "В рабочем каталоге откройте профиль из результатов поиска. Здесь хранятся стиль бренда и референсы.",
          ),
          exercise: { kind: "search" },
        },
    "1": app
      ? {
          route: "applications",
          target: "open-app-" + app.id,
          search: app.package,
          instruction: tr(
            "Нажмите на название приложения в каталоге, чтобы открыть его карточку.",
          ),
          outcome: tr(
            "Карточка открыта. В ней собраны функции приложения, локали и разделы с материалами.",
          ),
          exercise: { kind: "navigate", destination: base },
        }
      : {
          route: "applications",
          target: "registry",
          instruction: tr("Переключите каталог в режим «Реестр»."),
          outcome: tr(
            "Реестр открыт. Здесь будут видны бренды, языки и статусы приложений.",
          ),
          exercise: { kind: "click" },
        },
    batch: {
      route: "applications",
      target: "batch-import",
      instruction: tr(
        "Нажмите «Добавить списком». Попробуем на примере без создания карточек и платных заданий.",
      ),
      outcome: tr(
        "Остались баннеры и иконки. За раз можно запустить до 40 приложений или сохранить до 200 через «Только добавить».",
      ),
      exercise: { kind: "batch" },
    },
    controls: {
      route: "creative-options",
      target: "element-controls",
      instruction: tr(
        "Раскройте «Контроль элементов». Здесь задают, что добавить, убрать или сохранить с референса.",
      ),
      outcome: tr(
        "При 0 % автоподбор исключает азартные предметы. Детали, выбранные вручную в разделе «Сюжет и стиль», сохраняются.",
      ),
      exercise: { kind: "controls" },
    },
    "2": app
      ? {
          route: base,
          target: "tab-creative",
          instruction: tr("Откройте вкладку «Креативы» в карточке приложения."),
          outcome: tr(
            "Здесь собраны иконки, баннеры и скриншоты. Ход генерации и повтор заданий доступны в «Автоматизациях».",
          ),
          exercise: { kind: "navigate", destination: base + "/creative" },
        }
      : {
          route: "assets",
          target: "asset-table",
          instruction: tr("Нажмите значок таблицы в библиотеке ассетов."),
          outcome: tr(
            "Включена таблица. Здесь можно сравнивать типы материалов, версии и статусы.",
          ),
          exercise: { kind: "click" },
        },
    "3":
      app && nextLocale
        ? {
            route:
              base +
              (locales.length > 1 ? "/aso/" + locales[0] : "/localizations"),
            target:
              locales.length > 1 ? "listing-locale" : "editor-" + nextLocale,
            instruction: (locales.length > 1
              ? tr("В поле локализации выберите {locale}.")
              : tr("Откройте редактор для локали {locale}.")
            ).replace("{locale}", localeName(nextLocale)),
            outcome: tr(
              "У каждой локали свои название и описания. Новые языки можно добавить при запуске генерации.",
            ).replace("{locale}", localeName(nextLocale)),
            exercise: {
              kind: "navigate",
              destination: base + "/aso/" + nextLocale,
            },
          }
        : {
            route: "applications",
            target: "more-filters",
            instruction: tr(
              "Раскройте «Ещё фильтры», чтобы найти фильтр по локали.",
            ),
            outcome: tr(
              "Здесь можно сузить каталог до одного языка. У каждой локали приложения будет свой текст.",
            ),
            exercise: { kind: "click" },
          },
    "4": {
      route: "quality",
      target: "quality-versions",
      instruction: tr(
        "Нажмите «По версиям», чтобы перейти от сводки к проверкам отдельных текстов.",
      ),
      outcome: tr(
        "Проверьте длину полей, плотность ключей и сходство текстов. Для анализа Google NLP нужно подключить сервис.",
      ),
      exercise: { kind: "click" },
    },
    "5": {
      route: "reviews",
      target: "review-status",
      instruction: tr("В фильтре статуса выберите «Утверждено»."),
      outcome: tr(
        "Фильтр применён. В списке остаются только утверждённые командой версии.",
      ),
      exercise: { kind: "choose", value: "approved" },
    },
    "6": app
      ? {
          route: base,
          target: "export",
          instruction: tr(
            "Нажмите «Экспорт» в карточке приложения, чтобы открыть параметры комплекта.",
          ),
          outcome: format.outcome,
          exercise: { kind: "export" },
        }
      : format,
  };
}

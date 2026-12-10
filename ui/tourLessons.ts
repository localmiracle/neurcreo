import type { ReactNode } from "react";
import type { Action, Entity } from "@/lib/client";
import { tr } from "@/lib/i18n";
import { localeName } from "@/lib/locales";

export type TourRenderer = (
  route: string,
  navigate: (route: string) => void,
  action: Action,
  search?: string,
) => ReactNode;
export const tourChapters = [
  "Профиль бренда",
  "Карточка приложения",
  "Графика для листинга",
  "Тексты по локалям",
  "Проверка метаданных",
  "Согласование версий",
  "Экспорт комплекта",
] as const;

type Exercise =
  | { kind: "navigate"; destination: string }
  | { kind: "click" | "search" | "export" }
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
export function tourLessons(app?: Entity): Lesson[] {
  const base = app ? "application/" + app.id : "";
  const locales = app?.locales ?? [];
  const nextLocale = locales[1] ?? locales[0];
  const format: Lesson = {
    route: "export-options",
    target: "export-format",
    instruction: tr(formatInstruction),
    outcome: tr(
      "Формат выбран. В рабочем экспорте JSON содержит манифест и метаданные, а ZIP также включает изображения.",
    ),
    exercise: { kind: "choose", value: "json" },
  };
  return [
    app
      ? {
          route: base,
          target: "brand-profile",
          instruction: tr(
            "Нажмите «Открыть профиль» в параметрах листинга. Здесь команда хранит правила бренда.",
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
            "Поиск применён. Когда команда добавит бренд, его профиль можно будет открыть из результатов.",
          ),
          exercise: { kind: "search" },
        },
    app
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
    app
      ? {
          route: base,
          target: "tab-creative",
          instruction: tr("Откройте вкладку «Креативы» в карточке приложения."),
          outcome: tr(
            "Галерея открыта. Здесь хранятся версии иконок, обложек и скриншотов.",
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
            "Открыта версия для {locale}. У неё свои название, краткое и полное описания.",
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
    {
      route: "quality",
      target: "quality-versions",
      instruction: tr(
        "Нажмите «По версиям», чтобы перейти от сводки к проверкам отдельных текстов.",
      ),
      outcome: tr(
        "Вы видите отчёты по версиям. Они помогают найти ограничения, проверить ключи и сходство текстов.",
      ),
      exercise: { kind: "click" },
    },
    {
      route: "reviews",
      target: "review-status",
      instruction: tr("В фильтре статуса выберите «Утверждено»."),
      outcome: tr(
        "Фильтр применён. В списке остаются только утверждённые командой версии.",
      ),
      exercise: { kind: "choose", value: "approved" },
    },
    app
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
  ];
}

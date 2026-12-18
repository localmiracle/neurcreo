import { parse } from "csv-parse/sync";
import { z } from "zod";
import { check, Problem } from "./db";
import { locale, locales, name, taskInput } from "../lib/schema";

export const batchImportInput = z.object({
  input: z.string().min(1).max(200000),
  brand_id: z.string().uuid().optional(),
  forGeneration: z.boolean().default(true),
  locales: locales.optional(),
  generation: z.object({
    provider: taskInput.shape.provider,
    strength: taskInput.shape.strength,
    obscureBrandMark: taskInput.shape.obscureBrandMark,
    brandMaskPercent: taskInput.shape.brandMaskPercent,
    appStubStyle: taskInput.shape.appStubStyle,
    appStubPercent: taskInput.shape.appStubPercent,
    gamblePercent: taskInput.shape.gamblePercent,
    useBrandRefs: taskInput.shape.useBrandRefs,
    creativeTextLocale: taskInput.shape.creativeTextLocale,
    elements: taskInput.shape.elements,
    objectDetails: taskInput.shape.objectDetails,
    themeOnly: taskInput.shape.themeOnly,
    searchBrand: taskInput.shape.searchBrand,
    scene: taskInput.shape.scene,
    userIntents: taskInput.shape.userIntents,
    addDisclaimer: taskInput.shape.addDisclaimer,
    disclaimerText: taskInput.shape.disclaimerText,
    requestKey: taskInput.shape.requestKey,
    types: z.array(z.enum(["metadata", "banner", "icon"])).min(1).max(3),
  }).optional(),
});

export const batchMissingFacts = "Подтверждённых сведений о функциях приложения пока нет. Уточните их перед подготовкой описания.";
export { batchPackagePrefix } from "../lib/listing-options";

const headings: Record<string, string> = {
  name: "name",
  "app name": "name",
  application: "name",
  название: "name",
  приложение: "name",
  "выбранное название": "name",
  app_name: "name",
  appname: "name",
  title: "name",
  brand: "brand",
  бренд: "brand",
  "назначенный бренд": "brand",
  assigned_brand: "brand",
  "assigned brand": "brand",
  assignedbrand: "brand",
  package: "package",
  "package id": "package",
  "package name": "package",
  package_id: "package",
  packageid: "package",
  "идентификатор приложения": "package",
  пакет: "package",
  facts: "facts",
  факты: "facts",
  функции: "facts",
  theme: "facts",
  тема: "facts",
  "исходная тема": "facts",
  "исходная тема игры": "facts",
  theme_description: "facts",
  "theme description": "facts",
  themedescription: "facts",
  description: "facts",
  описание: "facts",
  locales: "locales",
  локали: "locales",
  язык: "locales",
  языки: "locales",
  locale: "locales",
};

const header = (value: string) =>
  value
    .trim()
    .toLocaleLowerCase()
    .replace(/^"|"$/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");

function fieldOf(raw: Record<string, unknown>, key: string) {
  for (const [k, v] of Object.entries(raw)) {
    if (headings[header(k)] === key && v != null && String(v).trim())
      return String(v).trim();
  }
  return "";
}

function normalizeRow(raw: Record<string, unknown>, index: number, baseLine: number) {
  return {
    name: fieldOf(raw, "name"),
    brand: fieldOf(raw, "brand"),
    package: fieldOf(raw, "package"),
    facts: fieldOf(raw, "facts"),
    locales: fieldOf(raw, "locales"),
    line: baseLine + index,
  };
}

function parseJsonApps(input: string): Record<string, string>[] | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith("[") && !trimmed.startsWith("{")) return null;
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    throw new Problem(
      422,
      "JSON списка приложений повреждён. Проверьте скобки, запятые и кавычки",
    );
  }
  const list = Array.isArray(data)
    ? data
    : data &&
        typeof data === "object" &&
        Array.isArray((data as { apps?: unknown }).apps)
      ? (data as { apps: unknown[] }).apps
      : data &&
          typeof data === "object" &&
          Array.isArray((data as { applications?: unknown }).applications)
        ? (data as { applications: unknown[] }).applications
        : null;
  check(list, 422, "JSON должен быть массивом приложений или объектом с полем apps");
  return list.map((item, index) => {
    check(
      item && typeof item === "object" && !Array.isArray(item),
      422,
      "Элемент " + (index + 1) + ": ожидается объект приложения",
    );
    const row = normalizeRow(item as Record<string, unknown>, index, 1);
    return {
      name: row.name,
      brand: row.brand,
      package: row.package,
      facts: row.facts,
      locales: row.locales,
    };
  });
}

export function batchRows(input: string, maximum: number) {
  const clean = input.replace(/^\uFEFF/, "").replace(/^(?:[ \t]*\r?\n)+/, "");
  const jsonRows = parseJsonApps(clean);
  let rows: Record<string, string>[];
  let delimiter: string | undefined;
  if (jsonRows) {
    rows = jsonRows;
  } else {
    const first = clean.split(/\r?\n/, 1)[0];
    delimiter = ["\t", ",", ";"].find((value) =>
      first.split(value).some((piece) => headings[header(piece)] === "name"),
    );
    check(
      delimiter || !first.includes("\t"),
      422,
      "Добавьте в первую строку таблицы заголовок «Название» (или вставьте JSON-массив)",
    );
    try {
      rows = delimiter
        ? parse(clean, {
            delimiter,
            columns: (columns: string[]) =>
              columns.map((col) => headings[header(col)] || false),
            skip_empty_lines: true,
            trim: true,
            max_record_size: 30000,
          })
        : clean
            .split(/\r?\n/)
            .filter((line) => line.trim())
            .map((line) => ({ name: line }));
    } catch {
      throw new Problem(
        422,
        "Проверьте заголовок таблицы и количество столбцов в строках",
      );
    }
  }
  check(
    rows.length > 0 && rows.length <= maximum,
    422,
    maximum === 40
      ? "За один запуск можно обработать до 40 приложений. Чтобы сохранить больший список, откройте «Дополнительно» и нажмите «Только добавить»."
      : "Для импорта укажите от 1 до 200 приложений",
  );
  return rows.map((row, index) => {
    const n = name.safeParse(row.name);
    const targetBrand = name.safeParse(row.brand || row.name);
    const langs = z
      .array(locale)
      .min(1)
      .max(40)
      .safeParse(
        (row.locales || "en-US").split(/[;,\s]+/).filter(Boolean),
      );
    const facts = (row.facts || "").trim();
    const appPackage = (row.package || "").trim();
    const line = jsonRows ? index + 1 : index + (delimiter ? 2 : 1);
    check(
      n.success && targetBrand.success,
      422,
      "Строка " + line + ": укажите название до 180 символов",
    );
    check(
      langs.success,
      422,
      "Строка " + line + ": укажите язык в формате ru-RU или en-US",
    );
    check(
      facts.length <= 16000,
      422,
      "Строка " + line + ": сократите факты до 16000 символов",
    );
    check(
      !appPackage ||
        (appPackage.length <= 220 &&
          /^[a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*)+$/.test(appPackage)),
      422,
      "Строка " + line + ": проверьте package ID приложения",
    );
    return {
      line,
      name: n.data,
      brand: targetBrand.data,
      separateBrand: !!row.brand?.trim(),
      package: appPackage,
      facts,
      locales: [...new Set(langs.data)],
      explicitLocales: !!row.locales?.trim(),
    };
  });
}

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
    requestKey: taskInput.shape.requestKey,
    types: z.array(z.enum(["metadata", "banner", "icon"])).min(1).max(3),
  }).optional(),
});

export const batchMissingFacts = "Подтверждённых сведений о функциях приложения пока нет. Уточните их перед подготовкой описания.";
export const batchPackagePrefix = "studio.neurcreo.draft.p";

const headings: Record<string, string> = {
  name: "name",
  "app name": "name",
  application: "name",
  название: "name",
  приложение: "name",
  brand: "brand",
  бренд: "brand",
  package: "package",
  "package id": "package",
  "package name": "package",
  "идентификатор приложения": "package",
  facts: "facts",
  факты: "facts",
  функции: "facts",
  locales: "locales",
  локали: "locales",
  язык: "locales",
};

const header = (value: string) => value.trim().toLocaleLowerCase().replace(/^"|"$/g, "");

export function batchRows(input: string, maximum: number) {
  const clean = input.replace(/^\uFEFF/, "").replace(/^(?:[ \t]*\r?\n)+/, "");
  const first = clean.split(/\r?\n/, 1)[0];
  const delimiter = ["\t", ",", ";"].find((value) =>
    first.split(value).some((piece) => headings[header(piece)] === "name"),
  );
  check(delimiter || !first.includes("\t"), 422, "Добавьте в первую строку таблицы заголовок «Название»");
  let rows: Record<string, string>[];
  try {
    rows = delimiter
      ? parse(clean, {
          delimiter,
          columns: (columns: string[]) => columns.map((col) => headings[header(col)] || false),
          skip_empty_lines: true,
          trim: true,
          max_record_size: 30000,
        })
      : clean.split(/\r?\n/).filter((line) => line.trim()).map((line) => ({ name: line }));
  } catch {
    throw new Problem(422, "Проверьте заголовок таблицы и количество столбцов в строках");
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
    const langs = z.array(locale).min(1).max(40).safeParse((row.locales || "ru-RU").split(/[;,\s]+/).filter(Boolean));
    const facts = (row.facts || "").trim();
    const appPackage = (row.package || "").trim();
    const line = index + (delimiter ? 2 : 1);
    check(n.success && targetBrand.success, 422, "Строка " + line + ": укажите название до 180 символов");
    check(langs.success, 422, "Строка " + line + ": укажите язык в формате ru-RU или en-US");
    check(facts.length <= 16000, 422, "Строка " + line + ": сократите факты до 16000 символов");
    check(
      !appPackage || (appPackage.length <= 220 && /^[a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*)+$/.test(appPackage)),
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

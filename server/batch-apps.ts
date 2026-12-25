import { BatchFormatError, readBatchInput } from "../lib/batch-input";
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

export function batchRows(input: string, maximum: number) {
  let parsed;
  try {
    parsed = readBatchInput(input, parse);
  } catch (error) {
    if (error instanceof BatchFormatError) throw new Problem(422, error.message);
    throw error;
  }
  const { rows, firstLine } = parsed;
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
    const line = index + firstLine;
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

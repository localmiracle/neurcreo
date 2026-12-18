import { z } from "zod";
import { sceneSchema } from "./creative-scene";
export const id = z.string().uuid();
export const name = z.string().trim().min(1).max(180);
const text = z.string().trim().max(16000).default("");
export const locale = z
  .string()
  .max(35)
  .refine((v) => {
    try {
      return Intl.getCanonicalLocales(v).length === 1;
    } catch {
      return false;
    }
  }, "Некорректная локаль")
  .transform((v) => Intl.getCanonicalLocales(v)[0]);
export const locales = z
  .array(locale)
  .min(1)
  .max(40)
  .transform((a) => [...new Set(a)]);
export const profile = z.object({
  description: text,
  category: text,
  audience: text,
  rights: text,
  markets: text,
  languages: text,
  owner: text,
  status: z.enum(["active", "draft", "archived"]).default("active"),
  style: text,
  colors: text,
  rules: text,
  tone: text,
  keywords: text,
  excluded: text,
  intents: text,
  claims: text,
  examples: text,
});
export const brandInput = z.object({
  id: id.optional(),
  name,
  profile,
  version: z.number().int().positive().optional(),
});
export const appInput = z.object({
  id: id.optional(),
  brand_id: id,
  name,
  package: z
    .string()
    .max(220)
    .regex(/^[a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*)+$/, "Некорректный package name"),
  owner_name: text,
  markets: text,
  creative_notes: text,
  semantic_notes: text,
  facts: z.string().trim().min(1).max(16000),
  category: text,
  locales,
  status: z.enum(["preparation", "active", "archived"]).default("preparation"),
});
export const listing = z.object({
  title: z.string().max(500),
  short: z.string().max(2000),
  full: z.string().max(18000),
  clarifications: z.array(z.string().max(500)).max(30).default([]),
});
export type Listing = z.infer<typeof listing>;
export const kinds = [
  "icon",
  "banner",
  "screenshot",
  "mockup",
  "square",
  "portrait",
  "landscape",
  "custom",
  "background",
  "character",
  "logo",
  "reference",
] as const;
export const mockupFrame: [number, number] = [1080, 1920];
export const presetSizes: Record<string, [number, number]> = {
  icon: [512, 512],
  banner: [1024, 500],
  square: [1024, 1024],
  portrait: [1080, 1920],
  landscape: [1920, 1080],
  mockup: mockupFrame,
};
export const taskInput = z.object({
  apps: z.array(id).min(1).max(40),
  types: z
    .array(
      z.enum([
        "metadata",
        "icon",
        "banner",
        "screenshot",
        "mockup",
        "square",
        "portrait",
        "landscape",
        "custom",
        "nlp",
        "quality",
        "reference-analysis",
        "embedding",
        "intent-analysis",
        "visual-check",
      ]),
    )
    .min(1)
    .max(8),
  locales: locales.optional(),
  addMissingLocales: z.boolean().default(false),
  userIntents: z.string().trim().max(1200).default(""),
  addDisclaimer: z.boolean().default(false),
  disclaimerText: z.string().trim().max(500).default(""),
  count: z.number().int().min(1).max(8).default(1),
  provider: z.enum(["openai", "gemini", "compatible"]).default("openai"),
  field: z.enum(["all", "title", "short", "full"]).default("all"),
  prompt: text,
  strength: z.number().min(0).max(100).default(65),
  refs: z.array(id).max(8).default([]),
  useBrandRefs: z.boolean().default(true),
  searchBrand: z.boolean().default(true),
  scene: sceneSchema.optional(),
  expectedWebLogoHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  obscureBrandMark: z.boolean().default(false),
  brandMaskPercent: z.number().int().min(20).max(90).default(55),
  themeOnly: z.boolean().default(false),
  appStubStyle: z.boolean().default(false),
  appStubPercent: z.number().int().min(0).max(100).default(70),
  gamblePercent: z.number().int().min(0).max(100).default(50),
  creativeTextLocale: z
    .union([locale, z.literal("none")])
    .default("en-US"),
  width: z.number().int().min(64).max(4096).default(1024),
  height: z.number().int().min(64).max(4096).default(1024),
  requestKey: id,
  source: id.optional(),
  mask: id.optional(),
  review: z.boolean().default(false),
  elements: z
    .record(
      z.string().max(80),
      z.enum(["auto", "required", "excluded", "preserve"]),
    )
    .default({}),
  objectDetails: z.string().trim().max(600).default(""),
  screens: z.array(id).max(8).default([]),
});
export const knowledgeInput = z.object({
  id: id.optional(),
  brand_id: id.nullable().default(null),
  title: name,
  category: z.enum([
    "Официальное требование",
    "Техническая документация",
    "Рекомендация",
    "Внутренний стандарт",
    "Наблюдение",
    "Гипотеза",
    "Шаблон промпта",
  ]),
  source: text,
  enabled: z.boolean().default(true),
  body: z.string().trim().min(1).max(64000),
});
export const role = z.enum([
  "administrator",
  "manager",
  "designer",
  "aso",
  "operator",
  "viewer",
]);
export const settingsInput = z.object({
  provider: z.enum(["openai", "gemini", "compatible", "nlp"]),
  key: z.string().max(4000).optional(),
  embeddingModel: z.string().max(160).default(""),
  textModel: z.string().max(160).default(""),
  imageModel: z.string().max(160).default(""),
  analyzeUploads: z.boolean().default(false),
  imageInput: z.boolean().default(true),
  multi: z.boolean().default(true),
  masks: z.boolean().default(false),
  reserveUSD: z.number().positive().max(10000).nullable().default(null),
  inputPrice: z.number().nonnegative().nullable().default(null),
  outputPrice: z.number().nonnegative().nullable().default(null),
});
export type Config = z.infer<typeof settingsInput>;

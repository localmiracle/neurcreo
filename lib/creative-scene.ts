import { z } from "zod";

export const treatments = [
  "auto",
  "amber",
  "emerald",
  "frost",
  "neon",
  "ruby",
  "midnight",
] as const;
export const subjects = ["tiger", "mascot", "woman", "man", "pilot"] as const;
export const accentProps = [
  "gift",
  "gems",
  "crown",
  "jester",
  "plane",
] as const;
export const gambleProps = [
  "coins",
  "cards",
  "chips",
  "dice",
  "roulette",
  "reels",
  "sevens",
] as const;
export const props = [...accentProps, ...gambleProps] as const;
export const motifs = [...subjects, ...props] as const;
export type Motif = (typeof motifs)[number];
export const maxMotifs = 4;
/** Only explicit scene choices may introduce these in fallback artwork. */
export const hardGambleMotifs: readonly Motif[] = [
  "roulette",
  "reels",
  "sevens",
];
export function isHardGamble(motif: Motif) {
  return hardGambleMotifs.includes(motif);
}
export function isGamble(motif: Motif) {
  return (gambleProps as readonly string[]).includes(motif);
}
export function gambleIntensity(percent: number) {
  if (percent <= 0) return "off" as const;
  if (percent < 35) return "light" as const;
  if (percent < 70) return "medium" as const;
  return "strong" as const;
}

// ISO 3166-1. Country is independent of the copy locale and the app's markets.
export const countries =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );

const subjectSchema = z
  .object({
    minimal: z.boolean().default(false),
    motifs: z
      .array(z.enum(motifs))
      .max(maxMotifs)
      .refine((values) => new Set(values).size === values.length)
      .default([]),
    country: z
      .string()
      .refine((code) => !code || countries.includes(code))
      .default(""),
    flag: z.boolean().default(false),
  })
  .strict()
  .refine(
    (s) =>
      (!s.flag || !!s.country) &&
      (!s.minimal || !(s.motifs.length || s.country)),
  );
export const sceneSchema = subjectSchema.safeExtend({
  style: z.enum(treatments).default("auto"),
  shared: z.boolean().default(true),
  byApp: z
    .record(z.string().uuid(), subjectSchema)
    .refine((rows) => Object.keys(rows).length <= 40)
    .optional(),
});
export type Scene = z.infer<typeof sceneSchema>;
export type Subject = z.infer<typeof subjectSchema>;

export function subjectOf({
  country,
  flag,
  minimal,
  motifs,
}: Subject): Subject {
  return { country, flag, minimal, motifs };
}

export function sceneForApp(value: Scene, id: string): Scene {
  return {
    ...subjectOf(value.byApp?.[id] ?? value),
    style: value.style,
    shared: value.shared,
  };
}

export function sceneSettings(input?: unknown): Scene {
  const parsed = sceneSchema.safeParse(input);
  return parsed.success ? parsed.data : sceneSchema.parse({});
}
export function sharedStyleDefault(distinctBrands: number) {
  return distinctBrands <= 1;
}
export function isSubject(motif: Motif) {
  return subjects.some((s) => s === motif);
}
export function motifAllowed(motif: Motif, controls: Record<string, string>) {
  return controls[isSubject(motif) ? "Персонаж" : "Объекты"] !== "excluded";
}

// Resolve legacy controls before saving presets, repeats or a new job.
function filterSubject(
  value: Subject,
  controls: Record<string, string>,
  mockup: boolean,
): Subject {
  const country = controls["Фон"] === "excluded" ? "" : value.country;
  const minimal =
    value.minimal &&
    !mockup &&
    controls["Логотип"] !== "excluded" &&
    !["Персонаж", "Объекты"].some((key) =>
      ["required", "preserve"].includes(controls[key]),
    );
  return {
    ...value,
    minimal,
    country: minimal ? "" : country,
    flag:
      !!country && !minimal && controls["Объекты"] !== "excluded" && value.flag,
    motifs: minimal
      ? []
      : value.motifs.filter((m) => motifAllowed(m, controls)),
  };
}

export function effectiveScene(
  value: Scene,
  controls: Record<string, string>,
  mockup: boolean,
  apps: string[] = [],
): Scene {
  const byApp = Object.entries(value.byApp || {})
    .filter(([id]) => apps.includes(id))
    .map(([id, subject]) => [id, filterSubject(subject, controls, mockup)]);
  return {
    ...value,
    ...filterSubject(subjectOf(value), controls, mockup),
    byApp: byApp.length ? Object.fromEntries(byApp) : undefined,
  };
}

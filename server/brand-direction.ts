import { z } from "zod";

// The import template's "theme" is an app concept. It is not a brand brief.
export function displayBrand(name: string, app: string) {
  const clean = name.trim();
  const missing =
    /^(?:[-—]+|unknown|none|no brand|n\/a|без бренда|не указан|нет)?$/i.test(
      clean,
    );
  if (!missing && clean !== app.trim()) return clean;
  const title = app.split(/\s*[:|–—]\s*|\s+-\s+/u)[0].trim();
  // A generated subtitle after an identifier (e.g. KG999 Splash Tackle)
  // must not turn into a search query or a new wordmark.
  return (
    title.match(/^[\p{L}]{1,10}[- ]?\d{2,}(?=\s|$)/u)?.[0] || title || clean
  );
}

export const identitySchema = z.object({
  name: z.string().trim().min(1).max(180),
  match: z.enum(["exact", "uncertain"]),
  category: z.enum(["casino", "sportsbook", "both", "unknown"]),
  colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(5),
  lettering: z
    .array(
      z.enum([
        "bold",
        "italic",
        "upright",
        "rounded",
        "angular",
        "serif",
        "sans-serif",
        "outline",
        "metallic",
        "flat",
        "gradient",
        "condensed",
        "lowercase",
        "uppercase",
        "mixed",
      ]),
    )
    .max(6),
  symbol: z.enum([
    "none",
    "unknown",
    "crown",
    "star",
    "shield",
    "diamond",
    "ball",
    "cards",
    "chip",
    "dice",
    "flame",
    "lightning",
    "clover",
    "coin",
    "wings",
    "lion",
    "horse",
    "tiger",
    "eagle",
    "monogram",
  ]),
});
export type Identity = z.infer<typeof identitySchema>;
export type Preparation = {
  mode: "library" | "profile" | "search" | "web" | "fallback";
  name: string;
  reason?:
    | "disabled"
    | "unavailable"
    | "timeout"
    | "unverified"
    | "budget"
    | "invalid";
  sources?: string[];
  model?: string;
  cached?: boolean;
  indexed?: boolean;
  logo?: boolean;
};

export function brandPlan(input: {
  name: string;
  hasReferences: boolean;
  hasStyle: boolean;
  search: boolean;
  model?: string;
}): Preparation {
  const { name, hasReferences, hasStyle, search, model } = input;
  if (hasReferences) return { mode: "library", name };
  if (hasStyle) return { mode: "profile", name };
  if (!search) return { mode: "fallback", name, reason: "disabled" };
  if (!model) return { mode: "fallback", name, reason: "unavailable" };
  // Only short public names are sent to the search provider.
  if (
    !/^[\p{L}\p{M}\p{N} &'’._+():-]{2,90}$/u.test(name) ||
    /(?:https?:|www\.|\.[a-z]{2,}(?:\s|$))/i.test(name)
  )
    return { mode: "fallback", name, reason: "invalid" };
  return { mode: "search", name, model };
}

const accent = [
  "a polished roulette rotor, enamel casino chips and a controlled arc of specular highlights",
  "a close-up of tactile lacquered poker chips with metallic edges, two aces and a few bright gold coins",
  "a jewel-cut slot reel in brushed metal with matching symbols, dimensional casino tokens and crisp rim lighting",
  "a sculptural royal flush fan with foil details, deep felt and a stack of engraved gold chips",
];
export function direction(
  plan: Preparation,
  kind: string,
  variant: number,
  strength: number,
  elements: Record<string, string>,
  masked: boolean,
  identity?: Identity,
) {
  const logo = elements["Логотип"] !== "excluded";
  const clean = elements["Фон"] === "excluded";
  const noProps = clean || elements["Объекты"] === "excluded";
  const strict = strength === 100 || elements["Логотип"] === "required";
  const digits = plan.name.match(/(\d{3})$/)?.[1];
  const seed = Array.from(plan.name).reduce(
    (n, c) => (n * 31 + c.charCodeAt(0)) >>> 0,
    0,
  );
  const motif =
    digits && variant % 2 === 0
      ? "one precision slot drum displaying " +
        digits +
        " on three reels with gold-rimmed chips"
      : accent[(variant + seed) % accent.length];
  const fallback = plan.mode === "fallback";
  return {
    priority:
      "The brand is the subject. Never derive scenery, activities, or artwork from a product subtitle, listing, draft theme or package name. Follow explicit element exclusions over decorative suggestions.",
    fidelity:
      strength === 100
        ? "Strict brand fidelity. Match the available mark, proportions, palette and typography. Only the supporting composition may change. The brand is the main focal point."
        : "Match the supplied brand identity at " +
          strength +
          "/100. Vary supporting art, never misspell or abbreviate the name.",
    mark: !logo
      ? "Omit all brand marks and wordmarks."
      : [
          "Use the complete exact brand name in the original script as a single legible wordmark. Keep every character including punctuation and all digits.",
          strict
            ? kind === "icon"
              ? "Center the mark as the hero at about 75% of canvas width. Leave a safe inset on every edge. Legible at 64px."
              : "Make the brand lockup prominent in the central crop-safe band, fully inside the frame."
            : "Make the wordmark clearly legible at thumbnail size.",
          masked
            ? "Follow only the requested brandMasking treatment."
            : "Keep letter edges razor-sharp with high contrast and complete visibility. No partial letters, blur, cropping, distortion or occlusion. All effects and objects must stay behind and clear of the entire mark, even when a reference obscures it.",
        ].join(" "),
    composition: [
      clean
        ? "No scene or decorative background. Isolate the subject on a uniform unobtrusive field."
        : "",
      elements["Текст"] === "excluded" ? "No additional copy." : "",
      elements["Персонаж"] === "excluded" ? "No people or mascots." : "",
      elements["Объекты"] === "excluded" ? "No props." : "",
    ].filter(Boolean),
    identity,
    concept: fallback
      ? [
          "Original premium casino brand design. Never claim an official logo. No unrelated lifestyle scenes, extra titles, bonus promises or tiny labels.",
          logo
            ? "Create a distinctive custom typographic treatment of the complete brand name."
            : "Use a purely visual casino motif.",
          noProps
            ? "Convey casino style through rich enamel, fine metallic bevels and precise studio light. No extra props."
            : "Integrate " +
              motif +
              " into one cohesive, detailed composition. Keep secondary objects behind the focal point.",
          kind === "icon"
            ? "One bold silhouette with minimal detail at small size."
            : "Use cinematic depth and asymmetry with a deliberate foreground, middle layer and atmospheric light.",
        ].join(" ")
      : undefined,
  };
}

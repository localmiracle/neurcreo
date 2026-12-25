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
  // Brand names such as 10s.bet stay searchable; full URLs do not.
  if (
    !/^[\p{L}\p{M}\p{N} &'’._+():-]{2,90}$/u.test(name) ||
    /(?:https?:|www\.|\/)/i.test(name)
  )
    return { mode: "fallback", name, reason: "invalid" };
  return { mode: "search", name, model };
}

// Encode the UI modes in the provider brief even when app stub styling
// bypasses brand preparation. No free-form keys become instructions.
const categories = {
  Логотип: "brand mark",
  Персонаж: "person or mascot",
  Объекты: "supporting props",
  Фон: "decorative background",
  Текст: "additional copy separate from the brand name",
};

export function elementInstructions(controls: Record<string, string>) {
  const rules: string[] = [];
  for (const [key, description] of Object.entries(categories)) {
    switch (controls[key]) {
      case "required":
        rules.push(
          "Include " + description + ". Follow explicit detail choices.",
        );
        break;
      case "excluded":
        rules.push("Omit " + description + " even if present in a reference.");
        break;
      case "preserve":
        rules.push(
          "Preserve " +
            description +
            " as supplied in the source or reference. Do not invent a substitute if absent.",
        );
        break;
    }
  }
  return rules.length ? rules : undefined;
}

export function direction(
  plan: Preparation,
  kind: string,
  strength: number,
  elements: Record<string, string>,
  masked: boolean,
  identity?: Identity,
  customSubject = false,
  gamblePercent = 50,
) {
  const logo = elements["Логотип"] !== "excluded";
  const clean = elements["Фон"] === "excluded";
  const noProps = elements["Объекты"] === "excluded";
  const strict = strength === 100 || elements["Логотип"] === "required";
  const fallback = plan.mode === "fallback";
  return {
    priority:
      "The brand is the subject. Never derive scenery, activities, or artwork from a product subtitle, listing, draft theme or package name. Follow explicit element exclusions over decorative suggestions.",
    fidelity: !logo
      ? "Use the permitted style only. No logo, wordmark or brand lettering."
      : fallback
        ? strength === 100
          ? "The official brand mark and palette were not found. Keep the generated wordmark large, exact and fully legible. Do not claim an official logo or copy an unknown brand style."
          : "The official brand mark and palette were not found. Design from the brand name at " +
            strength +
            "/100. Do not claim an official logo."
        : strength === 100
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
          customSubject
            ? "Original premium brand design. Use only the requested subjects."
            : noProps || gamblePercent === 0
              ? "Original premium brand design without added gambling imagery."
              : gamblePercent >= 70
                ? "Original premium brand design. Emphasize the selected props in artDirection.subject."
                : "Original premium brand design with restrained gaming accents.",
          "Never add gaming machines, numbered reels or betting wheels unless explicitly requested in artDirection.subject.",
          "Never claim an official logo. No unrelated lifestyle scenes, extra titles, bonus promises or tiny labels.",
          logo
            ? "Create a distinctive custom typographic treatment of the complete brand name " +
              plan.name +
              "."
            : "Use a purely visual motif.",
          noProps ? "No extra props." : "",
          kind === "icon"
            ? "One bold silhouette with minimal detail at small size."
            : "",
        ].join(" ")
      : undefined,
  };
}

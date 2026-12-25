import {
  type Motif,
  type Scene,
  gambleIntensity,
  isGamble,
  isHardGamble,
  isSubject,
  motifAllowed,
  sceneSettings,
} from "../lib/creative-scene";

const finishes = {
  amber:
    "Burnished amber, garnet and warm ivory, polished dimensional bevels, theatrical backlight.",
  emerald:
    "Emerald lacquer and sunlit brass, flowing curves, warm side light with long reflections.",
  frost:
    "Glacial blue, silver and vermilion, faceted crystal, a precise cool rim and warm key light.",
  neon: "Petrol violet and electric coral, translucent layers, crisp diagonal neon edges.",
  ruby: "Ruby enamel, onyx and champagne, sculpted art deco contours under a narrow spotlight.",
  midnight:
    "Midnight indigo, peach and bronze, soft satin surfaces and a radiant sunset edge.",
};
const details: Record<Motif, string> = {
  tiger: "a charismatic tiger in tailored evening wear",
  mascot:
    "an original expressive mascot with a clear silhouette and a playful pose",
  woman: "a confident adult woman host in her thirties, expressive gaze",
  man: "a smiling adult man host in his thirties, dynamic gesture",
  pilot:
    "an adult woman pilot in her thirties with vintage flying goggles and a leather jacket",
  coins: "polished coins suspended in a short arc",
  gift: "a lacquered gift box with a sculpted ribbon",
  gems: "faceted gemstones catching the key light",
  crown: "a sculptural royal crown",
  jester: "a two-tone jester cap with bells",
  plane: "a vintage biplane banking in the distance",
  cards: "a pair of embossed playing cards",
  chips: "a small stack of striped casino chips",
  roulette: "a close-up of a spinning roulette wheel",
  reels: "a slot reel with matching pictograms",
  sevens: "a single slot machine showing exactly 777 on three reels",
  dice: "a pair of translucent dice in motion",
};
// A single catalogue preserves the link between the emblem and the full scene.
// Stories with machines are available for matching manual picks only.
const stories: { picks: Motif[]; action: string }[] = [
  {
    picks: ["coins"],
    action:
      "A short rising arc of coins echoes the contours of the lettering. Use crisp reflections and open space, with no gaming symbols.",
  },
  {
    picks: ["gift"],
    action:
      "A curling ribbon leads from the box to the mark in a festive studio still life. No gaming symbols.",
  },
  {
    picks: ["gems", "pilot", "plane"],
    action:
      "Pilot in the foreground turns towards the lens. A distant plane carves a curved trail between sunlit clouds.",
  },
  {
    picks: ["crown", "mascot"],
    action:
      "An oversized crown tilts playfully over one eye of the mascot in a jewel-box palace.",
  },
  {
    picks: ["dice"],
    action:
      "Capture a low macro view at the instant a translucent die contacts a glossy surface, with prismatic reflections.",
  },
  {
    picks: ["cards", "man"],
    action:
      "Freeze a magician's card flourish against a softly lit theatre curtain.",
  },
  {
    picks: ["chips", "cards"],
    action:
      "Frame a close view through two staggered stacks of chips towards a pair of aces on felt.",
  },
  {
    picks: ["tiger", "chips"],
    action:
      "The tiger leans over a velvet table and spins a chip on one fingertip, lit by the footlights.",
  },
  {
    picks: [],
    action:
      "Let the lettering alone carry the image, defined by negative space and raking light.",
  },
  {
    picks: ["woman", "gems"],
    action:
      "Frame the host through a prismatic glow, letting a single gemstone catch the light beside her face.",
  },
  {
    picks: ["jester", "gems"],
    action:
      "The jester cap balances on a faceted jewel in a vaulted hall of cut crystal, with a glint on each bell.",
  },
  {
    picks: ["mascot", "gift"],
    action:
      "An expressive mascot lifts a ribboned box with both hands under warm theatre lights.",
  },
  {
    picks: ["plane", "pilot"],
    action:
      "Show the pilot looking out of the open cockpit as the wing turns towards a sunlit cloudbank.",
  },
  {
    picks: ["roulette", "woman"],
    action:
      "Catch the host in a candid glance across a spinning wheel, its rim leading towards her face.",
  },
  {
    picks: ["jester", "sevens"],
    action:
      "Balance the jester cap over the reels in a vaulted hall of cut crystal, with a glint on each bell.",
  },
  {
    picks: ["reels", "mascot"],
    action:
      "A tiny mascot tugs the lever of a monumental slot cabinet under warm marquee lights.",
  },
  {
    picks: ["sevens", "tiger", "woman", "man"],
    action:
      "Create one premiere-night ensemble. The two hosts frame the reels and the tiger steps into the spotlight between them.",
  },
];
const automaticStories = stories.filter((row) => !row.picks.some(isHardGamble));
const emblemLayouts = [
  "Keep a straight-on view and a single hard highlight along the upper edge.",
  "Cut a tight diagonal through the underlying color field with directional light.",
  "Use a shallow embossed relief and a contrasting edge.",
  "Give the silhouette a luminous contour and a soft reflected base.",
];
const layouts = [
  "Stage the subject on the right, with a low camera and a sweeping curve leading in from the left.",
  "Use a left-side close-up balanced by an open pool of light to the right, with receding depth.",
  "Build a central triangular silhouette from a three-quarter view with off-axis highlights.",
  "Use an overhead diagonal arrangement with a soft reflection in the lower third.",
];
const names = new Intl.DisplayNames(["en"], { type: "region" });

export type SceneContext = {
  settings?: Scene;
  seed: number;
  appIndex: number;
  brandIndex?: number;
  mixedBrands?: boolean;
  types: string[];
  controls: Record<string, string>;
  customObjects: boolean;
  gamblePercent?: number;
};

export function sceneBrief(
  c: SceneContext,
  kind: string,
  variant: number,
  fallback: boolean,
) {
  const s = c.settings ?? sceneSettings();
  const { controls, types, appIndex, seed } = c;
  const mockup = kind === "mockup";
  const icon = kind === "icon";
  const paired =
    icon &&
    types.some((k) =>
      [
        "banner",
        "screenshot",
        "portrait",
        "landscape",
        "square",
        "custom",
      ].includes(k),
    );
  const bare = controls["Фон"] === "excluded";
  const minimal = s.minimal && controls["Логотип"] !== "excluded" && !mockup;
  const styles = Object.values(finishes);
  const family =
    controls["Палитра"] === "excluded"
      ? undefined
      : s.style !== "auto"
        ? finishes[s.style]
        : fallback
          ? styles[
              (Math.floor(seed / 17) +
                (c.mixedBrands
                  ? (c.brandIndex ?? appIndex)
                  : s.shared
                    ? 0
                    : appIndex)) %
                styles.length
            ]
          : undefined;
  const accentTarget = [
    "mockup",
    "screenshot",
    "banner",
    "landscape",
    "portrait",
    "square",
    "custom",
    "icon",
  ].find((k) => types.includes(k));
  const local =
    s.country &&
    !minimal &&
    !bare &&
    kind === accentTarget &&
    variant === 0 &&
    !(s.flag && controls["Объекты"] === "excluded");
  const manual = s.motifs.length > 0;
  const allowAuto =
    fallback &&
    !mockup &&
    !bare &&
    !c.customObjects &&
    !minimal &&
    !["Персонаж", "Объекты"].some((k) => controls[k] === "preserve");
  // Use the same positions and stride for both formats, including after a
  // failed brand search. Never bring a removed detail back via the stage text.
  const index = seed + appIndex + variant;
  const needsPerson = controls["Персонаж"] === "required";
  const needsObject = controls["Объекты"] === "required";
  const gamble = gambleIntensity(
    controls["Объекты"] === "excluded" ? 0 : (c.gamblePercent ?? 50),
  );
  const fitted = automaticStories.filter((row) => {
    if (needsPerson && !row.picks.some(isSubject)) return false;
    if (needsObject && !row.picks.some((m) => !isSubject(m))) return false;
    const gambles = row.picks.filter(isGamble);
    if (gamble === "off") return !gambles.length;
    if (gamble === "light")
      return gambles.every((m) => m === "coins") && gambles.length <= 1;
    return true;
  });
  const strong = fitted.filter((row) => row.picks.some(isGamble));
  const calm = automaticStories.filter((row) => !row.picks.some(isGamble));
  const pool =
    gamble === "strong" && strong.length
      ? strong
      : fitted.length
        ? fitted
        : gamble === "off" || gamble === "light"
          ? calm
          : automaticStories;
  const autoStory = pool[index % pool.length];
  const picks = manual ? s.motifs : allowAuto ? autoStory.picks : [];
  const allowed = picks.filter((m) => motifAllowed(m, controls));
  const focus = paired ? allowed.slice(0, 1) : allowed;
  const shown = (motif: Motif) => {
    const text = details[motif];
    if (!isGamble(motif) || gamble === "medium") return text;
    if (gamble === "off" || gamble === "light")
      return "a small softly visible " + text.replace(/^(?:a|an) /, "");
    return "a prominent clearly visible " + text.replace(/^(?:a|an) /, "");
  };
  const story = manual
    ? stories.find(
        (row) =>
          row.picks.some(isHardGamble) &&
          row.picks.length === picks.length &&
          row.picks.every((m) => picks.includes(m)),
      )
    : autoStory;
  const stage =
    allowAuto &&
    !icon &&
    story &&
    allowed.length === story.picks.length &&
    allowed.length
      ? story.action
      : undefined;
  const simpleMark =
    minimal ||
    (allowAuto &&
      !manual &&
      !local &&
      !allowed.length &&
      controls["Логотип"] !== "excluded" &&
      !Object.values(controls).some(
        (v) => v === "required" || v === "preserve",
      ));
  if (mockup && !family && !focus.length && !local) return;
  const emblem = emblemLayouts[index % emblemLayouts.length];
  function composition() {
    if (mockup)
      return "Use the chosen details in one focal area of the continuous backdrop only. No lettering. Do not repeat motifs across panels.";
    if (bare || simpleMark)
      return "Isolate the subject on an unbroken field. " + emblem;
    if (icon)
      return (
        "Design a compact high-contrast emblem. One clear silhouette. Reduce supporting details to simple shapes legible at 64px. " +
        emblem
      );
    return [
      kind === "banner"
        ? "Build a wide story. Never enlarge an icon as the entire scene."
        : "Compose to the requested aspect ratio.",
      "Separate foreground, midground and distant light. Give subjects a natural interaction, a single light source and physically consistent contact shadows.",
      stage || layouts[index % layouts.length],
    ].join(" ");
  }
  return {
    priority:
      "Keep the actual brand palette, references, protected areas, supplied artwork and explicit exclusions above styling suggestions.",
    finish: family,
    rendering:
      fallback && !simpleMark && !bare
        ? "Polished dimensional key art. Deliberate material contrast, controlled highlights, clean silhouettes, believable reflections. No stock card fan behind the mark or generic spray of particles."
        : undefined,
    composition: composition(),
    subject: simpleMark
      ? "The complete wordmark alone. Use light and surface finish for interest. No props, characters, scenery or game symbols."
      : focus.length
        ? (needsPerson || needsObject
            ? "Integrate these details and any other explicitly required elements: "
            : "Integrate only these details with no extra props or characters: ") +
          focus.map(shown).join(", ") +
          "."
        : undefined,
    accent: local
      ? "Regional context: " +
        names.of(s.country) +
        ". " +
        (s.flag
          ? "Include a single small accurate national flag as a secondary detail at one edge."
          : "Use at most one subtle local design detail in a material or architectural texture if natural. No flags or national emblems.") +
        " Never infer anyone's ethnicity, appearance or costume from the country. No stereotypes. Keep the requested text language."
      : undefined,
  };
}

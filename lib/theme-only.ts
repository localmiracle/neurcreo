export function supportsThemeOnly(types: readonly string[]) {
  return (
    types.some((kind) => kind === "icon" || kind === "banner") &&
    types.every((kind) =>
      ["icon", "banner", "metadata", "quality", "nlp"].includes(kind),
    )
  );
}

// Also clear incompatible form fields in presets and repeat snapshots.
// The optional text task in a mixed batch keeps its own instructions.
export function themeOnlyFields(types: readonly string[]) {
  return {
    themeOnly: true,
    useBrandRefs: false,
    searchBrand: false,
    strength: 0,
    refs: [],
    screens: [],
    scene: undefined,
    obscureBrandMark: false,
    brandMaskPercent: 55,
    appStubStyle: false,
    appStubPercent: 0,
    gamblePercent: 0,
    creativeTextLocale: "none",
    elements: {},
    objectDetails: "",
    ...(!types.includes("metadata") ? { prompt: "" } : {}),
  };
}

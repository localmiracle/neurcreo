// Editorial options for generated descriptions. Never applied to a manual save.
export type DescriptionOptions = {
  userIntents: string;
  addDisclaimer: boolean;
  disclaimerText: string;
};

const ageNotes: Record<string,string> = {
  ru: "18+. Только для совершеннолетних.",
  en: "18+. For adults only.",
  es: "18+. Solo para adultos.",
  pt: "18+. Apenas para adultos.",
  de: "18+. Nur für Erwachsene.",
  fr: "18+. Réservé aux adultes.",
  tr: "18+. Yalnızca yetişkinler içindir.",
  it: "18+. Solo per adulti.",
  ro: "18+. Doar pentru adulți.",
  pl: "18+. Tylko dla dorosłych.",
  uk: "18+. Тільки для повнолітніх.",
  vi: "18+. Chỉ dành cho người lớn.",
};
export const ageNote = (locale: string) => ageNotes[locale.split("-")[0]] || "18+";

// A footer must occupy a separate paragraph. Never strip the end of a sentence.
export function withoutNotice(text: string, notice: string) {
  let body = text.trimEnd();
  while (notice && (body === notice || body.endsWith("\n" + notice))) {
    body = body.slice(0,-notice.length).trimEnd();
  }
  return body;
}

export function withNotice(text: string, notice: string) {
  return [withoutNotice(text, notice),notice].filter(Boolean).join("\n\n");
}

export const batchPackagePrefix = "studio.neurcreo.draft.p";
export const temporaryPackagePattern = "^" + batchPackagePrefix.replaceAll(".", "\\.") + "[a-f0-9]{24}$";
const temporaryPackage = new RegExp(temporaryPackagePattern);
export const isTemporaryPackage = (value: string) => temporaryPackage.test(value);

// Package IDs are case sensitive. Punctuation ending a sentence is allowed.
export function packageCount(body: string, key: string) {
  if (!key || !/^[A-Za-z][A-Za-z0-9_.]+$/.test(key)) return 0;
  const escaped = key.replaceAll(".", "\\.");
  const re = new RegExp("(?<![\\p{L}\\p{M}\\p{N}_.])" + escaped + "(?![\\p{L}\\p{M}\\p{N}_]|[.][A-Za-z0-9_])", "gu");
  return body.match(re)?.length || 0;
}

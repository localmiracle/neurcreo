import { uiLocale } from "./i18n";

// Google Play store-listing languages, normalized to the codes used by the API.
// https://support.google.com/googleplay/android-developer/answer/9844778
export const playLocales = [
  "af", "sq", "am", "ar", "hy-AM", "az-AZ", "bn-BD", "eu-ES", "be", "bg",
  "my-MM", "ca", "zh-HK", "zh-CN", "zh-TW", "hr", "cs-CZ", "da-DK", "nl-NL",
  "en-AU", "en-CA", "en-US", "en-GB", "en-IN", "en-SG", "en-ZA", "et", "fil",
  "fi-FI", "fr-CA", "fr-FR", "gl-ES", "ka-GE", "de-DE", "el-GR", "gu", "he-IL",
  "hi-IN", "hu-HU", "is-IS", "id", "it-IT", "ja-JP", "kn-IN", "kk", "km-KH",
  "ko-KR", "ky-KG", "lo-LA", "lv", "lt", "mk-MK", "ms-MY", "ms", "ml-IN",
  "mr-IN", "mn-MN", "ne-NP", "no-NO", "fa", "fa-AE", "fa-AF", "fa-IR",
  "pl-PL", "pt-BR", "pt-PT", "pa", "ro", "rm", "ru-RU", "sr", "si-LK", "sk",
  "sl", "es-419", "es-ES", "es-US", "sw", "sv-SE", "ta-IN", "te-IN", "th",
  "tr-TR", "uk", "ur", "vi",
];

const languages = {
  ru: new Intl.DisplayNames(["ru"], { type: "language", languageDisplay: "standard" }),
  en: new Intl.DisplayNames(["en"], { type: "language", languageDisplay: "standard" }),
};

export function localeName(code: string) {
  const lang = uiLocale();
  try {
    const name = languages[lang].of(code) || code;
    return name.charAt(0).toLocaleUpperCase(lang) + name.slice(1);
  } catch {
    return code;
  }
}

export function brandLanguageEntries(value?: string) {
  const entries = (value || "").split(/[,;\r\n]+/).map((part) => part.trim()).filter(Boolean);
  return [...new Set(entries.map((entry) => {
    const tagged = entry.match(/\(([a-z]{2,3}(?:-[a-z0-9]{2,8})*)\)$/i)?.[1];
    const code = (tagged || entry).toLowerCase();
    return playLocales.find((locale) => locale.toLowerCase() === code) ?? entry;
  }))];
}

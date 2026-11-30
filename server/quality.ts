import { STORE_LIMITS } from "../vendor/asofast/limits";
import { hash } from "./auth";
import type { Listing } from "../lib/schema";
export const tokens = (s: string) =>
  s
    .normalize("NFKC")
    .toLocaleLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [];
export const terms = (s: string) =>
  s
    .split(/[,;\n]/)
    .map((k) => k.trim())
    .filter(Boolean);
export const count = (s: string) => Array.from(s).length;
export function phrase(words: string[], p: string) {
  const n = tokens(p);
  if (!n.length) return 0;
  let hits = 0;
  for (let i = 0; i <= words.length - n.length; i++) {
    if (n.every((v, j) => v === words[i + j])) {
      hits++;
      i += n.length - 1;
    }
  }
  return hits;
}
function grams(s: string) {
  const w = tokens(s),
    n = Math.min(3, w.length);
  return new Set(
    n
      ? w.slice(0, 1 + w.length - n).map((_, i) => w.slice(i, i + n).join(" "))
      : [],
  );
}
export function similarity(a: string, b: string) {
  const x = grams(a),
    y = grams(b),
    shared = [...x].filter((v) => y.has(v));
  return {
    exact:
      x.size > 0 && hash(tokens(a).join(" ")) === hash(tokens(b).join(" ")),
    jaccard: shared.length / (new Set([...x, ...y]).size || 1),
    fragments: shared.slice(0, 5),
  };
}
export const limits = {
  title: STORE_LIMITS.title,
  short: STORE_LIMITS.shortDescription,
  full: STORE_LIMITS.description,
};
export function evaluate(
  list: Listing,
  keywords: string,
  excluded: string,
  others: { id: string; name: string; full: string }[],
  weights: Record<string, number>,
  version: number,
  brandName?: string,
) {
  const issues: string[] = [],
    words = tokens(list.full),
    fields = Object.entries(limits).map(([field, max]) => {
      const len = count(list[field as keyof typeof limits].trim());
      if (!len || len > max)
        issues.push(
          "Поле " +
            {
              title: "«Название»",
              short: "«Краткое описание»",
              full: "«Полное описание»",
            }[field] +
            " должно содержать от 1 до " +
            max +
            " символов",
        );
      return { field, len, max };
    });
  const titleWords = tokens(list.title),
    shortWords = tokens(list.short);
  const uniqueTerms = new Map<string, string>();
  for (const keyword of terms(keywords)) {
    const normalized = tokens(keyword).join(" ");
    if (normalized && !uniqueTerms.has(normalized))
      uniqueTerms.set(normalized, keyword);
  }
  const measure = (keyword: string) => {
    const hits = phrase(words, keyword);
    return {
      keyword,
      hits,
      titleHits: phrase(titleWords, keyword),
      shortHits: phrase(shortWords, keyword),
      density: words.length
        ? Math.round((10000 * hits * tokens(keyword).length) / words.length) /
          100
        : 0,
    };
  };
  const keys = [...uniqueTerms.values()].map(measure);
  const banned = terms(excluded).filter((k) =>
    phrase(tokens([list.title, list.short, list.full].join(" ")), k),
  );
  if (banned.length) issues.push("Исключённые фразы: " + banned.join(", "));
  if (list.clarifications.length)
    issues.push("Требуется уточнить факты: " + list.clarifications.join(", "));
  const matches = others
    .map((o) => ({ id: o.id, name: o.name, ...similarity(list.full, o.full) }))
    .filter((v) => v.jaccard > 0)
    .sort((a, b) => b.jaccard - a.jaccard)
    .slice(0, 5);
  const sentences = list.full
    .split(/[.!?\n]+/)
    .map((s) => tokens(s).join(" "))
    .filter(Boolean);
  const repeated = sentences.length - new Set(sentences).size;
  const components = [
    {
      key: "semantic",
      fraction: keys.length
        ? keys.filter((k) => k.hits > 0).length / keys.length
        : null,
      reason: "Покрытие выбранных фраз",
    },
    {
      key: "facts",
      fraction: null,
      reason: "Фактические утверждения проверяет специалист",
    },
    {
      key: "natural",
      fraction: sentences.length ? 1 - repeated / sentences.length : 0,
      reason: "Доля неповторяющихся предложений",
    },
    {
      key: "unique",
      fraction: others.length ? 1 - (matches[0]?.jaccard || 0) : null,
      reason: "Сходство с корпусом этой локали",
    },
    {
      key: "locale",
      fraction: null,
      reason: "Язык и адаптацию проверяет специалист",
    },
    {
      key: "technical",
      fraction: fields.filter((f) => f.len > 0 && f.len <= f.max).length / 3,
      reason: "Заполненность и лимиты Google Play",
    },
  ].map((c) => ({
    ...c,
    weight: weights[c.key],
    points:
      c.fraction === null
        ? null
        : Math.round(c.fraction * weights[c.key] * 10) / 10,
  }));
  return {
    version,
    issues,
    fields,
    keywords: keys,
    fullWords: words.length,
    brandTerm: brandName ? measure(brandName) : undefined,
    matches,
    components,
    partial: components.some((c) => c.points === null),
    points: Math.round(components.reduce((n, c) => n + (c.points || 0), 0)),
    available: components.reduce(
      (n, c) => n + (c.points === null ? 0 : c.weight),
      0,
    ),
    corpus: others.length,
    repeated,
    checkedAt: new Date().toISOString(),
  };
}

import { isIP } from "node:net";
import { domainToUnicode } from "node:url";
import { Parser } from "htmlparser2";
import { getDomain } from "tldts";

export const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

export function publicURL(value?: string | null) {
  if (!value || value.length > 1600) return;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password ||
      isIP(url.hostname) ||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(url.hostname) ||
      /\.(internal|localhost|test|invalid|local|onion|lan)$/.test(url.hostname)
    )
      return;
    url.hash = "";
    return url;
  } catch {
    return;
  }
}

export function site(host: string) {
  return getDomain(host, { allowPrivateDomains: true }) ?? "";
}
function stem(host: string) {
  return normalize(domainToUnicode(site(host)).split(".")[0]);
}
export function matchesHost(host: string, name: string) {
  const part = stem(host);
  return !!part && (part === name || part === "www" + name);
}

type Hit = {
  source_website_url?: string | null;
  image_url?: string | null;
  caption?: string | null;
};
export type Candidate = { url: URL; pages: URL[]; score: number };

const wordmark = /logo|wordmark|логотип/i;
const unrelated =
  /favicon|(?:^|[/_. -])(?:payments?|partners?|providers?|sprites?|banners?|promo|screenshots?|badges?)(?:[/_. -]|$)/i;
function mentions(text: string, name: string) {
  const words = text
    .normalize("NFKC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u);
  return words.some((word, i) => {
    if (!word) return false;
    let slug = word;
    for (let j = i + 1; slug.length < name.length && j < words.length; j++)
      slug += words[j];
    return slug === name;
  });
}
function brandedPath(url: URL, name: string) {
  // A tenant directory on a shared asset host can end in a regional code.
  return (
    mentions(url.pathname, name) ||
    (name.length >= 4 &&
      url.pathname.split("/").some((part) => {
        const slug = normalize(part);
        return (
          slug.startsWith(name) &&
          /^[a-z]{2,4}\d{0,2}$/.test(slug.slice(name.length))
        );
      }))
  );
}

export function candidates(hits: Hit[], name: string): Candidate[] {
  const grouped = new Map<
    string,
    { url: URL; pages: Map<string, URL>; same: boolean; named: boolean }
  >();
  for (const hit of hits.slice(0, 40)) {
    const url = publicURL(hit.image_url);
    const page = publicURL(hit.source_website_url);
    if (
      !page ||
      !url ||
      url.search ||
      !/\.(?:png|webp|jpe?g)$/i.test(url.pathname) ||
      unrelated.test(url.pathname)
    )
      continue;
    const caption = (hit.caption || "").slice(0, 500);
    const named = mentions(caption, name);
    const marked = brandedPath(url, name);
    const exact = matchesHost(page.hostname, name);
    const same = exact && site(page.hostname) === site(url.hostname);
    const alias = stem(page.hostname);
    // Mirror suffixes need both a matching caption and a branded asset path.
    // Two generic look-alike sites cannot validate one another.
    const mirror =
      named &&
      name.length >= 4 &&
      alias.startsWith(name) &&
      /^(?:[a-z]{1,3}|[0-9])$/.test(alias.slice(name.length));
    if (!wordmark.test(url.pathname) && !(named && wordmark.test(caption)))
      continue;
    if (
      caption &&
      !named &&
      !marked &&
      !/^(?:site |header )?(?:logo|wordmark|логотип)$/i.test(caption.trim())
    )
      continue;
    // Reject lookalikes even on the correct host, e.g. a partner KG99 or KG9999.
    const prefix = name.match(/^([a-z]+)\d+$/)?.[1];
    if (
      prefix &&
      (caption + " " + url.pathname)
        .toLowerCase()
        .match(/[a-z]+[- ]?\d+/g)
        ?.some(
          (w) =>
            normalize(w).replace(/\d+$/, "") === prefix &&
            normalize(w) !== name,
        )
    )
      continue;
    if (!same && !(marked && (exact || mirror))) continue;
    const group = grouped.get(url.href) || {
      url,
      pages: new Map<string, URL>(),
      same: false,
      named: false,
    };
    group.same ||= same;
    group.named ||= named;
    group.pages.set(site(page.hostname), page);
    grouped.set(url.href, group);
  }
  const ranked: Candidate[] = [];
  for (const g of grouped.values()) {
    // A mirror or external CDN requires corroboration from distinct sites.
    if (
      !g.same &&
      (g.pages.size < 2 ||
        ![...g.pages.values()].some(
          (p) =>
            matchesHost(p.hostname, name) ||
            /^[a-z]/.test(stem(p.hostname).slice(name.length)),
        ))
    )
      continue;
    ranked.push({
      url: g.url,
      pages: [...g.pages.values()],
      score:
        (g.pages.size > 1 ? 10 : 0) +
        (g.same ? 4 : 0) +
        (g.named ? 2 : 0) +
        (wordmark.test(g.url.pathname) ? 1 : 0),
    });
  }
  return ranked.sort((a, b) => b.score - a.score);
}

// Static image tags only. No script evaluation, relative base overrides or following links.
export function pageLogos(page: URL, html: string, name: string): Hit[] {
  if (!matchesHost(page.hostname, name)) return [];
  let title = "",
    inTitle = false;
  const images: { src: string; alt: string }[] = [];
  new Parser({
    onopentag(tag, attrs) {
      if (tag === "title") inTitle = true;
      if (tag !== "img" || images.length >= 15) return;
      const src = attrs["data-src"] || attrs.src;
      const alt = (attrs.alt || attrs.title || "").slice(0, 300);
      if (
        !src ||
        src.length > 1600 ||
        !wordmark.test([src, alt, attrs.class, attrs.id].join(" "))
      )
        return;
      images.push({ src, alt });
    },
    ontext(text) {
      if (inTitle && title.length < 512) title += text.slice(0, 512);
    },
    onclosetag(tag) {
      if (tag === "title") inTitle = false;
    },
  }).end(html);
  return images.flatMap(({ src, alt }) => {
    if (
      !URL.canParse(src, page) ||
      !(
        mentions(alt, name) ||
        (mentions(title, name) &&
          (!alt || /^(?:site |header )?logo$/i.test(alt)))
      )
    )
      return [];
    return [
      {
        image_url: new URL(src, page).href,
        source_website_url: page.href,
        caption: (mentions(alt, name) ? alt : title) + " logo",
      },
    ];
  });
}

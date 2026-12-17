import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hash } from "../server/auth";
import { candidates, pageLogos } from "../server/brand-sources";
import { prepareBrand } from "../server/brand-search";

const lookup = {
  org: randomUUID(),
  brandId: randomUUID(),
  version: 1,
  key: "TEST-only",
  plan: { mode: "search" as const, model: "fixture-text", name: "KG999" },
  allowImage: true,
  reserveSearch: async () => {},
};
const cdn =
  "https://images.assets.example/wsd/kg999bdtf1/web_logo/Logo_20250708.png";
const mirrors = ["https://www.kg999b.example/", "https://www.kg9993.example/"];
const picture = (page: string, url = cdn, caption = "KG999") => ({
  type: "image_result",
  image_url: url,
  source_website_url: page,
  caption,
});
const example = "https://kg999.example/";
const fixture = (
  pictures: ReturnType<typeof picture>[] = [],
  style = false,
) => ({
  status: "completed",
  output: [
    {
      type: "web_search_call",
      status: "completed",
      results: pictures,
      action: { sources: [{ url: example }] },
    },
    {
      type: "message",
      content: [
        {
          text: JSON.stringify({
            name: "KG999",
            match: "exact",
            category: "casino",
            colors: style ? ["#FF0000"] : [],
            lettering: [],
            symbol: "unknown",
          }),
        },
      ],
    },
  ],
});
const sample = Buffer.from("TEST-only-logo");

test("TEST · один и тот же файл на двух сайтах опережает менее надёжный результат", () => {
  const hits = mirrors.map((page) => picture(page));
  assert.equal(candidates([hits[0]], "kg999").length, 0);
  assert.equal(
    candidates([hits[0], picture("https://m.kg999b.example/path")], "kg999")
      .length,
    0,
  );
  const ranked = candidates(
    [picture(example, example + "logo.png"), ...hits],
    "kg999",
  );
  assert.equal(ranked[0].url.href, cdn);
  assert.deepEqual(
    ranked[0].pages.map((p) => p.href),
    mirrors,
  );
  for (const url of [
    cdn.replace("999", "99"),
    cdn.replace("999", "9999"),
    cdn.replace("kg999bdtf1", "generic"),
    "https://127.0.0.1/kg999/logo.png",
    "https://[::1]/kg999/logo.png",
    "https://assets.example/kg999/partner/logo.png",
    cdn + "?key=TEST",
    cdn.replace("png", "svg"),
    cdn.replace("https:", "http:"),
  ]) {
    assert.equal(
      candidates(
        mirrors.map((page) => picture(page, url)),
        "kg999",
      ).length,
      0,
      url,
    );
  }
  for (const caption of [
    "KG99 logo",
    "KG9999 logo",
    "KG-998",
    "Other casino logo",
  ]) {
    assert.equal(
      candidates([picture(example, example + "logo.png", caption)], "kg999")
        .length,
      0,
    );
  }
  assert.equal(
    candidates(
      [
        picture(
          "https://kg999.example.co.uk",
          "https://kg999.example.co.uk/logo.png",
        ),
      ],
      "kg999",
    ).length,
    0,
  );
});

test("TEST · со страницы берём только подходящий логотип без скриптов и подмены адреса", () => {
  const page = new URL(example + "en/");
  const html =
    '<title>KG999 Betting</title><base href="https://not-brand.example/">' +
    '<script>const logo=\'<img src="/fake-logo.png" alt="KG999">\'</script>' +
    '<img src="logo-kg99.png" alt="KG99"><img src="http://127.0.0.1/logo.png" alt="KG999">' +
    '<img src="/partner/logo.png" alt="KG999"><img data-src="../logo.webp" alt="KG999">';
  const ranked = candidates(pageLogos(page, html, "kg999"), "kg999");
  assert.deepEqual(
    ranked.map((c) => c.url.href),
    [example + "logo.webp"],
  );
  assert.deepEqual(
    pageLogos(new URL("https://kg9999.example"), html, "kg999"),
    [],
  );
});

test("TEST · из текстового поиска извлекается реальный файл со страницы. Битый файл пропускается", async () => {
  const original = globalThis.fetch;
  try {
    const log: string[] = [];
    globalThis.fetch = async (_, init) => {
      const args = JSON.parse(String(init?.body));
      assert.equal(args.tools[0].image_settings.max_results, 8);
      return Response.json(fixture());
    };
    const io = {
      logoPage: async (p: URL) => {
        log.push(p.href);
        return '<img src="/logo-1.png" alt="KG999"><img src="/logo-2.png" alt="KG999">';
      },
      logoSample: async (u: URL) => {
        log.push(u.href);
        if (u.pathname === "/logo-1.png") throw Error("TEST");
        return sample;
      },
    };
    const result = await prepareBrand(lookup, io);
    assert.deepEqual(log, [
      example,
      example + "logo-1.png",
      example + "logo-2.png",
    ]);
    assert.equal(result.plan.logo, true);
    assert.equal(result.logo, sample);
    log.length = 0;
    globalThis.fetch = async () =>
      Response.json(fixture(mirrors.map((page) => picture(page))));
    const found = await prepareBrand(lookup, io);
    assert.deepEqual(log, [cdn]);
    assert.deepEqual(found.plan.sources, mirrors);
    assert.equal(found.logo, sample);
    log.length = 0;
    const noImage = await prepareBrand({ ...lookup, allowImage: false }, io);
    assert.equal(noImage.logo, undefined);
    assert.deepEqual(log, []);
    globalThis.fetch = async () => Response.json(fixture([], true));
    const style = await prepareBrand(lookup, {
      ...io,
      logoSample: async () => undefined,
    });
    assert.equal(style.plan.logo, false);
    assert.deepEqual(style.identity?.colors, ["#FF0000"]);
  } finally {
    globalThis.fetch = original;
  }
});

test("TEST · сохранённый результат учитывает пространство, бренд, имя, режим и контрольную сумму", async () => {
  const folder = await mkdtemp(join(tmpdir(), "studio-logo-"));
  const previous = process.env.BRAND_IMAGE_INDEX_FILE;
  try {
    const file = join(folder, "index.json");
    process.env.BRAND_IMAGE_INDEX_FILE = file;
    await writeFile(
      file,
      JSON.stringify([
        {
          org: lookup.org,
          brandId: lookup.brandId,
          name: "KG999",
          image: cdn,
          pages: mirrors,
          sha256: hash(sample),
        },
      ]),
    );
    let calls = 0;
    const io = {
      logoPage: async () => undefined,
      logoSample: async () => {
        calls++;
        return sample;
      },
    };
    const x = {
      ...lookup,
      reserveSearch: async () => {
        throw Error("TEST budget");
      },
    };
    const first = await prepareBrand(x, io);
    assert.equal(first.logo, sample);
    assert.equal(first.plan.indexed, true);
    for (const opts of [
      { org: randomUUID() },
      { brandId: randomUUID() },
      { allowImage: false },
      { plan: { ...lookup.plan, name: "KG99" } },
    ]) {
      const result = await prepareBrand({ ...x, ...opts }, io);
      assert.equal(result.plan.reason, "budget");
    }
    assert.equal(calls, 1);
    const changed = await prepareBrand(x, {
      ...io,
      logoSample: async () => Buffer.from("TEST substituted"),
    });
    assert.equal(changed.logo, undefined);
    assert.equal(changed.plan.reason, "budget");
  } finally {
    if (previous === undefined) delete process.env.BRAND_IMAGE_INDEX_FILE;
    else process.env.BRAND_IMAGE_INDEX_FILE = previous;
    await rm(folder, { recursive: true, force: true });
  }
});

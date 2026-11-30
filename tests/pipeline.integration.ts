import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import postgres from "postgres";
import sharp from "sharp";
import JSZip from "jszip";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
const url = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL required");
const admin = postgres(url, { max: 1, onnotice: () => {} }),
  schema = "test_" + randomUUID().replaceAll("-", "");
const scoped = new URL(url);
scoped.searchParams.set("options", "-c search_path=" + schema + ",public");
process.env.DATABASE_URL = scoped.toString();
process.env.STUDIO_SECRET = randomBytes(32).toString("hex");
process.env.STORAGE_DRIVER = "local";
process.env.ASSET_DIR = await mkdtemp(path.join(tmpdir(), "studio-fixture-"));
const { db } = await import("../server/db");
const { write, upload } = await import("../server/write");
const { processOne } = await import("../server/jobs");
const { read } = await import("../server/read");
const { exportPackage } = await import("../server/exports");
const { passwordHash, verify } = await import("../server/auth");
const actor = {
    id: randomUUID(),
    org_id: randomUUID(),
    name: "Тестовый сотрудник",
    email: "test@example.invalid",
    role: "administrator",
  },
  other = { ...actor, org_id: randomUUID() },
  go = (p: string, v: unknown) =>
    db.begin((t) => write(t, actor, p, v)) as unknown as Promise<{
      id: string;
      version: number;
      matches: { exact: boolean }[];
    }>;
const originalFetch = globalThis.fetch;
let brandId = "",
  appId = "",
  second = "",
  refId = "",
  listingId = "",
  icon = "",
  jobId = "";
let failNext = false,
  calls = 0;
const png = await sharp({
  create: { width: 128, height: 128, channels: 3, background: "#527848" },
})
  .png()
  .toBuffer();
const text = {
  title: "Тестовая библиотека",
  short: "Поиск книг в каталоге",
  full: "Откройте каталог и выберите книгу. Поиск книг работает по названию и имени автора. Сохраните подборку и откройте её позже на главной странице.",
  clarifications: [],
};
const params = (types: string[], more: Record<string, unknown> = {}) => ({
  apps: [appId],
  types,
  locales: ["ru-RU"],
  requestKey: randomUUID(),
  ...more,
});
before(async () => {
  await admin.unsafe("create schema " + schema);
  execFileSync(process.execPath, ["--import", "tsx", "scripts/migrate.ts"], {
    env: process.env,
  });
  execFileSync(process.execPath, ["--import", "tsx", "scripts/migrate.ts"], {
    env: process.env,
  });
  await db`insert into organizations(id,name) values(${actor.org_id},'TEST studio'),(${other.org_id},'TEST other')`;
  await db`insert into users(id,email,name,password_hash) values(${actor.id},${actor.email},${actor.name},${await passwordHash("test-only-password")})`;
  await db`insert into members values(${actor.org_id},${actor.id},'administrator')`;
  globalThis.fetch = async (url, init) => {
    calls++;
    const target = String(url);
    if (failNext) {
      failNext = false;
      return Response.json({ error: "TEST fixture" }, { status: 503 });
    }
    if (target.includes("language.googleapis.com/v1/documents"))
      return Response.json(
        target.includes("classifyText")
          ? { categories: [{ name: "/TEST", confidence: 0.8 }] }
          : { entities: [] },
      );
    if (target.endsWith("/images/edits")) {
      assert.ok(init?.body instanceof FormData);
      assert.ok((init.body as FormData).getAll("image[]").length > 0);
      return Response.json({
        data: [{ b64_json: png.toString("base64") }],
        usage: { input_tokens: 4, output_tokens: 6 },
      });
    }
    if (target.endsWith("/chat/completions"))
      return Response.json({
        choices: [{ message: { content: JSON.stringify(text) } }],
        usage: { prompt_tokens: 4, completion_tokens: 5 },
      });
    throw new Error("Unexpected fixture URL");
  };
});
after(async () => {
  globalThis.fetch = originalFetch;
  await db.end();
  await admin.unsafe("drop schema " + schema + " cascade");
  await admin.end();
  await rm(process.env.ASSET_DIR!, { recursive: true, force: true });
});
test("Бренд, два приложения и независимая организация", async () => {
  const b = await go("brands", {
    name: "TEST Бренд",
    profile: { keywords: "поиск книг", rights: "Тестовые материалы" },
  });
  brandId = b.id;
  for (const [i, pack] of ["example.test.one", "example.test.two"].entries()) {
    const a = await go("applications", {
      brand_id: brandId,
      name: "TEST " + i,
      package: pack,
      facts: "Поиск книг",
      locales: ["ru-RU", "en-US"],
    });
    if (i) second = a.id;
    else appId = a.id;
  }
  await assert.rejects(
    db.begin((t) =>
      read(t, other, "application", new URL("http://test?app=" + appId)),
    ),
    /не найдено/,
  );
  await assert.rejects(
    db.begin((t) => write(t, { ...actor, role: "viewer" }, "applications", {})),
    /Недостаточно прав/,
  );
  const [u] = await db`select password_hash from users where id=${actor.id}`;
  assert.ok(await verify("test-only-password", u.password_hash));
});
test("Проверка MIME, оригинал, приватная миниатюра и версия референса", async () => {
  for (let i = 0; i < 2; i++) {
    const form = new FormData();
    form.set(
      "file",
      new Blob([new Uint8Array(png)], { type: "image/png" }),
      "TEST.png",
    );
    form.set("brand_id", brandId);
    const m = await db.begin((t) => upload(t, actor, form));
    refId = m.id;
    assert.equal(m.payload.width, 128);
    assert.notEqual(m.payload.key, m.payload.preview);
  }
  const form = new FormData();
  form.set("brand_id", brandId);
  form.set(
    "file",
    new Blob(["TEST invalid"], { type: "image/png" }),
    "fake.png",
  );
  await assert.rejects(
    db.begin((t) => upload(t, actor, form)),
    /изображение/,
  );
  const [b] = await db`select version from brands where id=${brandId}`;
  assert.equal(b.version, 3);
});
test("Отсутствие ключа, точный snapshot, очередь, вариации и размеры", async () => {
  await assert.rejects(go("jobs", params(["icon"])), /Подключите/);
  await go("integrations", {
    provider: "openai",
    key: "TEST-ONLY",
    imageModel: "fixture-image",
    textModel: "fixture-text",
    inputPrice: 1,
    outputPrice: 2,
  });
  await go("integrations", { provider: "nlp", key: "TEST-NLP" });
  const x = params(["icon", "banner"], { count: 2, refs: [refId] });
  const j = await go("jobs", x);
  assert.equal((await go("jobs", x)).id, j.id);
  for (let i = 0; i < 4; i++) assert.ok(await processOne());
  const rows =
    await db`select m.*,k.input,k.usage from tasks k join materials m on m.id=k.result_id where job_id=${j.id}`;
  assert.equal(rows.length, 4);
  for (const m of rows) {
    assert.equal(m.input.refs[0].id, refId);
    assert.equal(m.brand_version, 3);
    assert.ok(m.usage.estimatedUSD > 0);
    assert.equal(m.payload.width, m.kind === "icon" ? 512 : 1024);
  }
  icon = rows.find((r) => r.kind === "icon")!.id;
});
test("Локализация, контроль ошибок и частичный сбой пакета", async () => {
  const j = await go(
    "jobs",
    params(["metadata"], {
      apps: [appId, second],
      locales: ["ru-RU", "en-US"],
    }),
  );
  jobId = j.id;
  failNext = true;
  for (let i = 0; i < 4; i++) await processOne();
  const statuses = await db`select status from tasks where job_id=${j.id}`;
  assert.equal(statuses.filter((s) => s.status === "completed").length, 3);
  assert.equal(statuses.filter((s) => s.status === "failed").length, 1);
  await go("job-action", { id: jobId, action: "retry" });
  await processOne();
  const rows =
    await db`select m.* from materials m join tasks t on t.result_id=m.id where t.job_id=${j.id}`;
  assert.equal(rows.length, 4);
  listingId = rows.find((r) => r.app_id === appId && r.locale === "ru-RU")!.id;
  assert.ok(rows.some((r) => r.locale === "en-US"));
  const q = await go("recheck", { id: listingId });
  assert.equal(q.matches[0].exact, true);
});
test("Явная NLP-проверка с кэшем", async () => {
  for (let i = 0; i < 2; i++) {
    await go("jobs", params(["nlp"]));
    const before = calls;
    await processOne();
    assert.equal(calls - before, i ? 0 : 3);
  }
  const [m] = await db`select quality from materials where id=${listingId}`;
  assert.equal(m.quality.nlp.classifyText.status, "ok");
  const { analyzeLanguage } = await import("../server/providers");
  const before = calls;
  const short = await analyzeLanguage(
    "都市の散歩地図",
    "ja-JP",
    "TEST FIXTURE",
  );
  assert.equal(short.classifier, "V2");
  assert.equal(calls - before, 3);
});
test("Независимые версии, права согласования и содержимое архива", async () => {
  for (const id of [listingId, icon]) {
    await go("review", { ids: [id], decision: "pending" });
    await go("review", { ids: [id], decision: "approved" });
  }
  const draft = await go("metadata", {
    app_id: appId,
    locale: "ru-RU",
    parent: listingId,
    fields: { ...text, title: "x".repeat(31) },
  });
  assert.equal(draft.version, 2);
  await go("review", { ids: [draft.id], decision: "pending" });
  await assert.rejects(
    go("review", { ids: [draft.id], decision: "approved" }),
    /критические/,
  );
  await assert.rejects(
    db.begin((t) =>
      write(t, { ...actor, role: "designer" }, "review", {
        ids: [draft.id],
        decision: "approved",
      }),
    ),
    /Недостаточно прав/,
  );
  const res = await db.begin((t) =>
    exportPackage(t, actor, appId, false, "zip"),
  );
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const manifest = JSON.parse(
    await Object.values(zip.files)
      .find((f) => f.name.endsWith("manifest.json"))!
      .async("string"),
  );
  assert.equal(manifest.draft, false);
  assert.equal(manifest.materials.length, 2);
  assert.ok(manifest.materials.some((m: { id: string }) => m.id === listingId));
  assert.ok(Object.keys(zip.files).some((k) => k.endsWith("icon/icon.png")));
  await assert.rejects(
    db.begin((t) => exportPackage(t, other, appId, true, "zip")),
    /не найдено/,
  );
});

test("Каталоги, отчёты и ограничения доступа сотрудника к бренду", async () => {
  const { scoped } = await import("../server/db");
  for (const route of [
    "me",
    "dashboard",
    "brands",
    "applications",
    "materials",
    "jobs",
    "knowledge",
    "presets",
    "notifications",
    "history",
    "settings",
    "analytics",
    "members",
    "detail?id=" + listingId,
    "tasks?job=" + jobId,
  ]) {
    const url = new URL("http://fixture/" + route);
    assert.ok(
      await scoped(actor, (t) => read(t, actor, url.pathname.slice(1), url)),
      route,
    );
  }
  const limited = { ...actor, role: "viewer", brand_scope: [] };
  const catalog = (await scoped(limited, (t) =>
    read(t, limited, "applications", new URL("http://test")),
  )) as { items: unknown[] };
  assert.equal(catalog.items.length, 0);
  await assert.rejects(
    scoped(limited, (t) =>
      read(t, limited, "detail", new URL("http://test?id=" + icon)),
    ),
    /не найден/,
  );
  const allowed = { ...limited, brand_scope: [brandId] };
  assert.ok(
    await scoped(allowed, (t) =>
      read(t, allowed, "application", new URL("http://test?app=" + appId)),
    ),
  );
});
test("Зависимые этапы, CSV ключей, проверка специалиста и ограничения бюджета", async () => {
  await go("keywords", {
    brand_id: brandId,
    format: "csv",
    locale: "en-US",
    content: "keyword,cluster,priority\nbooks,catalog,75",
  });
  const j = await go(
    "jobs",
    params(["quality", "metadata"], { locales: ["en-US"] }),
  );
  await Promise.all([processOne(), processOne()]);
  await processOne();
  const [s] =
    await db`select c.status,p.result_id as parent,c.result_id as child from tasks c join tasks p on p.id=c.depends_on where c.job_id=${j.id}`;
  assert.equal(s.status, "completed");
  assert.equal(s.parent, s.child);
  await go("assessment", {
    id: s.child,
    facts: true,
    locale: false,
    reason: "TEST: язык требует правки",
  });
  const [review] = await db`select quality from materials where id=${s.child}`;
  assert.ok(
    review.quality.issues.some((i: string) =>
      i.includes("язык требует правки"),
    ),
  );
  await db`update organizations set monthly_usd=0 where id=${actor.org_id}`;
  const rejected = await go("jobs", params(["icon"]));
  const before = calls;
  await processOne();
  const [result] =
    await db`select status from tasks where job_id=${rejected.id}`;
  assert.equal(result.status, "failed");
  assert.equal(calls, before);
  await db`update organizations set monthly_usd=null where id=${actor.org_id}`;
});
test("Маска той же версии, эмбеддинги и анализ референса без приложения", async () => {
  const { saveMask } = await import("../server/write");
  const form = new FormData();
  form.set("source_id", icon);
  const mask = await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .png()
    .toBuffer();
  form.set(
    "file",
    new Blob([new Uint8Array(mask)], { type: "image/png" }),
    "TEST-mask.png",
  );
  const stored = await db.begin((t) => saveMask(t, actor, form));
  await go("integrations", {
    provider: "openai",
    imageModel: "TEST-image",
    textModel: "TEST-text",
    embeddingModel: "TEST-embed",
    masks: true,
  });
  const old = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("embeddings"))
      return Response.json({ data: [{ embedding: [0.2, 0.4, 1] }] });
    if (String(url).endsWith("edits"))
      assert.ok((init!.body as FormData).get("mask"));
    if (String(url).endsWith("completions"))
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                style: "TEST",
                composition: "TEST",
                objects: "TEST",
                density: "TEST",
                lighting: "TEST",
                mood: "TEST",
                distinctiveElements: "TEST",
              }),
            },
          },
        ],
      });
    return old(url, init);
  };
  try {
    const j = await go(
      "jobs",
      params(["icon"], { source: icon, mask: stored.id }),
    );
    await processOne();
    const [image] = await db`select status from tasks where job_id=${j.id}`;
    assert.equal(image.status, "completed");
    await go("jobs", params(["embedding"], { source: listingId }));
    await processOne();
    const [e] =
      await db`select studio_cosine(values,values) similarity from embeddings where material_id=${listingId}`;
    assert.ok(e.similarity > 0.999);
    const j2 = await go("reference-analysis", {
      id: refId,
      provider: "openai",
    });
    await processOne();
    const [r] =
      await db`select m.payload from tasks k join materials m on m.id=k.result_id where k.job_id=${j2.id}`;
    assert.equal(r.payload.analysis.style, "TEST");
  } finally {
    globalThis.fetch = old;
  }
});
test("Предпросмотр и подтверждение Google Play через тестовый транспорт", async () => {
  const { playPreview, publishListing } = await import("../server/play");
  const before = process.env.PLAY_ALLOW_PUBLISH;
  process.env.PLAY_ALLOW_PUBLISH = "true";
  const log: string[] = [];
  const fake = {
    async request<T>(url: string, method: string) {
      log.push(method + " " + url);
      return (
        url.endsWith("/edits")
          ? { id: "fixture-edit" }
          : url.endsWith("/listings")
            ? { listings: [] }
            : {}
      ) as T;
    },
  };
  try {
    const [app] = await db`select * from applications where id=${second}`;
    const [v] =
      await db`select * from materials where app_id=${second} and locale='ru-RU' order by created_at desc limit 1`;
    await go("review", { ids: [v.id], decision: "pending" });
    await go("review", { ids: [v.id], decision: "approved" });
    const p = await db.begin((t) => playPreview(t, actor, second, fake));
    const row = p.listings.find((l) => l.locale === "ru-RU")!;
    assert.ok(row.changeId);
    assert.ok(!log.some((x) => x.includes(":commit")));
    await assert.rejects(
      publishListing(actor, row.changeId, "wrong.package", fake),
      /package name/,
    );
    assert.equal(
      (await publishListing(actor, row.changeId, app.package, fake)).status,
      "committed",
    );
    await assert.rejects(
      publishListing(actor, row.changeId, app.package, fake),
      /предпросмотр/,
    );
    assert.equal(log.filter((x) => x.includes(":commit")).length, 1);
  } finally {
    if (before === undefined) delete process.env.PLAY_ALLOW_PUBLISH;
    else process.env.PLAY_ALLOW_PUBLISH = before;
  }
});

test("Gemini, совместимый API и структурированные заключения используют ответы fixtures", async () => {
  const { generate } = await import("../server/providers");
  const original = globalThis.fetch;
  const oldBase = process.env.COMPATIBLE_BASE_URL;
  process.env.COMPATIBLE_BASE_URL = "https://fixture.example.invalid/v1";
  let imageInput = false;
  globalThis.fetch = async (url, init) => {
    const data = JSON.parse(String(init?.body));
    if (String(url).includes("generativelanguage.googleapis.com")) {
      imageInput = !!data.contents[0].parts.find(
        (p: { inlineData?: unknown }) => p.inlineData,
      );
      return Response.json({
        candidates: [
          {
            content: {
              parts: [{ inlineData: { data: png.toString("base64") } }],
            },
          },
        ],
        usageMetadata: { promptTokenCount: 2 },
      });
    }
    const system = data.messages[0].content;
    const output = system.includes("visibleText")
      ? {
          visibleText: ["TEST"],
          readability: "OK",
          blur: "OK",
          cropping: "OK",
          brandRules: "TEST",
          logo: "review",
          productAccuracy: "review",
          concerns: [],
        }
      : system.includes("unsupportedClaims")
        ? {
            intents: ["TEST"],
            supportedClaims: [],
            unsupportedClaims: [],
            mismatch: false,
            explanation: "TEST",
            languageNotes: [],
            readability: "TEST",
          }
        : text;
    return Response.json({
      choices: [{ message: { content: JSON.stringify(output) } }],
    });
  };
  try {
    const [m] = await db`select payload from materials where id=${refId}`;
    const base = {
      model: "fixture-model",
      prompt: "TEST",
      locale: "ru-RU",
      width: 512,
      height: 512,
      refs: [{ id: refId, key: m.payload.key, mime: m.payload.mime }],
    };
    const g = await generate(
      { ...base, kind: "icon", provider: "gemini" },
      "TEST",
    );
    assert.ok(imageInput && g.image?.equals(png));
    assert.equal(
      (
        await generate(
          { ...base, refs: [], kind: "metadata", provider: "compatible" },
          "TEST",
        )
      ).data?.title,
      text.title,
    );
    assert.equal(
      (
        await generate(
          { ...base, kind: "visual-check", provider: "openai" },
          "TEST",
        )
      ).data?.logo,
      "review",
    );
    assert.equal(
      (
        await generate(
          { ...base, refs: [], kind: "intent-analysis", provider: "openai" },
          "TEST",
        )
      ).data?.mismatch,
      false,
    );
  } finally {
    globalThis.fetch = original;
    if (oldBase === undefined) delete process.env.COMPATIBLE_BASE_URL;
    else process.env.COMPATIBLE_BASE_URL = oldBase;
  }
});

test("Справочник в снимке промпта, локаль отчёта и изоляция совпадений", async () => {
  const { scoped } = await import("../server/db");
  const { asoEdition } = await import("../lib/aso-guidance");
  const unseen = await go("brands", { name: "TEST restricted", profile: {} });
  const peer = await go("applications", {
    brand_id: unseen.id,
    name: "TEST скрытый сосед",
    package: "test.restricted.peer",
    facts: "Поиск книг",
    locales: ["en-US"],
  });
  const uniqueText = {
    ...text,
    full: "Autumn birdwatching atlas with annotated footpaths.",
  };
  const foreign = await go("metadata", {
    app_id: peer.id,
    locale: "en-US",
    fields: uniqueText,
  });
  const current = await go("metadata", {
    app_id: appId,
    locale: "en-US",
    fields: uniqueText,
  });
  for (const category of ["Гипотеза", "Наблюдение", "Внутренний стандарт"]) {
    await go("knowledge", {
      category,
      title: category,
      enabled: true,
      body: "FIXTURE " + category,
      source: "TEST",
    });
  }
  const job = await go("jobs", params(["metadata"], { locales: ["en-US"] }));
  const [task] = await db`select input from tasks where job_id=${job.id}`;
  const prompt = JSON.parse(task.input.prompt);
  assert.equal(task.input.promptVersion, 2);
  assert.equal(prompt.listingGuidance.edition, asoEdition);
  assert.ok(
    prompt.listingGuidance.rules.some(
      (r: { id: string }) => r.id === "opening",
    ),
  );
  assert.ok(
    prompt.listingGuidance.rules.every((r: { level: string }) =>
      ["editorial", "official"].includes(r.level),
    ),
  );
  assert.deepEqual(
    prompt.knowledge.map((r: { category: string }) => r.category),
    ["Внутренний стандарт"],
  );
  const limited = { ...actor, role: "viewer", brand_scope: [brandId] };
  const lookup = async (user: typeof actor, route: string) => {
    const url = new URL("http://fixture/" + route);
    return scoped(user, (t) => read(t, user, url.pathname.slice(1), url));
  };
  const detail = await lookup(actor, "detail?id=" + current.id);
  assert.ok("quality" in detail);
  assert.ok(
    detail.quality.matches.some((m: { id: string }) => m.id === foreign.id),
  );
  const scopedDetail = await lookup(limited, "detail?id=" + current.id);
  assert.ok("quality" in scopedDetail);
  assert.ok(!JSON.stringify(scopedDetail.quality.matches).includes(foreign.id));
  assert.equal(scopedDetail.quality.scopeLimited, true);
  const portfolio = await lookup(
    limited,
    "aso-applications?locale=en-US&q=TEST",
  );
  assert.ok("items" in portfolio);
  assert.ok(!JSON.stringify(portfolio).includes("TEST скрытый сосед"));
  assert.equal(
    portfolio.items.find((r: { id: string }) => r.id === appId).latest_id,
    current.id,
  );
  const empty = await lookup(other, "aso-applications");
  assert.ok("items" in empty);
  assert.equal(empty.items.length, 0);
});

test("История приложения включает собственную очередь, изолирует соседнее приложение и другое пространство", async () => {
  const { scoped } = await import("../server/db");
  const queued = await go("jobs", params(["quality"]));
  const history = (user: typeof actor, target: string) =>
    scoped(user, (t) =>
      read(
        t,
        user,
        "app-history",
        new URL("http://fixture/?q=job.queued&app=" + target),
      ),
    );
  const timeline = await history(actor, appId);
  assert.ok(
    "items" in timeline &&
      timeline.items.some((e: { subject: string }) => e.subject === queued.id),
  );
  const neighbor = await history(actor, second);
  assert.ok(
    "items" in neighbor &&
      !neighbor.items.some((e: { subject: string }) => e.subject === queued.id),
  );
  await assert.rejects(history(other, appId), /не найдено/);
});

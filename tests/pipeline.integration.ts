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
const mockupShot = await sharp({
  create: { width: 124, height: 260, channels: 3, background: "#18476b" },
}).png().toBuffer();
const mockupTitles = ["Карта рядом", "Выбирай тропы", "Итоги маршрута"];
let mockupCalls: string[] | null = null;
let mockupFailures = 0;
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
    if (mockupCalls && (target.endsWith("/chat/completions") || target.endsWith("/images/generations"))) {
      mockupCalls.push(String(init?.body));
      if (mockupFailures > 0 && target.endsWith("/images/generations")) {
        mockupFailures--;
        return Response.json({ error: "TEST fixture" }, { status: 503 });
      }
      const body = JSON.parse(String(init?.body));
      if (target.endsWith("/chat/completions")) {
        assert.match(body.messages[0].content, /screen order/);
        return Response.json({
          choices: [{ message: { content: JSON.stringify({ slides: mockupTitles.map((title) => ({ title })) }) } }],
          usage: { prompt_tokens: 4, completion_tokens: 5 },
        });
      }
      assert.equal(body.n, 1);
      return Response.json({
        data: [{ b64_json: mockupShot.toString("base64") }],
        usage: { input_tokens: 4, output_tokens: 6 },
      });
    }
    if (target.endsWith("/images/generations")) {
      assert.equal(JSON.parse(String(init?.body)).n,1);
      return Response.json({data:[{b64_json:png.toString("base64")}],usage:{input_tokens:4,output_tokens:6}});
    }
    if (target.endsWith("/images/edits")) {
      assert.ok(init?.body instanceof FormData);
      assert.ok((init.body as FormData).getAll("image[]").length > 0);
      return Response.json({
        data: [{ b64_json: png.toString("base64") }],
        usage: { input_tokens: 4, output_tokens: 6 },
      });
    }
    if (target.endsWith("/chat/completions")) {
      const body = JSON.parse(String(init?.body));
      const prompt = JSON.parse(body.messages[1].content);
      const phrase = prompt.description?.packageId;
      const full = !phrase || prompt.guidance === "TEST_missing" ? text.full
        : phrase + " помогает выбрать книгу. " + text.full + " Вернитесь в " + phrase + ".";
      return Response.json({
        choices: [{ message: { content: JSON.stringify({...text,full}) } }],
        usage: { prompt_tokens: 4, completion_tokens: 5 },
      });
    }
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
  const { scoped } = await import("../server/db");
  const detail = (user: Parameters<typeof scoped>[0]) => scoped(user, (t) =>
    read(t, user, "application", new URL("http://test?app=" + appId)),
  ) as unknown as Promise<{brand:string;brand_id:string}>;
  const card = await detail(actor);
  assert.equal(card.brand, "TEST Бренд");
  assert.equal(card.brand_id, brandId);
  await assert.rejects(detail({ ...actor, brand_scope: [] }), /не найдено/);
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
  const x = params(["icon", "banner"], {
    count: 2,
    refs: [refId],
    obscureBrandMark: true,
    appStubStyle: true,
    creativeTextLocale: "en-US",
    elements: { Объекты: "required" },
    objectDetails: "Золотые монеты на переднем плане",
  });
  const j = await go("jobs", x);
  assert.equal((await go("jobs", x)).id, j.id);
  const { scoped } = await import("../server/db");
  const loadJob = (user: Parameters<typeof scoped>[0], edit = false) => scoped(user, t =>
    read(t, user, "job-details", new URL("http://test?job=" + j.id + (edit ? "&edit=1" : ""))));
  const copied = await loadJob(actor,true) as {settings: Record<string,unknown>; recovered: boolean};
  assert.equal(copied.recovered, false);
  assert.equal(copied.settings.requestKey, undefined);
  const originals=(copied as unknown as {originals: {id:string;payload:Record<string,unknown>}[]}).originals;
  assert.equal(originals[0].id,refId);
  assert.equal(originals[0].payload.key,undefined);
  assert.equal(copied.settings.objectDetails,"Золотые монеты на переднем плане");
  assert.equal(copied.settings.count,2);
  assert.deepEqual(copied.settings.refs,[refId]);
  for (const user of [other, { ...actor,brand_scope:[] }]) {
    await assert.rejects(loadJob(user), /недоступно/);
    await assert.rejects(loadJob(user,true), /недоступно/);
  }
  await assert.rejects(loadJob({...actor,role:"viewer"},true), /Недостаточно/);
  for (let i = 0; i < 4; i++) assert.ok(await processOne());
  const pack = await loadJob(actor) as { images: {id:string}[] };
  assert.equal(new Set(pack.images.map(r=>r.id)).size,4);
  await db`update tasks set input=input-'jobSettings' where job_id=${j.id}`;
  const legacy = await loadJob(actor,true) as typeof copied;
  assert.ok(legacy.recovered);
  assert.equal(legacy.settings.count,2);
  assert.equal(legacy.settings.objectDetails,"Золотые монеты на переднем плане");
  const rows =
    await db`select m.*,k.input,k.usage from tasks k join materials m on m.id=k.result_id where job_id=${j.id}`;
  assert.equal(rows.length, 4);
  for (const m of rows) {
    assert.equal(m.input.refs[0].id, refId);
    const prompt = JSON.parse(m.input.prompt);
    assert.deepEqual(prompt.objects, {
      mode: "required",
      details: "Золотые монеты на переднем плане",
    });
    assert.equal(prompt.brandMasking.enabled, true);
    assert.equal(prompt.brandMasking.coveragePercent, 55);
    assert.equal(prompt.brandMasking.intensity, "heavy");
    assert.match(prompt.brandMasking.instruction, /55%|dense/i);
    assert.equal(prompt.appStub.enabled, true);
    assert.equal(prompt.appStub.strengthPercent, 70);
    assert.equal(prompt.appStub.intensity, "medium");
    assert.match(prompt.appStub.instruction, /70%|HUD|stub|game/i);
    assert.equal(prompt.creativeText.locale, "en-US");
    assert.match(prompt.creativeText.instruction, /en-US/);
    assert.equal(m.brand_version, 3);
    assert.ok(m.usage.estimatedUSD > 0);
    assert.equal(m.payload.width, m.kind === "icon" ? 512 : 1024);
  }
  {
    const off = await go(
      "jobs",
      params(["icon"], {
        refs: [refId],
        appStubStyle: false,
        requestKey: randomUUID(),
      }),
    );
    const [task] = await db`select input from tasks where job_id=${off.id}`;
    const offPrompt = JSON.parse(task.input.prompt);
    assert.equal(offPrompt.appStub.enabled, false);
    assert.match(
      offPrompt.appStub.instruction,
      /Do NOT|Forbidden|fake mobile-game HUD/i,
    );
    await db`update tasks set status='cancelled' where job_id=${off.id}`;
  }
  icon = rows.find((r) => r.kind === "icon")!.id;
  await db`update materials set payload = jsonb_set(payload,'{enabled}','false'::jsonb)
    where brand_id=${brandId} and kind='reference'`;
  const brandIconForm = new FormData();
  brandIconForm.set("brand_id", brandId);
  brandIconForm.set("kind", "icon");
  brandIconForm.set("name", "TEST brand mark");
  brandIconForm.set("role", "logo");
  brandIconForm.set(
    "file",
    new Blob([new Uint8Array(png)], { type: "image/png" }),
    "brand-mark.png",
  );
  const brandIcon = await db.begin((t) => upload(t, actor, brandIconForm));
  const autoJob = await go(
    "jobs",
    params(["icon"], {
      useBrandRefs: true,
      refs: [],
      requestKey: randomUUID(),
    }),
  );
  const [autoTask] =
    await db`select input from tasks where job_id=${autoJob.id}`;
  assert.equal(autoTask.input.refs[0].id, brandIcon.id);
  await db`update tasks set status='cancelled' where job_id=${autoJob.id}`;
  await db`update materials set payload = jsonb_set(payload,'{enabled}','true'::jsonb)
    where brand_id=${brandId} and kind='reference'`;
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
  // Compare identical copy while preserving distinct package IDs in generated listings.
  await go("metadata", {app_id:second,locale:"ru-RU",fields:rows.find(r=>r.id===listingId)!.payload});
  const q = await go("recheck", { id: listingId });
  assert.equal(q.matches[0].exact, true);
});
test("Галерея не запрашивает миниатюры у текстовых результатов", async () => {
  const { scoped } = await import("../server/db");
  const tasks = await scoped(actor, (t) =>
    read(t, actor, "tasks", new URL("http://test?job=" + jobId)),
  ) as { items: { has_preview: boolean; result_id: string }[] };
  assert.equal(tasks.items.length, 4);
  assert.ok(tasks.items.every(t => t.result_id && t.has_preview === false));
  const jobs = await scoped(actor, (t) =>
    read(t, actor, "jobs", new URL("http://test")),
  ) as { items: { id: string; previews: string[] }[] };
  assert.deepEqual(jobs.items.find(job => job.id === jobId)?.previews, []);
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
  const reference=await db.begin(t=>exportPackage(t,actor,appId,true,"zip"));
  assert.match(reference.headers.get("content-disposition") || "", /-REFERENCE\.zip/);
  const refZip=await JSZip.loadAsync(await reference.arrayBuffer());
  assert.ok(Object.keys(refZip.files).some(key=>key.includes("-REFERENCE/")));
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
    content:
      "keyword,cluster,priority,status\nbooks,catalog,75,active\nbanned-term,catalog,10,excluded\nold-term,catalog,5,disabled",
  });
  const metadataOnly = await go(
    "jobs",
    params(["metadata"], { locales: ["en-US"], requestKey: randomUUID() }),
  );
  const [metaTask] =
    await db`select input from tasks where job_id=${metadataOnly.id}`;
  const metaPrompt = JSON.parse(metaTask.input.prompt);
  assert.deepEqual(
    metaPrompt.keywords.map((k: { keyword: string }) => k.keyword),
    ["books"],
  );
  await db`update tasks set status='cancelled' where job_id=${metadataOnly.id}`;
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
  assert.equal(task.input.promptVersion, 3);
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


test("Бесшовная серия из исходников, изоляция, JPEG в ZIP и сбой провайдера", async () => {
  await go("integrations", {
    provider: "openai", key: "TEST-ONLY", imageModel: "fixture-image", textModel: "fixture-text",
    inputPrice: 1, outputPrice: 2,
  });
  const sources: string[] = [];
  for (const [index, title] of mockupTitles.entries()) {
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(mockupShot)], { type: "image/png" }), "fixture.png");
    form.set("brand_id", brandId);
    form.set("app_id", appId);
    form.set("name", title + " " + index);
    form.set("kind", "screenshot");
    sources.push((await db.begin((t) => upload(t, actor, form))).id);
  }
  await assert.rejects(go("jobs", params(["mockup"], { count: 3, screens: [icon, ...sources.slice(1)] })), /скриншоты/);
  await assert.rejects(go("jobs", params(["mockup"], { count: 3, apps: [second], screens: sources })), /скриншоты/);
  await assert.rejects(go("jobs", params(["mockup"], { count: 3, screens: sources.slice(1) })), /скриншоту/);
  async function runFixtureJob(job: string) {
    await db`update tasks set created_at='2000-01-01'::timestamptz where job_id=${job}`;
    assert.ok(await processOne());
  }
  mockupCalls = [];
  try {
    const reversed = [...sources].reverse();
    const j = await go("jobs", params(["mockup"], { count: 3, screens: reversed, scene:{country:"MX",flag:true,motifs:["tiger"]} }));
    await runFixtureJob(j.id);
    assert.equal(mockupCalls.length, 2);
    const prompts = mockupCalls.map(body=>JSON.parse(body));
    const backdrop=prompts.find(r=>r.prompt).prompt;
    assert.match(backdrop,/tiger/);
    assert.match(backdrop,/Mexico.*single small accurate national flag/);
    assert.doesNotMatch(JSON.stringify(prompts.find(r=>r.messages)),/Mexico|tiger|national flag/);
    const restore = await db.begin(t=>read(t,actor,"job-details",new URL("http://test?edit=1&job="+j.id))) as {settings:{screens:string[]}; originals:{id:string}[]};
    assert.deepEqual(restore.settings.screens,reversed);
    assert.deepEqual(new Set(restore.originals.map(i=>i.id)),new Set(reversed));
    const [task] = await db`select id,status,usage from tasks where job_id=${j.id}`;
    assert.equal(task.status, "completed");
    assert.ok(task.usage.estimatedUSD > 0);
    const query = new URL("http://test?kind=mockup&app=" + appId + "&set=" + task.id);
    const own = await db.begin((t) => read(t, actor, "materials", query)) as { items: { payload: Record<string, unknown> }[] };
    const external = await db.begin((t) => read(t, other, "materials", query)) as { items: unknown[] };
    assert.deepEqual(external.items, []);
    assert.equal(own.items.length, 3);
    const { scoped } = await import("../server/db");
    for (const user of [actor, other, { ...actor, brand_scope: [] }]) {
      const tasks = await scoped(user, (t) =>
        read(t, user, "tasks", new URL("http://test?job=" + j.id)),
      ) as { items: { result_id: string; has_preview: boolean }[] };
      const jobs = await scoped(user, (t) =>
        read(t, user, "jobs", new URL("http://test?size=100")),
      ) as { items: { id: string; previews: string[] }[] };
      const screens = await scoped(user, (t) =>
        read(t, user, "materials", new URL("http://test?kind=screens&app=" + appId + "&set=" + task.id)),
      ) as { items: { id: string }[] };
      if (user === actor) {
        assert.equal(tasks.items.length, 1);
        assert.equal(tasks.items[0].has_preview, true);
        const ids = jobs.items.find(job => job.id === j.id)?.previews;
        assert.equal(ids?.[0],tasks.items[0].result_id);
        assert.equal(ids?.length,3);
        assert.deepEqual(new Set(ids),new Set(screens.items.map(m=>m.id)));
        assert.equal(screens.items.length, 3);
        assert.ok(screens.items.some(m => m.id === tasks.items[0].result_id));
      } else {
        assert.deepEqual(tasks.items, []);
        assert.ok(!jobs.items.some(job => job.id === j.id));
        assert.deepEqual(screens.items, []);
      }
    }
    const series = await scoped(actor, t => read(t,actor,"job-details",new URL("http://test?job="+j.id))) as {images:{position:number}[]};
    assert.deepEqual(series.images.map(image=>image.position),[1,2,3]);
    const materialLocales = (user: Parameters<typeof scoped>[0]) => scoped(user, (t) =>
      read(t, user, "material-locales", new URL("http://test?kind=mockup&app=" + appId)),
    );
    assert.deepEqual(await materialLocales(actor), { locales: ["ru-RU"] });
    assert.deepEqual(await materialLocales(other), { locales: [] });
    assert.deepEqual(await materialLocales({ ...actor, brand_scope: [] }), { locales: [] });
    for (const { payload } of own.items) {
      const slide = payload.carousel as { position: number; concept: boolean };
      assert.equal(slide.concept, false);
      assert.deepEqual(payload.screens, [reversed[slide.position - 1]]);
      assert.equal(payload.width, 1080);
      assert.equal(payload.height, 1920);
    }
    mockupFailures = 1;
    const demo = await go("jobs", params(["mockup"], { count: 3 }));
    await runFixtureJob(demo.id);
    const [concept] = await db`select id,status from tasks where job_id=${demo.id}`;
    assert.equal(concept.status, "completed");
    assert.equal(mockupCalls.length, 8);
    const output = await db.begin((t) => exportPackage(t, actor, appId, true, "zip"));
    const zip = await JSZip.loadAsync(await output.arrayBuffer());
    const names = Object.keys(zip.files);
    for (const root of ["screenshots", "mockup-concepts"]) {
      const paths = names.filter((name) => name.includes("/" + root + "/ru-RU/mockup-"));
      assert.deepEqual(paths.map((name) => name.split("/").at(-1)), ["mockup-01.jpeg", "mockup-02.jpeg", "mockup-03.jpeg"]);
      const img = await sharp(await zip.file(paths[0])!.async("nodebuffer")).metadata();
      assert.deepEqual([img.width, img.height, img.format], [1080, 1920, "jpeg"]);
    }
    const failure = await go("jobs", params(["mockup"], { count: 3, screens: sources }));
    mockupFailures = 2;
    await runFixtureJob(failure.id);
    const [failed] = await db`select id,status,result_id,error from tasks where job_id=${failure.id}`;
    assert.equal(failed.status, "failed");
    assert.equal(failed.result_id, null);
    assert.match(failed.error, /503 · фон/);
    const [{ cnt }] = await db`select count(*)::int as cnt from materials where payload #>> '{carousel,id}'=${failed.id}`;
    assert.equal(cnt, 0);
  } finally {
    mockupCalls = null;
  }
});

test("Пакетный список создаёт карточки, дополняет черновики и учитывает область бренда", async () => {
  const request = async (input: string, a = actor, brand_id?: string) =>
    db.begin((t) => write(t, a, "import-apps", { input, brand_id })) as unknown as Promise<{
      count: number;
      created: number;
      missingFacts: number;
      apps: { id: string; brand_id: string; package: string; locales: string[]; facts: string }[];
    }>;
  const fast = await request("TEST Партия А\nTEST Партия Б");
  assert.equal(fast.created, 2);
  assert.equal(fast.missingFacts, 2);
  assert.notEqual(fast.apps[0].brand_id, fast.apps[1].brand_id);
  const retry = await request("TEST Партия А\nTEST Партия Б");
  assert.equal(retry.created, 0);
  assert.deepEqual(retry.apps.map((app) => app.id), fast.apps.map((app) => app.id));
  const table = "Название\tPackage ID\tФакты\tЛокали\n" +
    "TEST Партия А\ttest.batch.updated\tОфлайн-карта\ten-US;ru-RU\n" +
    "TEST Партия В\ttest.batch.new\tСписок сохранённых маршрутов\t";
  const updated = await request(table);
  assert.equal(updated.created, 1);
  assert.equal(updated.missingFacts, 0);
  assert.equal(updated.apps[0].id, fast.apps[0].id);
  assert.equal(updated.apps[0].package, "test.batch.updated");
  assert.equal(updated.apps[0].facts, "Офлайн-карта");
  assert.deepEqual(updated.apps[0].locales, ["en-US", "ru-RU"]);
  const elsewhere = await request("name,package\nTEST Партия А,test.batch.updated", other);
  assert.notEqual(elsewhere.apps[0].id, updated.apps[0].id);
  const { scoped } = await import("../server/db");
  const limited = { ...actor, brand_scope: [brandId] };
  await assert.rejects(
    scoped(limited, (t) => write(t, limited, "import-apps", { input: "TEST Вне бренда" })),
    /ограничен/,
  );
  await assert.rejects(
    scoped(limited, (t) => write(t, limited, "import-apps", {
      input: "TEST Партия Б", brand_id: fast.apps[1].brand_id,
    })),
    /не найден/,
  );
  await assert.rejects(request("name,package\nTEST Откат,test.batch.valid\nTEST Ошибка,wrongPackage"), /Строка 3/);
  const rolledBack = await db`select id from applications where org_id=${actor.org_id} and package='test.batch.valid'`;
  assert.equal(rolledBack.length, 0);
  const large = Array.from({ length: 41 }, (_, i) => "TEST Большой список " + i).join("\n");
  await assert.rejects(request(large, actor, brandId), /до 40 приложений/);
  const saved = await db.begin((t) => write(t, actor, "import-apps", {
    input: large, brand_id: brandId, forGeneration: false,
  })) as { count: number };
  assert.equal(saved.count, 41);
});

test("Быстрый запуск партии атомарен и повтор возвращает то же задание", async () => {
  const { scoped } = await import("../server/db");
  const data = {
    input: "name,package,facts\n" +
      "TEST Быстрая партия,test.batch.quick,Поиск книг в каталоге\n" +
      "TEST Быстрая партия 2,test.batch.quicktwo,Поиск книг в каталоге",
    generation: { requestKey: randomUUID(), provider: "openai", types: ["metadata"] },
  };
  const run = (body: unknown, user: Parameters<typeof scoped>[0] = actor) =>
    scoped(user, (t) => write(t, user, "import-apps", body)) as unknown as Promise<{
      job: { id: string; tasks: number };
    }>;
  await assert.rejects(run({
    ...data, generation: { ...data.generation, provider: "compatible", types: ["banner"] },
  }), /Подключите провайдера/);
  const empty = await db`select id from applications where org_id=${actor.org_id} and package='test.batch.quick'`;
  assert.equal(empty.length, 0);

  const [first, retry] = await Promise.all([run(data), run(data)]);
  assert.deepEqual(retry, first);
  assert.equal(first.job.tasks, 2);
  await assert.rejects(run(data, { ...actor, brand_scope: [brandId] }), /Не удалось повторить/);
  await assert.rejects(run(data, {
    ...other, role: "operator",
  }), /Недостаточно прав/);
  const external = await scoped(other, (t) =>
    read(t, other, "tasks", new URL("http://test?job=" + first.job.id)),
  ) as { items: unknown[] };
  assert.deepEqual(external.items, []);

  const selected = await run({
    input: "name,package\nTEST Быстрая партия,test.batch.quick",
    locales: ["en-US", "es-419"],
    generation: { ...data.generation, requestKey: randomUUID() },
  });
  assert.equal(selected.job.tasks, 2);
  const [app] = await db`select locales from applications where org_id=${actor.org_id} and package='test.batch.quick'`;
  assert.deepEqual(app.locales, ["en-US", "es-419"]);
  const availableLocales = await scoped(other, (t) =>
    read(t, other, "application-locales", new URL("http://test")),
  ) as { locales: string[] };
  assert.ok(!availableLocales.locales.includes("es-419"));

  for (const [pack, status] of [["test.batch.quick", "completed"], ["test.batch.quicktwo", "failed"]]) {
    const [task] = await db`update tasks set created_at='1999-01-01'::timestamptz
      where job_id=${first.job.id} and app_id=(select id from applications where org_id=${actor.org_id} and package=${pack})
      returning id`;
    failNext = status === "failed";
    assert.ok(await processOne());
    const [result] = await db`select status from tasks where id=${task.id}`;
    assert.equal(result.status, status);
  }
});

test("Генерация добавляет новые языки приложения вместе с заданием в пределах прав", async () => {
  const { scoped } = await import("../server/db");
  const app = await go("applications", {
    brand_id: brandId, name: "TEST Языки генерации", package: "test.jobs.locales",
    facts: "Поиск книг в каталоге", locales: ["ru-RU"],
  });
  const base = params(["metadata"], { apps: [app.id], locales: ["pt-BR"] });
  const spec = { ...base, addMissingLocales: true };
  const caller = { ...actor, role: "aso", brand_scope: [brandId] };
  const submit = (body: unknown, user: Parameters<typeof scoped>[0] = caller) =>
    scoped(user, (t) => write(t, user, "jobs", body)) as unknown as Promise<{ id: string }>;
  const languages = async () => (await db`select locales from applications where id=${app.id}`)[0].locales;
  await assert.rejects(submit(base), /Добавьте локаль/);
  await assert.rejects(submit(spec, { ...caller, org_id: other.org_id }), /Приложение не найдено/);
  await assert.rejects(submit(spec, { ...caller, brand_scope: [] }), /Приложение не найдено/);
  await assert.rejects(submit(spec, { ...caller, role: "designer" }), /Требуется роль ASO/);
  await assert.rejects(submit({ ...spec, types: ["metadata", "banner"], provider: "compatible" }, actor), /Подключите провайдера/);
  assert.deepEqual(await languages(), ["ru-RU"]);

  const [first, secondJob] = await Promise.all([
    submit(spec),
    submit({ ...spec, locales: ["es-419"], requestKey: randomUUID() }),
  ]);
  assert.equal((await submit(spec)).id, first.id);
  assert.deepEqual((await languages()).sort(), ["es-419", "pt-BR", "ru-RU"]);
  const tasks = await db`select input->>'locale' as locale from tasks where job_id in (${first.id},${secondJob.id}) order by locale`;
  assert.deepEqual(tasks.map((task) => task.locale), ["es-419", "pt-BR"]);
  await db`update tasks set created_at='1998-01-01'::timestamptz where job_id=${first.id}`;
  assert.ok(await processOne());
  const [material] = await db`select locale from materials where app_id=${app.id} and kind='metadata'`;
  assert.equal(material.locale, "pt-BR");
});

test("Ключ, намерения, предупреждение и отказ при недостающих упоминаниях", async () => {
  const run = async (more: Record<string,unknown>) => {
    const job=await go("jobs",params(["metadata"],{ userIntents:"Найти книгу по автору", ...more }));
    await db`update tasks set created_at='1990-01-01'::timestamptz where job_id=${job.id}`;
    assert.ok(await processOne());
    const [row]=await db`select t.status,t.error,t.input,m.payload,m.id from tasks t left join materials m on m.id=t.result_id where t.job_id=${job.id}`;
    return row;
  };
  const full=await run({ addDisclaimer:true });
  assert.equal(full.status,"completed",full.error);
  assert.ok(full.payload.full.endsWith("18+. Только для совершеннолетних."));
  assert.equal(full.payload.full.split("example.test.one").length,3);
  assert.deepEqual(JSON.parse(full.input.prompt).userIntents,["Найти книгу по автору"]);
  const partial=await run({source:full.id,field:"short",addDisclaimer:true,disclaimerText:"TEST_CHANGED"});
  assert.equal(partial.payload.full,full.payload.full);
  const multi=await run({source:full.id,field:"short",locales:["en-US"]});
  assert.equal(multi.status,"completed",multi.error);
  assert.notEqual(multi.payload.full,full.payload.full);
  const custom=await run({addDisclaimer:true,disclaimerText:"18+ TEST"});
  assert.ok(custom.payload.full.endsWith("\n\n18+ TEST"));
  const off=await run({});
  assert.equal(off.status,"completed",off.error);
  assert.ok(!off.payload.full.includes("18+"));
  assert.equal(off.payload.full.split("example.test.one").length,3);
  const failed=await run({prompt:"TEST_missing"});
  assert.equal(failed.status,"failed");
  assert.match(failed.error,/меньше двух/);
  assert.equal(failed.id,null);
});

test("Скрытие креативов и смена бренда сохраняют версии и изоляцию", async () => {
  const { scoped, material }=await import("../server/db");
  const { saveMaterial }=await import("../server/materials");
  const next=await go("brands",{name:"TEST next",profile:{}});
  const data={brand_id:brandId,name:"TEST move",package:"test.move.app",facts:"TEST",locales:["en-US"]};
  const item=await go("applications",data);
  const move={...data,id:item.id,brand_id:next.id};
  const job=await go("jobs",params(["icon"],{apps:[item.id],locales:["en-US"],useBrandRefs:false,
    obscureBrandMark:true,brandMaskPercent:80,appStubStyle:true,appStubPercent:35}));
  await assert.rejects(go("applications",move),/Дождитесь/);
  await db`update tasks set created_at='1980-01-01'::timestamptz where job_id=${job.id}`;
  assert.ok(await processOne());
  const [task]=await db`select status,error,input,result_id from tasks where job_id=${job.id}`;
  assert.equal(task.status,"completed",task.error);
  const prompt=JSON.parse(task.input.prompt);
  assert.equal(prompt.brandMasking.coveragePercent,80);
  assert.equal(prompt.appStub.strengthPercent,35);
  assert.equal(prompt.gambling.strengthPercent,0);
  assert.equal(prompt.gambling.intensity,"off");
  const scopedWrite=(user: Parameters<typeof scoped>[0],route:string,body:unknown)=>scoped(user,t=>write(t,user,route,body));
  const remove=(user: Parameters<typeof scoped>[0],ids:string[])=>scopedWrite(user,"delete-materials",{ids});
  const oldOnly={...actor,brand_scope:[brandId]}, newOnly={...actor,brand_scope:[next.id]};
  await assert.rejects(scopedWrite(oldOnly,"applications",move),/Бренд не найден/);
  await assert.rejects(scopedWrite(newOnly,"applications",move),/Приложение не найдено/);
  await go("applications",move);
  await assert.rejects(scoped(oldOnly,t=>material(t,oldOnly,task.result_id)),/не найден/);
  const m=await scoped(newOnly,t=>material(t,newOnly,task.result_id));
  assert.equal(m.brand_id,next.id);
  for (const user of [oldOnly,newOnly,other]) {
    await assert.rejects(scoped(user,t=>read(t,user,"job-details",new URL("http://test?job="+job.id))),/недоступно/);
  }
  for(const user of [oldOnly,other,{...actor,role:"viewer"}])
    await assert.rejects(remove(user,[m.id]),/не найден|Недостаточно/);
  await assert.rejects(remove(actor,[m.id,listingId]),/Текстовые версии/);
  const createVersion=()=>scoped(actor,t=>saveMaterial(t,actor,{brandId:next.id,appId:item.id,
    kind:"icon",name:"TEST version",parent:m.id,payload:m.payload}));
  const second=await createVersion();
  await remove(newOnly,[second.id]);
  assert.equal((await createVersion()).version,3);
  assert.deepEqual(await remove(actor,[m.id,m.id]),{count:1});
  await assert.rejects(scoped(actor,t=>material(t,actor,m.id)),/не найден/);
  const jobs=await scoped(actor,t=>read(t,actor,"jobs",new URL("http://test?size=100"))) as {items:{id:string;previews:string[]}[]};
  assert.deepEqual(jobs.items.find(row=>row.id===job.id)?.previews,[]);
  const archived=await db`select deleted_at from materials where id=${m.id}`;
  assert.ok(archived[0].deleted_at);
});

test("KG999 · сначала поиск, затем иконка и баннер без рыбалки и маски во всех режимах запуска", async () => {
  const savedFetch=globalThis.fetch;
  const events:string[]=[];
  const imagePrompts:string[]=[];
  const request = {name:"KG999 Splash Tackle",brand:"KG999",package:"test.kg999.app",facts:"Рыбалка, авиабилеты, удочки и река"};
  try {
    globalThis.fetch=async (url,init)=>{
      if(String(url).endsWith("/responses")){
        events.push("search");
        const data=JSON.parse(String(init?.body));
        assert.deepEqual(JSON.parse(data.input),{brand:"KG999"});
        assert.doesNotMatch(String(init?.body),/авиабилеты|Splash Tackle|test.kg999.app|удочки/);
        return Response.json({status:"completed",output:[
          {type:"web_search_call",status:"completed",action:{sources:[{url:"https://kg999.example/"}]}},
          {type:"message", content:[{text:JSON.stringify({name:"KG999",match:"exact",category:"casino",colors:["#FA8A10"],lettering:["bold"],symbol:"chip"})}]},
        ],usage:{input_tokens:100,output_tokens:20}});
      }
      if(String(url).endsWith("/images/generations")){
        events.push("image");
        imagePrompts.push(JSON.parse(String(init?.body)).prompt);
      }
      return savedFetch(url,init);
    };
    const {job}=await go("import-apps",{input:JSON.stringify([request]),generation:{
      provider:"openai",requestKey:randomUUID(),types:["banner","icon"],
      scene:{country:"MX",motifs:["gift","pilot"]},
    }}) as unknown as {job:{id:string}};
    await db`update tasks set created_at='1980-01-01'::timestamptz where job_id=${job.id}`;
    await Promise.all([processOne(),processOne()]);
    assert.deepEqual(events,["search","image","image"]);
    const rows=await db`select k.status,k.app_id,k.input,m.payload from tasks k join materials m on k.result_id=m.id where job_id=${job.id}`;
    assert.equal(rows.length,2);
    for(const row of rows){
      assert.equal(row.status,"completed");
      assert.equal(row.input.preparation.mode,"web");
      assert.equal(row.payload.preparation.mode,"web");
      assert.equal(row.input.promptVersion,8);
      const art=JSON.parse(row.input.prompt).artDirection;
      assert.equal(art.finish,undefined);
      assert.match(art.subject,/gift box/);
      if(row.input.kind==="icon"){
        assert.equal(art.accent,undefined);
        assert.doesNotMatch(art.subject,/pilot/);
      }else{
        assert.match(art.accent,/Mexico/);
        assert.match(art.subject,/pilot/);
      }
      assert.equal(JSON.parse(row.input.prompt).brandMasking.enabled,false);
    }
    for(const p of imagePrompts){
      assert.match(p,/KG999/);
      assert.match(p,/#FA8A10/);
      assert.doesNotMatch(p,/Splash Tackle|авиабилеты|рыбалка|удочки|smoke|plasma|dense|fictional game title|test.kg999.app/i);
    }
    const single=await go("jobs",params(["icon"],{apps:[rows[0].app_id],strength:100,locales:["en-US"],
      elements:{"Логотип":"required","Фон":"excluded"},searchBrand:false}));
    await db`update tasks set created_at='1980-01-01'::timestamptz where job_id=${single.id}`;
    await processOne();
    const [task]=await db`select * from tasks where job_id=${single.id}`;
    assert.equal(task.status,"completed");
    assert.equal(task.input.preparation.reason,"disabled");
    const fallback=imagePrompts.at(-1)!;
    assert.match(fallback,/75%/);
    assert.match(fallback,/official brand mark and palette were not found/);
    assert.match(fallback,/Never add gaming machines/);
    const fallbackBrief=JSON.parse(task.input.prompt);
    assert.equal(fallbackBrief.artDirection.subject,undefined);
    assert.doesNotMatch(fallback,/slot machine|slot reel|roulette wheel|777/i);
    assert.match(fallback,/unobstructed/);
    assert.doesNotMatch(fallback,/авиабилеты|рыбалка|smoke|plasma|Splash Tackle/i);
    const [app]=await db`select facts from applications where id=${rows[0].app_id}`;
    assert.equal(app.facts,request.facts);
  } finally {globalThis.fetch=savedFetch;}
});

test("Неподтверждённый поиск даёт разным брендам свою палитру и разные сюжеты", async () => {
  const savedFetch = globalThis.fetch;
  const calls:string[] = [];
  try {
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith("/responses")) {
        calls.push(JSON.parse(String(init?.body)).input);
        return Response.json({status:"completed",output:[]});
      }
      return savedFetch(url,init);
    };
    const input=["XQ999","YR999"].map((brand,i)=>({
      name:brand+" TEST рейсы", brand, package:"test.rare.brand"+i, facts:"TEST билеты",
    }));
    const {job} = await go("import-apps",{input:JSON.stringify(input),generation:{
      provider:"openai",requestKey:randomUUID(),types:["banner","icon"],gamblePercent:0,scene:{country:"BR"},
    }}) as unknown as {job:{id:string}};
    await db`update tasks set created_at='1980-01-01'::timestamptz where job_id=${job.id}`;
    for(let i=0;i<4;i++) await processOne();
    const rows = await db`select status,input,kind from tasks where job_id=${job.id}`;
    assert.equal(rows.length,4);
    assert.deepEqual(calls.map(c=>JSON.parse(c).brand).sort(),["XQ999","YR999"]);
    const finishes=new Set(), banners=new Set();
    for(const row of rows){
      assert.equal(row.status,"completed");
      assert.equal(row.input.preparation.reason,"unverified");
      assert.doesNotMatch(row.input.prompt,/билеты|рейсы|test.rare/);
      const {artDirection: art, gambling, brandDirection}=JSON.parse(row.input.prompt);
      assert.equal(gambling.strengthPercent,0);
      assert.doesNotMatch(brandDirection.concept,/restrained gaming/i);
      assert.doesNotMatch(art.subject || "",/coins|chips|dice|cards/i);
      assert.ok(art.finish);
      assert.doesNotMatch(JSON.stringify(art),/slot machine|slot reel|roulette|777/i);
      finishes.add(art.finish);
      if(row.kind==="banner"){
        assert.match(art.accent,/Brazil/);
        banners.add(art.composition);
      }else assert.equal(art.accent,undefined);
    }
    assert.equal(finishes.size,2);
    assert.equal(banners.size,2);
  } finally {globalThis.fetch=savedFetch;}
});

test("Белая заглушка · изоляция темы, версия, ошибка и повтор без поиска и логотипов", async () => {
  const savedFetch = globalThis.fetch;
  const brand = await go("brands",{name:"VX866",profile:{style:"TEST ForbiddenArt",colors:"#BEA500"}});
  const app = await go("applications",{
    name:"VX866 Mountain Trip", package:"test.theme.only", brand_id:brand.id, locales:["ru-RU"],
    creative_notes:"TEST ForbiddenArt", facts:"VX-866 · Горная тропа над рекой. test.theme.only",
  });
  const form=new FormData();
  form.set("brand_id",brand.id);
  form.set("kind","logo");
  form.set("name","TEST ForbiddenArt");
  form.set("file",new Blob([new Uint8Array(png)],{type:"image/png"}),"TEST.png");
  const logo = await db.begin(t=>upload(t,actor,form));
  const options = {apps:[app.id], themeOnly:true, appStubStyle:true, appStubPercent:100,
    strength:100, prompt:"TEST ForbiddenArt", refs:[logo.id], searchBrand:true, useBrandRefs:true,
    obscureBrandMark:true, elements:{"Логотип":"required","Объекты":"required"},
    objectDetails:"TEST ForbiddenArt", scene:{motifs:["sevens"],country:"BR",flag:true}};
  const input=params(["icon","banner"],options);
  const preset=await go("presets",{name:"TEST тема",settings:input}) as unknown as {settings:Record<string,unknown>};
  assert.equal(preset.settings.themeOnly,true);
  assert.deepEqual(preset.settings.refs,[]);
  assert.equal(preset.settings.searchBrand,false);
  assert.equal(preset.settings.gamblePercent,0);
  await assert.rejects(go("jobs",params(["mockup"],options)),/новых иконок/);
  await assert.rejects(go("jobs",{...input,source:logo.id}),/исходника/);
  await assert.rejects(go("jobs",{...input,expectedWebLogoHash:"1".repeat(64)}),/логотипа/);
  const observed:string[]=[];
  let error=0;
  try {
    globalThis.fetch=async (url,init)=>{
      assert.ok(String(url).endsWith("/images/generations"));
      const body=JSON.parse(String(init?.body));
      observed.push(body.prompt);
      if(error) return Response.json({error:"TEST error"},{status:error});
      return savedFetch(url,init);
    };
    const job=await go("jobs",input);
    assert.equal((await go("jobs",input)).id,job.id);
    await db`update tasks set created_at='1970-01-01'::timestamptz where job_id=${job.id}`;
    await processOne();
    await processOne();
    const rows=await db`select k.kind,k.input,k.status,m.payload from tasks k left join materials m on k.result_id=m.id where k.job_id=${job.id}`;
    assert.equal(rows.length,2);
    assert.equal(observed.length,2);
    const treatments=new Set();
    for(const row of rows){
      assert.equal(row.status,"completed");
      assert.equal(row.input.themeOnly,true);
      assert.equal(row.input.promptVersion,5);
      assert.equal(row.input.preparation,undefined);
      assert.equal(row.input.sceneContext,undefined);
      assert.deepEqual(row.input.documents,[]);
      assert.deepEqual(row.input.refs,[]);
      assert.deepEqual(row.payload.refs,[]);
      assert.equal(row.payload.themeOnly,true);
      const brief=JSON.parse(row.input.prompt);
      assert.equal(brief.task,row.kind);
      assert.match(brief.appTheme,/Горная тропа/);
      assert.deepEqual(Object.keys(brief).sort(),["appTheme","composition","frame","task","treatment"]);
      treatments.add(brief.treatment);
    }
    assert.equal(treatments.size,1);
    for(const sent of observed){
      assert.doesNotMatch(sent,/VX.?866|Mountain Trip|test\.theme\.only|ForbiddenArt|#BEA500|brandDirection|referenceRoles|Brazil|777|fictional game|HUD/i);
      assert.match(sent,/No branding/);
      assert.match(sent,/Exclude all gambling/);
    }
    const fail=await go("jobs",params(["icon"],options));
    await db`update tasks set created_at='1970-01-01'::timestamptz where job_id=${fail.id}`;
    error=429;
    await processOne();
    const [queued]=await db`select status from tasks where job_id=${fail.id}`;
    assert.equal(queued.status,"queued");
    await db`update tasks set available_at=now() where job_id=${fail.id}`;
    error=400;
    await processOne();
    const [failed]=await db`select status,result_id from tasks where job_id=${fail.id}`;
    assert.equal(failed.status,"failed");
    assert.equal(failed.result_id,null);
    assert.equal(observed.length,4);
    assert.equal(observed[2],observed[3]);
  } finally { globalThis.fetch=savedFetch; }
});

test("Пакет из 40 приложений и 200 задач не смешивает локали при восстановлении", async () => {
  const { scoped } = await import("../server/db");
  await db`update organizations set daily_tasks=1000 where id=${actor.org_id}`;
  const rows = Array.from({length:40},(_,i) => "TEST Bulk "+i+"\tcom.test.bulk"+i+"\t"+(i%2?"ru-RU":"en-US"));
  const batch=await go("import-apps",{input:"Название\tPackage ID\tЛокали\n"+rows.join("\n"),brand_id:brandId}) as unknown as {apps:{id:string}[]};
  const apps=batch.apps.map(app=>app.id);
  assert.equal(apps.length,40);
  const config=params(["metadata"],{apps,locales:undefined,count:5});
  const j=await go("jobs",config);
  const [result]=await db`select count(*)::int total,count(input->'jobSettings')::int snapshots from tasks where job_id=${j.id}`;
  assert.equal(result.total,200);
  assert.equal(result.snapshots,1);
  const get=async()=>await scoped(actor,t=>read(t,actor,"job-details",new URL("http://test?edit=1&job="+j.id))) as {recovered:boolean;settings:{apps:string[];locales?:string[];count:number}};
  assert.deepEqual((await get()).settings.apps,apps);
  await db`update tasks set input=input-'jobSettings' where job_id=${j.id}`;
  const legacy=await get();
  assert.ok(legacy.recovered);
  assert.equal(legacy.settings.count,5);
  assert.deepEqual(legacy.settings.locales,[]);
  await assert.rejects(go("jobs",{...config,count:6,requestKey:randomUUID()}),/лимит/);
});

test("Ошибка провайдера объясняет поле и не раскрывает ответ", async () => {
  const {generate}=await import("../server/providers");
  const original=globalThis.fetch;
  try {
    globalThis.fetch=async()=>Response.json({error:{param:"image[0]",message:"TEST_PRIVATE"}},{status:400});
    await assert.rejects(generate({kind:"icon",width:512,height:512,model:"fixture-image",
      provider:"openai",locale:"",refs:[],prompt:"TEST"},"TEST-only"),(e:Error)=>{
      assert.match(e.message,/HTTP 400.*референсов/);
      assert.doesNotMatch(e.message,/TEST_PRIVATE/);
      return true;
    });
  } finally {globalThis.fetch=original;}
});

test("TEST · порядок файлов совпадает с брифом, подмена и потеря логотипа останавливают вызов", async () => {
  const orig = globalThis.fetch;
  const { generate } = await import("../server/providers");
  const brand = await go("brands", { name: "TEST Mark", profile: {} });
  const app = await go("applications", {
    brand_id: brand.id,
    name: "TEST Mark",
    package: "test.logo.high",
    facts: "TEST",
    locales: ["ru-RU"],
  });
  await go("integrations", {
    provider: "openai",
    key: "TEST-only",
    imageModel: "gpt-image-2",
    textModel: "fixture-text",
    multi: true,
  });
  async function asset(kind: string, image: Buffer) {
    const form = new FormData();
    form.set("brand_id", brand.id);
    form.set("kind", kind);
    form.set("name", "TEST " + kind);
    form.set(
      "file",
      new Blob([new Uint8Array(image)], { type: "image/png" }),
      "TEST.png",
    );
    return db.begin((t) => upload(t, actor, form));
  }
  const style = await asset("banner", mockupShot);
  const mark = await asset("logo", png);
  const submit = async (extra: Record<string, unknown>) => {
    const j = await go("jobs", params(["icon"], { apps: [app.id], ...extra }));
    await db`update tasks set created_at='1970-01-01'::timestamptz where job_id=${j.id}`;
    return j.id;
  };
  const fromJob = async (id: string) =>
    (await db`select * from tasks where job_id=${id}`)[0];
  const sent: FormData[] = [];
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(String(url), "https://api.openai.com/v1/images/edits");
      assert.ok(init?.body instanceof FormData);
      sent.push(init.body);
      return orig(url, init);
    };
    const j = await submit({ refs: [style.id, mark.id, style.id] });
    await processOne();
    const t = await fromJob(j);
    assert.equal(t.status, "completed");
    assert.equal(t.input.imageQuality, "high");
    assert.equal(sent[0].get("quality"), "high");
    const roles = JSON.parse(t.input.prompt).referenceRoles;
    assert.deepEqual(
      roles.map((x: { image: number; id: string }) => [x.image, x.id]),
      [
        [1, mark.id],
        [2, style.id],
      ],
    );
    const files = sent[0].getAll("image[]") as File[];
    assert.equal(files.length, 2);
    assert.deepEqual(Buffer.from(await files[0].arrayBuffer()), png);
    assert.deepEqual(Buffer.from(await files[1].arrayBuffer()), mockupShot);
    const original = await submit({ refs: [mark.id], source: style.id });
    const source = (await fromJob(original)).input;
    assert.equal(
      JSON.parse(source.prompt).referenceRoles[0].source,
      "original",
    );
    assert.equal(source.refs[0].id, style.id);
    await db`update tasks set status='cancelled' where job_id=${original}`;
    await generate(
      {
        ...source,
        webLogo: Buffer.from("TEST-web"),
        refs: source.refs.slice(0, 1),
      },
      "TEST-only",
    );
    const mixed = sent[1].getAll("image[]") as File[];
    assert.equal(mixed.length, 2);
    assert.equal(await mixed[1].text(), "TEST-web");
    assert.deepEqual(Buffer.from(await mixed[0].arrayBuffer()), mockupShot);
    const denied = await submit({
      refs: [style.id, mark.id],
      elements: { Логотип: "excluded" },
    });
    assert.deepEqual(
      (await fromJob(denied)).input.refs.map((r: { id: string }) => r.id),
      [style.id],
    );
    await db`update tasks set status='cancelled' where job_id=${denied}`;
    const pinned = await submit({
      useBrandRefs: false,
      expectedWebLogoHash: "1".repeat(64),
    });
    await processOne();
    const failed = await fromJob(pinned);
    assert.equal(failed.status, "failed");
    assert.match(failed.error, /исходный логотип/);
    await db`update tasks set status='queued',available_at=now(),input=(input-'expectedWebLogoHash'-'addIndexedLogo') ||
      '{"preparation":{"mode":"web","indexed":true,"name":"TEST Mark","logo":true},"webLogoHash":"TEST-missing"}'::jsonb where job_id=${pinned}`;
    await processOne();
    assert.equal((await fromJob(pinned)).status, "failed");
    assert.equal(sent.length, 2);
  } finally {
    globalThis.fetch = orig;
  }
});

test("Быстрый импорт проверяет проценты и передаёт настройки изображений обработчику", async () => {
  const input = JSON.stringify([{ name: "TEST Trails", brand: "TEST Batch", package: "test.batch.controls", theme: "Карта маршрутов" }]);
  const start = (patch: Record<string, unknown>) => go("import-apps", {
    input, generation: {
      requestKey: randomUUID(), types: ["banner", "icon"], provider: "openai",
      strength: 91, useBrandRefs: false, searchBrand: false, creativeTextLocale: "de-DE",
      obscureBrandMark: true, brandMaskPercent: 65, appStubStyle: true, appStubPercent: 35,
      gamblePercent: 80, elements: { Объекты: "required" }, objectDetails: "TEST Compass", ...patch,
    },
  }) as unknown as Promise<{ job: { id: string } }>;
  for (const bad of [{strength: 101}, {brandMaskPercent: 19}, {appStubPercent: -1}, {gamblePercent: 101}])
    await assert.rejects(start(bad));
  const empty = await db`select id from applications where org_id=${actor.org_id} and package='test.batch.controls'`;
  assert.equal(empty.length, 0);
  for (const omit of [false, true]) {
    const { job } = await start(omit ? {
      strength: 0, appStubPercent: 0, elements: { Логотип: "excluded", Объекты: "required" },
    } : {});
    await db`update tasks set created_at='1960-01-01'::timestamptz where job_id=${job.id}`;
    failNext = omit;
    await processOne();
    await processOne();
    const rows = await db`select input,status from tasks where job_id=${job.id}`;
    assert.deepEqual(rows.map(row=>row.status).sort(), ["completed", omit ? "failed" : "completed"]);
    for (const {input: task} of rows) {
      const brief = JSON.parse(task.prompt);
      assert.equal(brief.brandStrength, omit ? 0 : 91);
      assert.equal(brief.brandMasking.enabled, !omit);
      assert.equal(brief.appStub.strengthPercent, omit ? 0 : 35);
      assert.equal(brief.gambling.strengthPercent, omit ? 80 : 0);
      assert.equal(brief.gambling.intensity, omit ? "strong" : "off");
      assert.equal(brief.creativeText.locale, "de-DE");
      assert.equal(brief.objects.details, "TEST Compass");
      assert.deepEqual(task.refs, []);
      if (omit) {
        assert.match(brief.brandMasking.instruction, /Omit all logos/);
        assert.equal(task.preparation.reason, "disabled");
        assert.equal(brief.facts, undefined);
      } else {
        assert.equal(brief.brandMasking.coveragePercent, 65);
        assert.equal(brief.facts, "Карта маршрутов");
        assert.equal(task.preparation, undefined);
      }
    }
  }
});

test("TEST HTTP 400 · восстановление баннера с двумя JPEG, без дубликата иконки и подмены запроса", async () => {
  const savedFetch = globalThis.fetch;
  const brand = await go("brands", { name: "TEST Pair", profile: {} });
  const app = await go("applications", { brand_id: brand.id, name: "TEST Pair", package: "test.recover.pair",
    facts: "Карта", locales: ["ru-RU"] });
  await go("integrations", { provider:"openai", key:"TEST-only", imageModel:"gpt-image-2", textModel:"fixture-text", multi:true });
  for (const [kind,width,height] of [["logo",512,512],["banner",1024,500]] as const) {
    const file = await sharp(mockupShot).resize(width,height).jpeg().toBuffer();
    const form = new FormData();
    form.set("brand_id",brand.id);
    form.set("kind",kind);
    form.set("name","TEST "+kind);
    form.set("file",new Blob([new Uint8Array(file)],{type:"image/jpeg"}),"TEST.jpg");
    await db.begin(t=>upload(t,actor,form));
  }
  try {
    for(const mode of ["png","landscape","temporary","moderation","unknown"]){
      const job = await go("jobs",params(["icon","banner"],{apps:[app.id],useBrandRefs:true,appStubStyle:true,appStubPercent:20,
        strength:50,obscureBrandMark:true,brandMaskPercent:70}));
      await db`update tasks set created_at='1950-01-01'::timestamptz where job_id=${job.id}`;
      const sent:FormData[]=[];
      globalThis.fetch=async (url,init)=>{
        assert.ok(String(url).endsWith("/images/edits"));
        assert.ok(init?.body instanceof FormData);
        const body = init.body;
        if(body.get("size")!=="1024x1024"){
          sent.push(body);
          if(sent.length===1 || mode==="temporary"){
            const error= mode==="landscape"?{param:"size"}: {code:({png:"invalid_image_format",temporary:"server_error",
              moderation:"moderation_blocked",unknown:"TEST_PRIVATE"})[mode]};
            return Response.json({error:{...error,message:"TEST_PRIVATE"}},{status:400,headers:{"retry-after":"31"}});
          }
        }
        return savedFetch(url,init);
      };
      await processOne();
      await processOne();
      const rows=async()=>db`select *,available_at>now()+interval '20s' as delayed from tasks where job_id=${job.id} order by kind`;
      const [banner,icon]=await rows();
      assert.equal(icon.status,"completed");
      assert.equal(banner.input.lastImageIssue.reason, mode==="png"?"format":mode==="landscape"?"size":mode);
      assert.doesNotMatch(JSON.stringify(banner),/TEST_PRIVATE/);
      assert.equal(sent.length,1);
      const {scoped}=await import("../server/db");
      const queue=await scoped(actor, t=>read(t,actor,"jobs",new URL("http://test?compact=1"))) as {items:{id:string,failed_app:string,failed_kind:string,retrying:number,failed:number}[]};
      const current=queue.items.find(j=>j.id===job.id)!;
      if(mode==="moderation" || mode==="unknown"){
        assert.equal(banner.status,"failed");
        assert.equal(current.failed_kind,"banner");
        assert.equal(current.failed_app,"TEST Pair");
        assert.equal(current.retrying,0);
        continue;
      }
      assert.equal(current.retrying,1);
      assert.equal(current.failed,0);
      assert.equal(banner.status,"queued");
      assert.equal(banner.error,null);
      assert.equal(banner.finished_at,null);
      assert.equal(banner.delayed,true);
      await db`update tasks set available_at=now() where id=${banner.id}`;
      await processOne();
      const [result,unchanged] = await rows();
      assert.equal(sent.length,2);
      assert.equal(result.status,mode==="temporary"?"failed":"completed");
      assert.equal(result.attempts,2);
      assert.equal(unchanged.attempts,1);
      assert.equal(unchanged.result_id,icon.result_id);
      assert.equal(sent[1].get("quality"),"high");
      assert.equal(sent[1].get("prompt"),sent[0].get("prompt"));
      assert.equal(sent[1].get("size"),mode==="landscape"?"1536x1024":"1536x752");
      const files=sent[1].getAll("image[]") as File[];
      assert.equal(files.length,2);
      for(const [index,f] of files.entries()){
        assert.equal(f.type,mode==="png"?"image/png":"image/jpeg");
        assert.equal((await sharp(Buffer.from(await f.arrayBuffer())).metadata()).width,index===0?512:1024);
      }
      if(mode!=="temporary"){
        assert.equal(result.error,null);
        const [m]=await db`select payload from materials where id=${result.result_id}`;
        assert.equal(m.payload.width,1024);
        assert.equal(m.payload.height,500);
        assert.equal(m.payload.refs.length,2);
      }
    }
  } finally { globalThis.fetch=savedFetch; }
});

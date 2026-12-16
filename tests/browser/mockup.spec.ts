import { test, expect, type Locator } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import sharp from "sharp";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";

test("Выбор скриншотов, очередь и цельный предпросмотр серии", async ({ page }) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(10000);
  const headers = { "X-Studio-Request": "1" };
  const key = randomUUID().slice(0, 8);
  const post = async (endpoint: string, data: unknown) => {
    const response = await page.request.post("/api/" + endpoint, { headers, data });
    expect(response.status(), await response.text()).toBe(200);
    return response.json();
  };
  await post("register", {
    name: "TEST дизайнер", email: key + "@example.invalid",
    password: "TEST-only-password-456", organization: "TEST мокапы " + key,
  });
  const brand = await post("brands", { name: "TEST студия", profile: {} });
  const app = await post("applications", {
    brand_id: brand.id, name: "TEST Тропа", package: "test.mockup.p" + key,
    facts: "Скачивайте карту, проверяйте маршрут и сохраняйте записи в журнале.",
    locales: ["ru-RU"],
  });
  await post("integrations", { provider: "openai", key: "TEST-only", imageModel: "fixture-image", textModel: "fixture-text" });
  const files = await Promise.all(["iphone-trail", "screen-map", "screen-journal"].map(async (art) => ({
    name: art + ".png",
    mimeType: "image/png",
    buffer: await sharp("public/art/" + art + ".webp").png().toBuffer(),
  })));
  const landscape = {
    name: "landscape.png",
    mimeType: "image/png",
    buffer: await sharp({ create: { width: 400, height: 200, channels: 3, background: "#573030" } }).png().toBuffer(),
  };
  const route = "/#application/" + app.id + "/creative";
  await page.goto(route);
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
  await page.locator(".field").filter({ has: page.getByText("Материал", { exact: true }) }).locator("select").selectOption("mockup");
  const section = page.getByRole("group", { name: "Скриншоты приложения" });
  await page.locator(".field").filter({ has: page.getByText("Язык серии", { exact: true }) }).locator("select").selectOption("en-US");
  await section.getByLabel("Добавить скриншоты").setInputFiles([files[0], landscape]);
  await expect(section.getByRole("alert")).toContainText("нужен вертикальный скриншот");
  await expect(page.getByRole("button", { name: "Запустить", exact: true })).toBeDisabled();
  await section.getByLabel("Добавить скриншоты").setInputFiles(files.slice(1));
  await expect(section.getByText("Выбрано 3 из 3")).toBeVisible();
  await section.getByRole("button", { name: "Выше: screen-map.png" }).click();
  await expect(section.getByRole("list", { name: "Порядок слайдов" }).getByRole("listitem").first()).toContainText("screen-map.png");
  const queued = page.waitForResponse((response) => response.url().endsWith("/api/jobs") && response.request().method() === "POST", { timeout: 10000 });
  await page.getByRole("button", { name: "Запустить", exact: true }).click();
  const job = await (await queued).json();
  expect(job.id).toBeTruthy();
  const updated = await (await page.request.get("/api/application?app=" + app.id)).json();
  expect(updated.locales).toEqual(["ru-RU", "en-US"]);
  await expect(page).toHaveURL(new RegExp("#application/" + app.id + "/creative"));

  const fixture = `
    import sharp from "sharp";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";
    import {processOne} from "./server/jobs.ts";
    import {db} from "./server/db.ts";
    const backdrop = await sharp({create:{width:864,height:512,channels:3,background:"#253e3c"}}).png().toBuffer();
    globalThis.fetch = async (target,init) => {
      if (init?.headers?.Authorization !== "Bearer TEST-only") throw new Error("Expected fixture credentials");
      if (String(target).endsWith("/chat/completions")) return Response.json({choices:[{message:{content:JSON.stringify({slides:[{title:"Plan the route"},{title:"Read the map"},{title:"Save your hike"}]})}}]});
      if (String(target).endsWith("/images/generations")) return Response.json({data:[{b64_json:backdrop.toString("base64")}]});
      throw new Error("Unexpected fixture request");
    };
    await db.unsafe("update tasks set created_at = date '2000-01-01' where job_id = $1", [process.env.MOCKUP_FIXTURE_JOB]);
    if (!await processOne()) throw new Error("Mockup task was not queued");
    await db.end();
  `;
  execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", fixture], { timeout: 60000, env: { ...process.env, MOCKUP_FIXTURE_JOB: job.id } });
  const viewer = page.locator("dialog.lightbox");
  const imageId = async (image: Locator) =>
    image.evaluate((img: HTMLImageElement) => new URL(img.src).searchParams.get("id"));
  const previewTask = async (target: Locator) => {
    const id = await imageId(target.locator("img"));
    expect(id).toBeTruthy();
    await target.press("Enter");
    await expect(viewer).toBeVisible();
    expect(await imageId(viewer.locator("img"))).toBe(id);
    await expect.poll(() => viewer.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await page.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);
    await expect(target).toBeFocused();
  };
  const gallery = { name: "Галерея", exact: true };
  const row = page.locator("tbody tr").filter({ has: page.getByRole("button", gallery) });
  await page.goto("/#automation");
  await expect(row.locator(".job-preview")).toHaveCount(3);
  await previewTask(row.locator(".job-preview").last());
  await row.getByRole("button", gallery).click();
  await expect(page).toHaveURL(route);
  await page.goto("/#automation");
  await row.locator("button.link").click();
  const history = page.getByRole("dialog", { name: "История задания" });
  await history.locator("summary").click();
  await previewTask(history.locator(".task-preview"));
  await expect(history).toBeVisible();
  await history.getByRole("button", gallery).click();
  await expect(page).toHaveURL(route);
  await expect(history).toHaveCount(0);
  const filters = page.getByRole("group", { name: "Фильтр материалов" });
  const list = page.locator(".gallery-list");
  const thumbs = list.locator(".preview-open");
  const toolbar = page.locator(".gallery-toolbar");
  await expect(thumbs).toHaveCount(6);
  for (const name of ["Иконка", "Баннер"]) {
    const button = filters.getByRole("button", { name, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("В этом фильтре пока нет материалов.")).toBeVisible();
  }
  await filters.getByRole("button", { name: "Скрины", exact: true }).click();
  await expect(thumbs).toHaveCount(6);
  await list.getByRole("checkbox").first().check();
  await filters.getByRole("button", { name: "Все", exact: true }).click();
  await expect(toolbar.getByRole("button",{name:"Скачать",exact:true})).toBeDisabled();
  await expect(toolbar.getByRole("button",{name:"Удалить",exact:true})).toBeDisabled();
  await page.getByRole("link", { name: /Открыть серию скриншотов/ }).click();
  await expect(page).toHaveURL(/\/creative\/[0-9a-f-]{36}$/);
  await page.reload();
  await expect(thumbs).toHaveCount(3);
  await expect(thumbs.first()).toHaveAccessibleName(/Plan the route/);
  const slide = thumbs.nth(1);
  await expect(slide).toHaveAccessibleName(/Read the map/);
  const chosen = await imageId(slide.locator("img"));
  expect(chosen).toBeTruthy();
  const pick = list.getByRole("checkbox");
  const downloadPicked = async (n: number) => {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      toolbar.getByRole("button", { name: "Скачать " + n, exact: true }).click(),
    ]);
    expect(await download.failure()).toBeNull();
    return readFile(await download.path());
  };
  await pick.nth(1).check();
  const original = await downloadPicked(1);
  expect(original.equals(await (await page.request.get("/api/file?id=" + chosen)).body())).toBe(true);
  await toolbar.getByRole("checkbox").check();
  await expect(list.locator("input:checked")).toHaveCount(3);
  const failOne = async (route: import("@playwright/test").Route) => route.fulfill({ status: 503, body: "TEST" });
  await page.route("**/api/file?id=" + chosen, failOne);
  await toolbar.getByRole("button", { name: "Скачать 3" }).click();
  await expect(page.locator(".work-gallery").getByRole("alert")).toContainText("Не удалось скачать");
  await page.unroute("**/api/file?id=" + chosen, failOne);
  const zip = await JSZip.loadAsync(await downloadPicked(3), { checkCRC32: true });
  const entries = Object.values(zip.files);
  expect(entries).toHaveLength(3);
  const originals = await Promise.all(entries.map(f => f.async("nodebuffer")));
  for (const thumb of await thumbs.all()) {
    const id = await imageId(thumb.locator("img"));
    const bytes = await (await page.request.get("/api/file?id=" + id)).body();
    expect(originals.some(file => file.equals(bytes))).toBe(true);
  }
  await expect(page.locator(".work-gallery").getByRole("alert")).toHaveCount(0);
  await toolbar.getByRole("checkbox").uncheck();
  await expect(toolbar.getByRole("button",{name:"Скачать",exact:true})).toBeDisabled();
  await expect(toolbar.getByRole("button",{name:"Удалить",exact:true})).toBeDisabled();
  const checkFiles = async (container: Locator) => {
    for (const format of ["png", "jpeg", "webp"]) {
      const link = container.getByRole("link", { name: format.toUpperCase(), exact: true });
      const url = await link.evaluate((a: HTMLAnchorElement) => new URL(a.href).search);
      expect(new URLSearchParams(url).get("id")).toBe(chosen);
      const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
      expect(await download.failure()).toBeNull();
      const saved = await download.path();
      if (!saved) throw Error("Нет файла " + format);
      const metadata = await sharp(saved).metadata();
      expect(metadata.format).toBe(format);
      expect(metadata.height).toBeGreaterThan(metadata.width || 0);
    }
  };
  await slide.press("Enter");
  await expect(viewer).toBeVisible();
  expect(await imageId(viewer.locator("img"))).toBe(chosen);
  await checkFiles(viewer);
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(slide).toBeFocused();
  await checkFiles(page.locator(".workbench"));
  expect(page.context().pages()).toHaveLength(1);
  const capture = process.env.MOCKUP_CAPTURES;
  for (const [width, height] of [[1920,1080], [1440,900], [1280,800], [1024,768], [390,844]]) {
    await page.setViewportSize({ width, height });
    await expect(thumbs.last()).toHaveAccessibleName(/Save your hike/);
    for (const item of await thumbs.all()) await item.scrollIntoViewIfNeeded();
    await expect.poll(() => list.locator("img").evaluateAll((imgs: HTMLImageElement[]) => imgs.every((img) => img.complete && img.naturalWidth > 0))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (capture) await page.screenshot({ path: path.join(capture, width + ".png"), fullPage: true });
    await slide.click();
    await expect(viewer).toBeVisible();
    await expect.poll(() => viewer.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    expect(await imageId(viewer.locator("img"))).toBe(chosen);
    await expect(viewer.getByRole("link", { name: "WEBP" })).toBeInViewport({ ratio: 0.99 });
    expect(await viewer.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await viewer.locator(".lightbox-body").evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    if (capture) await page.screenshot({ path: path.join(capture, "preview-" + width + ".png") });
    await viewer.getByRole("button", { name: "Закрыть", exact: true }).click();
    await expect(viewer).toHaveCount(0);
  }
});

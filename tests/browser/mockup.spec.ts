import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import sharp from "sharp";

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
  await expect(page).toHaveURL(/#automation$/);

  const fixture = `
    import sharp from "sharp";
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
  await page.goto(route);
  const carousel = page.getByRole("figure").filter({ hasText: "Серия скриншотов" });
  await carousel.getByRole("link", { name: "Открыть серию" }).click();
  await expect(page).toHaveURL(/\/creative\/[0-9a-f-]{36}$/);
  await page.reload();
  await expect(carousel.getByRole("link")).toHaveCount(3);
  await expect(carousel.getByRole("link").first()).toHaveAccessibleName("Слайд 1: Plan the route");
  const capture = process.env.MOCKUP_CAPTURES;
  for (const [width, height] of [[1920,1080], [1440,900], [1280,800], [1024,768], [390,844]]) {
    await page.setViewportSize({ width, height });
    await expect(carousel.getByRole("link").last()).toHaveAccessibleName("Слайд 3: Save your hike");
    await expect.poll(() => carousel.locator("img").evaluateAll((imgs: HTMLImageElement[]) => imgs.every((img) => img.complete && img.naturalWidth > 0))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (capture) await page.screenshot({ path: path.join(capture, width + ".png"), fullPage: true });
  }
});

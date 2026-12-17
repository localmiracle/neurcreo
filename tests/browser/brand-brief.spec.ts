import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import path from "node:path";

test("KG999 · тема приложения, прикрытие логотипа и поиск переключаются независимо", async ({
  page,
}) => {
  const id = randomUUID().slice(0, 8);
  const post = async (name: string, data: unknown) => {
    const r = await page.request.post("/api/" + name, {
      headers: { "X-Studio-Request": "1" },
      data,
    });
    expect(r.status(), await r.text()).toBe(200);
    return r.json();
  };
  await post("register", {
    name: "TEST дизайнер",
    email: id + "@example.invalid",
    password: "TEST-only-password-456",
    organization: "TEST " + id,
  });
  await post("integrations", {
    provider: "openai",
    key: "TEST-only",
    imageModel: "gpt-image-2",
    textModel: "fixture-text",
  });
  const imported = await post("import-apps", {
    input: JSON.stringify([
      {
        name: "KG999 Splash Tackle",
        brand: "KG999",
        package: "test.tackle.k" + id,
        theme: "TEST рыбалка на реке",
      },
    ]),
    forGeneration: false,
  });
  await page.goto("/#application/" + imported.apps[0].id + "/creative");
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Материал", exact: true })
    .selectOption("icon");
  const mask = page.getByRole("checkbox", { name: /Прикрыть логотип/ });
  const stub = page.getByRole("checkbox", {
    name: /Стиль заглушки приложения/,
  });
  const search = page.getByRole("checkbox", {
    name: /Искать бренд в интернете/,
  });
  await expect(search).toBeChecked();
  await expect(mask).not.toBeChecked();
  await expect(stub).not.toBeChecked();
  await page
    .getByRole("slider", { name: /Соответствие стилю бренда/ })
    .press("End");
  await search.focus();
  await search.press("Space");
  await expect(search).not.toBeChecked();
  await search.press("Space");
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1280, 800],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await search.evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );
    await expect(search).toBeVisible();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
    if (process.env.MOCKUP_CAPTURES)
      await page.screenshot({
        path: path.join(process.env.MOCKUP_CAPTURES, "brand-" + width + ".png"),
      });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [cover, game] of [
    [false, false],
    [true, false],
    [false, true],
    [true, true],
    [false, false],
  ]) {
    await stub.setChecked(game);
    await mask.setChecked(cover);
    await expect(search).toHaveCount(game ? 0 : 1);
    const queued = page.waitForResponse(
      (r) => r.request().method() === "POST" && r.url().endsWith("/api/jobs"),
    );
    await page.getByRole("button", { name: "Запустить", exact: true }).click();
    const response = await queued;
    expect(response.status(), await response.text()).toBe(200);
    const job = await response.json();
    const { items } = await (
      await page.request.get("/api/tasks?job=" + job.id)
    ).json();
    const input = items[0].input;
    const brief = JSON.parse(input.prompt);
    expect(brief.brand).toBe("KG999");
    expect(brief.brandStrength).toBe(100);
    expect(input.imageQuality).toBe("high");
    expect(brief.appStub.enabled).toBe(game);
    expect(brief.brandMasking.enabled).toBe(cover);
    if (!game) {
      expect(input.prompt).not.toMatch(/Splash Tackle|рыбалка/);
      expect(input.preparation.mode).toBe("search");
    } else {
      expect(brief.facts).toContain("рыбалка");
      expect(input.preparation).toBeUndefined();
    }
  }
  await stub.check();
  const power = page.getByRole("slider", { name: /Сила заглушки/ });
  await power.press("Home");
  await expect(power).toHaveValue("0");
  await expect(search).toBeVisible();
  await expect(page.getByText(/Заглушка выключена/)).toBeVisible();
  const submitted = page.waitForResponse(r =>
    r.request().method() === "POST" && r.url().endsWith("/api/jobs"),
  );
  await page.getByRole("button", { name: "Запустить", exact: true }).click();
  const zero = await submitted;
  expect(zero.status()).toBe(200);
  expect(zero.request().postDataJSON().appStubPercent).toBe(0);
  const zeroId = (await zero.json()).id;
  const { items } = await (await page.request.get("/api/tasks?job=" + zeroId)).json();
  const prompt = JSON.parse(items[0].input.prompt);
  expect(prompt.appStub).toMatchObject({ enabled: false, strengthPercent: 0 });
  expect(prompt.facts).toBeUndefined();
  expect(prompt.app).toBeUndefined();
  expect(items[0].input.preparation.mode).toBe("search");
  const repeat = await (await page.request.get("/api/job-details?edit=1&job=" + zeroId)).json();
  expect(repeat.settings.appStubPercent).toBe(0);
  await power.press("ArrowRight");
  await expect(power).toHaveValue("5");
  await expect(search).toHaveCount(0);
  // The result panel reads the worker's saved preparation, including safe source links.
  await page.route("**/api/materials?**", async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("kind") !== "visual") return route.continue();
    await route.fulfill({
      json: {
        items: [
          {
            id: randomUUID(),
            app_id: imported.apps[0].id,
            brand_id: imported.apps[0].brand_id,
            kind: "icon",
            status: "generated",
            version: 1,
            brand_version: 1,
            created_at: new Date().toISOString(),
            name: "TEST KG999",
            payload: {
              mime: "image/png",
              width: 512,
              height: 512,
              preparation: {
                mode: "web",
                name: "KG999",
                logo: true,
                sources: ["https://kg999.example/", "javascript:alert(1)"],
              },
            },
          },
        ],
        more: false,
      },
    });
  });
  await page.route("**/api/file?**", (route) =>
    route.fulfill({
      path: path.resolve("public/neurcreo-mark.svg"),
      contentType: "image/svg+xml",
    }),
  );
  await page.reload();
  await expect(
    page.getByText("Логотип из поиска", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Источник 1/ })).toHaveAttribute(
    "href",
    "https://kg999.example/",
  );
  await expect(page.locator(".brand-note a")).toHaveCount(1);
});

test("Бренд из JSON виден за пределами первой сотни и сохраняется при поиске", async ({
  page,
}) => {
  const id = randomUUID().slice(0, 8);
  const post = async (path: string, data: unknown) => {
    const res = await page.request.post("/api/" + path, {
      headers: { "X-Studio-Request": "1" },
      data,
    });
    expect(res.status(), await res.text()).toBe(200);
    return res.json();
  };
  await post("register", {
    name: "TEST",
    email: id + "@example.invalid",
    password: "TEST-only-password-456",
    organization: "TEST " + id,
  });
  const rows = Array.from({ length: 101 }, (_, i) => ({
    name: "TEST app " + i,
    package: "test.json.n" + i,
    brand: "Alpha " + String(i).padStart(3, "0"),
    facts: "TEST",
  }));
  rows.push({
    name: "Safecasino: Crystal Cove",
    package: "test.json.crystal",
    brand: "Safecasino",
    facts: "TEST",
  });
  const result = await post("import-apps", {
    input: JSON.stringify(rows),
    forGeneration: false,
  });
  const app = result.apps.find(
    (r: { package: string }) => r.package === "test.json.crystal",
  );
  await page.goto("/#application/" + app.id + "/overview");
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
  await expect(page.locator("[data-tour-anchor=brand-profile]")).toHaveText(
    "Safecasino",
  );
  await page
    .getByRole("button", { name: "Редактировать", exact: true })
    .click();
  const select = page.locator('select[name="brand_id"]');
  const current = select.locator("option:checked");
  await expect(current).toHaveText("Safecasino");
  await expect(select).toHaveValue(app.brand_id);
  const filter = page.getByPlaceholder("Поиск в каталоге");
  await expect(filter).toBeVisible();
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1280, 800],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await select.focus();
    await expect(select).toBeFocused();
    await expect(current).toHaveText("Safecasino");
    expect(await select.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(width);
    if (process.env.MOCKUP_CAPTURES)
      await page.screenshot({
        path: path.join(process.env.MOCKUP_CAPTURES, "app-card-" + width + ".png"),
      });
  }
  await page.getByRole("button", { name: "Далее", exact: true }).click();
  await expect(select.locator("option", { hasText: "Alpha 100" })).toHaveCount(
    1,
  );
  await expect(current).toHaveText("Safecasino");
  await select.selectOption({ label: "Alpha 100" });
  await filter.fill("nothing");
  await expect(select.locator("option")).toHaveCount(2);
  await expect(current).toHaveText("Alpha 100");
  await filter.fill("Safecasino");
  await expect(select.locator("option", { hasText: "Safecasino" })).toHaveCount(
    1,
  );
  await expect(current).toHaveText("Alpha 100");
  await select.selectOption(app.brand_id);
  await filter.clear();
  await expect(filter).toBeFocused();
  await expect(current).toHaveText("Safecasino");
  await expect(select).toHaveValue(app.brand_id);
});

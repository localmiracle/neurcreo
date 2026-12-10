import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";

const sizes = [
  [1920, 1080],
  [1440, 900],
  [1280, 800],
  [1024, 768],
  [390, 844],
];
const captureDir = process.env.ASO_CAPTURES;
async function capture(page: Page, name: string) {
  if (!captureDir) return;
  await mkdir(captureDir, { recursive: true });
  await page.screenshot({
    path: path.join(captureDir, name + ".png"),
    animations: "disabled",
  });
}
test("Портфель ASO, источники и отчёт выбранной версии", async ({ page }) => {
  test.setTimeout(150000);
  const url = process.env.DATABASE_URL!;
  if (
    !/browser_[a-f0-9]{32}/.test(new URL(url).searchParams.get("options") || "")
  )
    throw new Error("Requires isolated browser schema");
  const ref = randomUUID().slice(0, 8),
    db = postgres(url, { max: 1 });
  const post = async (route: string, data: unknown) => {
    const res = await page.request.post("/api/" + route, {
      headers: { "X-Studio-Request": "1" },
      data,
    });
    expect(res.status(), await res.text()).toBe(200);
    return res.json();
  };
  let specimen = "",
    reportId = "";
  try {
    await post("register", {
      name: "Анна Морозова",
      organization: "Студия изданий",
      email: ref + "@example.invalid",
      password: "TEST-only-password-123",
    });
    const brand = await post("brands", {
      name: "Атлас",
      profile: { keywords: "маршрут, карты, маршрут по городу" },
    });
    const names = [
      "Атлас прогулок",
      "Северные тропы",
      "太陽の地図",
      "City Walks",
      "Carnet de voyage",
      "Полевой путеводитель по архитектуре и историческим кварталам Санкт-Петербурга",
    ];
    const csv = [
      "name,package,facts,locales",
      ...Array.from({ length: 120 }, (_, i) =>
        [
          names[i % 6] + (i < 6 ? "" : " · " + (i + 1)),
          "test.portfolio.p" + i,
          "Карты и маршруты прогулок",
          "ru-RU;en-US;ja-JP",
        ].join(","),
      ),
    ].join("\n");
    await post("import-apps", { brand_id: brand.id, csv });
    await db`update applications set updated_at=now() - substring(package from '[0-9]+$')::int * interval '1 second' where brand_id=${brand.id}`;
    const apps = (
      await (await page.request.get("/api/applications?size=100")).json()
    ).items;
    await post("metadata", {
      app_id: apps[13].id,
      locale: "ru-RU",
      fields: {
        title: "Пешком по городу",
        short: "Карты маршрутов",
        full: "Составьте маршрут по городу. Откройте карты и выберите маршрут для прогулки.",
        clarifications: [],
      },
    });
    for (const [i, app] of apps.slice(0, 12).entries()) {
      if (i % 4 === 1) continue;
      const material = await post("metadata", {
        app_id: app.id,
        locale: "ru-RU",
        fields: {
          title:
            i === 3
              ? "Название с превышением допустимой длины Google Play"
              : "Атлас прогулок",
          short: "Карты и маршрут по городу",
          full: "Составьте маршрут по городу. Откройте карты и выберите маршрут для прогулки.",
          clarifications: [],
        },
      });
      if (i === 0) {
        specimen = app.id;
        reportId = material.id;
      }
    }
    const me = await (await page.request.get("/api/me")).json();
    const [background] =
      await db`insert into jobs(org_id,author,request_key,name) values(${me.user.org_id},${me.user.id},${randomUUID()},'TEST background fixture') returning id`;
    await db`insert into tasks(job_id,app_id,kind,input,status) values(${background.id},${apps[1].id},'metadata',${db.json({ locale: "ja-JP" })},'queued')`;
    // Explicit Cloud Language response fixture, held exclusively in this disposable schema.
    await db`update materials set quality=quality || ${db.json({
      nlp: {
        api: "v1",
        version: 1,
        locale: "ru-RU",
        classifyText: {
          status: "ok",
          data: {
            categories: [{ name: "/Travel/City Guides", confidence: 0.87 }],
          },
        },
        analyzeEntities: {
          status: "ok",
          data: {
            entities: [
              {
                name: "маршрут",
                type: "OTHER",
                salience: 0.72,
                mentions: [{}, {}],
              },
              {
                name: "город",
                type: "LOCATION",
                salience: 0.19,
                mentions: [{}],
              },
            ],
          },
        },
        analyzeSentiment: {
          status: "ok",
          data: { documentSentiment: { score: 0.15, magnitude: 0.9 } },
        },
      },
    })} where id=${reportId}`;
    await page.goto("/#applications");
    await page
      .getByRole("button", { name: "Закрыть тур", exact: true })
      .click();
    await expect(
      page.getByText("Приложения", { exact: true }).first(),
    ).toBeVisible();
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await assessPortfolio(page, specimen, reportId);
  } finally {
    await db.end();
  }
});
async function assessPortfolio(page: Page, specimen: string, reportId: string) {
  const errors: string[] = [];
  const accessibilityFailures: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const name = (
    await (await page.request.get("/api/application?app=" + specimen)).json()
  ).name;
  const reportButton = () =>
    page.getByRole("button", { name: "Отчёт · " + name, exact: true });
  const goto = async (route: string) => {
    await page.goto("/#" + route);
  };
  async function shot(label: string, width: number, height: number) {
    await page.evaluate(() => document.fonts.ready);
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true);
    const theme = await page.locator("html").getAttribute("data-theme");
    label += "-" + theme;
    if (captureDir && process.env.ASO_AXE) {
      await page.addScriptTag({ path: process.env.ASO_AXE });
      const violations = await page.evaluate(async () => {
        const { violations } = await (
          window as unknown as { axe: typeof import("axe-core") }
        ).axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] });
        return violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes
            .slice(0, 6)
            .map((n) => ({ target: n.target, summary: n.failureSummary })),
        }));
      });
      if (violations.length)
        accessibilityFailures.push(
          label + " " + width + ": " + violations.map((v) => v.id).join(", "),
        );
      await mkdir(captureDir, { recursive: true });
      await writeFile(
        path.join(captureDir, label + "-" + width + "-a11y.json"),
        JSON.stringify(violations, null, 2),
      );
    }
    await capture(page, label + "-" + width + "x" + height);
  }
  for (const theme of ["light", "dark"]) {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await goto("applications");
      await expect(reportButton()).toBeVisible();
      if ((await page.locator("html").getAttribute("data-theme")) !== theme)
        await page.getByRole("button", { name: "Сменить тему" }).click();
      await expect(
        page.getByText(/^В очереди · Японский/),
      ).toBeVisible();
      await shot("portfolio", width, height);
      await goto("quality");
      await expect(reportButton()).toBeVisible();
      await shot("quality", width, height);
      await page
        .getByRole("button", { name: "По версиям", exact: true })
        .click();
      await expect(
        page.getByRole("columnheader", { name: "Нарушения" }),
      ).toBeVisible();
      await goto("applications");
      await reportButton().click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog.getByRole("table", { name: "Плотность ключевых фраз" }),
      ).toBeVisible();
      await shot("report", width, height);
      const compare = dialog
        .getByText("Текст для сравнения", { exact: true })
        .first();
      await compare.click();
      await expect(compare.locator("..").locator("p")).toContainText(
        "Составьте маршрут",
      );
      await compare.click();
      await dialog
        .getByText("Классификация текста", { exact: true })
        .scrollIntoViewIfNeeded();
      await expect(
        dialog.getByRole("table", { name: "Сущности Google NLP" }),
      ).toBeVisible();
      await shot("nlp", width, height);
      await page.keyboard.press("Escape");
      await expect(reportButton()).toBeFocused();
      await goto("knowledge");
      await page
        .getByRole("button", { name: "Требования Google Play" })
        .click();
      await page.getByText("Размер полей листинга", { exact: true }).click();
      await expect(
        page.getByRole("link", { name: /Product details/ }),
      ).toBeVisible();
      await shot("knowledge", width, height);
      await page
        .getByRole("button", { name: "Неподтверждённые гипотезы" })
        .click();
      await expect(
        page.getByText("Ранжирование и индексация", { exact: true }),
      ).toBeVisible();
      await goto("application/" + specimen + "/aso");
      await expect(page.getByLabel("Полное описание")).toBeVisible();
      await shot("editor", width, height);
      await goto("applications");
      await page
        .getByRole("checkbox", { name: "Выбрать " + name, exact: true })
        .check();
      await page.getByRole("button", { name: "Пакетная обработка" }).click();
      await expect(
        page.getByRole("dialog").getByLabel("Приложения пакета"),
      ).toHaveValues([specimen]);
      await shot("batch", width, height);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Снять выбор" }).click();
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await goto("applications");
  await page.getByLabel("Состояние анализа").selectOption("missing");
  await expect(page.getByRole("button", { name: /Отчёт ·/ })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /К редактору/ }).first(),
  ).toBeVisible();
  await page.getByLabel("Состояние анализа").selectOption("issues");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByLabel("Состояние анализа").selectOption("");
  await page.getByRole("button", { name: "Далее" }).click();
  await expect(page.locator(".pager span")).toHaveText("2");
  await page.getByLabel("Поиск по разделу").fill("zero-result-fixture");
  await expect(page.getByText("Совпадений нет", { exact: true })).toBeVisible();
  await capture(page, "empty");
  await page.getByLabel("Поиск по разделу").fill(name);
  await expect(reportButton()).toBeVisible();
  await page.getByText("Ещё фильтры", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Локаль", exact: true })
    .selectOption("en-US");
  await expect(
    page.getByText("Нет текста", { exact: true }).first(),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Локаль", exact: true })
    .selectOption("ru-RU");
  await page.getByText("Ещё фильтры", { exact: true }).click();
  await page
    .getByRole("checkbox", { name: "Выбрать " + name, exact: true })
    .check();
  await page.getByLabel("Поиск по разделу").fill("");
  const primary = page.getByRole("checkbox", {
    name: "Выбрать " + name,
    exact: true,
  });
  await primary.focus();
  await page.keyboard.press("Space");
  await page
    .getByRole("checkbox", { name: "Выбрать 太陽の地図", exact: true })
    .check();
  await page.getByRole("button", { name: "Пакетная обработка" }).click();
  await page.getByRole("button", { name: "Запустить" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const jobs = await (await page.request.get("/api/jobs")).json();
  expect(jobs.items[0].name).toBe("quality");
  expect(jobs.items[0].total).toBe(2);
  await goto("applications");
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/aso-applications?**",
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  await page.getByLabel("Поиск по разделу").fill("Загрузка");
  await expect(
    page.getByRole("status").filter({ hasText: "Загрузка" }),
  ).toBeVisible();
  await capture(page, "loading");
  release();
  await expect(page.getByText("Совпадений нет", { exact: true })).toBeVisible();
  await page.route("**/api/aso-applications?**", (r) =>
    r.fulfill({
      status: 503,
      json: { error: { message: "Тестовый сбой чтения" } },
    }),
  );
  await page.getByLabel("Поиск по разделу").fill("Сбой");
  await expect(page.locator(".content").getByRole("alert")).toContainText(
    "Тестовый сбой чтения",
  );
  await capture(page, "error");
  await page.unroute("**/api/aso-applications?**");
  await page.getByLabel("Поиск по разделу").fill(name);
  await expect(reportButton()).toBeVisible();
  expect(
    (await (await page.request.get("/api/detail?id=" + reportId)).json())
      .quality.nlp.version,
  ).toBe(1);
  expect(errors).toEqual([]);
  expect(accessibilityFailures).toEqual([]);
}

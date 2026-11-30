import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";

const sizes = [
  [1920, 1080],
  [1440, 900],
  [1280, 800],
  [1024, 768],
  [390, 844],
] as const;
const captures = process.env.SHELL_CAPTURES;

async function checkViewport(
  page: Page,
  screen: string,
  theme: string,
  width: number,
  height: number,
) {
  await page.setViewportSize({ width, height });
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  if (captures) {
    await mkdir(captures, { recursive: true });
    await page.screenshot({
      path: path.join(
        captures,
        screen + "-" + theme + "-" + width + "x" + height + ".png",
      ),
      animations: "disabled",
    });
  }
  if (process.env.SHELL_AXE) {
    await page.addScriptTag({ path: process.env.SHELL_AXE });
    const findings = await page.evaluate(async () => {
      const result = await (
        window as unknown as { axe: typeof import("axe-core") }
      ).axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] });
      return result.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => [n.target, n.failureSummary]),
      }));
    });
    expect.soft(findings, screen + " " + theme + " " + width).toEqual([]);
  }
}

test("Вход, статичная обложка, темы и язык до авторизации", async ({
  page,
}) => {
  test.setTimeout(100000);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Вход в студию" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".entry-cover img")
        .evaluate((img) => (img as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  for (const theme of ["light", "dark"]) {
    if (theme === "dark")
      await page.getByRole("button", { name: "Сменить тему" }).click();
    for (const [w, h] of sizes) await checkViewport(page, "login", theme, w, h);
  }
  await expect(page.locator("figure").getByRole("button")).toHaveCount(0);
  await expect(page.locator(".entry")).toHaveCSS(
    "background-color",
    "rgb(0, 0, 0)",
  );
  await page.getByLabel("Язык интерфейса").selectOption("en");
  await expect(
    page.getByRole("heading", { name: "Sign in to the studio" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Switch theme" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("combobox", { name: "Interface language" })
    .selectOption("ru");
  await page
    .getByLabel("Электронная почта")
    .fill("missing-" + randomUUID() + "@example.invalid");
  await page
    .getByLabel("Пароль", { exact: true })
    .fill("TEST-only-invalid-123");
  await page.getByRole("button", { name: "Показать пароль" }).click();
  await expect(page.getByLabel("Пароль", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Неверный email или пароль",
  );
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  await expect(page.getByLabel("Ваше имя")).toBeVisible();
  await expect(page.locator("form").getByRole("alert")).toHaveCount(0);
  await page.goto("/?invite=test-fixture");
  await expect(
    page.getByRole("heading", { name: "Принять приглашение" }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Рабочее пространство", { exact: true }),
  ).toHaveCount(0);
});

test("Смена пространства, поиск, компактное меню, мобильная навигация и повторный вход", async ({
  page,
}) => {
  test.setTimeout(120000);
  const url = process.env.DATABASE_URL!;
  if (
    !/browser_[a-f0-9]{32}/.test(new URL(url).searchParams.get("options") || "")
  )
    throw Error("Requires isolated browser schema");
  const email = "shell-" + randomUUID() + "@example.invalid",
    password = "TEST-only-password-123";
  const post = (route: string, data: unknown) =>
    page.request.post("/api/" + route, {
      headers: { "X-Studio-Request": "1" },
      data,
    });
  expect(
    (
      await post("register", {
        name: "Анна Морозова",
        organization: "Студия изданий",
        email,
        password,
      })
    ).status(),
  ).toBe(200);
  const me = await (await page.request.get("/api/me")).json(),
    db = postgres(url, { max: 1 });
  let other = "";
  try {
    const [org] =
      await db`insert into organizations(name) values('TEST Лаборатория визуальных исследований и международных изданий 日本語') returning id`;
    other = org.id;
    await db`insert into members(org_id,id,role) values(${other},${me.user.id},'administrator')`;
  } finally {
    await db.end();
  }
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Обзор производства" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Динамика производства" }),
  ).toBeVisible();
  await expect(page.getByText("Приложений пока нет")).toBeVisible();
  await checkViewport(page, "empty", "light", 1440, 900);
  const brand = await (
    await post("brands", {
      name: "Атлас",
      profile: { keywords: "маршруты, карта" },
    })
  ).json();
  const rows = [
    "Атлас маршрутов",
    "Carnet de voyage",
    "日本の散歩道",
    "Полевой путеводитель по историческим кварталам Санкт-Петербурга",
  ];
  for (const [i, name] of rows.entries()) {
    const app = await (
      await post("applications", {
        brand_id: brand.id,
        name,
        package: "test.nav.atlas" + i,
        facts: "Карты маршрутов для прогулок",
        locales: ["ru-RU", "en-US"],
      })
    ).json();
    expect(app.id).toBeTruthy();
    if (i === 0)
      expect(
        (
          await post("metadata", {
            app_id: app.id,
            locale: "ru-RU",
            fields: {
              title: name,
              short: "Карты маршрутов",
              full: "Путеводитель по маршрутам прогулок.",
              clarifications: [],
            },
          })
        ).status(),
      ).toBe(200);
  }
  await page.reload();
  await expect(page.getByRole("link", { name: /日本の散歩道/ })).toBeVisible();
  for (const theme of ["light", "dark"]) {
    if (theme === "dark")
      await page.getByRole("button", { name: "Сменить тему" }).click();
    for (const [w, h] of sizes)
      await checkViewport(page, "workspace", theme, w, h);
    const menu = page.getByRole("button", { name: "Меню", exact: true });
    await menu.click();
    const drawer = page.getByRole("dialog", { name: "Меню" });
    await expect(drawer).toBeVisible();
    await checkViewport(page, "menu", theme, 390, 844);
    await drawer.getByRole("button", { name: "Выйти" }).focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect
      .poll(() => drawer.evaluate((el) => el.contains(document.activeElement)))
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
  }
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(0, 0, 0)",
  );
  await expect(page.locator(".overview .panel").first()).toHaveCSS(
    "background-color",
    "rgb(16, 16, 16)",
  );
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Рабочее пространство" })
    .selectOption(other);
  await expect
    .poll(() =>
      page.request
        .get("/api/me")
        .then((r) => r.json())
        .then((v) => v.user.org_id),
    )
    .toBe(other);
  await expect(
    page.getByRole("dialog").locator(".desk-org-name"),
  ).toContainText("日本語");
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Creative Studio", exact: true })
    .click();
  await expect(page).toHaveURL(/#creative$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Свернуть меню" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Развернуть меню" }),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Бренды" })
    .click();
  await expect(
    page.getByRole("navigation").getByRole("link", { name: "Бренды" }),
  ).toHaveAttribute("aria-current", "page");
  await checkViewport(page, "compact", "dark", 1440, 900);
  await page.getByRole("button", { name: "Поиск", exact: true }).focus();
  await page.keyboard.press("Control+k");
  const search = page
    .getByRole("dialog")
    .getByRole("textbox", { name: "Поиск в пространстве" });
  await search.fill("TEST-missing-" + randomUUID());
  await expect(page.getByRole("status")).toContainText("Совпадений нет");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Поиск", exact: true }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Развернуть меню" }).click();
  await page.getByRole("link", { name: "Уведомления" }).click();
  await expect(page).toHaveURL(/#notifications$/);
  await page.getByRole("button", { name: "Выйти" }).click();
  await page.getByLabel("Электронная почта").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Обзор производства" }),
  ).toBeVisible();
});

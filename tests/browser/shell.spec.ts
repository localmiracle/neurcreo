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

test("Вход, темы и язык при уменьшении движения", async ({ page }) => {
  test.setTimeout(100000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page).toHaveTitle("NeurCreo App Studio — рабочее пространство");
  await expect(page.locator(".entry-header .wordmark")).toHaveText(
    "NeurCreo App Studio",
  );
  const icon = page.locator('link[rel="icon"][href*="/favicon.ico"]');
  await expect(icon).toHaveCount(1);
  const favicon = await page.request.get((await icon.getAttribute("href"))!);
  expect(favicon.ok()).toBe(true);
  expect((await favicon.body()).subarray(0, 6)).toEqual(
    Buffer.from([0, 0, 1, 0, 6, 0]),
  );
  await expect(
    page.getByRole("heading", { name: "Вход в студию" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".showcase-photo")
        .evaluate((img) => (img as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  for (const theme of ["light", "dark"]) {
    if (theme === "dark")
      await page.getByRole("button", { name: "Сменить тему" }).click();
    for (const [w, h] of sizes) await checkViewport(page, "login", theme, w, h);
  }
  await page.setViewportSize({ width: 320, height: 740 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(320);
  await expect(
    page.getByRole("button", { name: "Сменить тему" }),
  ).toBeInViewport();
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

test("Три экрана iPhone, обложка и иконка непрерывно сменяют друг друга", async ({
  page,
}) => {
  test.setTimeout(80000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const stage = page.locator(".entry-cover");
  const art = stage.getByRole("img");
  await expect(stage).toHaveAttribute("data-running", "true");
  await expect(art.locator(".showcase-device img")).toHaveCount(3);
  expect(
    await art
      .locator(".showcase-device img")
      .evaluateAll((imgs) =>
        imgs.every((img) => (img as HTMLImageElement).naturalWidth === 782),
      ),
  ).toBe(true);

  const pause = stage.getByRole("button", { name: "Приостановить анимацию" });
  await pause.focus();
  await page.keyboard.press("Space");
  await expect(stage).toHaveAttribute("data-paused", "true");
  const isPaused = () =>
    art.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .every((a) => a.playState === "paused"),
    );
  await expect.poll(isPaused).toBe(true);
  await page.keyboard.press("Space");
  await expect(stage).toHaveAttribute("data-paused", "false");

  const email = page.getByLabel("Электронная почта"),
    initial = await email.boundingBox();
  await email.fill("studio@example.invalid");
  const front = async () =>
    art.evaluate((el) => {
      if (
        Number(getComputedStyle(el.querySelector(".showcase-tile")!).opacity) >
        0.99
      )
        return "icon";
      if (
        Number(
          getComputedStyle(el.querySelector(".showcase-cover-crop")!).opacity,
        ) > 0.99 &&
        Number(getComputedStyle(el.querySelector(".showcase-scrim")!).opacity) <
          0.01
      )
        return "cover";
      if (
        Number(
          getComputedStyle(el.querySelector(".showcase-devices")!).opacity,
        ) < 0.99
      )
        return "";
      const current = [...el.querySelectorAll(".showcase-device")].find(
        (d) => getComputedStyle(d).zIndex === "3",
      );
      return current?.classList[1];
    });
  // Run the compositor timeline faster for two real wraps. No seeking between phases.
  await art.evaluate((el) =>
    el.getAnimations({ subtree: true }).forEach((a) => a.updatePlaybackRate(3)),
  );
  for (let lap = 0; lap < 2; lap++) {
    for (const phase of [
      "device-trail",
      "device-map",
      "device-journal",
      "cover",
      "icon",
      "device-trail",
    ])
      await expect.poll(front, { intervals: [45] }).toBe(phase);
  }
  expect(
    await art.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .every(
          (a) =>
            a.effect!.getComputedTiming().iterations === Infinity &&
            a.playState === "running",
        ),
    ),
  ).toBe(true);
  await expect(email).toBeFocused();
  await expect(email).toHaveValue("studio@example.invalid");
  expect(await email.boundingBox()).toEqual(initial);
  await email.fill("");
  await email.blur();
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await stage.scrollIntoViewIfNeeded();
    for (const [name, t, phase] of [
      ["preview", 0.1, "device-trail"],
      ["map", 0.31, "device-map"],
      ["journal", 0.54, "device-journal"],
      ["cover", 0.75, "cover"],
      ["icon", 0.89, "icon"],
    ] as const) {
      await art.evaluate((el, t) => {
        for (const animation of el.getAnimations({ subtree: true })) {
          animation.pause();
          animation.currentTime =
            Number(animation.effect!.getTiming().duration) * t;
        }
      }, t);
      await expect.poll(front).toBe(phase);
      const outer = (await stage.boundingBox())!;
      for (const device of await art.locator(".showcase-device").all()) {
        const box = (await device.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(outer.x);
        expect(box.y).toBeGreaterThanOrEqual(outer.y);
        expect(box.x + box.width).toBeLessThanOrEqual(outer.x + outer.width);
        expect(box.y + box.height).toBeLessThanOrEqual(outer.y + outer.height);
      }
      if (captures) {
        await mkdir(captures, { recursive: true });
        await page.screenshot({
          path: path.join(
            captures,
            "login-" + name + "-" + w + "x" + h + ".png",
          ),
          animations: "allow",
        });
      }
    }
  }
  // A short viewport scrolls the whole visual away while the form is used.
  await page.setViewportSize({ width: 390, height: 330 });
  await page.evaluate(() => scrollTo(0, 0));
  await expect(stage).toHaveAttribute("data-running", "false");
  await stage.scrollIntoViewIfNeeded();
  await expect(stage).toHaveAttribute("data-running", "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect
    .poll(() =>
      art.evaluate((el) => el.getAnimations({ subtree: true }).length),
    )
    .toBe(0);
  await expect(stage.getByRole("button")).toHaveCount(0);
  await expect(art.locator(".device-trail")).toHaveCSS("z-index", "3");
  await expect(art.locator(".showcase-tile")).toHaveCSS("opacity", "0");
  await page.route("**/art/iphone-map.webp", (route) => route.abort());
  await page.goto("/");
  await expect(stage).toHaveAttribute("data-fallback", "cover");
  await expect(stage.locator(".showcase-photo")).toBeVisible();
  await expect(email).toBeEditable();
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
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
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
    "Карта перевалов",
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
  const home = page.getByRole("link", { name: "NeurCreo App Studio — обзор" });
  await expect(home).toBeVisible();
  await expect(home.locator(".wordmark-name")).toBeHidden();
  await home.focus();
  await expect(home).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#dashboard$/);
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

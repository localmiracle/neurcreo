import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";

async function command(page: Page, endpoint: string, data: unknown) {
  const r = await page.request.post("/api/" + endpoint, {
    data,
    headers: { "X-Studio-Request": "1" },
  });
  expect(r.status(), await r.text()).toBe(200);
  return r.json();
}
async function owner(page: Page) {
  const key = randomUUID().slice(0, 8);
  await command(page, "register", {
    name: "TEST Тур",
    email: "tour-" + key + "@example.invalid",
    password: "TEST-only-password-123",
    organization: "TEST Тур " + key,
  });
  return key;
}
async function inspectStep(page: Page, anchor: string, title: string) {
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  const target = page
    .locator(".desk-main .content:visible")
    .locator('[data-tour-anchor="' + anchor + '"]');
  await expect(target).toBeVisible();
  const ring = dialog.locator(".tour-ring"),
    card = dialog.locator(".tour-card");
  await expect(ring).toBeVisible();
  await expect
    .poll(async () => {
      const a = await target.boundingBox(),
        r = await ring.boundingBox(),
        c = await card.boundingBox(),
        v = page.viewportSize()!;
      if (!a || !r || !c) return false;
      return (
        Math.abs(r.x - a.x + 4) < 2 &&
        Math.abs(r.y - a.y + 4) < 2 &&
        c.x >= 0 &&
        c.y >= 0 &&
        c.x + c.width <= v.width + 1 &&
        c.y + c.height <= v.height + 1 &&
        r.y + r.height > 0 &&
        r.y < v.height &&
        (r.x + r.width <= c.x ||
          r.x >= c.x + c.width ||
          r.y + r.height <= c.y ||
          r.y >= c.y + c.height)
      );
    })
    .toBe(true);
}
async function capture(page: Page, name: string) {
  if (!process.env.TOUR_CAPTURES) return;
  await mkdir(process.env.TOUR_CAPTURES, { recursive: true });
  await page.screenshot({
    path: path.join(process.env.TOUR_CAPTURES, name + ".png"),
    animations: "disabled",
  });
}
test("Семь шагов на реальном приложении, пропуск, продолжение и сохранность черновика", async ({
  page,
}) => {
  const key = await owner(page);
  const b = await command(page, "brands", {
    name: "TEST Альпинизм",
    profile: {},
  });
  const app = await command(page, "applications", {
    name: "Тропы",
    brand_id: b.id,
    package: "test.tour.p" + key,
    facts: "Карта троп",
    locales: ["ru-RU", "en-US"],
  });
  const origin = "/#application/" + app.id + "/aso/en-US";
  await page.goto(origin);
  const title = page.getByRole("textbox", { name: /^Название/ });
  await title.fill("My unsaved listing");
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" && r.url().includes("/api/")) writes.push(r.url());
  });
  const launch = page.getByRole("button", {
    name: "Тур по студии",
    exact: true,
  });
  await launch.click();
  const stepTitles = [
    "Профиль бренда",
    "Карточка приложения",
    "Графика для листинга",
    "Тексты по локалям",
    "Проверка метаданных",
    "Согласование версий",
    "Экспорт комплекта",
  ];
  const anchors = [
    "new-brand",
    "new-application",
    "gallery",
    "listing-locale",
    "quality-views",
    "review-status",
    "export",
  ];
  for (let i = 0; i < stepTitles.length; i++) {
    await inspectStep(page, anchors[i], stepTitles[i]);
    if (i === 0) {
      await expect(
        page.getByRole("button", { name: "Предыдущий шаг" }),
      ).toBeDisabled();
      await page.keyboard.press("Control+k");
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await capture(page, "desktop-brand");
    }
    if (i === 2) {
      await page.keyboard.press("Escape");
      await expect(launch).toBeFocused();
      await expect(title).toHaveValue("My unsaved listing");
      await launch.click();
      await inspectStep(page, anchors[i], stepTitles[i]);
      await page.keyboard.press("ArrowLeft");
      await inspectStep(page, anchors[i - 1], stepTitles[i - 1]);
      await page.keyboard.press("ArrowRight");
      await inspectStep(page, anchors[i], stepTitles[i]);
    }
    if (i === 3) {
      const language = page.getByRole("combobox", {
        name: "Попробуйте сменить локаль",
      });
      await language.selectOption("en-US");
      await expect(
        page.locator(
          ".desk-main .content:visible [data-tour-anchor=listing-locale]",
        ),
      ).toHaveValue("en-US");
      await inspectStep(page, anchors[i], stepTitles[i]);
      await capture(page, "listing-language");
    }
    if (i === 3 && process.env.TOUR_AXE) {
      await page.addScriptTag({ path: process.env.TOUR_AXE });
      const issues = await page.evaluate(async () =>
        (
          await (
            window as unknown as { axe: typeof import("axe-core") }
          ).axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })
        ).violations.map((v) => v.id),
      );
      expect(issues).toEqual([]);
    }
    await page
      .getByRole("button", {
        name: i === 6 ? "Завершить тур" : "Далее",
        exact: true,
      })
      .click();
  }
  await expect(launch).toBeFocused();
  await expect(title).toHaveValue("My unsaved listing");
  await expect(page).toHaveURL(new RegExp("aso/en-US$"));
  await launch.click();
  await inspectStep(page, anchors[0], stepTitles[0]);
  const jump = page.getByRole("combobox", { name: "Перейти к шагу" });
  for (const [w, h] of [
    [1920, 1080],
    [1440, 900],
    [1280, 800],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    for (const [i, anchor] of anchors.entries()) {
      await jump.selectOption(String(i));
      await inspectStep(page, anchor, stepTitles[i]);
      if (i === 4) await capture(page, "quality-" + w);
    }
  }
  await page.getByRole("button", { name: "Закрыть тур" }).click();
  await expect(title).toHaveValue("My unsaved listing");
  expect(writes).toEqual([]);
});
test("Мобильный тур наблюдателя в пустом пространстве на английском", async ({
  page,
  browser,
  baseURL,
}) => {
  const key = await owner(page),
    email = "viewer-" + key + "@example.invalid";
  const invitation = await command(page, "invite", { email, role: "viewer" });
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  try {
    const guest = await context.newPage();
    await command(guest, "register", {
      email,
      name: "TEST viewer",
      password: "TEST-only-password-123",
      invite: invitation.invite,
    });
    await guest.addInitScript(() => {
      localStorage.setItem("studio-ui-locale", "en");
      localStorage.setItem("studio-theme", "dark");
    });
    await guest.goto("/");
    await guest
      .getByRole("button", { name: "Studio tour", exact: true })
      .click();
    await inspectStep(guest, "catalog-search", "Brand profile");
    await expect(guest.getByRole("dialog")).toContainText(
      "Find your team's brand",
    );
    const jump = guest.getByRole("combobox", { name: "Jump to step" });
    await jump.selectOption("2");
    await inspectStep(guest, "choose-app", "Listing artwork");
    await capture(guest, "empty-mobile-dark");
    await guest.getByRole("button", { name: "Close tour" }).click();
    await guest.reload();
    await guest
      .getByRole("button", { name: "Studio tour", exact: true })
      .click();
    await inspectStep(guest, "choose-app", "Listing artwork");
    await jump.selectOption("6");
    await inspectStep(guest, "catalog-search", "Export the listing");
    await expect(guest.getByRole("dialog")).toContainText(
      "Once an application has approved materials",
    );
    await guest.getByRole("button", { name: "Finish tour" }).click();
    await expect(guest.getByRole("dialog")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("Ссылка запускает тур после входа, ошибка каталога не блокирует маршрут", async ({
  page,
}) => {
  const key = await owner(page);
  await command(page, "logout", {});
  await page.route("**/api/applications?size=1", (r) =>
    r.fulfill({ status: 503, json: { error: { message: "TEST недоступно" } } }),
  );
  await page.goto("/?tour=1&source=help#knowledge");
  await page
    .getByLabel("Электронная почта")
    .fill("tour-" + key + "@example.invalid");
  await page
    .getByLabel("Пароль", { exact: true })
    .fill("TEST-only-password-123");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await inspectStep(page, "new-brand", "Профиль бренда");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("status")).toContainText(
    "Карточка приложения недоступна",
  );
  await expect(page).toHaveURL(/\?source=help#knowledge$/);
  await page
    .getByRole("combobox", { name: "Перейти к шагу" })
    .selectOption("6");
  await inspectStep(page, "catalog-search", "Экспорт комплекта");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("heading", { name: "База знаний", exact: true }).first(),
  ).toBeVisible();
  await page.reload();
  await expect(dialog).toHaveCount(0);
  await page.goto("/?tour=1#knowledge");
  await inspectStep(page, "new-brand", "Профиль бренда");
});

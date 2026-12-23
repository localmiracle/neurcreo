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
      const a = await (
          ["batch-text", "gamble-intensity"].includes(anchor)
            ? target.locator("..")
            : target
        ).boundingBox(),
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
async function inspectAccessibility(page: Page) {
  if (process.env.TOUR_AXE) {
    await page.addScriptTag({ path: process.env.TOUR_AXE });
    const issues = await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof import("axe-core") }).axe.run(
          document,
          {
            runOnly: ["wcag2a", "wcag2aa", "wcag21aa"],
          },
        )
      ).violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => n.target),
      })),
    );
    expect(issues).toEqual([]);
  }
}
async function capture(page: Page, name: string) {
  if (!process.env.TOUR_CAPTURES) return;
  await mkdir(process.env.TOUR_CAPTURES, { recursive: true });
  await page.screenshot({
    path: path.join(process.env.TOUR_CAPTURES, name + ".png"),
    animations: "disabled",
  });
}
test("Девять шагов на реальном приложении, пропуск, продолжение и сохранность правок", async ({
  page,
}) => {
  test.setTimeout(120000);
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
    locales: ["ru-RU", "en-US", "de-DE"],
  });
  const origin = "/#application/" + app.id + "/aso/en-US";
  await page.goto(origin);
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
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
    "Добавление списком",
    "Графика для листинга",
    "Настройка креативов",
    "Тексты по локалям",
    "Проверка метаданных",
    "Согласование версий",
    "Экспорт комплекта",
  ];
  const anchors = [
    "brand-profile",
    "open-app-" + app.id,
    "batch-import",
    "tab-creative",
    "element-controls",
    "listing-locale",
    "quality-versions",
    "review-status",
    "export",
  ];
  const dialog = page.getByRole("dialog");
  const next = dialog.getByRole("button", { name: "Далее", exact: true });
  const target = (key: string) =>
    dialog.locator('[data-tour-anchor="' + key + '"]');
  for (let i = 0; i < stepTitles.length; i++) {
    await inspectStep(page, anchors[i], stepTitles[i]);
    await expect(next).toHaveCount(0);
    if (i === 0) {
      await expect(
        dialog.getByRole("button", { name: "Предыдущий шаг" }),
      ).toBeDisabled();
      await page.keyboard.press("Control+k");
      await page.keyboard.press("ArrowRight");
      await page.mouse.click(10, 12);
      await expect(dialog).toHaveCount(1);
      await expect(
        dialog.getByRole("heading", { name: stepTitles[i] }),
      ).toBeVisible();
      await expect(next).toHaveCount(0);
      await capture(page, "desktop-brand");
      await dialog.getByRole("button", { name: "Найти элемент" }).click();
      await expect(target(anchors[i])).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(dialog.locator(".tour-content")).toContainText(
        "TEST Альпинизм",
      );
    } else if (anchors[i] === "batch-import") {
      await target(anchors[i]).click();
      await inspectStep(page, "batch-text", stepTitles[i]);
      await expect(next).toHaveCount(0);
      await expect(dialog.locator('button[type="submit"]')).toHaveCount(0);
      await target("batch-text").press("Space");
      await expect(target("batch-text")).not.toBeChecked();
      await expect(
        dialog.locator(".batch-materials input:checked"),
      ).toHaveCount(2);
    } else if (anchors[i] === "element-controls") {
      await target(anchors[i]).press("Enter");
      await inspectStep(page, "gamble-intensity", stepTitles[i]);
      const slider = target("gamble-intensity");
      await expect(slider).toBeFocused();
      await expect(slider).toHaveValue("50");
      await slider.press("ArrowLeft");
      await expect(slider).toHaveValue("45");
      await expect(next).toHaveCount(0);
      await slider.press("Home");
      await expect(slider).toHaveValue("0");
      await expect(dialog.locator("#tour-instruction")).toContainText(
        "вручную",
      );
    } else if (anchors[i] === "tab-creative") {
      await page.keyboard.press("Escape");
      await expect(launch).toBeFocused();
      await expect(title).toHaveValue("My unsaved listing");
      await launch.click();
      await inspectStep(page, anchors[i], stepTitles[i]);
      await dialog.getByRole("button", { name: "Предыдущий шаг" }).click();
      await inspectStep(page, anchors[i - 1], stepTitles[i - 1]);
      await dialog.getByRole("button", { name: "Пропустить шаг" }).click();
      await inspectStep(page, anchors[i], stepTitles[i]);
      await target(anchors[i]).click();
      await expect(dialog.locator("[data-tour-anchor=gallery]")).toBeVisible();
    } else if (anchors[i] === "listing-locale") {
      await capture(page, "listing-language");
      await inspectAccessibility(page);
      await target(anchors[i]).selectOption("de-DE");
      await expect(dialog.locator("#tour-instruction")).toContainText(
        /Сейчас выбрано «Немецкий.*de-DE»/,
      );
      await expect(next).toHaveCount(0);
      await target(anchors[i]).selectOption("en-US");
      await expect(target(anchors[i])).toHaveValue("en-US");
    } else if (anchors[i] === "review-status") {
      await target(anchors[i]).selectOption("draft");
      await expect(dialog.locator("#tour-instruction")).toContainText(
        "Сейчас выбрано «Референс»",
      );
      await expect(next).toHaveCount(0);
      await target(anchors[i]).selectOption("approved");
      await expect(target(anchors[i])).toHaveValue("approved");
    } else if (anchors[i] === "export") {
      await target(anchors[i]).click();
      await inspectStep(page, "export-format", stepTitles[i]);
      await target("export-format").selectOption("csv");
      await expect(
        dialog.getByRole("button", { name: "Завершить тур" }),
      ).toHaveCount(0);
      await target("export-format").selectOption("json");
    } else {
      await target(anchors[i]).click();
      if (i === 1)
        await expect(dialog.locator(".tour-content")).toContainText(
          "Карта троп",
        );
      if (anchors[i] === "quality-versions")
        await expect(target(anchors[i])).toHaveAttribute(
          "aria-pressed",
          "true",
        );
    }
    const advance =
      anchors[i] === "export"
        ? dialog.getByRole("button", { name: "Завершить тур" })
        : next;
    await expect(advance).toBeFocused();
    await advance.click();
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
      if (anchor === "quality-versions") await capture(page, "quality-" + w);
      if (anchor === "batch-import" || anchor === "element-controls") {
        await target(anchor).click();
        const field =
          anchor === "batch-import" ? "batch-text" : "gamble-intensity";
        await inspectStep(page, field, stepTitles[i]);
        await capture(page, field + "-" + w);
        if (field === "batch-text") await target(field).locator("..").click();
        else await target(field).click({ position: { x: 2, y: 12 } });
        await expect(next).toBeFocused();
      }
    }
  }
  await page.getByRole("button", { name: "Закрыть тур" }).click();
  await expect(title).toHaveValue("My unsaved listing");
  expect(writes).toEqual([]);
});
test("Прежний шаг сохраняется, учебный импорт и сила гембла работают на английском с касаниями", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  try {
    await owner(page);
    const { user } = await (await page.request.get("/api/me")).json();
    const key = "studio-tour-v1/" + user.id + "/" + user.org_id;
    await page.addInitScript(() => {
      localStorage.setItem("studio-ui-locale", "en");
      localStorage.setItem("studio-theme", "dark");
    });
    await page.goto("/");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Close tour" }).tap();
    const launch = page.getByRole("button", {
      name: "Studio tour",
      exact: true,
    });
    const jump = dialog.getByRole("combobox", { name: "Jump to step" });
    await page.evaluate((k) => localStorage.setItem(k, "6"), key);
    await launch.tap();
    await inspectStep(page, "export-format", "Export the listing");
    await jump.selectOption("2");
    await dialog.locator("[data-tour-anchor=batch-import]").tap();
    await inspectStep(page, "batch-text", "Bulk import");
    await inspectAccessibility(page);
    await capture(page, "batch-en");
    await dialog.getByLabel("Descriptions", { exact: true }).tap();
    await expect(dialog.locator("#tour-instruction")).toContainText("40 apps");
    await jump.selectOption("4");
    await dialog.getByRole("button", { name: "Close tour" }).tap();
    await page.reload();
    await launch.tap();
    await inspectStep(page, "element-controls", "Creative settings");
    await dialog.locator("[data-tour-anchor=element-controls]").tap();
    await inspectStep(page, "gamble-intensity", "Creative settings");
    await inspectAccessibility(page);
    await capture(page, "controls-en");
    const slider = dialog.getByRole("slider", { name: /Gambling intensity/ });
    await slider.tap({ position: { x: 1, y: 14 } });
    await expect(slider).toHaveValue("0");
    await expect(dialog.locator("#tour-instruction")).toContainText(
      "automatic selection",
    );
    await dialog.getByRole("button", { name: "Next", exact: true }).tap();
    await inspectStep(page, "more-filters", "Listing languages");
  } finally {
    await page.context().close();
  }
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
    hasTouch: true,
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
    await inspectStep(guest, "catalog-search", "Brand profile");
    const dialog = guest.getByRole("dialog");
    const control = (key: string) =>
      dialog.locator('[data-tour-anchor="' + key + '"]');
    await expect(control("catalog-search")).toBeFocused();
    await guest.keyboard.press("Enter");
    await expect(
      dialog.getByRole("button", { name: "Next", exact: true }),
    ).toHaveCount(0);
    await control("catalog-search").fill("Example brand");
    await guest.keyboard.press("Enter");
    const next = dialog.getByRole("button", { name: "Next", exact: true });
    await next.tap();
    await inspectStep(guest, "registry", "Application details");
    await control("registry").tap();
    await next.tap();
    await inspectStep(guest, "asset-table", "Listing artwork");
    await capture(guest, "empty-mobile-dark");
    await expect(dialog.locator(".tour-ring")).toHaveCSS(
      "transition-duration",
      "0s",
    );
    for (let n = 0; n < 8; n++) {
      await guest.keyboard.press("Tab");
      expect(
        await dialog.evaluate((el) => el.contains(document.activeElement)),
      ).toBe(true);
    }
    await dialog.getByRole("button", { name: "Close tour" }).tap();
    await guest.reload();
    await guest.getByRole("button", { name: "Studio tour", exact: true }).tap();
    await inspectStep(guest, "asset-table", "Listing artwork");
    await control("asset-table").tap();
    await next.tap();
    await inspectStep(guest, "more-filters", "Listing languages");
    await control("more-filters").tap();
    await expect(dialog.locator(".filter-extra")).toHaveAttribute("open", "");
    const jump = dialog.getByRole("combobox", { name: "Jump to step" });
    await jump.selectOption("6");
    await inspectStep(guest, "export-format", "Export the listing");
    await control("export-format").selectOption("json");
    await dialog.getByRole("button", { name: "Finish tour" }).tap();
    await expect(guest.getByRole("dialog")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("Первый вход запускает тур, ошибка каталога не блокирует маршрут", async ({
  page,
}) => {
  const key = await owner(page);
  await command(page, "logout", {});
  await page.route("**/api/applications?size=1", (r) =>
    r.fulfill({ status: 503, json: { error: { message: "TEST недоступно" } } }),
  );
  await page.goto("/?source=help#knowledge");
  await page
    .getByLabel("Электронная почта")
    .fill("tour-" + key + "@example.invalid");
  await page
    .getByLabel("Пароль", { exact: true })
    .fill("TEST-only-password-123");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await inspectStep(page, "catalog-search", "Профиль бренда");
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".tour-note")).toContainText(
    "Карточка приложения недоступна",
  );
  await expect(page).toHaveURL(/\?source=help#knowledge$/);
  await page
    .getByRole("combobox", { name: "Перейти к шагу" })
    .selectOption("8");
  await inspectStep(page, "export-format", "Экспорт комплекта");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("heading", { name: "База знаний", exact: true }).first(),
  ).toBeVisible();
  await page.reload();
  await expect(dialog).toHaveCount(0);
  await page.goto("/?tour=1#knowledge");
  await expect(
    page.getByRole("button", { name: "Тур по студии", exact: true }),
  ).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test("Ошибка перехода, повторная загрузка и редактор с одной локалью", async ({
  page,
}) => {
  const key = await owner(page);
  const b = await command(page, "brands", { name: "TEST Brand", profile: {} });
  const app = await command(page, "applications", {
    name: "TEST 一つ",
    brand_id: b.id,
    package: "test.tour.single" + key,
    facts: "TEST facts",
    locales: ["ja-JP"],
  });
  await page.route(
    "**/api/brand?id=" + b.id,
    (route) =>
      route.fulfill({
        status: 503,
        json: { error: { message: "TEST interrupted" } },
      }),
    { times: 1 },
  );
  await page.goto("/#application/" + app.id);
  const dialog = page.getByRole("dialog");
  await inspectStep(page, "brand-profile", "Профиль бренда");
  await dialog.locator("[data-tour-anchor=brand-profile]").click();
  await expect(
    dialog.getByRole("button", { name: "Повторить загрузку" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Далее", exact: true }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Повторить загрузку" }).click();
  await expect(
    dialog.getByRole("button", { name: "Далее", exact: true }),
  ).toBeFocused();
  await expect(dialog.locator(".tour-content")).toContainText("TEST Brand");
  await dialog
    .getByRole("combobox", { name: "Перейти к шагу" })
    .selectOption("5");
  await inspectStep(page, "editor-ja-JP", "Тексты по локалям");
  await dialog.locator("[data-tour-anchor=editor-ja-JP]").click();
  await expect(dialog.locator("[data-tour-anchor=listing-locale]")).toHaveValue(
    "ja-JP",
  );
  await expect(
    dialog.getByRole("button", { name: "Далее", exact: true }),
  ).toBeFocused();
});

test("Два одновременных входа получают один автоматический тур на аккаунт", async ({
  page,
  browser,
  baseURL,
}) => {
  const key = await owner(page);
  const secondBrowser = await browser.newContext({ baseURL });
  const other = await secondBrowser.newPage();
  const tabs = [page, other];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await command(other, "login", {
      email: "tour-" + key + "@example.invalid",
      password: "TEST-only-password-123",
    });
    const me = await (await page.request.get("/api/me")).json();
    expect(me.tourVisit).toEqual(expect.any(String));
    const stale = await page.request.post("/api/tour-claim", {
      data: { userId: randomUUID(), visitId: randomUUID() },
      headers: { "X-Studio-Request": "1" },
    });
    expect(stale.status()).toBe(409);
    let attempts = 0;
    for (const tab of tabs) {
      await tab.route("**/api/tour-claim", async (route) => {
        attempts++;
        await gate;
        await route.continue();
      });
    }
    const replies = tabs.map((tab) =>
      tab.waitForResponse((res) => res.url().endsWith("/api/tour-claim")),
    );
    await Promise.all(tabs.map((tab) => tab.goto("/")));
    await expect.poll(() => attempts).toBe(2);
    release();
    const answers = await Promise.all(
      (await Promise.all(replies)).map((r) => r.json()),
    );
    expect(answers.filter((a) => a.show)).toHaveLength(1);
    const winner = tabs[answers.findIndex((a) => a.show)];
    const loser = tabs.find((tab) => tab !== winner)!;
    await expect(
      winner.getByRole("dialog", { name: "Тур по студии" }),
    ).toBeVisible();
    await expect(
      loser.getByRole("button", { name: "Тур по студии", exact: true }),
    ).toBeVisible();
    await expect(loser.getByRole("dialog")).toHaveCount(0);
    // Reload while the tour is still open, with no browser progress to rely on.
    await winner.evaluate(() => localStorage.clear());
    await winner.reload();
    await expect(
      winner.getByRole("button", { name: "Тур по студии", exact: true }),
    ).toBeVisible();
    await expect(winner.getByRole("dialog")).toHaveCount(0);
    expect(
      (await (await winner.request.get("/api/me")).json()).tourVisit,
    ).toBeNull();
    expect(attempts).toBe(2);
    // A different account on the same device still gets its own first visit.
    await command(winner, "logout", {});
    await owner(winner);
    await winner.reload();
    await expect(
      winner.getByRole("dialog", { name: "Тур по студии" }),
    ).toBeVisible();
  } finally {
    release();
    await secondBrowser.close();
  }
});

test("Повтор запроса после потерянного ответа открывает тур один раз", async ({
  page,
}) => {
  await owner(page);
  let originalVisit = "";
  await page.route("**/api/tour-claim", async (route) => {
    const response = await route.fetch();
    expect(await response.json()).toEqual({ show: true });
    const visit = route.request().postDataJSON().visitId;
    if (!originalVisit) {
      originalVisit = visit;
      await route.abort("failed");
    } else {
      expect(visit).toBe(originalVisit);
      await route.fulfill({ response });
    }
  });
  await page.goto("/");
  await inspectStep(page, "catalog-search", "Профиль бренда");
  await page.getByRole("button", { name: "Закрыть тур" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Тур по студии", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Документация в студии · поиск, шаблон, возврат к правкам и обе темы", async ({
  page,
}) => {
  test.setTimeout(90000);
  const key = await owner(page);
  const b = await command(page, "brands", { name: "TEST Бренд", profile: {} });
  const app = await command(page, "applications", {
    name: "TEST Путеводитель по горным маршрутам и национальным паркам",
    brand_id: b.id,
    package: "test.guide.p" + key,
    facts: "Список маршрутов",
    locales: ["en-US"],
  });
  const url = "/#application/" + app.id + "/aso/en-US";
  await page.goto(url);
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
  const title = page.getByRole("textbox", { name: /^Название/ });
  await title.fill("Unsaved guide test");
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" && r.url().includes("/api/")) writes.push(r.url());
  });
  const trigger = page.getByRole("button", {
    name: "Документация",
    exact: true,
  });
  const modal = page.getByRole("dialog", { name: "Документация", exact: true });
  const field = modal.getByRole("searchbox");
  const nav = modal.getByRole("navigation");
  await expect(page.locator(".tour-launch + .guide-launch")).toBeVisible();
  for (const theme of ["light", "dark"]) {
    if (theme === "dark")
      await page.getByRole("button", { name: "Сменить тему" }).click();
    for (const [width, height] of [
      [1920, 1080],
      [1440, 900],
      [1280, 800],
      [1024, 768],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await capture(page, "guide-toolbar-" + theme + "-" + width);
      await trigger.click();
      await expect(
        modal.getByRole("heading", { name: "Быстрый старт" }),
      ).toBeVisible();
      await expect(modal.locator("a[href^='http']")).toHaveCount(0);
      await expect(modal.getByRole("article")).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      expect(
        await modal.evaluate((el) =>
          [
            document.documentElement,
            el,
            ...el.querySelectorAll(
              ".guide-reading,.guide-layout,.guide-head,.guide-nav",
            ),
          ].every((e) => e.scrollWidth <= e.clientWidth + 1),
        ),
      ).toBe(true);
      await capture(page, "guide-" + theme + "-" + width);
      if (width === 390) {
        await modal.getByRole("combobox").selectOption("scene");
        await expect(
          modal.getByRole("heading", { name: "Сила гембла" }),
        ).toBeVisible();
        await capture(page, "guide-mobile-" + theme);
      } else {
        await expect(nav.getByRole("button")).toHaveCount(10);
        await nav.getByRole("button", { name: "Контроль элементов" }).click();
      }
      if (width === 1440 || width === 390) await inspectAccessibility(page);
      await page.keyboard.press("Escape");
      await expect(modal).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await expect(title).toHaveValue("Unsaved guide test");
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await trigger.press("Enter");
  await expect(field).toBeFocused();
  await field.fill("Гембла");
  await expect(modal.locator("mark").first()).toHaveText("гембла");
  await expect(modal.locator(".guide-result").first()).toContainText(
    "автоподбор",
  );
  await inspectAccessibility(page);
  await capture(page, "guide-results");
  await field.press("Enter");
  await expect(
    modal.getByRole("heading", { name: "Сила гембла" }),
  ).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(field).toBeFocused();
  await field.fill("импорт");
  await page.keyboard.press("Escape");
  await expect(field).toHaveValue("");
  await field.fill("unknown".repeat(60));
  await expect(modal.getByText("Ничего не найдено")).toBeVisible();
  await modal.getByRole("button", { name: "Сбросить поиск" }).click();
  await expect(field).toHaveValue("");
  await nav.getByRole("button", { name: "Массовый импорт" }).click();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    modal.getByRole("link", { name: "Скачать шаблон для AI" }).click(),
  ]);
  expect(file.suggestedFilename()).toBe("BATCH_APP_IMPORT_AI.md");
  expect(await file.failure()).toBeNull();
  for (const item of await nav.getByRole("button").all()) {
    await item.click();
    await expect(
      modal.getByRole("article").getByRole("heading", { level: 3 }),
    ).toHaveText(await item.innerText());
  }
  await modal.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(page).toHaveURL(url);
  await expect(title).toHaveValue("Unsaved guide test");
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);
});

test("Documentation · mobile English, touch navigation and return to tour", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  try {
    await owner(page);
    await page.addInitScript(() =>
      localStorage.setItem("studio-ui-locale", "en"),
    );
    await page.goto("/#applications");
    await page.getByRole("button", { name: "Close tour" }).tap();
    await page
      .getByRole("button", { name: "Documentation", exact: true })
      .tap();
    const modal = page.getByRole("dialog", { name: "Documentation" });
    await modal.getByRole("combobox").selectOption("mockups");
    await expect(
      modal.getByRole("heading", { name: "Seamless mockups" }),
    ).toBeVisible();
    await modal.getByRole("searchbox").fill("queue");
    await modal
      .locator(".guide-result")
      .filter({ hasText: "Queue and errors" })
      .first()
      .tap();
    await expect(
      modal.getByRole("heading", { name: "Queue and errors" }),
    ).toBeVisible();
    await capture(page, "guide-english");
    await modal.getByRole("button", { name: "Close", exact: true }).tap();
    await page.getByRole("button", { name: "Studio tour" }).tap();
    await inspectStep(page, "catalog-search", "Brand profile");
  } finally {
    await page.context().close();
  }
});

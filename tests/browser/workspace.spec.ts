import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("Тестовый сотрудник создаёт комплект и экспортирует утверждённый текст", async ({
  page,
}) => {
  const id = randomUUID().slice(0, 8);
  await page.goto("/");
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  await page.getByLabel("Ваше имя").fill("Тестовый сотрудник");
  await page
    .getByLabel("Рабочее пространство", { exact: true })
    .fill("TEST " + id);
  await page
    .getByLabel("Электронная почта")
    .fill("test-" + id + "@example.invalid");
  await page
    .getByLabel("Пароль", { exact: true })
    .fill("TEST-only-password-123");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Обзор производства" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Создать бренд", exact: true })
    .click();
  await page.getByLabel("Название бренда").fill("TEST Бренд");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await page.locator("nav").getByRole("link", { name: "Приложения" }).click();
  await page.getByRole("button", { name: "Создать приложение" }).click();
  await page.getByLabel("Название приложения").fill("TEST Каталог");
  await page
    .getByRole("combobox", { name: "Бренд", exact: true })
    .selectOption({ label: "TEST Бренд" });
  await page.getByLabel("Package name").fill("test.catalog." + "p" + id);
  await page
    .getByLabel("Подтверждённые функции приложения")
    .fill("Поиск книг по названию");
  await page.getByLabel("Локали через запятую").fill("ru-RU, en-US");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "TEST Каталог" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Метаданные", exact: true }).click();
  await page
    .getByLabel("Название", { exact: false })
    .last()
    .fill("Каталог книг");
  await page.getByLabel("Краткое описание").fill("Поиск книг по названию");
  await page
    .getByLabel("Полное описание")
    .fill("Введите название книги и найдите её в каталоге.");
  await page.getByRole("button", { name: "Сохранить версию" }).click();
  await page.getByRole("button", { name: "Открыть версию" }).click();
  await page
    .getByRole("button", { name: "На согласование", exact: true })
    .click();
  await page.getByRole("button", { name: "Утвердить", exact: true }).click();
  await expect(page.getByRole("dialog").locator(".badge").first()).toHaveText(
    "Утверждено",
  );
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Экспорт", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Скачать", exact: true }).click();
  expect((await download).suggestedFilename()).toContain(".zip");
  await page.getByRole("button", { name: "Сменить тему" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page
    .locator("nav")
    .getByRole("link", { name: "Обзор", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Обзор производства" }),
  ).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 820, height: 900 });
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page
    .locator("nav")
    .getByRole("link", { name: "Настройки", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "AI-провайдеры" }),
  ).toBeVisible();
});

test("Изображение, редактор, доступ к файлу и разделы пространства", async ({
  page,
  browser,
}) => {
  const unique = randomUUID().slice(0, 8);
  await page.goto("/");
  const headers = { "X-Studio-Request": "1" };
  const post = async (path: string, body: unknown) => {
    const res = await page.request.post("/api/" + path, {
      headers,
      data: body,
    });
    expect(res.status(), await res.text()).toBe(200);
    return res.json();
  };
  await post("register", {
    name: "TEST дизайнер",
    email: "image-" + unique + "@example.invalid",
    password: "TEST-only-password-123",
    organization: "TEST creative " + unique,
  });
  const b = await post("brands", {
    name: "TEST Visual",
    profile: { rights: "TEST fixture" },
  });
  const app = await post("applications", {
    brand_id: b.id,
    name: "TEST Visual App",
    package: "test.visual.p" + unique,
    facts: "Просмотр галереи",
    locales: ["ru-RU"],
  });
  await page.reload();
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
  const sharp = (await import("sharp")).default;
  const png = await sharp({
    create: { width: 512, height: 512, channels: 4, background: "#507545" },
  })
    .png()
    .toBuffer();
  await page.goto("/#application/" + app.id + "/creative");
  await page.getByRole("button", { name: "Загрузить исходник" }).click();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "TEST-icon.png",
      mimeType: "image/png",
      buffer: png,
    });
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Открыть версию" }).click();
  await page.getByRole("button", { name: "Редактор", exact: true }).click();
  await page.getByLabel("Текст поверх изображения").fill("TEST");
  await page.getByRole("button", { name: "Сохранить новую версию" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const rows = (
    await (await page.request.get("/api/materials?app=" + app.id)).json()
  ).items;
  expect(rows.some((r: { version: number }) => r.version === 2)).toBeTruthy();
  const anon = await browser.newContext({ baseURL: page.url().split("/#")[0] });
  expect((await anon.request.get("/api/file?id=" + rows[0].id)).status()).toBe(
    401,
  );
  await anon.close();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [path, heading] of [
    ["brands", "Бренды"],
    ["applications", "Приложения"],
    ["quality", "Проверки"],
    ["reviews", "Согласование"],
    ["automation", "Автоматизации"],
    ["analytics", "Производственная аналитика"],
    ["knowledge", "База знаний"],
    ["settings", "Настройки"],
  ]) {
    await page.goto("/#" + path);
    await expect(
      page.getByRole("heading", { name: heading, exact: true }).first(),
    ).toBeVisible();
    await expect(page.locator(".main [role=alert]")).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

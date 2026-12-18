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
  await page.getByRole("combobox", { name: "Языки бренда" }).selectOption("en-US");
  const savedBrand = page.waitForResponse((response) =>
    response.request().method() === "POST" && response.url().endsWith("/api/brands"),
  );
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  const brand = await (await savedBrand).json();
  expect(brand.profile.languages).toBe("en-US");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/#brand/" + brand.id);
  await page.getByRole("button", { name: "Импорт TXT, CSV, JSON" }).click();
  const keywords = page.getByRole("dialog", { name: "Импорт ключевых фраз" });
  await keywords.getByRole("combobox", { name: "Язык ключевых фраз" }).selectOption("en-US");
  await keywords.getByRole("textbox", { name: "По одной фразе на строку" }).fill("TEST book catalog");
  await keywords.getByRole("button", { name: "Импортировать", exact: true }).click();
  await expect(page.getByText("TEST book catalog", { exact: true })).toBeVisible();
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
  await expect(page.getByRole("list", { name: "Выбранные языки" })).toContainText("Английский");
  await page.getByRole("combobox", { name: "Языки приложения" }).selectOption("ru-RU");
  await expect(page.getByRole("list", { name: "Выбранные языки" })).toContainText("Английский");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "TEST Каталог" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Локализации", exact: true }).click();
  await expect(page.getByText(/^Английский \(/)).toBeVisible();
  await page.getByRole("button", { name: "Изменить языки" }).click();
  await expect(page.getByRole("list", { name: "Выбранные языки" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("dialog").getByRole("button", { name: "Закрыть", exact: true }).first().click();
  const appId = new URL(page.url()).hash.split("/")[1];
  const integration = await page.request.post("/api/integrations", {
    headers: { "X-Studio-Request": "1" },
    data: { provider: "openai", key: "TEST-only", textModel: "fixture-text" },
  });
  expect(integration.status()).toBe(200);
  await page.reload();
  await page.getByRole("button", { name: "Метаданные", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Локализация" }).locator('option[value="en-US"]')).toContainText("Английский");
  await page.getByRole("button", { name: "Генерировать", exact: true }).click();
  const generation = page.getByRole("dialog", { name: "Генерация метаданных" });
  const languages = generation.getByRole("combobox", { name: "Языки задания" });
  await expect(languages.locator('optgroup[label="Добавить при запуске"] option[value="pt-BR"]')).toHaveCount(1);
  await languages.selectOption("pt-BR");
  await languages.selectOption("en-US");
  await expect(generation.getByRole("list", { name: "Выбранные языки" })).toContainText("Португальский");
  const getApp = async () => (await page.request.get("/api/application?app=" + appId)).json();
  expect((await getApp()).locales).toEqual(["en-US", "ru-RU"]);
  const submitted = page.waitForResponse((response) =>
    response.request().method() === "POST" && response.url().endsWith("/api/jobs"),
  );
  await generation.getByRole("button", { name: "Запустить", exact: true }).click();
  const response = await submitted;
  expect(response.status(), await response.text()).toBe(200);
  const job = await response.json();
  const tasks = await (await page.request.get("/api/tasks?job=" + job.id)).json();
  expect(tasks.items.map((row: { input: { locale: string } }) => row.input.locale).sort()).toEqual(["en-US", "pt-BR"]);
  expect((await getApp()).locales).toEqual(["en-US", "ru-RU", "pt-BR"]);
  await expect(page).toHaveURL(new RegExp("#application/" + appId + "/aso"));
  await page.goto("/#application/" + appId + "/aso/ru-RU");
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
  await page.getByRole("dialog").getByRole("button", { name: "Скачать", exact: true }).click();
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
    profile: { rights: "TEST fixture", languages: "Русский (ru-RU)" },
  });
  const app = await post("applications", {
    brand_id: b.id,
    name: "TEST Visual App",
    package: "test.visual.p" + unique,
    facts: "Просмотр галереи",
    locales: ["ru-RU", "es-419"],
  });
  await page.reload();
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
  await page.goto("/#brand/" + b.id);
  await page.getByRole("button", { name: "Редактировать", exact: true }).click();
  const profile = page.getByRole("dialog", { name: "Профиль бренда" });
  await expect(profile.getByRole("list", { name: "Выбранные языки" })).toContainText("Русский (Россия)");
  await expect(profile.getByRole("combobox", { name: "Языки бренда" }).locator('option[value="ru-RU"]')).toHaveCount(0);
  await profile.getByRole("button", { name: "Закрыть", exact: true }).first().click();
  const sharp = (await import("sharp")).default;
  const png = await sharp({
    create: { width: 512, height: 512, channels: 4, background: "#507545" },
  })
    .png()
    .toBuffer();
  await page.goto("/#application/" + app.id + "/creative");
  await page.getByRole("button", { name: "Загрузить исходник" }).click();
  const imageLanguage = page.getByRole("combobox", { name: "Язык изображения" });
  await expect(imageLanguage.locator('option[value="es-419"]')).toContainText("Испанский");
  await imageLanguage.selectOption("es-419");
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
  expect(rows.some((r: { version: number; locale: string }) => r.version === 2 && r.locale === "es-419")).toBeTruthy();
  const anon = await browser.newContext({ baseURL: page.url().split("/#")[0] });
  expect((await anon.request.get("/api/file?id=" + rows[0].id)).status()).toBe(
    401,
  );
  await anon.close();
  await page.goto("/#assets");
  await page.getByText("Ещё фильтры", { exact: true }).click();
  await page.getByRole("combobox", { name: "Локаль", exact: true }).selectOption("es-419");
  await expect(page.getByRole("button", { name: /TEST-icon.png.*Испанский/ }).first()).toBeVisible();
  await page.goto("/#application/" + app.id + "/creative");
  await post("integrations", {
    provider: "openai", key: "TEST-only", imageModel: "fixture-image",
  });
  await page.reload();
  await page.getByText("Контроль элементов", { exact: true }).click();
  const mode = page.locator('select[name="Объекты"]');
  const objects = page.getByRole("textbox", { name: "Уточнение к объектам", exact: true });
  await expect(objects).toHaveCount(0);
  await mode.selectOption("required");
  await objects.fill("Две золотые монеты в правом углу");
  await mode.selectOption("excluded");
  await expect(objects).toHaveValue("Две золотые монеты в правом углу");
  await mode.selectOption("auto");
  await expect(objects).toHaveCount(0);
  await mode.selectOption("required");
  const gamble = page.getByRole("slider", { name: /Сила гембла/ });
  await expect(gamble).toHaveValue("50");
  await gamble.press("End");
  await mode.selectOption("excluded");
  await expect(gamble).toHaveCount(0);
  await mode.selectOption("required");
  await expect(gamble).toHaveValue("100");
  const queued = page.waitForRequest((request) =>
    request.method() === "POST" && request.url().endsWith("/api/jobs"),
  );
  await page.getByRole("button", { name: "Запустить", exact: true }).click();
  const body = (await queued).postDataJSON();
  expect(body.elements.Объекты).toBe("required");
  expect(body.objectDetails).toBe("Две золотые монеты в правом углу");
  expect(body.obscureBrandMark).toBe(false);
  expect(body.appStubStyle).toBe(false);
  expect(body.gamblePercent).toBe(100);
  expect(body.creativeTextLocale).toBe("en-US");
  await expect(page).toHaveURL(new RegExp("#application/" + app.id + "/creative"));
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
  await page.route("**/api/settings", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ json: { ...await response.json(), play: true } });
  });
  await page.route("**/api/play-preview", (route) => route.fulfill({
    json: { listings: [
      { locale: "ru-RU", published: { title: "Тест на русском" }, prepared: null, changeId: null },
      { locale: "es-419", published: { title: "Prueba en español" }, prepared: null, changeId: null },
    ] },
  }));
  await page.goto("/#dashboard");
  await expect(page.getByRole("heading", { name: "Обзор производства" })).toBeVisible();
  await page.goto("/#settings");
  await page.getByRole("button", { name: "Google Play", exact: true }).click();
  await page.getByRole("combobox", { name: "Приложение", exact: true }).selectOption(app.id);
  await page.getByRole("button", { name: "Сравнить с опубликованным" }).click();
  await expect(page.locator("pre", { hasText: "Тест на русском" })).toBeVisible();
  const listingLanguage = page.getByRole("combobox", { name: "Язык листинга" });
  await listingLanguage.selectOption("es-419");
  await expect(page.locator("pre", { hasText: "Prueba en español" })).toBeVisible();
  await expect(page.locator("pre", { hasText: "Тест на русском" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import JSZip from "jszip";

test("Две локали сохраняют свои версии текста, обложки и файлы в утверждённом ZIP", async ({
  page,
}) => {
  const key = randomUUID().slice(0, 8);
  const headers = { "X-Studio-Request": "1" };
  const post = async (path: string, data: unknown) => {
    const response = await page.request.post("/api/" + path, { data, headers });
    expect(response.status(), await response.text()).toBe(200);
    return response.json();
  };
  await post("register", {
    name: "TEST редактор",
    email: key + "@example.invalid",
    password: "TEST-only-password-123",
    organization: "TEST маршрут " + key,
  });
  const brand = await post("brands", { name: "TEST маршруты", profile: {} });
  const app = await post("applications", {
    brand_id: brand.id,
    name: "TEST Тропа",
    package: "test.hike.p" + key,
    facts: "Карта тропы",
    locales: ["ru-RU", "en-US"],
  });
  const byLocale = (locale: string, kind: string) =>
    page.request
      .get(
        "/api/materials?app=" + app.id + "&kind=" + kind + "&locale=" + locale,
      )
      .then((r) => r.json());
  const locales = ["ru-RU", "en-US"];
  for (const loc of locales) {
    const title = loc === "ru-RU" ? "Карта тропы" : "Trail map";
    await post("metadata", {
      app_id: app.id,
      locale: loc,
      fields: {
        title,
        short: title,
        full: title,
        clarifications: loc === "en-US" ? ["TEST вопрос"] : [],
      },
    });
  }

  await page.goto("/#application/" + app.id + "/localizations");
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
  await page
    .locator(".flow")
    .filter({ hasText: "en-US" })
    .getByRole("button", { name: "Открыть редактор" })
    .click();
  await expect(page).toHaveURL(/\/aso\/en-US$/);
  const picker = page.getByRole("combobox", {
    name: "Локализация",
    exact: true,
  });
  await expect(picker).toHaveValue("en-US");
  const title = page.getByRole("textbox", { name: /^Название/ });
  await expect(title).toHaveValue("Trail map");
  const parent = (await byLocale("en-US", "metadata")).items[0];
  await title.fill("Trail maps");
  await page.getByRole("button", { name: "Сохранить версию" }).click();
  await expect
    .poll(async () => (await byLocale("en-US", "metadata")).items[0].version)
    .toBe(2);
  const latest = (await byLocale("en-US", "metadata")).items[0];
  expect(latest.parent_id).toBe(parent.id);
  expect(latest.payload.clarifications).toEqual(["TEST вопрос"]);
  await page.getByRole("checkbox", { name: "TEST вопрос" }).check();
  await page.getByRole("button", { name: "Сохранить версию" }).click();
  await expect
    .poll(async () => (await byLocale("en-US", "metadata")).items[0].version)
    .toBe(3);
  const resolved = (await byLocale("en-US", "metadata")).items[0];
  expect(resolved.parent_id).toBe(latest.id);
  expect(resolved.payload.clarifications).toEqual([]);
  await picker.selectOption("ru-RU");
  await expect(title).toHaveValue("Карта тропы");
  await page.reload();
  await expect(picker).toHaveValue("ru-RU");
  await expect(title).toHaveValue("Карта тропы");

  const ids = [resolved.id, (await byLocale("ru-RU", "metadata")).items[0].id];
  const banners = new Map<string, Buffer>();
  for (const loc of locales) {
    const original = await sharp({
      create: {
        width: 1024,
        height: 500,
        channels: 3,
        background: loc === "ru-RU" ? "#305987" : "#ba7450",
      },
    })
      .jpeg()
      .toBuffer();
    await page.goto("/#application/" + app.id + "/creative");
    await page.getByRole("button", { name: "Загрузить исходник" }).click();
    await page.getByLabel("Тип материала").selectOption("banner");
    await page.getByLabel("Локализация изображения").selectOption(loc);
    await page.locator("input[type=file]").setInputFiles({
      name: loc + ".jpg",
      mimeType: "image/jpeg",
      buffer: original,
    });
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const first = (await byLocale(loc, "banner")).items[0];
    expect(first.locale).toBe(loc);
    let final = first;
    if (loc === "ru-RU") {
      await page.getByRole("button", { name: "Открыть версию" }).click();
      await page.getByRole("button", { name: "Редактор", exact: true }).click();
      await page.getByLabel("Текст поверх изображения").fill("К седловине");
      await page
        .getByRole("button", { name: "Сохранить новую версию" })
        .click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      final = (await byLocale(loc, "banner")).items[0];
      expect(final.parent_id).toBe(first.id);
      expect(final.version).toBe(2);
      expect(final.quality.issues).toEqual([]);
    }
    ids.push(final.id);
    const pixels = await (
      await page.request.get("/api/file?id=" + final.id)
    ).body();
    expect((await sharp(pixels).metadata()).format).toBe("jpeg");
    banners.set(loc, pixels);
  }
  await post("review", { ids, decision: "pending" });
  await post("review", { ids, decision: "approved" });
  const onlyText = await post("exports", {
    app_id: app.id,
    draft: false,
    format: "json",
  });
  expect(
    onlyText.manifest.materials.map((m: { kind: string }) => m.kind),
  ).toEqual(["metadata", "metadata"]);
  await page.getByRole("button", { name: "Экспорт", exact: true }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Скачать", exact: true }).click();
  const zip = await JSZip.loadAsync(
    await readFile((await (await downloading).path())!),
  );
  const manifestFile = Object.values(zip.files).find((f) =>
    f.name.endsWith("/manifest.json"),
  )!;
  const manifest = JSON.parse(await manifestFile.async("string"));
  expect(manifest.materials.map((m: { id: string }) => m.id).sort()).toEqual(
    ids.sort(),
  );
  for (const [loc, bytes] of banners) {
    const file = zip.file(
      new RegExp("/feature-graphic/" + loc + "/banner\\.jpeg$"),
    );
    expect(file).toHaveLength(1);
    expect((await file[0].async("nodebuffer")).equals(bytes)).toBe(true);
    expect(
      zip.file(new RegExp("/metadata/" + loc + "/title\\.txt$")),
    ).toHaveLength(1);
  }
  await page.goto("/#application/" + app.id + "/app-history");
  await expect(page.getByRole("columnheader")).toHaveText([
    "Событие",
    "Объект",
    "Сотрудник",
    "Дата",
  ]);
  await expect(
    page.getByRole("row").filter({ hasText: "Создан экспорт" }).first(),
  ).toBeVisible();
  const search = page.getByPlaceholder("Поиск в разделе…");
  await search.fill("TEST редактор");
  await expect(
    page.getByRole("row").filter({ hasText: "Создан экспорт" }).first(),
  ).toBeVisible();
  await search.fill("unmatched-" + key);
  await expect(page.getByText("Совпадений нет", { exact: true })).toBeVisible();
});

test("Наблюдатель читает комплект, оператор готовит новую версию, решение остаётся у специалиста", async ({
  page,
  browser,
  baseURL,
}) => {
  const unique = randomUUID().slice(0, 8);
  const headers = { "X-Studio-Request": "1" };
  const command = async (path: string, data: unknown) => {
    const response = await page.request.post("/api/" + path, { headers, data });
    expect(response.status(), await response.text()).toBe(200);
    return response.json();
  };
  await command("register", {
    name: "TEST руководитель",
    email: "owner-" + unique + "@example.invalid",
    organization: "TEST роли " + unique,
    password: "TEST-only-password-123",
  });
  const brand = await command("brands", { name: "TEST каталог", profile: {} });
  const app = await command("applications", {
    brand_id: brand.id,
    name: "TEST приложение",
    package: "test.roles.p" + unique,
    facts: "Просмотр каталога",
    locales: ["ru-RU"],
  });
  const m = await command("metadata", {
    app_id: app.id,
    locale: "ru-RU",
    fields: {
      title: "Каталог",
      short: "Выберите книгу",
      full: "Откройте каталог и выберите книгу.",
      clarifications: [],
    },
  });
  await command("review", { ids: [m.id], decision: "pending" });
  for (const role of ["viewer", "operator"]) {
    const context = await browser.newContext({ baseURL });
    try {
      const email = role + "-" + unique + "@example.invalid";
      const { invite } = await command("invite", { email, role });
      const signIn = await context.request.post("/api/register", {
        headers,
        data: {
          name: "TEST " + role,
          email,
          password: "TEST-only-password-123",
          invite,
        },
      });
      expect(signIn.status(), await signIn.text()).toBe(200);
      const member = await context.newPage();
      await member.goto("/#application/" + app.id + "/aso/ru-RU");
      await member
        .getByRole("button", { name: "Закрыть тур", exact: true })
        .click();
      const title = member.getByRole("textbox", { name: /^Название/ });
      await expect(title).toHaveValue("Каталог");
      await expect(
        member.getByRole("button", { name: "Редактировать", exact: true }),
      ).toHaveCount(0);
      if (role === "viewer") {
        await expect(title).toHaveAttribute("readonly", "");
        await expect(
          member.getByRole("button", { name: "Сохранить версию" }),
        ).toHaveCount(0);
      } else await expect(title).toBeEditable();
      await member.getByRole("button", { name: "Открыть версию" }).click();
      const dialog = member.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole("button", { name: "Утвердить", exact: true }),
      ).toHaveCount(0);
      await expect(
        dialog.getByRole("button", { name: "Редактировать", exact: true }),
      ).toHaveCount(role === "operator" ? 1 : 0);
      const decision = await context.request.post("/api/review", {
        headers,
        data: { ids: [m.id], decision: "approved" },
      });
      expect(decision.status()).toBe(403);
    } finally {
      await context.close();
    }
  }
});

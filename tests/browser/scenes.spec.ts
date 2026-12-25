import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import path from "node:path";

async function review(
  page: Page,
  view: string,
  selector = ".scene-options[open]",
) {
  const panel = page.locator(selector);
  await expect(panel).toBeVisible();
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1280, 800],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await panel.evaluate((e) =>
      e.scrollIntoView({
        block: e.clientHeight < 130 ? "center" : "start",
        behavior: "instant",
      }),
    );
    await page.evaluate(() => document.fonts.ready);
    expect(
      await panel.evaluate((el) =>
        Math.max(
          el.scrollWidth - el.clientWidth,
          document.documentElement.scrollWidth - window.innerWidth,
        ),
      ),
    ).toBeLessThanOrEqual(1);
    if (process.env.MOCKUP_CAPTURES) {
      for (const theme of ["dark", "light"]) {
        await page.evaluate((t) => {
          document.documentElement.dataset.theme = t;
        }, theme);
        await page.screenshot({
          path: path.join(
            process.env.MOCKUP_CAPTURES,
            view + "-" + theme + "-" + width + ".png",
          ),
        });
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function openCreative(page: Page) {
  const id = randomUUID().slice(0, 8);
  async function post(name: string, data: unknown) {
    const res = await page.request.post("/api/" + name, {
      headers: { "X-Studio-Request": "1" },
      data,
    });
    expect(res.status(), await res.text()).toBe(200);
    return res.json();
  }
  await post("register", {
    name: "TEST дизайнер",
    email: id + "@example.invalid",
    password: "TEST-only-password-456",
    organization: "TEST " + id,
  });
  await post("integrations", {
    provider: "openai",
    key: "TEST-only",
    imageModel: "fixture-image",
    textModel: "fixture-text",
  });
  const { apps } = await post("import-apps", {
    input: JSON.stringify([
      {
        name: "KG999 Splash Tackle",
        brand: "KG999",
        theme: "KG-999 Тихое горное озеро, ловля рыбы на удочку",
        package: "test.scene.a" + id,
      },
    ]),
    forGeneration: false,
  });
  await page.goto("/#application/" + apps[0].id + "/creative");
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
}

test("Сюжет пары, ручной выбор, панорама и массовая форма", async ({
  page,
}) => {
  test.setTimeout(110000);
  await openCreative(page);
  const asset = page.getByRole("combobox", { name: "Материал", exact: true });
  const group = page.locator(".scene-options");
  const box = (name: string) =>
    group.getByRole("checkbox", { name, exact: true });
  const country = group.getByLabel("Страна для оформления");
  await asset.selectOption("pair");
  await page
    .getByRole("checkbox", { name: "Искать бренд в интернете" })
    .uncheck();
  await group.locator("summary").press("Enter");
  await box("Только знак без декора").check();
  await expect(country).toHaveCount(0);
  await box("Только знак без декора").uncheck();
  await expect(box("Добавить небольшой флаг")).toHaveCount(0);
  await box("Монеты").press("Space");
  await box("Тигр").check();
  await box("Слот 777").check();
  await box("Лётчица").check();
  await expect(box("Кости")).toBeDisabled();
  await group.getByLabel("Палитра и свет").selectOption("emerald");
  await country.selectOption("MX");
  await expect(box("Добавить небольшой флаг")).not.toBeChecked();
  const focus = group.getByLabel("Деталь на иконке");
  await focus.selectOption("tiger");
  await expect(focus).toHaveValue("tiger");
  await focus.selectOption("coins");
  await review(page, "scene-pair");
  const queued = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/api/jobs"),
  );
  await page.getByRole("button", { name: "Запустить", exact: true }).click();
  const res = await queued;
  expect(res.status(), await res.text()).toBe(200);
  const job = await res.json();
  expect(job.tasks).toBe(2);
  const { items } = await (
    await page.request.get("/api/tasks?job=" + job.id)
  ).json();
  for (const task of items) {
    const scene = JSON.parse(task.input.prompt).artDirection;
    expect(scene.finish).toMatch(/Emerald/);
    expect(scene.subject).toMatch(/coins/);
    if (task.kind === "icon") {
      expect(scene.subject).not.toMatch(/tiger|777/);
      expect(scene.accent).toBeUndefined();
    } else {
      expect(scene.subject).toMatch(/tiger.*777.*pilot/);
      expect(scene.accent).toMatch(/Mexico.*No flags/);
    }
  }
  const saved = await (
    await page.request.get("/api/job-details?edit=1&job=" + job.id)
  ).json();
  expect(saved.settings.scene.motifs).toEqual([
    "coins",
    "tiger",
    "sevens",
    "pilot",
  ]);
  await group.getByRole("button", { name: "Сбросить" }).click();
  await expect(country).toHaveValue("");
  await expect(box("Тигр")).not.toBeChecked();
  await page.getByText("Контроль элементов", { exact: true }).click();
  await page.locator("select[name=Персонаж]").selectOption("excluded");
  await expect(box("Тигр")).toHaveCount(0);
  await asset.selectOption("mockup");
  await country.selectOption("BR");
  await box("Добавить небольшой флаг").check();
  await country.selectOption("KR");
  await expect(box("Добавить небольшой флаг")).not.toBeChecked();
  await expect(box("Только знак без декора")).toHaveCount(0);
  await review(page, "scene-mockup");
  await page.goto("/#applications");
  await page
    .getByRole("button", { name: "Добавить списком", exact: true })
    .click();
  await group.locator("summary").click();
  await expect(box("Единый стиль для партии")).toBeChecked();
  await box("Подарок").check();
  await box("Девушка").check();
  await country.selectOption("GS");
  await review(page, "scene-bulk");
});

test("Полностью белая заглушка из карточки, повтор, откат выбора и быстрый импорт", async ({
  page,
}) => {
  test.setTimeout(100000);
  await openCreative(page);
  const asset = page.getByRole("combobox", { name: "Материал", exact: true });
  const toggle = page.getByRole("checkbox", {
    name: "Полностью белая заглушка",
    exact: true,
  });
  const mask = page.getByRole("checkbox", { name: /Прикрыть логотип/ });
  const game = page.getByRole("checkbox", {
    name: /Стиль заглушки приложения/,
  });
  const note = page.locator("textarea[name=prompt]");
  await expect(toggle).not.toBeChecked();
  await asset.selectOption("screenshot");
  await expect(toggle).toHaveCount(0);
  await asset.selectOption("banner");
  await expect(toggle).toBeVisible();
  await asset.selectOption("pair");
  await note.fill("TEST запрос не передавать");
  await mask.check();
  await game.check();
  await toggle.press("Space");
  await expect(toggle).toBeFocused();
  await expect(toggle).toBeChecked();
  for (const field of [
    note,
    mask,
    game,
    page.locator(".scene-options"),
    page.getByLabel("Искать бренд в интернете"),
  ]) {
    await expect(field).toHaveCount(0);
  }
  await toggle.uncheck();
  await expect(note).toHaveValue("TEST запрос не передавать");
  await expect(mask).toBeChecked();
  await expect(game).toBeChecked();
  await toggle.check();
  await review(page, "theme-only", ".theme-only");
  const submit = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/api/jobs"),
  );
  await page.getByRole("button", { name: "Запустить", exact: true }).click();
  const response = await submit;
  expect(response.status(), await response.text()).toBe(200);
  expect(response.request().postDataJSON()).toMatchObject({
    themeOnly: true,
    searchBrand: false,
    useBrandRefs: false,
    prompt: "",
    refs: [],
    appStubStyle: false,
    obscureBrandMark: false,
  });
  const job = await response.json();
  expect(job.tasks).toBe(2);
  const { items } = await (
    await page.request.get("/api/tasks?job=" + job.id)
  ).json();
  for (const task of items) {
    expect(JSON.parse(task.input.prompt).appTheme).toContain("горное озеро");
    expect(task.input.prompt).not.toMatch(/KG-?999|Splash|TEST|brand|casino/i);
    expect(task.input.refs).toEqual([]);
  }
  await page.goto("/#automation");
  await page
    .getByRole("button", { name: "Повторить", exact: true })
    .first()
    .click();
  await expect(toggle).toBeChecked();
  await expect(mask).toHaveCount(0);
  await review(page, "theme-repeat", ".theme-only");
  await page.keyboard.press("Escape");
  await page.goto("/#applications");
  await page
    .getByRole("button", { name: "Добавить списком", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await toggle.check();
  await expect(
    dialog.getByText(/Настройки описаний не меняются/),
  ).toBeVisible();
  const list = dialog.getByRole("textbox", { name: "Список приложений" });
  await list.fill("TEST Прилив");
  const run = dialog.getByRole("button", { name: "Запустить для списка" });
  await run.click();
  await expect(dialog.getByRole("alert")).toContainText("нет темы");
  await list.fill(
    JSON.stringify([
      {
        name: "TEST Прилив",
        brand: "TEST Brand",
        theme: "Расписание приливов и отливов",
      },
    ]),
  );
  await review(page, "theme-batch", ".theme-only");
  const upload = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" && r.url().endsWith("/api/import-apps"),
  );
  await run.click();
  const uploaded = await upload;
  expect(uploaded.status(), await uploaded.text()).toBe(200);
  const data = await uploaded.json();
  const tasks = (
    await (await page.request.get("/api/tasks?job=" + data.job.id)).json()
  ).items;
  expect(tasks).toHaveLength(3);
  for (const task of tasks) {
    const brief = JSON.parse(task.input.prompt);
    if (task.kind === "metadata") {
      expect(brief.brand).toBe("TEST Brand");
      expect(task.input.themeOnly).toBeUndefined();
    } else {
      expect(brief.appTheme).toContain("приливов");
      expect(brief.brand).toBeUndefined();
      expect(task.input.themeOnly).toBe(true);
    }
  }
});

test("Пять контролей, ручные игровые предметы и совместимость режимов", async ({
  page,
}) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(7500);
  await openCreative(page);
  await page
    .getByRole("combobox", { name: "Материал", exact: true })
    .selectOption("pair");
  await page
    .getByRole("checkbox", { name: "Искать бренд в интернете" })
    .uncheck();
  const mask = page.getByRole("checkbox", { name: /Прикрыть логотип/ });
  await mask.check();
  const controls = page.locator(".element-controls");
  await controls.locator("summary").press("Enter");
  await expect(controls.locator("select")).toHaveCount(5);
  for (const name of ["Логотип", "Персонаж", "Объекты", "Фон", "Текст"]) {
    const select = controls.getByRole("combobox", { name, exact: true });
    await expect(select).toHaveValue("auto");
    await expect(select.locator("option")).toHaveText([
      /^Авто/,
      /^Добавить/,
      /^Убрать/,
      /^Сохранить/,
    ]);
  }
  await controls
    .getByRole("combobox", { name: "Логотип", exact: true })
    .selectOption("excluded");
  await expect(mask).toBeDisabled();
  await expect(mask).not.toBeChecked();
  await controls
    .getByRole("combobox", { name: "Персонаж", exact: true })
    .selectOption("required");
  await controls
    .getByRole("combobox", { name: "Фон", exact: true })
    .selectOption("preserve");
  await controls
    .getByRole("combobox", { name: "Текст", exact: true })
    .selectOption("excluded");
  await expect(
    page.getByRole("combobox", {
      name: "Язык текста на креативе",
      exact: true,
    }),
  ).toHaveValue("none");
  const props = controls.getByRole("combobox", {
    name: "Объекты",
    exact: true,
  });
  await props.selectOption("required");
  await controls.getByLabel("Уточнение к объектам").fill("Латунная подставка");
  const intensity = controls.getByRole("slider", { name: /Сила гембла/ });
  await expect(intensity).toHaveValue("50");
  await intensity.press("Home");
  await expect(controls.getByText(/Без азартных предметов/)).toBeVisible();
  await review(page, "controls", ".element-controls[open]");
  const scene = page.locator(".scene-options");
  await scene.locator("summary").press("Enter");
  const games = scene.getByRole("group", { name: "Гембл", exact: true });
  const decor = scene.getByRole("group", { name: "Декор", exact: true });
  await expect(decor.getByLabel("Подарок")).toBeVisible();
  await expect(decor.getByLabel("Монеты")).toHaveCount(0);
  await expect(games.getByRole("checkbox")).toHaveCount(7);
  await games.getByLabel("Монеты").check();
  await games.getByLabel("Слот 777").press("Space");
  await scene.getByLabel("Тигр").check();
  await expect(games.getByLabel("Рулетка")).not.toBeChecked();
  await props.selectOption("excluded");
  await expect(scene.getByLabel("Слот 777")).toHaveCount(0);
  await expect(intensity).toHaveCount(0);
  await props.selectOption("required");
  await expect(games.getByLabel("Слот 777")).toBeChecked();
  await expect(intensity).toHaveValue("0");
  await scene
    .getByRole("combobox", { name: "Деталь на иконке", exact: true })
    .selectOption("sevens");
  await review(page, "motifs");
  const submit = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/api/jobs"),
  );
  await page.getByRole("button", { name: "Запустить", exact: true }).click();
  const res = await submit;
  expect(res.status(), await res.text()).toBe(200);
  const job = await res.json();
  const { items } = await (
    await page.request.get("/api/tasks?job=" + job.id)
  ).json();
  expect(items).toHaveLength(2);
  for (const task of items) {
    const brief = JSON.parse(task.input.prompt);
    expect(brief.elements).toEqual({
      Логотип: "excluded",
      Персонаж: "required",
      Объекты: "required",
      Фон: "preserve",
      Текст: "excluded",
    });
    expect(brief.elementInstructions).toHaveLength(5);
    expect(brief.objects.details).toBe("Латунная подставка");
    expect(brief.gambling.strengthPercent).toBe(0);
    expect(brief.gambling.intensity).toBe("off");
    expect(brief.brandMasking.enabled).toBe(false);
    expect(brief.brandDirection.mark).toMatch(/Omit/);
    expect(brief.creativeText.locale).toBe("none");
    expect(brief.artDirection.subject).toContain("777");
    if (task.kind === "banner")
      expect(brief.artDirection.subject).toContain("tiger");
  }
});

test("Общие параметры изображений из списка применяются к обеим карточкам и сохраняются при повторе", async ({
  page,
}) => {
  test.setTimeout(80000);
  await openCreative(page);
  await page.goto("/#applications");
  const add = page.getByRole("button", {
    name: "Добавить списком",
    exact: true,
  });
  await add.click();
  const dialog = page.getByRole("dialog");
  const list = dialog.getByRole("textbox", { name: "Список приложений" });
  const data = JSON.stringify(
    ["One", "Two"].map((brand) => ({
      brand,
      name: "TEST " + brand,
      theme: "Карта горных троп",
      package: "test.bulk." + brand.toLowerCase(),
    })),
  );
  await list.fill(data);
  const check = (name: RegExp) => dialog.getByRole("checkbox", { name });
  const slider = (name: RegExp) => dialog.getByRole("slider", { name });
  const strength = slider(/Соответствие стилю бренда/);
  const cover = check(/Прикрыть логотип/);
  const omit = check(/Убрать логотип полностью/);
  const mask = slider(/Закрытие логотипа/);
  const stub = check(/Стиль заглушки приложения/);
  const power = slider(/Сила заглушки/);
  const theme = check(/Полностью белая заглушка/);
  const search = check(/Искать бренд в интернете/);
  const locale = dialog.getByRole("combobox", {
    name: "Язык текста на креативе",
  });
  await expect(strength).toHaveValue("65");
  await strength.press("End");
  await locale.selectOption("pt-BR");
  await check(/Подбирать активные/).uncheck();
  await cover.press("Space");
  await mask.press("End");
  await mask.press("ArrowLeft");
  await omit.check();
  await expect(cover).toBeDisabled();
  await expect(mask).toHaveCount(0);
  await omit.uncheck();
  await expect(mask).toHaveValue("85");
  await stub.check();
  await expect(search).toHaveCount(0);
  await expect(dialog.locator(".scene-options")).toHaveCount(0);
  await power.press("Home");
  await expect(power).toHaveValue("0");
  await expect(search).toBeVisible();
  await expect(dialog.locator(".scene-options")).toBeVisible();
  await dialog.locator(".scene-options summary").click();
  await expect(
    dialog.getByText(
      "Разные бренды получают свою палитру, если фирменный стиль не найден.",
    ),
  ).toBeVisible();
  const sameStyle = check(/Единый стиль для партии/);
  await expect(sameStyle).toHaveCount(0);
  await review(page, "mixed-brands");
  const palette = dialog.locator('[name="sceneStyle"]');
  await palette.selectOption("amber");
  await expect(dialog.getByText("Выбранная палитра применяется ко всей партии.")).toBeVisible();
  await palette.selectOption("auto");
  await dialog.locator(".batch-advanced summary").click();
  const common = dialog.locator('select[name="brand_id"]');
  await common.selectOption({ label: "KG999" });
  await expect(sameStyle).toHaveCount(0);
  await list.fill('name,brand\n"One, Inc",KG999\nTwo,');
  await expect(sameStyle).toBeChecked();
  await common.selectOption("");
  await expect(sameStyle).toHaveCount(0);
  await list.fill(data);
  await dialog.locator(".batch-advanced summary").click();
  await expect(
    dialog.getByText(
      "100 % действует, только если найден фирменный стиль, референс или подтверждённый поиск. Иначе студия рисует дизайн по названию.",
    ),
  ).toBeVisible();
  await dialog.getByText("Контроль элементов", { exact: true }).click();
  const gamble = slider(/Сила гембла/);
  await expect(gamble).toHaveValue("50");
  await gamble.press("Home");
  await power.press("End");
  await power.press("ArrowLeft");
  await theme.check();
  await expect(strength).toHaveCount(0);
  await theme.uncheck();
  await check(/^Баннеры$/).uncheck();
  await check(/^Иконки$/).uncheck();
  await expect(strength).toHaveCount(0);
  await check(/^Баннеры$/).check();
  await check(/^Иконки$/).check();
  await expect(power).toHaveValue("95");
  await review(page, "batch-controls", ".creative-fields.for-list");
  await page.setViewportSize({ width: 1440, height: 900 });
  const queued = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" && r.url().endsWith("/api/import-apps"),
  );
  await dialog.getByRole("button", { name: "Запустить для списка" }).click();
  const res = await queued;
  expect(res.status(), await res.text()).toBe(200);
  const { job } = await res.json();
  const { items } = await (
    await page.request.get("/api/tasks?job=" + job.id)
  ).json();
  expect(items).toHaveLength(6);
  for (const item of items) {
    const brief = JSON.parse(item.input.prompt);
    if (item.kind === "metadata") {
      expect(brief.brandStrength).toBeUndefined();
      expect(brief.brandMasking).toBeUndefined();
      expect(brief.appStub).toBeUndefined();
      expect(brief.elements).toBeUndefined();
    } else {
      expect(brief.brandStrength).toBe(100);
      expect(brief.brandMasking).toMatchObject({
        enabled: true,
        coveragePercent: 85,
      });
      expect(brief.appStub).toMatchObject({
        enabled: true,
        strengthPercent: 95,
      });
      expect(brief.gambling).toMatchObject({
        enabled: false,
        strengthPercent: 0,
        intensity: "off",
      });
      expect(brief.creativeText.locale).toBe("pt-BR");
      expect(brief.facts).toContain("горных троп");
      expect(item.input.preparation).toBeUndefined();
    }
  }
  const { settings } = await (
    await page.request.get("/api/job-details?edit=1&job=" + job.id)
  ).json();
  expect(settings).toMatchObject({
    strength: 100,
    appStubPercent: 95,
    gamblePercent: 0,
    brandMaskPercent: 85,
    useBrandRefs: false,
    creativeTextLocale: "pt-BR",
  });
  await page.goto("/#applications");
  await add.click();
  await list.fill(data);
  await omit.check();
  await strength.press("Home");
  await stub.check();
  await power.press("Home");
  await dialog.locator(".batch-advanced summary").click();
  await dialog
    .getByRole("button", { name: "Настроить задание вручную" })
    .click();
  await expect(dialog).toHaveAccessibleName("Пакетное задание");
  await expect(strength).toHaveValue("0");
  await expect(power).toHaveValue("0");
  await expect(cover).toBeDisabled();
  await dialog.locator(".element-controls summary").click();
  await expect(
    dialog.getByRole("combobox", { name: "Логотип", exact: true }),
  ).toHaveValue("excluded");
});

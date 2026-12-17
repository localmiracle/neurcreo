import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import path from "node:path";

async function review(page: Page, view: string) {
  const panel = page.locator(".scene-options[open]");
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
      e.scrollIntoView({ block: "start", behavior: "instant" }),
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

test("Сюжет пары, ручной выбор, панорама и массовая форма", async ({
  page,
}) => {
  test.setTimeout(110000);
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
        package: "test.scene.a" + id,
      },
    ]),
    forGeneration: false,
  });
  await page.goto("/#application/" + apps[0].id + "/creative");
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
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

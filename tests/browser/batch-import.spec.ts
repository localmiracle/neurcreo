import { test, expect } from "@playwright/test";
import path from "node:path";
import { randomUUID } from "node:crypto";

test("Описания и баннеры для всей партии запускаются из одной формы", async ({ page }) => {
  const key = randomUUID().slice(0, 8);
  const headers = { "X-Studio-Request": "1" };
  const post = async (endpoint: string, data: unknown) => {
    const response = await page.request.post("/api/" + endpoint, { headers, data });
    expect(response.status(), await response.text()).toBe(200);
    return response.json();
  };
  await post("register", {
    name: "TEST сотрудник", email: key + "@example.invalid",
    password: "TEST-only-password-456", organization: "TEST партия " + key,
  });
  await post("integrations", {
    provider: "openai", key: "TEST-only", imageModel: "fixture-image", textModel: "fixture-text",
  });
  await page.goto("/#applications");
  await page.getByRole("button", { name: "Закрыть тур", exact: true }).click();
  await page.getByRole("button", { name: "Добавить списком", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Добавить приложения списком" });
  const list = dialog.getByRole("textbox", { name: "Список приложений" });
  const run = dialog.getByRole("button", { name: "Запустить для списка" });
  await expect(list).toBeVisible();
  await expect(run).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Только добавить" })).toBeHidden();
  const [template]=await Promise.all([page.waitForEvent("download"),dialog.getByRole("link",{name:"Скачать шаблон для AI"}).click()]);
  expect(template.suggestedFilename()).toBe("BATCH_APP_IMPORT_AI.md");
  expect(await template.failure()).toBeNull();
  const json=JSON.stringify([{name:"TEST Карта",brand:"TEST Снаряжение",package:"test.batch.map",facts:"Карта"}]);
  await dialog.getByLabel("Загрузить файл").setInputFiles({name:"apps.json",mimeType:"application/json",buffer:Buffer.from(json)});
  await expect(list).toHaveValue(json);
  for (const [width,height] of [[1920,1080],[1440,900],[1280,800],[1024,768],[390,844]]) {
    await page.setViewportSize({width,height});
    expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    if(process.env.MOCKUP_CAPTURES) await page.screenshot({path:path.join(process.env.MOCKUP_CAPTURES,"json-"+width+".png")});
  }
  await page.setViewportSize({width:1440,height:900});
  const content = "Название\tБренд\tPackage ID\tФакты\tЛокали\n" +
    "TEST Карта\tTEST Снаряжение\ttest.batch.map\tОтображение маршрутов\tru-RU\n" +
    "TEST Каталог\tTEST Библиотека\ttest.batch.books\tПоиск книг\tru-RU";
  await dialog.getByLabel("Загрузить файл").setInputFiles({
    name: "apps.tsv", mimeType: "text/tab-separated-values", buffer: Buffer.from(content),
  });
  await expect(list).toHaveValue(content);
  const languages = dialog.getByRole("combobox", { name: "Языки карточек и описаний" });
  await languages.selectOption("en-US");
  await languages.selectOption("pt-BR");
  await dialog.getByRole("button", { name: /Убрать язык.*pt-BR/ }).press("Enter");
  await expect(languages).toBeFocused();
  await languages.selectOption("es-419");
  for (const name of ["Описания", "Баннеры", "Иконки"])
    await expect(dialog.getByRole("checkbox", { name })).toBeChecked();
  const search=dialog.getByRole("checkbox",{name:"Искать бренд в интернете"});
  await expect(search).toBeChecked();
  await search.uncheck();
  await dialog.locator(".scene-options summary").click();
  await dialog.getByLabel("Палитра и свет").selectOption("frost");
  await dialog.getByRole("checkbox",{name:"Колпак шута"}).check();
  await dialog.locator(".scene-options summary").click();
  const icons = dialog.getByRole("checkbox", { name: "Иконки" });
  await icons.focus();
  await icons.press("Space");
  await expect(icons).not.toBeChecked();
  await dialog.getByLabel(/Намерения пользователя/).fill("Найти по названию");
  await dialog.getByRole("checkbox",{name:"Добавить дисклеймер 18+"}).check();
  const queued = page.waitForResponse((response) =>
    response.request().method() === "POST" && response.url().endsWith("/api/import-apps"),
  );
  await run.click();
  const response = await queued;
  expect(response.status(), await response.text()).toBe(200);
  const { job } = await response.json();
  expect(job.tasks).toBe(6);
  const details = await page.request.get("/api/tasks?job=" + job.id);
  expect(details.ok()).toBe(true);
  const rows = (await details.json()).items;
  for (const task of rows) {
    if (task.kind === "metadata") {
      expect(JSON.parse(task.input.prompt).userIntents).toContain("Найти по названию");
      expect(task.input.disclaimer).toBe(task.input.locale==="en-US" ? "18+. For adults only." : "18+. Solo para adultos.");
      expect(task.input.description.minOccurrences).toBe(2);
    } else {
      expect(task.input.disclaimer).toBeUndefined();
      expect(JSON.parse(task.input.prompt).artDirection.finish).toContain("Glacial");
      expect(JSON.parse(task.input.prompt).artDirection.subject).toContain("jester cap");
      expect(task.input.preparation.reason).toBe("disabled");
      expect(task.input.prompt).not.toContain("Отображение маршрутов");
      expect(task.input.prompt).not.toContain("Поиск книг");
    }
  }
  const taskLocales = rows
    .filter((task: { kind: string }) => task.kind === "metadata")
    .map((task: { input: { locale: string } }) => task.input.locale);
  expect(taskLocales.sort()).toEqual(["en-US", "en-US", "es-419", "es-419"]);
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Пакетное задание" })).toBeHidden();
  await expect(page).toHaveURL(/#automation$/);
});

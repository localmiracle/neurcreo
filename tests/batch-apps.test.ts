import assert from "node:assert/strict";
import test from "node:test";
import { batchRows } from "../server/batch-apps";

test("JSON-массив приложений разбирается по шаблону", () => {
  const rows = batchRows(
    JSON.stringify([
      {
        name: "Chicken Road: Flame Strike",
        brand: "Chicken Road",
        package: "com.flamegold.doublestrike",
        facts: "Огненная лава, расплавленная арена",
        locales: "en-US",
      },
      {
        название: "Ice Fishing: Alpine Catch",
        бренд: "Ice Fishing",
        package_id: "com.alpineemerald.luckydraw",
        тема: "Альпийские вершины",
      },
    ]),
    40,
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, "Chicken Road: Flame Strike");
  assert.equal(rows[0].brand, "Chicken Road");
  assert.equal(rows[0].package, "com.flamegold.doublestrike");
  assert.equal(rows[0].facts, "Огненная лава, расплавленная арена");
  assert.deepEqual(rows[0].locales, ["en-US"]);
  assert.equal(rows[1].name, "Ice Fishing: Alpine Catch");
  assert.equal(rows[1].brand, "Ice Fishing");
  assert.equal(rows[1].package, "com.alpineemerald.luckydraw");
  assert.equal(rows[1].facts, "Альпийские вершины");
  assert.deepEqual(rows[1].locales, ["en-US"]);
  assert.equal(rows[1].explicitLocales, false);
});

test("Обёртка apps и таблица с темой тоже работают", () => {
  const wrapped = batchRows(
    JSON.stringify({
      apps: [
        {
          app_name: "Betano: Crown Strike",
          assigned_brand: "Betano",
          package: "com.yellowcrown.triplestar",
          theme_description: "Королевский дворец",
        },
      ],
    }),
    40,
  );
  assert.equal(wrapped[0].name, "Betano: Crown Strike");
  assert.equal(wrapped[0].brand, "Betano");
  assert.equal(wrapped[0].facts, "Королевский дворец");

  const table = batchRows(
    "Название\tБренд\tPackage ID\tТема\tЛокали\n" +
      "App One\tBrand One\tcom.one.app\tТема один\ten-US",
    40,
  );
  assert.equal(table[0].facts, "Тема один");
  assert.equal(table[0].package, "com.one.app");
});

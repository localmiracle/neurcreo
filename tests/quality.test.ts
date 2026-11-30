import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate, similarity, phrase, tokens } from "../server/quality";
import { coverCrop } from "../vendor/brand-helper/crop";
import { appInput } from "../lib/schema";
const weights = {
  semantic: 25,
  facts: 20,
  natural: 20,
  unique: 15,
  locale: 10,
  technical: 10,
};
test("Лимиты считаются по Unicode отдельно от эвристик", () => {
  const q = evaluate(
    {
      title: "🟢".repeat(30),
      short: "Коротко",
      full: "Тестовая функция",
      clarifications: [],
    },
    "",
    "",
    "".split("").map(() => ({ id: "", name: "", full: "" })),
    weights,
    1,
  );
  assert.equal(q.issues.length, 0);
  assert.equal(q.partial, true);
  assert.equal(q.components.find((c) => c.key === "facts")?.points, null);
  assert.ok(q.available < 100);
  const invalid = evaluate(
    {
      title: "🟢".repeat(31),
      short: "",
      full: "Случайная фраза",
      clarifications: ["Сверить функцию"],
    },
    "",
    "фраза",
    [],
    weights,
    1,
  );
  assert.equal(invalid.issues.length, 4);
});
test("Нормализованный хеш, фрагменты и плотность словосочетания", () => {
  assert.equal(phrase(tokens("Поиск книг, поиск книг."), "поиск книг"), 2);
  const s = similarity("Поиск новых книг.", "поиск новых книг");
  assert.ok(s.exact);
  assert.equal(s.jaccard, 1);
  assert.deepEqual(s.fragments, ["поиск новых книг"]);
  assert.equal(similarity("", "").exact, false);
});
test("Геометрия баннера и нормализация локали", () => {
  assert.deepEqual(coverCrop(1024, 1024, 1024, 500), {
    left: 0,
    top: 262,
    width: 1024,
    height: 500,
  });
  const app = appInput.parse({
    brand_id: "1aaccc56-48f3-4ae5-8792-78d5bbd89ee0",
    name: "Тест",
    package: "org.example",
    facts: "Факт",
    locales: ["en-us", "en-US"],
  });
  assert.deepEqual(app.locales, ["en-US"]);
});

test("Фразы считаются отдельно по полям, повторы ключей не завышают покрытие", () => {
  const q = evaluate(
    {
      title: "Карты",
      short: "Мой маршрут",
      full: "Маршрут по городу. Маршрут по парку.",
      clarifications: [],
    },
    "маршрут, МАРШРУТ, маршрут по, Карты, !!!",
    "",
    [],
    weights,
    1,
  );
  assert.equal(q.fullWords, 6);
  assert.deepEqual(
    q.keywords.map((k) => [k.titleHits, k.shortHits, k.hits, k.density]),
    [
      [0, 1, 2, 33.33],
      [0, 0, 2, 66.67],
      [1, 0, 0, 0],
    ],
  );
  assert.equal(similarity("…", "!").exact, false);
});

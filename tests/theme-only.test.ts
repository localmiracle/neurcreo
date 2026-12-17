import test from "node:test";
import assert from "node:assert/strict";
import { batchMissingFacts } from "../server/batch-apps";
import { verifiedTheme, themeOnlyBrief } from "../server/theme-only";
import { generate } from "../server/providers";

test("Тема без названия, бренда, ссылок и package ID, с учётом вариантов написания", () => {
  const theme = (s: string) =>
    verifiedTheme(s, "KG999 Splash Tackle", "KG999", "com.test.fishing");
  assert.equal(
    theme(
      "ＫＧ９９９ Splash Tackle · KG-999 — Удочка на берегу озера. https://test.example/?kg999 com.test.fishing",
    ),
    "Удочка на берегу озера.",
  );
  assert.equal(theme("Карта походов без казино"), "Карта походов");
  assert.equal(theme("Fishing journal without gambling"), "Fishing journal");
  assert.equal(
    verifiedTheme("Трекер походов", "TEST", "A+(Z)", "com.test.maps"),
    "Трекер походов",
  );
  assert.equal(
    verifiedTheme(
      "КГ 999, Трекер походов",
      "КГ-999 Лес",
      "КГ-999",
      "com.test.maps",
    ),
    "Трекер походов",
  );
  for (const s of [
    "",
    batchMissingFacts,
    "KG999",
    "KG-999",
    "https://example.test/",
  ])
    assert.throws(() => theme(s), /нет темы/);
  for (const s of [
    "Казино",
    "Ставки на спорт",
    "Online betting",
    "Турниры по покеру",
  ])
    assert.throws(() => theme(s), /азартная тематика/);
});

test("Разные планы для пары, единое оформление для каждого из восьми вариантов", () => {
  const treatments = new Set<string>();
  for (let i = 0; i < 8; i++) {
    const icon = themeOnlyBrief("TEST", "icon", 512, 512, i);
    const banner = themeOnlyBrief("TEST", "banner", 1024, 500, i);
    assert.equal(icon.treatment, banner.treatment);
    assert.notEqual(icon.composition, banner.composition);
    treatments.add(icon.treatment);
  }
  assert.equal(treatments.size, 8);
});

test("Gemini · режим темы передаёт только текст и отклоняет несовместимые исходники", async () => {
  const saved = globalThis.fetch;
  const requests: string[] = [];
  const request = {
    kind: "icon",
    themeOnly: true,
    provider: "gemini" as const,
    model: "fixture-image",
    locale: "",
    refs: [],
    width: 512,
    height: 512,
    prompt: JSON.stringify(
      themeOnlyBrief("Рассвет над горами", "icon", 512, 512, 0),
    ),
  };
  try {
    globalThis.fetch = async (_, init) => {
      requests.push(String(init?.body));
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from("TEST").toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      });
    };
    await generate(request, "TEST-only");
    assert.match(requests[0], /Рассвет над горами/);
    assert.match(requests[0], /No branding/);
    assert.doesNotMatch(
      requests[0],
      /brandDirection|referenceRoles|inlineData|appStub|brandMasking/,
    );
    for (const extra of [
      { webLogo: Buffer.from("TEST") },
      { source: "TEST" },
      { maskKey: "TEST" },
      { refs: [{ id: "TEST", key: "TEST", mime: "image/png" }] },
    ]) {
      await assert.rejects(
        generate({ ...request, ...extra }, "TEST-only"),
        /исходники и референсы/,
      );
    }
    assert.equal(requests.length, 1);
  } finally {
    globalThis.fetch = saved;
  }
});

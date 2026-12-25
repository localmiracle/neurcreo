import test from "node:test";
import { importBrandCount } from "../lib/batch-preview";
import assert from "node:assert/strict";
import {
  countries,
  accentProps,
  gambleProps,
  effectiveScene,
  gambleIntensity,
  hardGambleMotifs,
  isHardGamble,
  sceneForApp,
  sceneSchema,
  sceneSettings,
  sharedStyleDefault,
} from "../lib/creative-scene";
import { sceneBrief, type SceneContext } from "../server/creative-scene";

const base: SceneContext = {
  seed: 0,
  types: ["icon", "banner"],
  controls: {},
  appIndex: 0,
  customObjects: false,
};

test("Автоподбор для 40 приложений держит палитру и чередует сцены, включая типографику", () => {
  const banners = Array.from({ length: 40 }, (_, appIndex) =>
    sceneBrief({ ...base, appIndex }, "banner", 0, true)!,
  );
  assert.equal(new Set(banners.map((b) => b.finish)).size, 1);
  assert.equal(new Set(banners.map((b) => b.subject)).size, 13);
  for (let i = 1; i < banners.length; i++)
    assert.notEqual(banners[i].subject, banners[i - 1].subject);
  assert.ok(banners.every((b) => !b.accent));
  const icons = Array.from(
    { length: 8 },
    (_, i) => sceneBrief(base, "icon", i, true)?.subject,
  );
  assert.equal(new Set(icons).size, 8);
  for (const subject of icons) {
    assert.doesNotMatch(String(subject), /slot machine|roulette wheel|777/);
  }
  assert.deepEqual(sceneBrief(base, "banner", 0, true), banners[0]);
  assert.notEqual(
    sceneBrief({ ...base, seed: 1 }, "banner", 0, true)?.subject,
    banners[0].subject,
  );
  const settings = sceneSettings({ shared: false });
  assert.notEqual(
    sceneBrief({ ...base, settings, appIndex: 1 }, "icon", 0, true)?.finish,
    banners[0].finish,
  );
  assert.equal(
    sceneBrief({ ...base, appIndex: 1 }, "icon", 0, true)?.finish,
    banners[1].finish,
  );
  assert.notEqual(
    sceneBrief(
      { ...base, mixedBrands: true, brandIndex: 1 },
      "icon",
      0,
      true,
    )?.finish,
    banners[0].finish,
  );
  assert.equal(
    sceneBrief(
      { ...base, mixedBrands: true, brandIndex: 0, appIndex: 4 },
      "icon",
      0,
      true,
    )?.finish,
    banners[0].finish,
  );
  assert.notEqual(
    sceneBrief(base, "icon", 0, true)?.composition,
    banners[0].composition,
  );
});

test("Профиль, библиотека и найденный стиль сохраняют приоритет. Запреты действуют на постановку сцены", () => {
  const known = sceneBrief(base, "banner", 0, false);
  assert.equal(known?.subject, undefined);
  assert.equal(known?.finish, undefined);
  assert.equal(
    sceneBrief({ ...base, customObjects: true }, "banner", 0, true)?.subject,
    undefined,
  );
  const hidden = sceneBrief(
    {
      ...base,
      controls: { Персонаж: "excluded" },
      settings: sceneSettings({ motifs: ["sevens", "tiger", "woman", "man"] }),
    },
    "banner",
    0,
    true,
  );
  assert.match(hidden!.subject!, /777/);
  assert.doesNotMatch(JSON.stringify(hidden), /tiger|woman|host/);
  assert.doesNotMatch(hidden!.composition, /premiere-night/);
  const only = sceneBrief(
    { ...base, settings: sceneSettings({ minimal: true }) },
    "icon",
    0,
    true,
  );
  assert.match(only!.subject!, /wordmark alone/);
  assert.doesNotMatch(JSON.stringify(only), /777|cards|coins|tiger/);
  const coins = sceneBrief(
    { ...base, settings: sceneSettings({ motifs: ["coins"] }) },
    "banner",
    0,
    true,
  );
  assert.match(coins!.subject!, /coins/);
  assert.doesNotMatch(JSON.stringify(coins), /tiger|slot|roulette|777/);
  assert.ok(hardGambleMotifs.every(isHardGamble));
  assert.ok(gambleProps.includes("coins"));
  assert.equal(new Set([...accentProps, ...gambleProps]).size, 12);
  const forced = sceneBrief(
    {
      ...base,
      settings: sceneSettings({ motifs: ["sevens"] }),
    },
    "icon",
    0,
    true,
  );
  assert.match(forced!.subject!, /777/);
});

test("Явный выбор сохраняется при нахождении бренда. Регион появляется один раз, флаг по отдельному выбору", () => {
  for (const fallback of [true, false]) {
    const context = {
      ...base,
      types: ["icon", "banner", "screenshot"],
      settings: sceneSettings({
        country: "BR",
        motifs: ["gift", "pilot", "plane"],
        style: "ruby",
      }),
    };
    const shots = context.types.flatMap((k) =>
      [0, 1, 2].map((v) => sceneBrief(context, k, v, fallback)!),
    );
    assert.equal(shots.filter((s) => s.accent).length, 1);
    assert.match(shots[6].accent!, /Brazil.*No flags/);
    assert.match(shots[0].subject!, /gift/);
    assert.doesNotMatch(shots[0].subject!, /pilot/);
    assert.match(shots[3].subject!, /gift.*pilot/);
    assert.ok(shots.every((s) => s.finish === shots[0].finish));
    const pano = sceneBrief(
      {
        ...context,
        settings: { ...context.settings, flag: true },
        types: ["mockup"],
      },
      "mockup",
      0,
      false,
    );
    assert.match(pano!.accent!, /single small accurate national flag/);
  }
  assert.equal(sceneBrief(base, "mockup", 0, false), undefined);
});

test("Область применения, совместимость и проверка входных данных сюжета", () => {
  assert.equal(new Set(countries).size, 249);
  for (const invalid of [
    { flag: true },
    { country: "ZZ" },
    { country: "ru-RU" },
    { style: "custom" },
    { motifs: ["other"] },
    { motifs: ["man", "man"] },
    { motifs: ["man", "cards", "woman", "plane", "gift"] },
    { minimal: true, motifs: ["cards"] },
    { byApp: { bad: {} } },
  ]) {
    assert.equal(sceneSchema.safeParse(invalid).success, false);
  }
  const first = "04cc0e3c-dbd8-482f-b20a-1e4685b58701",
    second = "2777be3a-8b78-40f4-909a-03202ec9ddf1";
  const config = sceneSchema.parse({
    style: "frost",
    motifs: ["coins"],
    byApp: {
      [first]: { country: "BR", flag: true, motifs: ["tiger", "chips"] },
      [second]: { motifs: ["gift"] },
    },
  });
  const valid = effectiveScene(
    config,
    { Персонаж: "excluded", Фон: "excluded" },
    false,
    [first],
  );
  assert.deepEqual(Object.keys(valid.byApp!), [first]);
  assert.deepEqual(sceneForApp(valid, first), {
    style: "frost",
    shared: true,
    flag: false,
    country: "",
    motifs: ["chips"],
    minimal: false,
  });
  assert.deepEqual(sceneForApp(valid, second).motifs, ["coins"]);
  assert.deepEqual(
    effectiveScene(config, { Объекты: "excluded" }, false).motifs,
    [],
  );
  assert.equal(
    effectiveScene(
      sceneSettings({ minimal: true }),
      { Логотип: "excluded" },
      false,
    ).minimal,
    false,
  );
});

test("Сила гембла меняет автоподбор и заметность игровых предметов", () => {
  assert.equal(gambleIntensity(0), "off");
  assert.equal(gambleIntensity(20), "light");
  assert.equal(gambleIntensity(50), "medium");
  assert.equal(gambleIntensity(80), "strong");
  const casino = /coins|cards|chips|dice|playing cards|casino chips/i;
  const quiet = Array.from({ length: 40 }, (_, appIndex) =>
    sceneBrief({ ...base, appIndex, gamblePercent: 0 }, "banner", 0, true)!,
  );
  assert.ok(quiet.every((brief) => !casino.test(String(brief.subject || ""))));
  const light = Array.from({ length: 40 }, (_, appIndex) =>
    sceneBrief({ ...base, appIndex, gamblePercent: 20 }, "banner", 0, true)!,
  );
  assert.ok(
    light.every(
      (brief) =>
        !/cards|chips|dice|playing cards|casino chips/i.test(
          String(brief.subject || ""),
        ),
    ),
  );
  assert.ok(
    light.some((brief) => /small softly visible.*coins/i.test(String(brief.subject))),
  );
  const strong = Array.from({ length: 40 }, (_, appIndex) =>
    sceneBrief({ ...base, appIndex, gamblePercent: 90 }, "banner", 0, true)!,
  );
  assert.ok(strong.every((brief) => casino.test(String(brief.subject || ""))));
  assert.ok(
    strong.every((brief) =>
      /prominent clearly visible/.test(String(brief.subject || "")),
    ),
  );
  const explicit = sceneBrief(
    {
      ...base,
      gamblePercent: 0,
      settings: sceneSettings({ motifs: ["chips"] }),
    },
    "banner",
    0,
    true,
  );
  assert.match(explicit!.subject!, /chips/);
});

test("Неизвестный бренд · автоподбор для пары не возвращает игровые автоматы через постановку сцены", () => {
  for (const appIndex of Array.from({ length: 40 }, (_, i) => i)) {
    for (let i = 0; i < 8; i++) {
      const c = { ...base, appIndex, seed: 207 };
      const icon = sceneBrief(c, "icon", i, true)!;
      const banner = sceneBrief(c, "banner", i, true)!;
      assert.doesNotMatch(
        JSON.stringify([icon, banner]),
        /slot|777|roulette|reels|cabinet|spinning wheel/i,
      );
      assert.equal(icon.finish, banner.finish);
      if (icon.subject?.includes(": ")) {
        const detail = icon.subject.split(": ")[1].replace(/\.$/, "");
        assert.ok(banner.subject?.includes(detail));
      }
    }
  }
  for (const [motif, expected] of [
    ["reels", /slot reel/],
    ["roulette", /roulette wheel/],
    ["sevens", /777/],
  ] as const) {
    const c = { ...base, settings: sceneSettings({ motifs: [motif] }) };
    for (const kind of ["icon", "banner"]) {
      assert.match(sceneBrief(c, kind, 0, true)!.subject!, expected);
      const hidden = sceneBrief(
        { ...c, controls: { Объекты: "excluded" } },
        kind,
        0,
        true,
      );
      assert.doesNotMatch(JSON.stringify(hidden), expected);
    }
  }
});

test("Счётчик брендов в списке отличает одну марку от разных", () => {
  assert.equal(sharedStyleDefault(1), true);
  assert.equal(sharedStyleDefault(2), false);
  assert.equal(importBrandCount(""), 0);
  assert.equal(importBrandCount("Winpkr: Karak Blaze\nK9bet: Nile"), 2);
  assert.equal(
    importBrandCount("Winpkr: Karak Blaze\nWinpkr: Nile Crown"),
    2,
  );
  assert.equal(
    importBrandCount(
      JSON.stringify([
        { name: "Winpkr: Karak Blaze", brand: "Winpkr" },
        { name: "Winpkr: Nile Crown", brand: "Winpkr" },
      ]),
    ),
    1,
  );
  assert.equal(
    importBrandCount(
      JSON.stringify([
        { name: "Winpkr: Karak Blaze", brand: "Winpkr" },
        { name: "K9bet: Nile", brand: "K9bet" },
      ]),
    ),
    2,
  );
  assert.equal(importBrandCount("Winpkr\nK9bet", "Shared"), 1);
  assert.equal(importBrandCount('name,brand\n"One, Inc",Tiger\nTwo,tiger'), 1);
  assert.equal(importBrandCount("Название\tБренд\nOne\tTiger\nTwo\t"), 2);
  assert.equal(importBrandCount("name;brand\nA;One\nB;Two", "Shared"), 2);
  const list = JSON.stringify({ apps: [
    { appName: "A", assignedBrand: "Tiger" }, { title: "B" },
  ] });
  assert.equal(importBrandCount(list, "Tiger"), 1);
  assert.equal(importBrandCount(list, "Other"), 2);
  assert.equal(importBrandCount("[{"), 0);
});

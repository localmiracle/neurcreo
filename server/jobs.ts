import { brandPlan, direction, displayBrand, elementInstructions, type Preparation } from "./brand-direction";
import { sceneBrief, type SceneContext } from "./creative-scene";
import { effectiveScene, gambleIntensity, sceneForApp, sceneSettings, sharedStyleDefault } from "../lib/creative-scene";
import { normalizeThemeOnly, verifiedTheme, themeOnlyBrief } from "./theme-only";
import { recoveryFor } from "./image-failures";
import { researchBrand } from "./brand-search";
import { ageNote, isTemporaryPackage, packageCount, withoutNotice, withNotice } from "../lib/listing-options";
import { listingGuidance } from "../lib/aso-guidance";
import { embed } from "./embeddings";
import { reserve } from "./budget";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  db,
  json,
  check,
  permit,
  roles,
  application,
  brand,
  material,
  audit,
  type Tx,
  type Actor,
} from "./db";
import { taskInput, presetSizes, listing } from "../lib/schema";
import {
  capabilities,
  connection,
  generate,
  imageQuality,
  analyzeLanguage,
  VendorError,
  type RequestData,
  type Provider,
} from "./providers";
import { imageFile, bytes } from "./storage";
import {
  backdropPrompt,
  composeMockups,
  conceptPrompt,
  frameInstruction,
} from "./mockup";
import { saveMaterial, report, bumpBrand } from "./materials";
import { hash } from "./auth";
type VisualReference = {
  id: string;
  role: string;
  priority?: number;
  rights?: string;
};
function referenceGuide(
  refs: VisualReference[],
  source?: string,
  webLogo = false,
) {
  const roles: (VisualReference & { source: string; use: string })[] = refs.map(
    ({ id, role, priority, rights }) => ({
      id,
      role,
      priority,
      rights,
      source: id === source ? "original" : "library",
      use:
        id === source
          ? "Base image to edit. Respect its layout and the supplied mask."
          : role === "logo"
            ? "Brand master. Reproduce the complete artwork, custom glyph shapes, spacing, proportions and colors as a single unit. Do not retype it or imitate it with a different font."
            : "Supporting style reference only. Ignore unrelated subjects, labels, logos and interface elements.",
    }),
  );
  if (webLogo)
    roles.splice(source ? 1 : 0, 0, {
      id: "brand-reference",
      role: "logo",
      source: "web",
      use: "Reproduce the supplied logo intact as a single unit. Preserve the precise letterforms, colors, embedded details, outlines and relative sizes. Do not typeset a replacement. Integrate the scene around it.",
    });
  return roles.map((role, i) => ({ image: i + 1, ...role }));
}

export async function enqueue(t: Tx, a: Actor, raw: unknown) {
  permit(a, roles.operate);
  const x = taskInput.parse(raw);
  normalizeThemeOnly(x);
  if (x.elements["Логотип"] === "excluded") x.obscureBrandMark = false;
  if (!x.themeOnly && x.creativeTextLocale === "none" && ["required","preserve"].includes(x.elements["Текст"]))
    x.elements["Текст"] = "excluded";
  const stubEnabled = x.appStubStyle && x.appStubPercent > 0;
  const gamblePercent =
    stubEnabled || x.elements["Объекты"] === "excluded" ? 0 : x.gamblePercent;
  x.gamblePercent = gamblePercent;
  if (x.scene) x.scene = stubEnabled ? undefined :
    effectiveScene(x.scene, x.elements, x.types.includes("mockup"), x.apps);
  if (x.expectedWebLogoHash) check(
    x.searchBrand && !stubEnabled && !x.source && x.elements["Логотип"] !== "excluded" &&
    x.apps.length===1 && x.types.every(kind=>kind==="icon" || kind==="banner"),
    422, "Для закреплённого логотипа выберите одно приложение и включите поиск без заглушки.",
  );
  await t`select id from organizations where id=${a.org_id} for update`;
  const [exists] =
    await t`select j.id,j.author,v.id is not null as visible from jobs j
      left join visible_jobs v on v.id=j.id where j.org_id=${a.org_id} and j.request_key=${x.requestKey}`;
  if (exists) {
    check(exists.visible && exists.author === a.id, 409, "Не удалось повторить запуск задания");
    return { id: exists.id };
  }
  const [org] =
    await t`select daily_tasks from organizations where id=${a.org_id}`;
  const [used] =
    await t`select count(*)::int as n from tasks join jobs j on j.id=job_id where j.org_id=${a.org_id} and tasks.created_at>=date_trunc('day',now())`;
  const available = await capabilities(t, a);
  const search = available.find(p => p.provider === "openai" && p.text);
  const cap = available.find((p) => p.provider === x.provider)!;
  const [job] =
    await t`insert into jobs(org_id,author,request_key,name) values(${a.org_id},${a.id},${x.requestKey},${x.types.join(" + ")}) returning id`;
  const requestedLocales = x.addMissingLocales && x.locales
    ? x.types.includes("metadata") ? x.locales : x.types.includes("mockup") ? x.locales.slice(0, 1) : []
    : [];
  const needsImages = x.types.some(kind =>
    !["metadata","quality","nlp","embedding","intent-analysis","visual-check","mockup"].includes(kind));
  const useAuto = needsImages && x.useBrandRefs && !x.refs.length;
  const appIds = [...new Set(x.apps)];
  // Keep the first-seen order for palette selection. Reuse each scoped, locked row.
  const apps = [];
  const brandIndices = new Map<string, number>();
  for (const appId of appIds) {
    const app = await application(t, a, appId, true);
    apps.push(app);
    if (!brandIndices.has(app.brand_id)) brandIndices.set(app.brand_id, brandIndices.size);
  }
  const mixedBrands = !sharedStyleDefault(brandIndices.size);
  if (!x.themeOnly && !stubEnabled && needsImages) {
    if (!x.scene) x.scene = effectiveScene(sceneSettings(), x.elements, x.types.includes("mockup"), appIds);
    if (mixedBrands) x.scene.shared = false;
  }
  let n = 0;
  for (const [appIndex, app] of apps.entries()) {
    const appId = app.id;
    const sceneContext: SceneContext = {
      settings: x.scene ? sceneForApp(x.scene, appId) : undefined,
      seed: parseInt(x.requestKey.slice(0, 8), 16), appIndex,
      brandIndex: brandIndices.get(app.brand_id),
      mixedBrands,
      types: x.types, controls: x.elements,
      customObjects: !!x.objectDetails && !!x.elements["Объекты"] && x.elements["Объекты"] !== "auto",
      gamblePercent,
    };
    const customSubject = !!(sceneContext.settings?.minimal || sceneContext.settings?.motifs.length || sceneContext.customObjects);
    const b = await brand(t, a, app.brand_id);
    const addedLocales = requestedLocales.filter((code) => !app.locales.includes(code));
    if (addedLocales.length) {
      const languages = [...app.locales, ...addedLocales];
      check(languages.length <= 40, 422, "В карточке «" + app.name + "» можно сохранить до 40 языков");
      await t`update applications set locales=${languages},updated_at=now()
        where id=${app.id} and org_id=${a.org_id}`;
      app.locales = languages;
      await audit(t, a, "app.updated", app.name, { id: app.id, addedLocales });
    }
    const theme = x.themeOnly ? verifiedTheme(app.facts, app.name, b.name, app.package) : undefined;
    const docs = x.themeOnly && !x.types.includes("metadata") ? [] :
      await t`select id,version,title,category,source,left(body,2500) body from visible_knowledge where org_id=${a.org_id} and enabled and (brand_id is null or brand_id=${b.id}) and category not in ('Гипотеза','Наблюдение') order by brand_id nulls last,title limit 5`;
    // A real brand mark takes priority over decorative references. Only consider
    // the latest revision of each series, so a disabled revision stays disabled.
    const auto = !useAuto || !cap.imageInput || (!cap.multi && x.source) ? [] :
      await t`select * from (select distinct on(series) * from visible_materials
        where org_id=${a.org_id} and brand_id=${b.id}
          and ((app_id is null and kind in ('reference','icon','banner','logo'))
            or (app_id=${app.id} and kind='reference'))
        order by series,version desc) r
        where coalesce((payload->>'enabled')::boolean,true)
        order by case when kind='logo' or lower(payload->>'role') in ('logo','логотип') then 0
                      when kind='reference' then 1 when kind='icon' then 2 else 3 end,
                 coalesce((payload->>'priority')::int,0) desc,created_at desc,id
        limit ${cap.multi ? 4 : 1}`;
    const selected = needsImages && x.refs.length
      ? await Promise.all(x.refs.map((id) => material(t, a, id)))
      : x.useBrandRefs
        ? auto
        : [];
    for (const r of selected)
      check(
        r.brand_id === b.id &&
          r.kind !== "metadata" &&
          r.payload.enabled !== false &&
          (r.kind === "reference" ||
            r.kind === "icon" ||
            r.kind === "banner" ||
            r.kind === "logo" ||
            r.status === "approved" ||
            r.app_id === appId),
        422,
        "Недоступный референс для этого бренда",
      );
    const source = x.source ? await material(t, a, x.source) : null;
    if (source)
      check(
        source.brand_id === b.id && (!source.app_id || source.app_id === appId),
        422,
        "Исходник другого приложения",
      );
    let maskKey: string | undefined;
    if (x.mask) {
      check(
        source && x.provider === "openai" && cap.masks,
        422,
        "Модель или исходник не поддерживают маску",
      );
      const [mask] =
        await t`select object_key from edit_masks where org_id=${a.org_id} and source_id=${source.id} and id=${x.mask}`;
      check(mask, 404, "Маска не найдена");
      maskKey = mask.object_key;
    }
    const generated = new Map<string, string[]>();
    for (const kind of [...new Set(x.types)].sort(
      (a, b) => Number(b === "metadata") - Number(a === "metadata"),
    )) {
      const text = kind === "metadata",
        analysis = kind === "reference-analysis",
        local = kind === "quality" || kind === "nlp",
        embedding = kind === "embedding",
        intent = kind === "intent-analysis",
        visualCheck = kind === "visual-check",
        mockup = kind === "mockup",
        visual =
          !text &&
          !local &&
          !analysis &&
          !embedding &&
          !intent &&
          !visualCheck &&
          !mockup;
      if (a.role === "designer")
        check(
          visual || mockup || visualCheck || analysis || embedding,
          403,
          "Требуется роль ASO",
        );
      if (a.role === "aso")
        check(
          !visual && !mockup && !analysis && !visualCheck,
          403,
          "Требуется роль дизайнера",
        );
      if (mockup) {
        check(
          cap?.image && cap.text,
          409,
          "Подключите провайдера с текстовой и графической моделью",
        );
        const panels = x.count;
        check(panels >= 3 && panels <= 5, 422, "Выберите 3–5 слайдов");
        const selectedScreens = [...new Set(x.screens)];
        check(
          selectedScreens.length === 0 || selectedScreens.length === panels,
          422,
          "Выберите по одному скриншоту на слайд или запустите концепт",
        );
        const chosen = await Promise.all(selectedScreens.map((id) => material(t, a, id)));
        for (const m of chosen)
          check(
            m.brand_id === b.id && m.app_id === appId &&
              m.kind === "screenshot" && m.payload.source === "upload" &&
              m.payload.key && Number(m.payload.height) > Number(m.payload.width),
            422,
            "Нужны загруженные вертикальные скриншоты этого приложения",
          );
        check(
          ++n <= 200 && used.n + n <= org.daily_tasks,
          422,
          "Превышен лимит заданий рабочего пространства",
        );
        const screens = chosen.map((m) => ({
          id: m.id,
          key: m.payload.key,
          mime: m.payload.mime,
          name: m.name,
        }));
        const loc = (x.locales || app.locales)[0];
        check(app.locales.includes(loc), 422, "Добавьте локаль в приложение");
        await t`insert into tasks(job_id,app_id,kind,input) values(${job.id},${appId},'mockup',${json({
          kind: "mockup",
          provider: x.provider,
          model: cap.imageModel,
          imageQuality: imageQuality(x.provider, cap.imageModel),
          textModel: cap.textModel,
          panels,
          note: x.prompt,
          artDirection: sceneBrief(sceneContext,"mockup",0,false),
          facts: app.facts,
          app: app.name,
          brand: b.name,
          locale: loc,
          profile: {
            style: b.profile.style,
            colors: b.profile.colors,
            tone: b.profile.tone,
          },
          screens,
          refs: screens,
          brandId: b.id,
          brandVersion: b.version,
          review: x.review,
          reserveUSD: cap.reserveUSD,
          rates: [cap.inputPrice, cap.outputPrice],
        })})`;
        continue;
      }
      if (kind === "nlp")
        check(
          available.find((p) => p.provider === "nlp")?.connected,
          409,
          "Подключите Google NLP в настройках",
        );
      if (intent)
        check(source?.kind === "metadata", 422, "Выберите версию метаданных");
      if (embedding) {
        check(source, 422, "Выберите версию материала");
        check(
          cap.connected &&
            cap.embeddingModel &&
            (source.kind === "metadata" || x.provider === "gemini"),
          409,
          "Настройте совместимую модель embeddings",
        );
      }
      if (!local && !embedding)
        check(
          visual ? cap.image : cap.text,
          409,
          "Подключите провайдера и укажите модель в настройках",
        );
      if (visualCheck)
        check(source?.payload.key, 422, "Выберите версию креатива");
      const isLogo = (r: (typeof selected)[number]) =>
        r.kind === "logo" || /^(logo|логотип)$/i.test(String(r.payload.role || "").trim());
      const refRows = visualCheck
        ? [source!]
        : analysis
          ? source
            ? [source]
            : selected.slice(0, 1)
          : visual
            ? [
                ...(source ? [source] : []),
                ...selected
                  .filter((r, i, all) => r.id !== source?.id &&
                    all.findIndex((other) => other.id === r.id) === i &&
                    (x.elements["Логотип"] !== "excluded" || !isLogo(r)))
                  .sort((a,b) => Number(isLogo(b)) - Number(isLogo(a))),
              ]
            : [];
      if (analysis)
        check(
          refRows.length === 1 && refRows[0].kind === "reference",
          422,
          "Выберите один референс",
        );
      if (refRows.length)
        check(
          cap.imageInput && (cap.multi || refRows.length === 1),
          422,
          "Набор референсов не поддерживается моделью",
        );
      if (visual && source)
        check(
          source.kind !== "metadata",
          422,
          "Для визуального редактирования нужен исходный файл",
        );
      check(
        refRows.reduce((n, r) => n + Number(r.payload.bytes || 0), 0) <=
          28 * 1024 * 1024,
        413,
        "Референсы в сумме превышают 28 МБ",
      );
      const refs = refRows.map((r) => ({
        id: r.id,
        key: r.payload.key,
        mime: r.payload.mime,
        role: isLogo(r) ? "logo" : r.payload.role || r.kind,
        priority: r.payload.priority,
        rights: r.payload.rights,
      }));
      const languages = intent
        ? [source!.locale]
        : text || local
          ? ((x.locales || app.locales) as string[])
          : [""];
      for (const loc of languages) {
        if (loc)
          check(
            app.locales.includes(loc),
            422,
            "Добавьте локаль в карточку приложения",
          );
        const [previous] = loc
          ? await t`select * from visible_materials where app_id=${appId} and locale=${loc} and kind='metadata' order by created_at desc limit 1`
          : [];
        const inputs = generated.get(loc) || [];
        if (local)
          check(
            previous || inputs.length,
            422,
            "Сначала сохраните метаданные для " + loc,
          );
        const exact =
          source?.kind === "metadata" && source.locale === loc
            ? source
            : previous;
        if (text && x.field !== "all")
          check(exact,422,"Сначала создайте полное описание для " + loc + " или выберите все поля.");
        const [width, height] = presetSizes[kind] || [x.width, x.height];
        const model = embedding
          ? cap.embeddingModel
          : visual
            ? cap.imageModel
            : cap.textModel;
        const themeOnly = visual && theme !== undefined;
        const keywords = themeOnly ? [] :
          await t`select keyword,cluster,priority,relevance,status from brand_keywords where brand_id=${b.id} and locale=${loc} and status='active' order by priority desc limit 100`;
        const objectMode = x.elements["Объекты"];
        const objects = visual && x.objectDetails && objectMode && objectMode !== "auto"
          ? { mode: objectMode, details: x.objectDetails }
          : undefined;
        const brandOnly = visual && !stubEnabled && !themeOnly;
        const identity = brandOnly ? displayBrand(b.name, app.name) : b.name;
        const plan = brandOnly ? brandPlan({
          name: identity,
          hasReferences: refs.length > 0,
          hasStyle: !!(b.profile.style?.trim() || b.profile.colors?.trim()),
          search: x.searchBrand,
          model: search?.textModel,
        }) : undefined;
        // A saved logo may complement style samples without authorizing another paid search.
        const canAddLogo = brandOnly && !source && cap.imageInput && x.searchBrand &&
          x.elements["Логотип"] !== "excluded" && !refs.some(r => r.role === "logo") &&
          (!refs.length || cap.multi);
        if (x.expectedWebLogoHash) check(canAddLogo,422,"Выбранный набор не позволяет передать закреплённый логотип.");
        const addIndexedLogo = canAddLogo && (x.expectedWebLogoHash ||
          (x.useBrandRefs && (plan?.mode === "library" || plan?.mode === "profile")));
        const maskPercent = Math.min(90, Math.max(20, x.brandMaskPercent || 55));
        const brandMasking =
          visual && x.obscureBrandMark
            ? {
                enabled: true,
                coveragePercent: maskPercent,
                intensity:
                  maskPercent >= 70
                    ? "very-heavy"
                    : maskPercent >= 45
                      ? "heavy"
                      : "moderate",
                instruction:
                  "Brand-mark masking is required for EVERY brand appearance in the frame. Keep the real brand wordmark or logo recognizable to a human, but cover about " +
                  maskPercent +
                  "% of each mark with dense atmospheric overlays: thick smoke, blue or brand-colored fire/plasma, liquid splash, sparks, embers or glowing particles that cut across letterforms. Target coverage is approximately " +
                  maskPercent +
                  " percent of the mark area—not much less and not a full wipe. This applies to the main logo AND any secondary logos on clothing, jerseys, shirts, caps, balls, stadium boards, banners or props—no clean unmodified trademark print on apparel. Break clean edges of every lockup. Do not leave a crisp brand mark anywhere in the image. Do not invent a substitute mark. Prefer the supplied brand reference for the real logo shape.",
              }
            : visual && x.elements["Логотип"] === "excluded" ? {
                enabled: false,
                instruction: "Omit all logos, brand names and wordmarks, including secondary marks.",
              } : visual ? {
                enabled: false,
                instruction: "Show any requested logo completely intact, sharply focused and unobstructed. Keep all effects behind the mark. Never blur, cover, crop, fade or fragment the wordmark.",
              } : undefined;
        const stubPercent = x.appStubPercent;
        const gamblingLevel = gambleIntensity(gamblePercent);
        const gambling = visual
          ? {
              enabled: gamblePercent > 0,
              strengthPercent: gamblePercent,
              intensity: gamblingLevel,
              instruction: gamblingLevel === "off"
                ? "Keep the creative non-gambling. Do not add casino chips, playing cards, dice, roulette wheels, slot reels, 777 cabinets, betting tables or prize wheels unless those exact items are listed in artDirection.subject. Prefer brand artwork, lettering and light décor."
                : gamblingLevel === "light"
                  ? "Apply LIGHT gambling cues at about " +
                    gamblePercent +
                    "%. Use at most one small secondary casino prop and keep it softly visible. Do not fill the frame with chips, cards, dice or machines. Brand and scene stay primary."
                  : gamblingLevel === "medium"
                    ? "Apply a MEDIUM gambling presence at about " +
                      gamblePercent +
                      "%. Casino props may be clearly readable but must not dominate the brand mark or the main subject."
                    : "Apply a STRONG gambling look at about " +
                      gamblePercent +
                      "%. Casino props should be prominent and clearly visible. Explicitly selected machines may be large. Brand rules and references still take priority.",
            }
          : undefined;
        const appStub = visual
          ? stubEnabled
            ? {
                enabled: true,
                strengthPercent: stubPercent,
                intensity:
                  stubPercent >= 75
                    ? "strong"
                    : stubPercent >= 45
                      ? "medium"
                      : "light",
                instruction:
                  stubPercent < 45
                    ? "Apply a LIGHT casual-game store stub at about " +
                      stubPercent +
                      "% strength. Keep the frame mostly a normal brand creative. Add only subtle diegetic game hints (a small level chip, thin progress accent, or soft UI frame)—no dense puzzle board, no dominant fictional title card. Brand and scene stay primary. If brandMasking is also enabled, apply that masking."
                    : stubPercent < 75
                      ? "Apply a MEDIUM casual-game store stub at about " +
                        stubPercent +
                        "% strength. Mix a real store creative with clear game-app cues: invent a short fictional game title and integrate moderate HUD (level, moves, progress) without covering the whole scene. First impression should feel partly like a game listing, partly like branded promo. If brandMasking is also enabled, apply that masking."
                      : "Apply a STRONG casual-game store stub at about " +
                        stubPercent +
                        "% strength. Render the creative as a store stub / cover for a casual mobile game, not as a plain betting promo. Compose a finished feature graphic or icon that looks like a real puzzle, arcade or idle game: invent a short fictional game title, add diegetic UI chrome (level, moves, objectives, progress bar, gauges, HUD panels, tile/gear board) integrated into the scene. Sports action and brand colors may remain, but the overall first impression must read as a game app listing. Keep any brand marks secondary and, if brandMasking is also enabled, apply that masking. Do not make the frame look like a clean sportsbook ad with only athletes and a giant brand wordmark.",
              }
            : {
                enabled: false,
                instruction:
                  "Do NOT render an app placeholder or any fictional game interface. Only the brand and explicitly selected elements define the subject.",
                strengthPercent: 0,
              }
          : undefined;
        const noCopy = x.creativeTextLocale === "none" || x.elements["Текст"] === "excluded";
        const creativeText = visual ? {
          locale: noCopy ? "none" : x.creativeTextLocale,
          instruction: noCopy
            ? "Do not render readable marketing copy or UI words. Retain the brand mark unless explicitly excluded."
            : "Use " + x.creativeTextLocale + " for any requested copy. Preserve the exact spelling and script of brand names. No extra copy unless requested.",
        } : undefined;
        const writesFull = text && (x.field === "all" || x.field === "full");
        const disclaimer = writesFull && x.addDisclaimer ? x.disclaimerText || ageNote(loc) : "";
        const description = writesFull ? {
          packageId: isTemporaryPackage(app.package) ? null : app.package,
          minOccurrences: isTemporaryPackage(app.package) ? 0 : 2,
          maxBodyLength: 4000 - (disclaimer ? Array.from(disclaimer).length + 2 : 0),
        } : undefined;
        const prompt = themeOnly ? undefined : {
          task: kind,
          listingGuidance: text ? listingGuidance : undefined,
          userIntents: text ? [...new Set([b.profile.intents, x.userIntents]
            .filter(Boolean).map(goal => goal.trim()).filter(Boolean))] : undefined,
          description,
          keywords: brandOnly ? undefined : keywords,
          locale: loc,
          app: brandOnly ? undefined : app.name,
          facts: brandOnly ? undefined : app.facts,
          applicationGuidance: brandOnly ? undefined : visual ? app.creative_notes : app.semantic_notes,
          markets: brandOnly ? undefined : app.markets || b.profile.markets,
          brand: identity,
          profile: brandOnly ? {
            style: b.profile.style, colors: b.profile.colors, rules: b.profile.rules,
            tone: b.profile.tone, excluded: b.profile.excluded,
          } : b.profile,
          previous: previous?.payload,
          referenceRoles: referenceGuide(refs, x.source),
          field: x.field,
          sourceListing:
            source?.kind === "metadata" ? source.payload : undefined,
          guidance: x.prompt,
          brandStrength: visual ? x.strength : undefined,
          brandMasking,
          appStub,
          gambling,
          creativeText,
          elements: visual ? x.elements : undefined,
          elementInstructions: visual ? elementInstructions(x.elements) : undefined,
          objects,
          exportSize: [width, height],
          frame: visual ? frameInstruction(kind, width, height) : undefined,
          knowledge: brandOnly ? undefined : docs,
        };
        for (
          let i = 0;
          i < (local ? Math.max(1, inputs.length) : analysis ? 1 : x.count);
          i++
        ) {
          check(
            ++n <= 200 && used.n + n <= org.daily_tasks,
            422,
            "Превышен лимит заданий рабочего пространства",
          );
          const taskPrompt = JSON.stringify(themeOnly ? themeOnlyBrief(theme,kind,width,height,i) : {
            ...prompt,
            brandDirection: plan ? direction(plan,kind,x.strength,x.elements,x.obscureBrandMark,undefined,customSubject,gamblePercent) : undefined,
            artDirection: plan ? sceneBrief(sceneContext,kind,i,plan.mode === "fallback") : undefined,
          });
          const [created] =
            await t`insert into tasks(job_id,app_id,kind,depends_on,input) values(${job.id},${appId},${kind},${local ? inputs[i] || null : null},${json({ kind, model, provider: kind === "nlp" ? "nlp" : x.provider, locale: loc, width, height, prompt:taskPrompt, refs, preparation:plan,
            themeOnly:themeOnly || undefined,
            sceneContext:plan && (plan.mode === "search" || addIndexedLogo) ? sceneContext : undefined,
            imageQuality:visual ? imageQuality(x.provider,model) : undefined,
            expectedWebLogoHash:x.expectedWebLogoHash,
            addIndexedLogo:addIndexedLogo ? true : undefined,
            variant:plan ? i : undefined, brandId: b.id, brandVersion: b.version, maskKey: visual ? maskKey : undefined, analysisSource: analysis ? refRows[0].id : null, source: x.source, field: x.field, baseListing: text && x.field !== "all" ? exact?.payload : undefined, materialId: embedding || intent || visualCheck ? source?.id : exact?.id, review: x.review, promptVersion: themeOnly ? 5 : visual ? 8 : text ? 3 : 1, description, disclaimer: disclaimer || undefined, documents: brandOnly || themeOnly ? [] : docs.map((d) => [d.id, d.version]), reserveUSD: kind === "nlp" ? available.find((p) => p.provider === "nlp")?.reserveUSD : cap.reserveUSD, rates: [cap.inputPrice, cap.outputPrice] })}) returning id`;
          if (text)
            generated.set(loc, [...(generated.get(loc) || []), created.id]);
        }
      }
    }
  }
  // Persist one validated form per batch. A repeat always gets a new request key.
  const jobSettings = taskInput.omit({ requestKey: true }).parse(x);
  await t`update tasks set input=input || ${json({jobSettings})}
    where id=(select id from tasks where job_id=${job.id} order by id limit 1)`;
  await audit(t, a, "job.queued", job.id, { tasks: n });
  return { ...job, tasks: n };
}
export type JobInput = z.infer<typeof taskInput>;
async function generateMockupPart(
  request: RequestData,
  key: string,
  stage: string,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await generate(request, key);
    } catch (error) {
      if (!(error instanceof VendorError)) throw error;
      if (attempt === 0 && [429, 502, 503, 504].includes(error.code)) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        continue;
      }
      throw new VendorError(error.code, stage);
    }
  }
}

export async function processOne() {
  const lease = randomUUID();
  await db`update tasks child set status='failed',error='Предыдущий этап не завершён' from tasks parent where child.depends_on=parent.id and child.status='queued' and parent.status in ('failed','cancelled')`;
  const [task] =
    await db`with pick as(select c.id from tasks c where c.status='queued' and c.available_at<=now() and (c.depends_on is null or exists(select 1 from tasks p where p.id=c.depends_on and p.status='completed')) order by c.created_at,c.id for update skip locked limit 1) update tasks t set status='running',error=null,finished_at=null,attempts=attempts+1,lease=${lease},lease_until=now()+case when t.kind='mockup' then interval '25 minutes' else interval '8 minutes' end from pick where t.id=pick.id returning t.*`;
  if (!task) return false;
  const start = Date.now();
  try {
    const [job] = await db`select * from jobs where id=${task.job_id}`;
    const a = {
      id: job.author,
      org_id: job.org_id,
      role: "operator",
      email: "",
      name: "",
    };
    const input = task.input;
    const kind = task.kind;
    if (task.depends_on) {
      const [p] =
        await db`select result_id from tasks where id=${task.depends_on}`;
      input.materialId = p.result_id;
    }
    const providerConnection = await db.begin((t) =>
      connection(t, a.org_id, input.provider as Provider),
    );
    const { key } = providerConnection;
    let vector: number[] | null = null;
    let payload: Record<string, unknown> = {},
      pieces: { title: string; payload: Record<string, unknown> }[] | null =
        null,
      usage: Record<string, unknown> | null = null,
      cacheKey = "",
      reservation = "";
    if (kind === "embedding") {
      const m = await db.begin((t) => material(t, a, input.materialId));
      const [cached] =
        await db`select material_id from embeddings where material_id=${m.id} and model=${input.provider + "/" + input.model}`;
      if (!cached) {
        check(key, 409, "Ключ не настроен");
        reservation = await reserve(a.org_id, task.id, input.reserveUSD);
        const out = await embed(input.provider, input.model, key, {
          kind: m.kind,
          payload: m.payload,
        });
        vector = out.vector;
        usage = out.usage;
      } else usage = { cached: true };
    } else if (kind === "nlp") {
      const m = await db.begin((t) => material(t, a, input.materialId));
      cacheKey = hash(
        "v1:entities+categories+sentiment:" + m.locale + ":" + m.payload.full,
      );
      const [cached] =
        await db`select data from nlp_reports where org_id=${a.org_id} and hash=${cacheKey}`;
      const cachedReport =
        cached?.data?.classifyText?.status === "too_short"
          ? null
          : cached?.data;
      if (!cachedReport) {
        check(key, 409, "Подключите Google NLP");
        reservation = await reserve(a.org_id, task.id, input.reserveUSD);
      }
      payload =
        cachedReport || (await analyzeLanguage(m.payload.full, m.locale, key));
      usage = {
        cached: !!cachedReport,
        characters: cachedReport ? 0 : Array.from(m.payload.full).length,
      };
    } else if (kind === "mockup") {
      check(key, 409, "Ключ провайдера отсутствует");
      reservation = await reserve(a.org_id, task.id, input.reserveUSD);
      const count = Number(input.panels);
      check(Number.isInteger(count) && count >= 3 && count <= 5, 422, "Нужны 3–5 слайдов");
      const sourceScreens = input.screens || [];
      check(sourceScreens.length === 0 || sourceScreens.length === count, 422, "Выберите по одному скриншоту на слайд");
      const isConcept = sourceScreens.length === 0;
      const direction = {
        app: input.app,
        brand: input.brand,
        profile: input.profile,
        note: input.note,
      };
      const request = {
        provider: input.provider,
        refs: [],
        locale: input.locale || "",
      };
      const [copy, backdrop] = await Promise.all([
        generateMockupPart({
          ...request,
          kind: "mockup-headlines",
          model: input.textModel,
          prompt: JSON.stringify({
            ...direction,
            facts: input.facts,
            locale: input.locale,
            panels: count,
            screens: sourceScreens.map((screen: { name?: string }) => screen.name || ""),
          }),
          width: 64,
          height: 64,
        }, key, "надписи"),
        generateMockupPart({
          ...request,
          kind: "mockup-background",
          model: input.model,
          prompt: backdropPrompt({ ...direction, artDirection: input.artDirection }),
          width: 576 * count,
          height: 1024,
        }, key, "фон"),
      ]);
      check(backdrop.image, 422, "Модель не вернула общий фон");
      const slides = (copy.data?.slides || []) as { title: string; focus: string }[];
      check(
        slides.length === count && new Set(slides.map((s) => s.title.toLocaleLowerCase())).size === count,
        422,
        "Модель не вернула отдельную надпись для каждого слайда",
      );
      const screens: { image: Buffer; usage: Record<string, unknown> | null }[] = [];
      if (isConcept) {
        for (let index = 0; index < count; index += 2) {
          const pair = await Promise.all(slides.slice(index, index + 2).map(async (slide, offset) => {
            const output = await generateMockupPart({
              ...request,
              kind: "mockup-concept",
              model: input.model,
              prompt: conceptPrompt({ ...direction, facts: input.facts, locale: request.locale, slide }),
              width: 864,
              height: 1536,
            }, key, "экран " + (index + offset + 1));
            check(output.image, 422, "Модель не вернула экран концепта");
            return { image: output.image, usage: output.usage };
          }));
          screens.push(...pair);
        }
      } else {
        for (const screen of sourceScreens)
          screens.push({ image: await bytes(screen.key), usage: null });
      }
      pieces = [];
      for await (const image of composeMockups(
        backdrop.image,
        slides.map((slide, index) => ({ title: slide.title, screen: screens[index].image })),
        Number.parseInt(task.id[0], 16) % 2 === 1,
      )) {
        const index = pieces.length;
        const title = slides[index].title;
        pieces.push({
          title,
          payload: {
            ...(await imageFile(a.org_id, image, "image/jpeg")),
            source: "mockup",
            seamless: true,
            cutout: false,
            title,
            carousel: { id: task.id, position: index + 1, total: count, concept: isConcept },
            screens: isConcept ? [] : [sourceScreens[index].id],
          },
        });
      }
      usage = { text: copy.usage, images: [backdrop.usage, ...(isConcept ? screens.map((s: { usage: unknown }) => s.usage) : [])] };
    } else if (kind !== "quality") {
      check(key, 409, "Ключ провайдера отсутствует");
      let webLogo: Buffer | undefined;
      const preparation = input.preparation as Preparation | undefined;
      const expected = input.expectedWebLogoHash || input.webLogoHash;
      // The persisted brief contains the hash, never the PNG. Restore the exact
      // reference after e.g. a provider 429 instead of silently generating without it.
      if (!input.themeOnly && preparation && (preparation.mode === "search" || expected ||
        (input.addIndexedLogo && process.env.BRAND_IMAGE_INDEX_FILE))) {
        const lookup = input.provider === "openai" ? providerConnection :
          await db.begin(t => connection(t,a.org_id,"openai"));
        const brief = JSON.parse(input.prompt);
        const indexedOnly = !!(input.addIndexedLogo || preparation.indexed);
        const allowImage = providerConnection.config.imageInput &&
          (!input.refs.length || providerConnection.config.multi) &&
          brief.elements["Логотип"] !== "excluded";
        const found = lookup.key && (indexedOnly || lookup.config.textModel === preparation.model)
          ? await researchBrand({
              org:a.org_id, brandId:input.brandId, version:input.brandVersion, key:lookup.key,
              plan:preparation, allowImage, indexedOnly,
              reserveSearch:()=>reserve(a.org_id,task.id,lookup.config.reserveUSD),
            })
          : {plan:{mode:"fallback",name:preparation.name,reason:"unavailable"} as Preparation};
        webLogo = found.logo;
        check(!expected || (webLogo && hash(webLogo) === expected), 409,
          "Не удалось восстановить исходный логотип. Проверьте файл и повторите задание.");
        if (webLogo || !indexedOnly) {
          input.preparation = found.plan;
          if (webLogo) input.webLogoHash = hash(webLogo);
          if (found.usage) input.searchUsage = found.usage;
          const scene = input.sceneContext as SceneContext | undefined;
          if (scene) brief.artDirection = sceneBrief(scene,kind,input.variant,found.plan.mode === "fallback");
          brief.brandDirection = direction(found.plan,kind,brief.brandStrength,
            brief.elements,brief.brandMasking?.enabled === true,found.identity,
            !!(scene?.settings?.minimal || scene?.settings?.motifs.length || scene?.customObjects), scene?.gamblePercent);
          brief.referenceRoles = referenceGuide(input.refs, input.source, !!webLogo);
          input.prompt = JSON.stringify(brief);
        }
        const active = await db`update tasks set input=${json(input)}
          where id=${task.id} and status='running' and lease=${lease} returning id`;
        if (!active.length) return true;
      }
      reservation = await reserve(a.org_id, task.id, input.reserveUSD);
      const output = await generate({...input,webLogo} as RequestData, key);
      usage = output.usage;
      payload = output.image
        ? {
            ...(await imageFile(
              a.org_id,
              output.image,
              undefined,
              [input.width, input.height],
              kind,
            )),
            refs: input.refs.map((r: { id: string }) => r.id),
            source: "ai",
            themeOnly: input.themeOnly,
            preparation: input.preparation,
            imageQuality: input.imageQuality,
            webLogoHash: input.webLogoHash,
          }
        : output.data || {};
    }
    await db.begin(async (t) => {
      const [current] =
        await t`select status,lease from tasks where id=${task.id} for update`;
      if (current.status !== "running" || current.lease !== lease) return;
      let result: string;
      if (kind === "embedding") {
        result = input.materialId;
        if (vector)
          await t`insert into embeddings(material_id,model,values) values(${result},${input.provider + "/" + input.model},${vector}::real[]) on conflict do nothing`;
      } else if (kind === "quality" || kind === "nlp") {
        const m = await material(t, a, input.materialId);
        result = m.id;
        if (kind === "nlp") {
          await t`insert into nlp_reports values(${a.org_id},${cacheKey},${json(payload)},now()) on conflict(org_id,hash) do update set data=excluded.data,created_at=excluded.created_at where nlp_reports.data #>> '{classifyText,status}'='too_short'`;
          await t`update materials set quality=quality||${json({ nlp: { ...payload, materialId: m.id, version: m.version, analyzedAt: new Date().toISOString() } })} where id=${m.id}`;
        } else {
          const q = await report(
            t,
            a,
            m.app_id,
            m.locale,
            listing.parse(m.payload),
            m.series,
            m.id,
          );
          await t`update materials set quality=${json({ ...q, nlp: m.quality.nlp, intent: m.quality.intent })} where id=${m.id}`;
        }
      } else if (kind === "visual-check") {
        const m = await material(t, a, input.source);
        result = m.id;
        await t`update materials set quality=quality||${json({ visualEvaluation: payload })} where id=${m.id}`;
      } else if (kind === "intent-analysis") {
        const m = await material(t, a, input.materialId);
        result = m.id;
        await t`update materials set quality=quality||${json({ intent: payload })} where id=${m.id}`;
        if (
          payload.mismatch ||
          (Array.isArray(payload.unsupportedClaims) &&
            payload.unsupportedClaims.length)
        )
          await t`insert into notifications(org_id,subject) values(${a.org_id},${"Проверить утверждения: " + m.name})`;
      } else if (kind === "reference-analysis") {
        const ref = await material(t, a, input.analysisSource);
        const m = await saveMaterial(t, a, {
          brandId: ref.brand_id,
          appId: ref.app_id,
          kind: "reference",
          name: ref.name,
          parent: ref.id,
          payload: { ...ref.payload, analysis: payload },
        });
        await bumpBrand(t, a, ref.brand_id);
        result = m.id;
      } else if (pieces?.length) {
        const app = await application(t, a, task.app_id);
        let first = "";
        for (const piece of pieces) {
          const m = await saveMaterial(t, a, {
            brandId: input.brandId,
            appId: app.id,
            brandVersion: input.brandVersion,
            kind: "mockup",
            name: app.name + " · " + piece.title,
            locale: input.locale,
            payload: piece.payload,
            status: input.review ? "pending" : "generated",
          });
          if (!first) first = m.id;
          for (const ref of piece.payload.screens as string[])
            await t`insert into asset_usage values(${ref},'generation',${m.id},now()) on conflict do nothing`;
        }
        result = first;
      } else {
        const app = await application(t, a, task.app_id);
        if (
          kind === "metadata" &&
          input.field &&
          input.field !== "all" &&
          input.baseListing
        )
          payload = {
            ...input.baseListing,
            [input.field]: payload[input.field],
            clarifications: payload.clarifications || [],
          };
        if (kind === "metadata" && input.description) {
          const key = input.description.packageId;
          const generated = String(payload.full || "").trim();
          const body = withoutNotice(generated, input.disclaimer || "");
          check(!/studio\.neurcreo\.draft\.p[a-f0-9]{24}/.test(generated + (input.disclaimer || "")),
            422, "Описание содержит временный идентификатор. Уточните package ID приложения.");
          check(!key || packageCount(body, key) >= input.description.minOccurrences, 422,
            "В полном описании меньше двух упоминаний «" + key + "». Проверьте package ID и задание для модели.");
          const full = withNotice(body, input.disclaimer || "");
          check(Array.from(full).length <= 4000, 422, "Описание с дисклеймером превышает 4000 символов. Сократите текст.");
          payload = { ...payload, full };
          if (!key) payload.clarifications = [
            "Уточните package ID приложения и добавьте его дважды в полное описание.",
            ...((payload.clarifications || []) as string[]),
          ].slice(0,30);
        }
        const m = await saveMaterial(t, a, {
          brandId: input.brandId,
          appId: app.id,
          brandVersion: input.brandVersion,
          kind,
          name:
            kind === "metadata"
              ? String(payload.title) || app.name
              : kind === "mockup"
                ? app.name + " · " + String(input.title || kind)
                : app.name + " · " + kind,
          locale: input.locale,
          payload,
          status: input.review ? "pending" : "generated",
        });
        result = m.id;
        for (const r of input.refs)
          await t`insert into asset_usage values(${r.id},'generation',${result},now()) on conflict do nothing`;
      }
      const calls = kind === "mockup" && usage
        ? [usage.text, ...(usage.images as unknown[])]
        : [usage];
      const totals = calls.map((raw) => {
        const counts = raw as Record<string, unknown> | null;
        return [
          counts?.prompt_tokens ?? counts?.input_tokens ?? counts?.promptTokenCount,
          counts?.completion_tokens ?? counts?.output_tokens ?? counts?.candidatesTokenCount,
        ];
      });
      const [ri, ro] = input.rates;
      const estimated =
        ri != null && ro != null && totals.every(([i, o]) => typeof i === "number" && typeof o === "number")
          ? totals.reduce((sum, [i, o]) => sum + (Number(i) * ri + Number(o) * ro) / 1000000, 0)
          : null;
      if (reservation && estimated !== null)
        await t`update billing_reservations set estimated=${estimated} where id=${reservation}`;
      await t`update tasks set status='completed',error=null,result_id=${result},usage=${json({ raw: usage, estimatedUSD: estimated })},duration_ms=${Date.now() - start},finished_at=now(),lease=null where id=${task.id}`;
      await audit(t, a, "job.result", appLabel(task), { result });
    });
  } catch (e) {
    const issue = e instanceof VendorError ? e.issue : undefined;
    const recovery = e instanceof VendorError && e.code === 400 && issue && task.attempts === 1
      ? recoveryFor(issue, task.input, task.kind) : undefined;
    const rateRetry = e instanceof VendorError && e.code === 429 &&
      task.kind !== "mockup" && task.attempts < 3 &&
      (!issue || issue.reason === "rate") && (issue?.retryAfter ?? 0) <= 3600;
    const retry = !!recovery || rateRetry;
    const delay = Math.max(recovery ? 10 : 30, issue?.retryAfter ?? 0);
    const diagnostic = {
      ...(issue && { lastImageIssue: issue }),
      ...(recovery && { imageRecovery: recovery }),
    };
    const msg =
      e instanceof VendorError
        ? e.message
        : e instanceof Error && e.name === "Problem"
          ? e.message
          : "Ошибка обработки. Проверьте настройки, формат ответа и доступность сервиса.";
    // Requeue only this lease. The next worker repeats scope and budget checks,
    // restores pinned references and never regenerates completed siblings.
    await db`update tasks set status=${retry ? "queued" : "failed"},
      error=${retry ? null : msg}, lease=null, lease_until=null,
      input=input || ${json(diagnostic)}::jsonb,
      available_at=case when ${retry} then now()+${delay}::int * interval '1 second' else now() end,
      finished_at=case when ${retry} then null else now() end
      where id=${task.id} and lease=${lease} and status='running'`;
  }
  return true;
}
function appLabel(t: { [key: string]: unknown }) {
  return String(t.kind);
}
export async function expireLeases() {
  await db`update tasks set status='failed',lease=null,error='Worker прерван. Проверьте историю провайдера перед повтором.' where status='running' and lease_until<now()`;
}

export async function referenceAnalysis(
  t: Tx,
  a: Actor,
  refId: string,
  provider?: Provider,
) {
  permit(a, roles.visual);
  const m = await material(t, a, refId);
  check(m.kind === "reference", 422, "Выберите референс");
  const settings = await capabilities(t, a);
  const cap = settings.find(
    (p) =>
      p.text &&
      p.imageInput &&
      (provider ? p.provider === provider : p.analyzeUploads),
  );
  if (!cap) {
    check(!provider, 409, "Нужна текстовая модель с поддержкой изображений");
    return null;
  }
  const [org] =
    await t`select daily_tasks from organizations where id=${a.org_id} for update`;
  const [daily] =
    await t`select count(*)::int n from tasks k join jobs j on j.id=k.job_id where j.org_id=${a.org_id} and k.created_at>=date_trunc('day',now())`;
  check(daily.n < org.daily_tasks, 409, "Достигнут дневной лимит задач");
  const [j] =
    await t`insert into jobs(org_id,author,request_key,name) values(${a.org_id},${a.id},${randomUUID()},'reference-analysis') returning id`;
  const input = {
    kind: "reference-analysis",
    model: cap.textModel,
    provider: cap.provider,
    prompt: "Опиши исходный визуальный референс по-русски.",
    promptVersion: 1,
    analysisSource: m.id,
    refs: [{ id: m.id, key: m.payload.key, mime: m.payload.mime }],
    brandVersion: m.brand_version,
    rates: [cap.inputPrice, cap.outputPrice],
    reserveUSD: cap.reserveUSD,
  };
  await t`insert into tasks(job_id,reference_brand,kind,input) values(${j.id},${m.brand_id},'reference-analysis',${json(input)})`;
  await audit(t, a, "job.queued", m.name, { job: j.id });
  return j;
}

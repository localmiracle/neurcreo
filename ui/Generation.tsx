"use client";
import { SceneFields } from "./SceneFields";
import { sceneSettings, effectiveScene } from "@/lib/creative-scene";
import { BrandSearch, ThemeOnlyToggle } from "./BrandPreparation";
import { supportsThemeOnly, themeOnlyFields } from "@/lib/theme-only";
import { useId, useRef, useState, type FormEvent } from "react";
import { Play, SlidersHorizontal, Save, Layers3, Upload, ChevronUp, ChevronDown } from "lucide-react";
import {
  type Context,
  type Entity,
  type Page,
  useLoad,
  api,
  nav,
  label,
  fileUrl,
} from "@/lib/client";
import { Field, Modal } from "./common";
import DescriptionFields, { descriptionOptions } from "./DescriptionFields";
import MaskCanvas from "./MaskCanvas";
import LocalePicker, { LocaleOptions } from "./LocalePicker";
import { mockupFrame, presetSizes } from "@/lib/schema";
import { tr } from "@/lib/i18n";
import { isTemporaryPackage } from "@/lib/listing-options";
import { localeName, playLocales } from "@/lib/locales";
const elementControls = [
  {
    key: "Логотип",
    hint: "Фирменный знак или название бренда",
  },
  {
    key: "Персонаж",
    hint: "Люди и маскоты",
  },
  {
    key: "Объекты",
    hint: "Декор и игровые предметы",
  },
  {
    key: "Фон",
    hint: "Окружение главного объекта",
  },
  {
    key: "Текст",
    hint: "Надпись помимо названия бренда",
  },
] as const;
const elementModes = [
  ["auto", "Авто", "Модель решает"],
  ["required", "Добавить", "Обязательно в кадре"],
  ["excluded", "Убрать", "Не показывать"],
  ["preserve", "Сохранить", "Как на референсе"],
] as const;
const objectExamples: Record<string, string> = {
  required: "Например, золотые монеты слева от знака",
  excluded: "Например, слот-машину и рулетку",
  preserve: "Например, сундук справа как на референсе",
};

export default function Generation({
  type,
  app,
  source,
  ctx,
  close,
  preset,
  initialSelection,
  repeatSettings,
  selectedRows,
  originals = [],
  batchNotice,
  embedded = false,
}: {
  type: string;
  app?: Entity;
  source?: Entity;
  ctx: Context;
  close: () => void;
  preset?: Entity;
  repeatSettings?: Record<string, unknown>;
  initialSelection?: { apps: string[]; types: string[]; locales?: string[] } & Record<string,unknown>;
  selectedRows?: Entity[];
  originals?: Entity[];
  batchNotice?: string;
  embedded?: boolean;
}) {
  const initial: Record<string, unknown> | undefined =
    repeatSettings || initialSelection || preset?.settings;
  const [description, setDescription] = useState(() => descriptionOptions(initial));
  const [field, setField] = useState(String(initial?.field || "all"));
  const writesFull = field === "all" || field === "full";
  const initialElements = initial?.elements as Record<string, string> | undefined;
  const [controls,setControls] = useState<Record<string,string>>(initialElements || {});
  const controlId = useId();
  const objectMode = controls["Объекты"] || "auto";
  const hideLogo = controls["Логотип"] === "excluded";
  const hideCopy = controls["Текст"] === "excluded";
  const [scene,setScene] = useState(() => sceneSettings(initial?.scene));
  const [objectDetails, setObjectDetails] = useState(String(initial?.objectDetails || ""));
  const screenUpload = useRef(false);
  const attempt = useRef<{ fingerprint: string; requestKey: string } | null>(null);
  const [uploadedScreens, setUploadedScreens] = useState<Entity[]>(() =>
    originals.filter(row => (initial?.screens as string[] | undefined)?.includes(row.id)));
  const [uploadingScreens, setUploadingScreens] = useState(false);
  const [screenError, setScreenError] = useState("");
  const [mask, setMask] = useState(String(repeatSettings?.mask || ""));
  const [ids, setIds] = useState<string[]>(
      (initial?.apps as string[]) ||
        (app ? [app.id] : source?.app_id ? [source.app_id] : []),
    ),
    [types, setTypes] = useState<string[]>(
      (initial?.types as string[]) || [
        type === "aso"
          ? "metadata"
          : type === "nlp"
            ? "nlp"
            : [
                  "reference-analysis",
                  "embedding",
                  "intent-analysis",
                  "visual-check",
                ].includes(type)
              ? type
              : "icon",
      ],
    ),
    [provider, setProvider] = useState(
      String(
        initial?.provider ||
          ctx.me.capabilities.find((p) => (type === "aso" ? p.text : p.image))
            ?.provider ||
          "openai",
      ),
    ),
    [locList, setLocales] = useState<string[]>(
      (initial?.locales as string[]) || (source?.locale ? [source.locale] : []),
    ),
    [count, setCount] = useState(Number(initial?.count || 1)),
    [strength, setStrength] = useState(Number(initial?.strength ?? 65)),
    [refids, setRefids] = useState<string[]>((initial?.refs as string[]) || []),
    [screenIds, setScreenIds] = useState<string[]>(
      (initial?.screens as string[]) ||
        (source?.kind === "screenshot" && source.payload.source === "upload" ? [source.id] : []),
    ),
    [searchBrand, setSearchBrand] = useState(initial?.searchBrand !== false),
    [auto, setAuto] = useState(initial?.useBrandRefs !== false),
    [obscureBrand, setObscureBrand] = useState(!!initial?.obscureBrandMark),
    [brandMaskPercent, setBrandMaskPercent] = useState(
      Number(initial?.brandMaskPercent ?? 55),
    ),
    [themeOnlyChoice, setThemeOnly] = useState(initial?.themeOnly === true),
    [prompt, setPrompt] = useState(String(initial?.prompt || "")),
    [appStubStyle, setAppStubStyle] = useState(!!initial?.appStubStyle),
    [appStubPercent, setAppStubPercent] = useState(
      initial?.themeOnly ? 70 : Number(initial?.appStubPercent ?? 70),
    ),
    [creativeTextLocale, setCreativeTextLocale] = useState(
      String(initial?.creativeTextLocale || "en-US"),
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [presetName, setPresetName] = useState(""),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1);
  const canUseTheme = !source && supportsThemeOnly(types);
  const themeOnly = canUseTheme && themeOnlyChoice;
  const stubEnabled = appStubStyle && appStubPercent > 0;
  const apps = useLoad<Page>(
    "applications?size=100&page=" + page + "&q=" + encodeURIComponent(search),
    ctx.revision,
  );
  const [remembered, setRemembered] = useState<Entity[]>(selectedRows || []);
  const pageApps = apps.data?.items || [];
  const options = [
    ...remembered.filter(
      (r) => ids.includes(r.id) && !pageApps.some((p) => p.id === r.id),
    ),
    ...pageApps,
  ];
  const single = app || options.find((v) => v.id === ids[0]);
  const refs = useLoad<Page>(
    !themeOnly && single && ids.length === 1
      ? "materials?kind=brand-assets&brand=" + single.brand_id + "&size=100"
      : null,
    ctx.revision,
  );
  const references = [
    ...originals.filter(row => refids.includes(row.id) && !refs.data?.items.some(item => item.id === row.id)),
    ...(refs.data?.items || []),
  ].filter(row => row.payload.enabled !== false);
  const shots = useLoad<Page>(
    types.includes("mockup") && ids.length === 1
      ? "materials?app=" + ids[0] + "&kind=screenshot&size=100"
      : null,
    ctx.revision,
  );
  const cap = ctx.me.capabilities.find((p) => p.provider === provider);
  const batch = type === "automation",
    mockup = types.includes("mockup"),
    aiVisual = types.some(
      (k) =>
        ![
          "metadata",
          "quality",
          "nlp",
          "reference-analysis",
          "embedding",
          "intent-analysis",
          "visual-check",
          "mockup",
        ].includes(k),
    ),
    visual = aiVisual || mockup,
    needText =
      types.includes("metadata") ||
      types.includes("intent-analysis") ||
      types.includes("visual-check") ||
      types.includes("reference-analysis");
  const paired = types.includes("icon") && types.includes("banner");
  const sceneOptions = !themeOnly && visual && (!aiVisual || !stubEnabled)
    ? effectiveScene(scene, aiVisual ? controls : {}, mockup, ids)
    : undefined;
  const listedScreens = shots.data?.items || [];
  const portraitShots = [
    ...uploadedScreens.filter((r) => r.app_id === ids[0] && !listedScreens.some((item) => item.id === r.id)),
    ...listedScreens,
  ].filter((r) => r.payload.source === "upload" && Number(r.payload.height) > Number(r.payload.width));
  const orderedScreens = screenIds.filter((id) => portraitShots.some((r) => r.id === id));
  const completeScreens = !screenIds.length || (orderedScreens.length === count && orderedScreens.length === screenIds.length);
  const missingScreens = mockup && shots.data && orderedScreens.length !== screenIds.length;
  const missingRefs = !themeOnly && aiVisual && refs.data && refids.some(id => !references.some(r => r.id === id));
  const available =
    (!types.includes("embedding") ||
      (cap?.connected &&
        cap.embeddingModel &&
        (source?.kind === "metadata" || provider === "gemini"))) &&
    (!aiVisual || cap?.image) &&
    (!mockup || (cap?.image && cap.text)) &&
    (!needText || cap?.text) &&
    (!types.includes("nlp") ||
      ctx.me.capabilities.some((p) => p.provider === "nlp" && p.connected));
  const selectedApps = (app ? [app] : options).filter((row) => ids.includes(row.id));
  const commonLocales = selectedApps.length === ids.length
    ? (selectedApps[0]?.locales || []).filter((code) =>
        selectedApps.every((row) => row.locales.includes(code)),
      )
    : undefined;
  const hasLocaleOptions = types.some((k) => ["metadata", "quality", "nlp"].includes(k));
  const mockupLanguage = mockup && !hasLocaleOptions;
  const canAddLocales = types.includes("metadata") || mockupLanguage;
  const requestedLocales = mockupLanguage ? locList.slice(0, 1) : locList;
  const existingLocales = commonLocales || [];
  const additionalLocales = canAddLocales
    ? [...new Set([...playLocales, ...selectedApps.flatMap((row) => row.locales)])]
      .filter((code) => !existingLocales.includes(code))
    : [];
  const willAddLocales = canAddLocales && requestedLocales.some((code) =>
    selectedApps.some((row) => !row.locales.includes(code)),
  );
  const total = ids.reduce(
    (n, id) =>
      n +
      types.reduce(
        (v, k) =>
          v +
          (k === "mockup"
            ? 1
            : ["metadata", "quality", "nlp"].includes(k)
              ? locList.length ||
                selectedApps.find((r) => r.id === id)?.locales.length ||
                1
              : 1) *
            (k === "mockup" || k === "reference-analysis" ||
              (["quality", "nlp"].includes(k) && !types.includes("metadata")) ? 1 : count),
        0,
      ),
    0,
  );
  function toggle(v: string, arr: string[], set: (a: string[]) => void) {
    set(arr.includes(v) ? arr.filter((k) => k !== v) : [...arr, v]);
  }
  function chooseApps(chosen: string[]) {
    setIds(chosen);
    if (!canAddLocales) setLocales(current => current.filter(code =>
      options.filter(row => chosen.includes(row.id)).every(row => row.locales.includes(code))));
    if (batch) setRemembered(options.filter(r => chosen.includes(r.id)));
    setRefids([]);
    setScreenIds([]);
    setMask("");
  }
  async function addScreens(files: File[]) {
    if (!files.length || !single || ids.length !== 1 || screenUpload.current) return;
    if (files.length + orderedScreens.length > 5) {
      setScreenError("В серии помещается до пяти скриншотов. Убери лишние файлы и повтори.");
      return;
    }
    screenUpload.current = true;
    setUploadingScreens(true);
    setScreenError("");
    const added: Entity[] = [];
    const errors: string[] = [];
    try {
      for (const file of files) {
        try {
          if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
            throw Error("выбери PNG, JPEG или WebP");
          if (file.size > 12 * 1024 * 1024)
            throw Error("файл больше 12 МБ");
          const preview = await createImageBitmap(file);
          const portrait = preview.height > preview.width;
          preview.close();
          if (!portrait) throw Error("нужен вертикальный скриншот");
          const data = new FormData();
          data.set("file", file);
          data.set("name", file.name.slice(0, 180));
          data.set("kind", "screenshot");
          data.set("brand_id", single.brand_id);
          data.set("app_id", single.id);
          const loc = locList[0];
          if (loc && single.locales.includes(loc)) data.set("locale", loc);
          added.push(await api("upload", data));
        } catch (e) {
          errors.push(file.name + " — " + (e instanceof Error ? e.message : "загрузка не удалась"));
        }
      }
      if (added.length) {
        setUploadedScreens((prev) => [...added, ...prev]);
        setScreenIds((prev) => [...prev, ...added.map((r) => r.id)]);
        setCount(Math.max(3, orderedScreens.length + added.length));
        ctx.refresh();
      }
      setScreenError(errors.join("\n"));
    } finally {
      screenUpload.current = false;
      setUploadingScreens(false);
    }
  }
  function moveScreen(id: string, delta: number) {
    setScreenIds((current) => {
      const currentIndex = current.indexOf(id);
      const next = [...current];
      const neighbor = current.indexOf(orderedScreens[orderedScreens.indexOf(id) + delta]);
      if (currentIndex < 0 || neighbor < 0) return current;
      [next[currentIndex], next[neighbor]] = [next[neighbor], next[currentIndex]];
      return next;
    });
  }
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      save =
        (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
        "preset";
    setBusy(true);
    setError("");
    try {
      const config = {
        apps: ids,
        types,
        provider,
        source: source?.id,
        mask: mask || undefined,
        count,
        locales: requestedLocales.length ? requestedLocales : undefined,
        addMissingLocales: canAddLocales && requestedLocales.length > 0,
        strength,
        refs: aiVisual || types.includes("reference-analysis") ? refids : [],
        screens: mockup ? orderedScreens : [],
        searchBrand,
        scene: sceneOptions,
        useBrandRefs: mockup && !aiVisual ? false : auto,
        obscureBrandMark: aiVisual && !hideLogo && obscureBrand,
        brandMaskPercent: aiVisual && !hideLogo && obscureBrand ? brandMaskPercent : 55,
        appStubStyle: aiVisual ? appStubStyle : false,
        appStubPercent: aiVisual && appStubStyle ? appStubPercent : 70,
        creativeTextLocale: aiVisual ? creativeTextLocale : "en-US",
        width: mockup && !aiVisual ? mockupFrame[0] : +(f.get("width") || 1024),
        height: mockup && !aiVisual ? mockupFrame[1] : +(f.get("height") || 1024),
        field: types.includes("metadata") ? field : "all",
        ...(types.includes("metadata") ? {
          userIntents: description.userIntents,
          ...(writesFull && {
            addDisclaimer: description.addDisclaimer,
            disclaimerText: description.addDisclaimer ? description.disclaimerText : "",
          }),
        } : {}),
        prompt: f.get("prompt") || "",
        review: f.has("review"),
        elements: Object.fromEntries(
          elementControls.map(({ key }) => [key, f.get(key) || "auto"]),
        ),
        objectDetails: aiVisual && objectMode !== "auto" ? objectDetails : "",
        ...(themeOnly ? themeOnlyFields(types) : {}),
      };
      const stayInContext = () => {
        if (batch || type === "automation") {
          nav("automation");
          return;
        }
        if (embedded) return;
        const appId = app?.id || (ids.length === 1 ? ids[0] : "");
        if (!appId) {
          nav("automation");
          return;
        }
        const asoOnly =
          type === "aso" ||
          type === "nlp" ||
          types.every((k) =>
            ["metadata", "quality", "nlp"].includes(k),
          );
        nav(
          asoOnly
            ? "application/" + appId + "/aso"
            : "application/" + appId + "/creative",
        );
      };
      if (type === "reference-analysis" && source) {
        await api("reference-analysis", { id: source.id, provider });
        ctx.notify("Анализ добавлен в очередь");
        stayInContext();
      } else if (save) {
        await api("presets", { name: presetName, settings: config });
        ctx.notify("Пресет сохранён");
      } else {
        const fingerprint = JSON.stringify(config);
        if (attempt.current?.fingerprint !== fingerprint)
          attempt.current = { fingerprint, requestKey: crypto.randomUUID() };
        await api("jobs", { ...config, requestKey: attempt.current.requestKey });
        ctx.notify(
          embedded
            ? "Задание в очереди — результаты появятся в галерее"
            : "Задание добавлено в очередь",
        );
        stayInContext();
      }
      ctx.refresh();
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const title = repeatSettings ? "Повторить задание" : batch
    ? "Пакетное задание"
    : type === "aso"
      ? "Генерация метаданных"
      : type === "nlp"
        ? "Анализ Google NLP"
        : type === "visual-check"
          ? "Проверка визуала"
          : type === "intent-analysis"
            ? "Анализ интентов и фактов"
            : type === "embedding"
              ? "Индекс семантического сходства"
              : type === "reference-analysis"
                ? "Анализ референса"
                : source
                  ? "Изменить креатив"
                  : "Генерация креативов";
  const form = (
    <>
      <form className="form-body" onSubmit={send}>
        {!app && type !== "reference-analysis" && (
          <>
            {repeatSettings ? (
              <fieldset className="repeat-apps">
                <legend>{tr("Приложения пакета")} · {ids.length}</legend>
                <div>
                  {options.filter(row => ids.includes(row.id)).map(row => (
                    <label key={row.id}>
                      <input type="checkbox" checked disabled={!!source} onChange={() => chooseApps(ids.filter(id => id !== row.id))}/>
                      <span>{row.name}<small>{isTemporaryPackage(row.package) ? tr("Без ID") : row.package}</small></span>
                    </label>
                  ))}
                </div>
                {!source && <select aria-label={tr("Добавить приложение в пакет")} value=""
                  onChange={e => { if (e.target.value) chooseApps([...ids,e.target.value]); }}>
                  <option value="">{tr("Добавить приложение в пакет")}</option>
                  {options.filter(row => !ids.includes(row.id)).map(row => (
                    <option key={row.id} value={row.id}>{row.name} · {isTemporaryPackage(row.package) ? tr("Без ID") : row.package}</option>
                  ))}
                </select>}
              </fieldset>
            ) : <Field title={batch ? "Приложения пакета" : "Приложение"}>
              <select
                multiple={batch}
                size={batch ? 4 : 1}
                value={batch ? ids : ids[0] || ""}
                required
                onChange={(e) => {
                  const chosen = [...e.target.selectedOptions].map(
                    (o) => o.value,
                  );
                  chooseApps(chosen);
                }}
              >
                {!batch && <option value="">Выберите приложение</option>}
                {options.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.brand}
                  </option>
                ))}
              </select>
            </Field>}
            {!source && (apps.data?.more || page > 1 || search) && (
              <div className="actions">
                <input
                  name="app-search"
                  aria-label="Поиск приложений пакета"
                  placeholder="Найти приложение…"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
                <button
                  type="button"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Назад
                </button>
                <button
                  type="button"
                  disabled={!apps.data?.more}
                  onClick={() => setPage(page + 1)}
                >
                  Ещё
                </button>
              </div>
            )}
          </>
        )}
        {app && (
          <div className="context-line">
            <Layers3 size={15} />
            {app.name}
          </div>
        )}
        {batchNotice && <p className="notice">{batchNotice}</p>}
        {batch ? (
          <div className="chips">
            {[...new Set(["icon", "banner", "metadata", "quality", "nlp", ...((repeatSettings?.types as string[]) || [])])].map((k) => (
              <label className="check" key={k}>
                <input
                  type="checkbox"
                  checked={types.includes(k)}
                  onChange={() => toggle(k, types, setTypes)}
                />
                {label(k)}
              </label>
            ))}
          </div>
        ) : (
          visual && (
            <Field title="Материал">
              <select
                value={paired ? "pair" : types[0]}
                onChange={(e) => {
                  setTypes(e.target.value === "pair" ? ["icon", "banner"] : [e.target.value]);
                  if (e.target.value === "mockup") setCount(4);
                }}
              >
                {!source && <option value="pair">{tr("Иконка и баннер")}</option>}
                {[
                  "icon",
                  "banner",
                  "screenshot",
                  "mockup",
                  "square",
                  "landscape",
                  "portrait",
                  "custom",
                ].map((k) => (
                  <option key={k} value={k}>
                    {label(k)} {presetSizes[k]?.join(" × ")}
                  </option>
                ))}
              </select>
            </Field>
          )
        )}
        {(aiVisual || mockup || needText || type === "embedding") && (
          <div className="two">
            <Field title="Провайдер">
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
              >
                {ctx.me.capabilities
                  .filter(
                    (p) =>
                      p.provider !== "nlp" &&
                      (!visual || p.provider !== "compatible"),
                  )
                  .map((p) => (
                    <option key={p.provider} value={p.provider}>
                      {label(p.provider)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field title={mockup ? "Слайдов в серии" : "Вариантов на материал"}>
              <input
                type="number"
                value={count}
                min={mockup ? 3 : 1}
                max={mockup ? 5 : 8}
                onChange={(e) => setCount(Number(e.target.value))}
              />
            </Field>
          </div>
        )}
        {(types.includes("custom") || types.includes("screenshot")) && (
          <div className="two">
            {["width", "height"].map((n, i) => (
              <Field key={n} title={i ? "Высота" : "Ширина"}>
                <input
                  name={n}
                  type="number"
                  defaultValue={Number(initial?.[n] || (i ? 1920 : 1080))}
                  min={64}
                  max={4096}
                />
              </Field>
            ))}
          </div>
        )}
        {(mockupLanguage && single || hasLocaleOptions && ids.length > 0) && (
          <div className="locale-step">
            {mockupLanguage && single ? (
              <Field title="Язык серии">
                <select
                  name="locale"
                  value={locList[0] || single.locales[0]}
                  onChange={(e) => setLocales([e.target.value])}
                  disabled={busy}
                >
                  <LocaleOptions
                    codes={single.locales}
                    additionalCodes={additionalLocales.filter((code) => !single.locales.includes(code))}
                  />
                </select>
              </Field>
            ) : (
              <LocalePicker
                title="Языки задания"
                value={locList}
                onChange={setLocales}
                codes={canAddLocales ? existingLocales : commonLocales}
                additionalCodes={additionalLocales}
                placeholder="Как в карточках приложений"
                disabled={busy}
              />
            )}
            {willAddLocales && <small className="muted" role="status">{tr("Новые языки добавятся в карточки при запуске.")}</small>}
          </div>
        )}
        {mockup && (
          <fieldset className="mockup-source">
            <legend>Скриншоты приложения</legend>
            {single && ids.length === 1 && (
              <label
                className="mockup-drop"
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = uploadingScreens ? "none" : "copy";
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  void addScreens(Array.from(event.dataTransfer.files));
                }}
              >
                <Upload size={18} aria-hidden="true" />
                <span>
                  <strong>{uploadingScreens ? "Загружаем скриншоты…" : "Добавить скриншоты"}</strong>
                  <small>Выбери файлы или перетащи их сюда</small>
                </span>
                <input
                  aria-label="Добавить скриншоты"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  disabled={uploadingScreens}
                  onChange={(event) => {
                    const files = Array.from(event.currentTarget.files || []);
                    event.currentTarget.value = "";
                    void addScreens(files);
                  }}
                />
              </label>
            )}
            {screenError && <p className="mockup-screen-error" role="alert">{screenError}</p>}
            {ids.length === 1 && !shots.data && !shots.error && (
              <p role="status">Загружаем скриншоты библиотеки…</p>
            )}
            {shots.error && <p role="alert">{shots.error}</p>}
            {orderedScreens.length > 0 && (
              <ol className="mockup-screen-order" aria-label="Порядок слайдов">
                {orderedScreens.map((id, index) => {
                  const screen = portraitShots.find((r) => r.id === id)!;
                  return (
                    <li key={id}>
                      <span title={screen.name}>{screen.name}</span>
                      <button type="button" className="icon" aria-label={"Выше: " + screen.name}
                        disabled={uploadingScreens || index === 0} onClick={() => moveScreen(id, -1)}>
                        <ChevronUp size={14} aria-hidden="true" />
                      </button>
                      <button type="button" className="icon" aria-label={"Ниже: " + screen.name}
                        disabled={uploadingScreens || index === orderedScreens.length - 1} onClick={() => moveScreen(id, 1)}>
                        <ChevronDown size={14} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
            {portraitShots.length > 0 && (
              <div className="mockup-source-grid">
                {portraitShots.map((r) => {
                  const index = orderedScreens.indexOf(r.id);
                  return (
                    <label key={r.id}>
                      <img src={fileUrl(r.id, true)} alt="" width={100} height={180} loading="lazy" />
                      <span>
                        <input
                          type="checkbox"
                          checked={index >= 0}
                          disabled={uploadingScreens || (index < 0 && orderedScreens.length >= count)}
                          onChange={() => toggle(r.id, screenIds, setScreenIds)}
                        />
                        {r.name}
                      </span>
                      {index >= 0 && <small>Слайд {index + 1}</small>}
                    </label>
                  );
                })}
              </div>
            )}
            {ids.length > 1 && <p>Чтобы выбрать скриншоты, оставь одно приложение.</p>}
            <p className="muted" aria-live="polite">
              {orderedScreens.length
                ? `Выбрано ${orderedScreens.length} из ${count}`
                : "Без скриншотов получится концепт с нарисованными экранами."}
            </p>
          </fieldset>
        )}
        {canUseTheme && <ThemeOnlyToggle enabled={themeOnly} change={setThemeOnly}
          busy={busy} withText={types.includes("metadata")} />}
        {aiVisual && !themeOnly && (
          <>
            <Field title={"Соответствие стилю бренда · " + strength + " / 100"}>
              <input
                type="range"
                min={0}
                max={100}
                value={strength}
                onChange={(e) => setStrength(+e.target.value)}
              />
            </Field>
            <Field title="Язык текста на креативе">
              <select
                value={hideCopy ? "none" : creativeTextLocale}
                onChange={(e) => setCreativeTextLocale(e.target.value)}
                disabled={busy || hideCopy}
              >
                <option value="en-US">{localeName("en-US")} (en-US)</option>
                <option value="en-GB">{localeName("en-GB")} (en-GB)</option>
                <option value="ru-RU">{localeName("ru-RU")} (ru-RU)</option>
                {[...new Set([...(single?.locales || []), ...(creativeTextLocale === "none" ? [] : [creativeTextLocale])])]
                  .filter((code) => !["en-US", "en-GB", "ru-RU"].includes(code))
                  .map((code) => (
                    <option key={code} value={code}>
                      {localeName(code)} ({code})
                    </option>
                  ))}
                <option value="none" disabled={["required","preserve"].includes(controls["Текст"])}>Без текста на картинке</option>
              </select>
            </Field>
            <p className="muted">
              {hideCopy ? tr("Дополнительный текст выключен в контроле элементов.") :
                hideLogo ? tr("Логотип выключен в контроле элементов.") : "Название бренда сохраняет исходное написание."}
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => setAuto(e.target.checked)}
              />{" "}
              Подбирать активные референсы бренда
            </label>
            {!stubEnabled && !source && !refids.length && (
              <BrandSearch enabled={searchBrand} change={setSearchBrand}
                available={ctx.me.capabilities.some(c=>c.provider==="openai" && c.text)} busy={busy} />
            )}
            <label className="check">
              <input
                type="checkbox"
                disabled={hideLogo}
                checked={!hideLogo && obscureBrand}
                onChange={(e) => setObscureBrand(e.target.checked)}
              />{" "}
              Прикрыть логотип элементами поверх бренда
            </label>
            {!hideLogo && obscureBrand && (
              <>
                <Field
                  title={
                    "Закрытие логотипа · " + brandMaskPercent + " %"
                  }
                >
                  <input
                    type="range"
                    min={20}
                    max={90}
                    step={5}
                    value={brandMaskPercent}
                    onChange={(e) =>
                      setBrandMaskPercent(Number(e.target.value))
                    }
                  />
                </Field>
                <p className="muted">
                  ИИ оставит бренд узнаваемым, но перекроет примерно{" "}
                  {brandMaskPercent}% каждого знака в кадре — основной логотип и
                  принты на одежде, формах, бортах: дым, огонь, плазма или брызги.
                </p>
              </>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={appStubStyle}
                onChange={(e) => setAppStubStyle(e.target.checked)}
              />{" "}
              Стиль заглушки приложения (как казуальная игра)
            </label>
            {appStubStyle ? (
              <>
                <Field
                  title={"Сила заглушки · " + appStubPercent + " %"}
                >
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={appStubPercent}
                    aria-valuetext={stubEnabled ? appStubPercent + " %" : "0 %, заглушка выключена"}
                    onChange={(e) =>
                      setAppStubPercent(Number(e.target.value))
                    }
                  />
                </Field>
                <p className="muted">
                  {!stubEnabled
                    ? "Заглушка выключена. Используем стиль бренда без темы приложения."
                    : appStubPercent < 45
                    ? "Лёгкий намёк на мобильную игру: едва заметный HUD, сцена в основном как обычный крео бренда."
                    : appStubPercent < 75
                      ? "Заметная обложка казуалки: вымышленное название и HUD смешаны с брендом и сценой."
                      : "Сильная заглушка: кадр читается как листинг игры — название, уровни, прогресс, пазл/шестерёнки."}{" "}
                  {stubEnabled && !hideLogo && "Можно сочетать с прикрытием логотипа."}
                </p>
              </>
            ) : (
              <p className="muted">
                Тему приложения пропускаем.
                {!hideLogo && !obscureBrand && " Логотип оставляем открытым."}
              </p>
            )}
            {references.length && ids.length === 1 ? (
              <div className="ref-strip">
                {references.map((r) => (
                    <label key={r.id}>
                      <img src={fileUrl(r.id, true)} alt={r.name} />
                      <input
                        type="checkbox"
                        checked={refids.includes(r.id)}
                        onChange={() => toggle(r.id, refids, setRefids)}
                      />
                      {r.name}
                    </label>
                  ))}
              </div>
            ) : null}
            <details className="element-controls">
              <summary>{tr("Контроль элементов")}</summary>
              {!stubEnabled && <p className="muted element-controls-lead">
                {tr("Персонажей, предметы и палитру выберите в разделе «Сюжет и стиль».")}
              </p>}
              <div className="two">
                {elementControls.map(({ key, hint }) => {
                  const isObjects = key === "Объекты";
                  const mode = controls[key] || "auto";
                  return (
                    <div className="element-control" key={key}>
                      <Field title={key}>
                        <select
                          name={key}
                          aria-describedby={controlId+key}
                          disabled={busy}
                          value={mode}
                          onChange={(event) =>
                            setControls({ ...controls, [key]: event.target.value })
                          }
                        >
                          {elementModes.map(([value, name, note]) => (
                            <option key={value} value={value}
                              disabled={key === "Текст" && creativeTextLocale === "none" && (value === "required" || value === "preserve")}>
                              {tr(name+" · "+note)}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <p className="muted element-hint" id={controlId+key}>
                        {key === "Текст" && creativeTextLocale === "none"
                          ? tr("Чтобы добавить текст, выберите язык креатива.") : tr(hint)}
                      </p>
                      {isObjects && mode !== "auto" && (
                        <Field title="Уточнение к объектам">
                          <textarea
                            name="objectDetails"
                            rows={2}
                            maxLength={600}
                            value={objectDetails}
                            onChange={(event) =>
                              setObjectDetails(event.target.value)
                            }
                            placeholder={tr(objectExamples[mode])}
                          />
                        </Field>
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          </>
        )}
        {sceneOptions && <SceneFields value={sceneOptions} change={setScene}
          batch={batch} apps={batch ? selectedApps : []} busy={busy} paired={paired} mockup={mockup} controls={aiVisual ? controls : {}} />}
        {source && aiVisual && provider === "openai" && cap?.masks && (
          <MaskCanvas source={source} select={setMask} />
        )}
        {(type === "aso" || !!repeatSettings) && source?.kind === "metadata" && (
          <Field title="Какие поля изменить">
            <select name="field" value={field} onChange={e => setField(e.target.value)}>
              {[
                ["all", "Все поля"],
                ["title", "Название"],
                ["short", "Краткое описание"],
                ["full", "Полное описание"],
              ].map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
        )}
        {types.includes("metadata") && (
          <DescriptionFields apps={selectedApps} full={writesFull} value={description} change={setDescription}/>
        )}
        {((visual && !themeOnly) || needText) && (
          <Field
            title={
              themeOnly ? tr("Задание только для описаний") :
              mockup && !aiVisual && !needText
                ? "Фон и стиль серии"
                : "Задание для модели"
            }
          >
            <textarea
              name="prompt"
              rows={3}
              value={prompt}
              onChange={event => setPrompt(event.target.value)}
              placeholder={
                mockup && !needText
                  ? "Например, тёмный базальт, янтарная лава и дым вдоль горизонта…"
                  : "Укажите изменения, композицию или требования к тексту"
              }
            />
          </Field>
        )}
        <label className="check">
          <input
            type="checkbox"
            name="review"
            defaultChecked={!!initial?.review}
          />
          Отправить новые версии на согласование
        </label>
        <div className="estimate">
          <SlidersHorizontal size={16} />
          <span>
            {total} задач ·{" "}
            {[
              aiVisual && cap?.imageModel,
              needText && cap?.textModel,
              mockup && mockupFrame.join(" × "),
            ]
              .filter(Boolean)
              .join(" / ") || "Проверка"}
            <small>
              {mockup
                ? `${count} JPEG с общим фоном. Запросы к моделям: 1 текстовый, ${orderedScreens.length ? 1 : 1 + count} графических`
                : "Стоимость до ответа провайдера неизвестна"}
            </small>
          </span>
        </div>
        {!available && (
          <div className="notice">
            Подключите ключ и модель в настройках.{" "}
            <button
              type="button"
              className="link"
              onClick={() => {
                close();
                nav("settings");
              }}
            >
              Открыть настройки
            </button>
          </div>
        )}
        {batch && (
          <Field title="Название пресета">
            <input
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Для повторного использования"
            />
          </Field>
        )}
        {missingScreens && <div role="alert" className="alert">
          {tr("Часть скриншотов недоступна. Проверьте набор перед запуском.")}
          <button type="button" onClick={() => setScreenIds(orderedScreens)}>{tr("Убрать недоступные")}</button>
        </div>}
        {missingRefs && <div role="alert" className="alert">
          {tr("Часть референсов недоступна. Проверьте выбор перед запуском.")}
          <button type="button" onClick={() => setRefids(refids.filter(id => references.some(r => r.id === id)))}>{tr("Убрать недоступные")}</button>
        </div>}
        {(total > 200 || ids.length > 40) && <div className="alert" role="alert">{tr("В одном пакете до 40 приложений и 200 задач. Уменьшите выбор.")}</div>}
        {error && (
          <div role="alert" className="alert">
            {error}
          </div>
        )}
        <div className="form-actions">
          {batch && (
            <button
              value="preset"
              disabled={busy || !presetName.trim() || !total}
            >
              <Save size={14} />
              Сохранить пресет
            </button>
          )}
          <button
            className="primary"
            disabled={
              busy || !available || total > 200 || ids.length > 40 || !!missingRefs || uploadingScreens || (mockup && (!completeScreens || count < 3 || count > 5 || !!shots.error || (ids.length === 1 && !shots.data))) || (!total && type !== "reference-analysis")
            }
          >
            <Play size={14} />
            Запустить
          </button>
        </div>
      </form>
    </>
  );
  return embedded ? (
    <section className="panel">
      <div className="panel-head">
        <h2>Параметры генерации</h2>
      </div>
      {form}
    </section>
  ) : (
    <Modal title={title} close={close} wide>
      {form}
    </Modal>
  );
}

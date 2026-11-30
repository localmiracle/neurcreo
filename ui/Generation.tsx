"use client";
import { useState, type FormEvent } from "react";
import { Play, SlidersHorizontal, Save, Layers3 } from "lucide-react";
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
import MaskCanvas from "./MaskCanvas";
import { presetSizes } from "@/lib/schema";
export default function Generation({
  type,
  app,
  source,
  ctx,
  close,
  preset,
  initialSelection,
  selectedRows,
  embedded = false,
}: {
  type: string;
  app?: Entity;
  source?: Entity;
  ctx: Context;
  close: () => void;
  preset?: Entity;
  initialSelection?: { apps: string[]; types: string[]; locales?: string[] };
  selectedRows?: Entity[];
  embedded?: boolean;
}) {
  const initial: Record<string, unknown> | undefined =
    initialSelection || preset?.settings;
  const [mask, setMask] = useState("");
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
    [locales, setLocales] = useState(
      String(
        (initial?.locales as string[])?.join(", ") || source?.locale || "",
      ),
    ),
    [count, setCount] = useState(Number(initial?.count || 1)),
    [strength, setStrength] = useState(Number(initial?.strength ?? 65)),
    [refids, setRefids] = useState<string[]>((initial?.refs as string[]) || []),
    [auto, setAuto] = useState(initial?.useBrandRefs !== false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [presetName, setPresetName] = useState(""),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1);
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
    single && ids.length === 1
      ? "materials?kind=reference&brand=" + single.brand_id + "&size=100"
      : null,
    ctx.revision,
  );
  const cap = ctx.me.capabilities.find((p) => p.provider === provider);
  const batch = type === "automation",
    visual = types.some(
      (k) =>
        ![
          "metadata",
          "quality",
          "nlp",
          "reference-analysis",
          "embedding",
          "intent-analysis",
          "visual-check",
        ].includes(k),
    ),
    needText =
      types.includes("metadata") ||
      types.includes("intent-analysis") ||
      types.includes("visual-check") ||
      types.includes("reference-analysis");
  const available =
    (!types.includes("embedding") ||
      (cap?.connected &&
        cap.embeddingModel &&
        (source?.kind === "metadata" || provider === "gemini"))) &&
    (!visual || cap?.image) &&
    (!needText || cap?.text) &&
    (!types.includes("nlp") ||
      ctx.me.capabilities.some((p) => p.provider === "nlp" && p.connected));
  const locList = locales.split(/[,;\s]+/).filter(Boolean);
  const total = ids.reduce(
    (n, id) =>
      n +
      types.reduce(
        (v, k) =>
          v +
          (["metadata", "quality", "nlp"].includes(k)
            ? locList.length ||
              options.find((r) => r.id === id)?.locales.length ||
              1
            : 1) *
            (["quality", "nlp", "reference-analysis"].includes(k) ? 1 : count),
        0,
      ),
    0,
  );
  function toggle(v: string, arr: string[], set: (a: string[]) => void) {
    set(arr.includes(v) ? arr.filter((k) => k !== v) : [...arr, v]);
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
        locales: locList.length ? locList : undefined,
        strength,
        refs: refids,
        useBrandRefs: auto,
        width: +(f.get("width") || 1024),
        height: +(f.get("height") || 1024),
        field: f.get("field") || "all",
        prompt: f.get("prompt") || "",
        review: f.has("review"),
        elements: Object.fromEntries(
          [
            "Логотип",
            "Фон",
            "Персонаж",
            "Текст",
            "Палитра",
            "Объекты",
            "Иконки",
            "Макет устройства",
          ].map((k) => [k, f.get(k) || "auto"]),
        ),
      };
      if (type === "reference-analysis" && source) {
        await api("reference-analysis", { id: source.id, provider });
        ctx.notify("Анализ добавлен в очередь");
        nav("automation");
      } else if (save) {
        await api("presets", { name: presetName, settings: config });
        ctx.notify("Пресет сохранён");
      } else {
        await api("jobs", { ...config, requestKey: crypto.randomUUID() });
        ctx.notify("Задание добавлено в очередь");
        nav("automation");
      }
      ctx.refresh();
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const title = batch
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
            <Field title={batch ? "Приложения пакета" : "Приложение"}>
              <select
                multiple={batch}
                size={batch ? 4 : 1}
                value={batch ? ids : ids[0] || ""}
                required
                onChange={(e) => {
                  const chosen = [...e.target.selectedOptions].map(
                    (o) => o.value,
                  );
                  setIds(chosen);
                  if (batch)
                    setRemembered(options.filter((r) => chosen.includes(r.id)));
                  setRefids([]);
                }}
              >
                {!batch && <option value="">Выберите приложение</option>}
                {options.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.brand}
                  </option>
                ))}
              </select>
            </Field>
            {(apps.data?.more || page > 1 || search) && (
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
        {batch ? (
          <div className="chips">
            {["icon", "banner", "metadata", "quality", "nlp"].map((k) => (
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
                value={types[0]}
                onChange={(e) => setTypes([e.target.value])}
              >
                {[
                  "icon",
                  "banner",
                  "screenshot",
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
        {(visual || needText || type === "embedding") && (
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
            <Field title="Вариантов на материал">
              <input
                type="number"
                value={count}
                min={1}
                max={8}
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
                  defaultValue={i ? 1920 : 1080}
                  min={64}
                  max={4096}
                />
              </Field>
            ))}
          </div>
        )}
        {types.some((k) => ["metadata", "quality", "nlp"].includes(k)) && (
          <Field title="Локали через запятую">
            <input
              value={locales}
              onChange={(e) => setLocales(e.target.value)}
              placeholder={
                single?.locales.join(", ") || "Все локали выбранных приложений"
              }
            />
          </Field>
        )}
        {visual && (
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
            <label className="check">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => setAuto(e.target.checked)}
              />{" "}
              Подбирать активные референсы бренда
            </label>
            {refs.data?.items.length && ids.length === 1 ? (
              <div className="ref-strip">
                {refs.data.items
                  .filter((r) => r.payload.enabled !== false)
                  .map((r) => (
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
            <details>
              <summary>Контроль элементов</summary>
              <div className="two">
                {[
                  "Логотип",
                  "Фон",
                  "Персонаж",
                  "Текст",
                  "Палитра",
                  "Объекты",
                  "Иконки",
                  "Макет устройства",
                ].map((k) => (
                  <Field key={k} title={k}>
                    <select
                      name={k}
                      defaultValue={String(
                        (initial?.elements as Record<string, string>)?.[k] ||
                          "auto",
                      )}
                    >
                      {[
                        ["auto", "Авто"],
                        ["required", "Добавить"],
                        ["excluded", "Исключить"],
                        ["preserve", "Сохранить"],
                      ].map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </Field>
                ))}
              </div>
            </details>
          </>
        )}
        {source && visual && provider === "openai" && cap?.masks && (
          <MaskCanvas source={source} select={setMask} />
        )}
        {type === "aso" && source?.kind === "metadata" && (
          <Field title="Какие поля изменить">
            <select name="field">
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
        {(visual || needText) && (
          <Field title="Задание для модели">
            <textarea
              name="prompt"
              rows={3}
              defaultValue={String(initial?.prompt || "")}
              placeholder="Укажите изменения, композицию или требования к тексту"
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
            {[visual && cap?.imageModel, needText && cap?.textModel]
              .filter(Boolean)
              .join(" / ") || "Проверка"}
            <small>Стоимость до ответа провайдера неизвестна</small>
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
              busy || !available || (!total && type !== "reference-analysis")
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

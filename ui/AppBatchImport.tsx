"use client";
import { tr } from "@/lib/i18n";
import { SceneFields } from "./SceneFields";
import { importBrandCount } from "@/lib/batch-preview";
import { effectiveScene, sceneSettings } from "@/lib/creative-scene";
import { ThemeOnlyToggle } from "./BrandPreparation";
import { CreativeFields, useCreativeOptions } from "./CreativeFields";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { Upload } from "lucide-react";
import { api, nav, type Context, type Entity } from "@/lib/client";
import { Field, Modal } from "./common";
import { SelectEntity } from "./Forms";
import DescriptionFields, { descriptionOptions } from "./DescriptionFields";
import Generation from "./Generation";
import LocalePicker from "./LocalePicker";

type BatchResult = { count: number; created: number; missingFacts: number; apps: Entity[] };
const materials = [
  { type: "metadata", label: "Описания" },
  { type: "banner", label: "Баннеры" },
  { type: "icon", label: "Иконки" },
] as const;
type Material = (typeof materials)[number]["type"];

function BatchMaterials({
  types, setTypes, disabled = false,
}: {
  types: Material[];
  setTypes: (types: Material[]) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="batch-materials" disabled={disabled}>
      <legend>{tr("Что подготовить")}</legend>
      <div className="chips">
        {materials.map(({ type, label }) => (
          <label key={type}>
            <input
              type="checkbox"
              name={type}
              data-tour-anchor={type === "metadata" ? "batch-text" : undefined}
              checked={types.includes(type)}
              onChange={() => setTypes(types.includes(type)
                ? types.filter((value) => value !== type)
                : [...types, type])}
            />
            {tr(label)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// Only the shared picker is interactive. The tour never mounts the import form.
export function BatchPractice() {
  const [types, setTypes] = useState<Material[]>(materials.map(({ type }) => type));
  return (
    <section className="tour-export panel inset">
      <h2>{tr("Добавить приложения списком")}</h2>
      <p>{tr("В рабочую форму можно вставить названия построчно, JSON или таблицу. Здесь уже есть два примера.")}</p>
      <Field title="Список приложений">
        <textarea name="sample-apps" readOnly rows={2} value={"Trail Atlas\nSummit Maps"} />
      </Field>
      <BatchMaterials types={types} setTypes={setTypes} />
    </section>
  );
}

const examplePlaceholder = `[
  {
    "name": "Chicken Road: Flame Strike",
    "brand": "Chicken Road",
    "package": "com.flamegold.doublestrike",
    "facts": "Огненная лава, расплавленная арена, золотой страйк",
    "locales": "en-US"
  }
]`;

export default function AppBatchImport({ ctx, close }: { ctx: Context; close: () => void }) {
  const [description,setDescription] = useState(() => descriptionOptions());
  const [scene,setScene] = useState(() => sceneSettings());
  const [themeOnly, setThemeOnly] = useState(false);
  const creative = useCreativeOptions();
  const [input, setInput] = useState("");
  const [assignedBrand, setAssignedBrand] = useState("");
  const [fileName, setFileName] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<BatchResult | null>(null);
  const [locales, setLocales] = useState<string[]>([]);
  const [types, setTypes] = useState<Material[]>(materials.map(({ type }) => type));
  const attempt = useRef<{ fingerprint: string; requestKey: string } | null>(null);
  const hasText = types.includes("metadata");
  const hasImages = types.some((type) => type !== "metadata");
  const showBrand = hasImages && !themeOnly;
  const mixedBrands = useMemo(
    () => importBrandCount(input, assignedBrand) > 1,
    [input, assignedBrand],
  );
  const sceneOptions = showBrand && !creative.stubEnabled
    ? effectiveScene(scene, creative.controls, false) : undefined;
  const imageOptions = hasImages && themeOnly ? { themeOnly: true, searchBrand: false }
    : showBrand ? { ...creative.settings, scene: sceneOptions } : {};
  const provider = ctx.me.capabilities.find((cap) =>
    cap.provider !== "nlp" && cap.connected && (!hasText || cap.text) && (!hasImages || cap.image),
  );
  const ready = !pending && !!input.trim();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    const mode = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") || "generate";
    const brand_id = new FormData(event.currentTarget).get("brand_id") || undefined;
    const data = { input, brand_id, locales: locales.length ? locales : undefined };
    setPending(mode);
    setError("");
    try {
      if (mode === "generate") {
        if (!provider || !types.length) return;
        const generation = { types, provider: provider.provider, ...imageOptions, ...(hasText && description) };
        const fingerprint = JSON.stringify({ ...data, generation });
        if (attempt.current?.fingerprint !== fingerprint)
          attempt.current = { fingerprint, requestKey: crypto.randomUUID() };
        await api("import-apps", {
          ...data, generation: { ...generation, requestKey: attempt.current.requestKey },
        });
        ctx.refresh();
        close();
        nav("automation");
        ctx.notify("Партия в очереди");
        return;
      }
      const imported = await api<BatchResult>("import-apps", { ...data, forGeneration: mode === "manual" });
      ctx.refresh();
      if (mode === "manual") setResult(imported);
      else {
        close();
        ctx.notify("Приложений в списке · " + imported.count + ", добавлено · " + imported.created);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(null);
    }
  }

  if (result)
    return (
      <Generation
        type="automation"
        ctx={ctx}
        close={close}
        selectedRows={result.apps}
        initialSelection={{ ...description, ...imageOptions, apps: result.apps.map((app) => app.id), types, locales }}
        batchNotice={result.missingFacts > 0
          ? "В " + result.missingFacts + " карточках пока нет фактов о функциях. Добавьте их для предметного описания."
          : undefined}
      />
    );

  return (
    <Modal title={tr("Добавить приложения списком")} close={close} wide>
      <form className="form-body batch-form" onSubmit={submit} aria-busy={!!pending}>
        <Field title="Список приложений">
          <textarea
            name="input"
            rows={10}
            maxLength={200000}
            autoComplete="off"
            required
            disabled={!!pending}
            spellCheck={false}
            aria-describedby="batch-input-help"
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              setFileName("");
            }}
            placeholder={examplePlaceholder}
          />
        </Field>
        <div className="batch-input-options">
          <label className="batch-file">
            <Upload size={15} aria-hidden="true" />
            <span>{fileName || "Загрузить файл"}</span>
            <input
              aria-label="Загрузить файл"
              type="file"
              name="batch_file"
              accept=".json,.csv,.tsv,.txt,application/json,text/csv,text/tab-separated-values,text/plain"
              disabled={!!pending}
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!file) return;
                setError("");
                if (file.size > 800000) {
                  setError("Выберите файл меньше 800 КБ");
                  return;
                }
                setPending("file");
                try {
                  const text = await file.text();
                  if (text.length > 200000) throw Error("Сократите таблицу до 200000 символов");
                  setInput(text);
                  setFileName(file.name);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setPending(null);
                }
              }}
            />
          </label>
          <span className="muted" id="batch-input-help">
            JSON, таблица или названия построчно. До 40 за запуск с генерацией.
          </span>
        </div>
        <p className="muted">
          {!(themeOnly && hasImages) && "Для точного поиска укажите бренд отдельно от названия приложения. "}
          <a href="/api/batch-template" download="BATCH_APP_IMPORT_AI.md">Скачать шаблон для AI</a>
        </p>
        <BatchMaterials types={types} setTypes={setTypes} disabled={!!pending} />
        {hasImages && <ThemeOnlyToggle enabled={themeOnly} change={setThemeOnly}
          busy={!!pending} withText={hasText} importing />}
        {showBrand && (
          <CreativeFields options={creative} busy={!!pending} importing locales={locales}
            searchAvailable={ctx.me.capabilities.some(c=>c.provider==="openai" && c.text)} />
        )}
        {sceneOptions && <SceneFields value={sceneOptions} change={setScene} batch busy={!!pending} controls={creative.controls}
          mixedBrands={mixedBrands} paired={types.includes("icon") && types.includes("banner")} />}
        {hasText && <DescriptionFields value={description} change={setDescription}/>}
        <LocalePicker
          title="Языки карточек и описаний"
          value={locales}
          onChange={setLocales}
          placeholder="Как в карточках и файле"
          disabled={!!pending}
        />
        {types.length > 0 && !provider && (
          <p className="muted">
            Для выбранных материалов нужен провайдер с подходящей моделью. <a href="#settings" onClick={close}>Открыть настройки</a>
          </p>
        )}
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="actions">
          <button className="primary" type="submit" value="generate" disabled={!ready || !types.length || !provider}>
            {pending === "generate" ? "Запускаем…" : "Запустить для списка"}
          </button>
        </div>
        <details className="batch-advanced">
          <summary>Дополнительно</summary>
          <p className="muted">
            Вставьте JSON-массив или таблицу из Excel / Google Sheets. Файлы: JSON, CSV, TSV, TXT.
          </p>
          <p>
            Заголовки таблицы: «Название», «Бренд», «Package ID», «Тема»/«Факты», «Локали».
            В JSON — поля <code>name</code>, <code>brand</code>, <code>package</code>, <code>facts</code>, <code>locales</code>.
            Без языка в строке для новой карточки используется <code>en-US</code>.
          </p>
          <fieldset disabled={!!pending}>
            <Field title="Общий бренд">
              <SelectEntity type="brands" name="brand_id" required={false} blank="Определить по списку" onSelect={(id, label) => setAssignedBrand(id ? label : "")} />
            </Field>
          </fieldset>
          <div className="actions">
            <button type="submit" value="import" disabled={!ready}>
              {pending === "import" ? "Добавляем…" : "Только добавить"}
            </button>
            <button type="submit" value="manual" disabled={!ready}>
              {pending === "manual" ? "Открываем…" : "Настроить задание вручную"}
            </button>
          </div>
        </details>
      </form>
    </Modal>
  );
}

"use client";
import { useState, type FormEvent } from "react";
import { UploadCloud, Check, Save } from "lucide-react";
import {
  type Context,
  type Entity,
  type Page,
  api,
  request,
  useLoad,
  nav,
  label,
} from "@/lib/client";
import { Field, Modal } from "./common";
import { tr } from "@/lib/i18n";
import { kinds } from "@/lib/schema";
import { brandLanguageEntries, playLocales } from "@/lib/locales";
import LocalePicker, { LocaleOptions } from "./LocalePicker";
export const dataOf = (form: HTMLFormElement) =>
  Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
export function ExportOptions() {
  return (
    <>
      <Field title="Версии">
        <select name="scope">
          <option value="approved">{tr("Только утверждённые")}</option>
          <option value="draft">
            {tr("Референсы (последние версии)")}
          </option>
        </select>
      </Field>
      <Field title="Формат">
        <select name="format" data-tour-anchor="export-format">
          <option value="zip">{tr("ZIP · полный комплект")}</option>
          <option value="json">{tr("JSON · манифест и метаданные")}</option>
          <option value="csv">{tr("CSV · метаданные")}</option>
        </select>
      </Field>
    </>
  );
}
export function SelectEntity({
  type,
  name,
  defaultValue,
  defaultLabel,
  required = true,
  blank = "Выберите…",
  onSelect,
}: {
  type: string;
  name: string;
  defaultValue?: string;
  defaultLabel?: string;
  required?: boolean;
  blank?: string;
  onSelect?: (id: string, label: string) => void;
}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<{ id: string; label: string }>();
  const value = picked?.id ?? defaultValue ?? "";
  const { data, error } = useLoad<Page>(
    type + "?size=100&page=" + page + "&q=" + encodeURIComponent(search),
  );
  const pinned = value && !data?.items.some((entry) => entry.id === value);
  const label = picked?.label || defaultLabel;
  const detail = useLoad<Entity>(
    pinned && !label && data
      ? (type === "brands" ? "brand?id=" : "application?app=") + value
      : null,
  );
  return (
    <>
      <select
        name={name}
        onChange={(e) => {
          const id = e.target.value;
          setPicked({ id, label: e.target.selectedOptions[0].text });
          onSelect?.(id, e.target.selectedOptions[0].text);
        }}
        value={value}
        required={required}
        aria-busy={!data && !error}
      >
        <option value="">{tr(blank)}</option>
        {pinned && (
          <option value={value}>
            {label ||
              detail.data?.name ||
              tr(detail.error || error ? "Название недоступно" : "Загрузка…")}
          </option>
        )}
        {data?.items.map((v) => (
          <option value={v.id} key={v.id}>
            {v.name}
          </option>
        ))}
      </select>
      {(data?.more || page > 1 || search || searching) && (
        <span className="selector-tools">
          <input
            aria-label={tr("Поиск в каталоге")}
            placeholder={tr("Поиск в каталоге")}
            autoComplete="off"
            value={search}
            onFocus={() => setSearching(true)}
            onBlur={() => setSearching(false)}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {page > 1 && (
            <button type="button" onClick={() => setPage(page - 1)}>
              {tr("Назад")}
            </button>
          )}
          {data?.more && (
            <button type="button" onClick={() => setPage(page + 1)}>
              {tr("Далее")}
            </button>
          )}
        </span>
      )}
      {(error || detail.error) && (
        <small role="alert" className="error-text">
          {error || detail.error}
        </small>
      )}
    </>
  );
}
export const profileFields: Record<string, string> = {
  description: "Описание бренда",
  category: "Категория",
  audience: "Целевая аудитория",
  rights: "Права на использование",
  markets: "Рынки",
  owner: "Ответственный",
  style: "Визуальный стиль",
  colors: "Палитра",
  rules: "Обязательные визуальные правила",
  tone: "Тон коммуникации",
  keywords: "Ключевые фразы",
  excluded: "Исключённые фразы",
  intents: "Намерения пользователя",
  claims: "Ограничения утверждений",
  examples: "Примеры метаданных",
};
export const formTitles: Record<string, string> = {
  brand: "Профиль бренда",
  application: "Карточка приложения",
  upload: "Загрузить изображения",
  knowledge: "Документ базы знаний",
  exports: "Экспорт материалов",
  invite: "Пригласить сотрудника",
  reference: "Параметры референса",
};
export function GeneralForm({
  mode,
  item,
  ctx,
  close,
}: {
  mode: string;
  item?: Entity;
  ctx: Context;
  close: () => void;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [invite, setInvite] = useState(""),
    [brand, setBrand] = useState(item?.brand_id || ""),
    [uploadApp, setUploadApp] = useState(item?.app_id || ""),
    [files, setFiles] = useState<File[]>([]),
    [body, setBody] = useState(item?.body || ""),
    [uploadInfo, setUploadInfo] = useState("");
  const [appLocales, setAppLocales] = useState(item?.locales || ["en-US"]);
  const [brandLanguages, setBrandLanguages] = useState<string[] | null>(null);
  const savedBrandLanguages = brandLanguageEntries(item?.profile?.languages);
  const apps = useLoad<Page>(
    mode === "upload" && brand ? "applications?size=100&brand=" + brand : null,
    ctx.revision,
  );
  const uploadLocales = apps.data?.items.find((entry) => entry.id === uploadApp)?.locales
    || (item?.app_id === uploadApp ? item?.locales : undefined)
    || [];
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const v = dataOf(e.currentTarget);
    try {
      let result: Entity | undefined;
      if (mode === "brand")
        result = await api("brands", {
          name: v.name,
          id: item?.id || undefined,
          version: item?.version,
          profile: {
            ...Object.fromEntries(
              [...Object.keys(profileFields), "status"].map((k) => [
                k,
                v[k] ?? item?.profile?.[k] ?? "",
              ]),
            ),
            languages: brandLanguages?.join(", ") ?? item?.profile?.languages ?? "",
          },
        });
      if (mode === "application")
        result = await api("applications", {
          ...v,
          id: item?.id || undefined,
          brand_id: v.brand_id,
          locales: appLocales,
        });
      if (mode === "knowledge")
        await api("knowledge", {
          ...v,
          id: item?.id || undefined,
          brand_id: v.brand_id || null,
          body,
          enabled: v.enabled === "on",
        });
      if (mode === "reference")
        await api("reference", {
          ...v,
          id: item?.id || undefined,
          priority: Number(v.priority),
          enabled: v.enabled === "on",
          analysis: JSON.parse(v.analysis || "{}"),
        });
      if (mode === "invite") {
        const r = await api<{ invite: string }>("invite", {
          ...v,
          brands: v.brand_id ? [v.brand_id] : null,
        });
        setInvite(location.origin + "/?invite=" + r.invite);
        ctx.refresh();
        return;
      }
      if (mode === "exports") {
        const res = await request("exports", {
          app_id: v.app_id,
          format: v.format,
          draft: v.scope === "draft",
        });
        const url = URL.createObjectURL(await res.blob()),
          a = document.createElement("a");
        a.href = url;
        a.download = decodeURIComponent(
          res.headers.get("content-disposition")?.split("''")[1] ||
            "studio." + v.format,
        );
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
      }
      if (mode === "upload") {
        if (!files.length) throw new Error("Выберите изображения");
        let completed = 0;
        for (const file of files) {
          const f = new FormData();
          for (const k of [
            "brand_id",
            "app_id",
            "locale",
            "kind",
            "tags",
            "rights",
            "role",
          ])
            f.set(k, v[k] || "");
          f.set("file", file);
          await api("upload", f);
          completed++;
          setFiles(files.slice(completed));
          setUploadInfo("Сохранено " + completed + " из " + files.length);
        }
      }
      ctx.refresh();
      close();
      ctx.notify(
        mode === "exports"
          ? "Пакет подготовлен"
          : mode === "upload"
            ? "Изображения сохранены"
            : "Сохранено",
      );
      if (mode === "application" && result) nav("application/" + result.id);
      if (mode === "brand" && result) nav("brands");
    } catch (e) {
      setError((e as Error).message);
      ctx.refresh();
    } finally {
      setBusy(false);
    }
  }
  const input = (
    key: string,
    title: string,
    value = "",
    required = false,
    multi = false,
  ) => (
    <Field key={key} title={title}>
      {multi ? (
        <textarea
          name={key}
          defaultValue={value}
          required={required}
          rows={3}
        />
      ) : (
        <input name={key} defaultValue={value} required={required} />
      )}
    </Field>
  );
  return (
    <Modal
      title={formTitles[mode]}
      close={close}
      wide={["brand", "application", "reference"].includes(mode)}
    >
      <form onSubmit={submit} className="form-body">
        {mode === "brand" && (
          <>
            {input("name", "Название бренда", item?.name, true)}
            <div className="two">
              {input("category", "Категория", item?.profile.category)}
              <Field title="Статус">
                <select
                  name="status"
                  defaultValue={item?.profile.status || "active"}
                >
                  {["active", "draft", "archived"].map((k) => (
                    <option key={k} value={k}>
                      {label(k)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <LocalePicker
              title="Языки бренда"
              value={brandLanguages ?? savedBrandLanguages}
              onChange={setBrandLanguages}
              codes={[...new Set([...playLocales, ...savedBrandLanguages])]}
              disabled={busy}
            />
            {[
              [
                "Основные данные",
                [
                  "description",
                  "rights",
                  "audience",
                  "markets",
                  "owner",
                ],
              ],
              ["Визуальный профиль", ["style", "colors", "rules"]],
              [
                "Семантический профиль",
                [
                  "tone",
                  "keywords",
                  "excluded",
                  "intents",
                  "claims",
                  "examples",
                ],
              ],
            ].map(([title, fields]) => (
              <details key={String(title)} open={title === "Основные данные"}>
                <summary>{title}</summary>
                <div className="two">
                  {(fields as string[]).map((k) =>
                    input(
                      k,
                      profileFields[k],
                      item?.profile[k],
                      false,
                      ["description", "rules", "examples"].includes(k),
                    ),
                  )}
                </div>
              </details>
            ))}
          </>
        )}
        {mode === "application" && (
          <>
            {input("name", "Название приложения", item?.name, true)}
            <div className="two">
              <Field title="Бренд">
                <SelectEntity
                  type="brands"
                  name="brand_id"
                  defaultValue={item?.brand_id}
                  defaultLabel={item?.brand}
                />
              </Field>
              {input("package", "Package name", item?.package, true)}
            </div>
            {input(
              "facts",
              "Подтверждённые функции приложения",
              item?.facts,
              true,
              true,
            )}
            <div className="two">
              <LocalePicker
                title="Языки приложения"
                value={appLocales}
                onChange={setAppLocales}
                codes={[...new Set([...playLocales, ...(item?.locales || [])])]}
                disabled={busy}
                required
              />
              {input("category", "Категория", item?.category)}
              {input("owner_name", "Ответственный", item?.owner_name)}
              {input("markets", "Рынки приложения", item?.markets)}
              {input(
                "creative_notes",
                "Индивидуальные визуальные требования",
                item?.creative_notes,
                false,
                true,
              )}
              {input(
                "semantic_notes",
                "Индивидуальные требования к тексту",
                item?.semantic_notes,
                false,
                true,
              )}
            </div>
            <Field title="Статус">
              <select
                name="status"
                defaultValue={item?.status || "preparation"}
              >
                {["preparation", "active", "archived"].map((v) => (
                  <option value={v} key={v}>
                    {label(v)}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
        {mode === "upload" && (
          <>
            <div>
              <Field title="Бренд">
                <SelectEntity
                  type="brands"
                  name="brand_id"
                  onSelect={(id) => {
                    setBrand(id);
                    setUploadApp("");
                  }}
                  defaultValue={brand}
                  defaultLabel={item?.brand}
                />
              </Field>
            </div>
            <div className="two">
              <Field title="Приложение">
                <select
                  name="app_id"
                  value={uploadApp}
                  onChange={(e) => setUploadApp(e.target.value)}
                >
                  <option value="">На уровне бренда</option>
                  {uploadApp && item?.app_id === uploadApp && !apps.data?.items.some((entry) => entry.id === uploadApp) && (
                    <option value={uploadApp}>{item.name}</option>
                  )}
                  {apps.data?.items.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field title="Тип материала">
                <select name="kind" defaultValue={item?.kind || "reference"}>
                  {kinds.map((k) => (
                    <option key={k} value={k}>
                      {label(k)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            {uploadApp && (
              <Field title="Язык изображения">
                <select key={uploadApp} name="locale" defaultValue="">
                  <option value="">{tr("Для всех языков")}</option>
                  <LocaleOptions codes={uploadLocales} />
                </select>
              </Field>
            )}
            <label
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                setFiles([...e.dataTransfer.files]);
              }}
            >
              <UploadCloud size={26} />
              <b>Выбрать изображения</b>
              <span>PNG, JPEG, WebP · до 12 МБ на файл</span>
              <input
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setFiles([...(e.target.files || [])])}
              />
            </label>
            {files.length > 0 && (
              <small>{files.map((f) => f.name).join(", ")}</small>
            )}
            {input("rights", "Права использования")}
            {input("tags", "Теги")}
            {input("role", "Роль в генерации", "Визуальный стиль")}
            {uploadInfo && <p>{uploadInfo}</p>}
          </>
        )}
        {mode === "reference" && (
          <>
            {input("name", "Название", item?.name, true)}
            <div className="two">
              {["category", "role", "tags", "rights", "description"].map(
                (k, i) =>
                  input(
                    k,
                    ["Категория", "Роль", "Теги", "Права", "Описание"][i],
                    String(item?.payload[k] || ""),
                  ),
              )}
            </div>
            <Field title="Приоритет 0–100">
              <input
                type="number"
                min="0"
                max="100"
                name="priority"
                defaultValue={Number(item?.payload.priority ?? 50)}
              />
            </Field>
            <Field title="Визуальный анализ (JSON)">
              <textarea
                name="analysis"
                defaultValue={JSON.stringify(
                  item?.payload.analysis || {},
                  null,
                  2,
                )}
              />
            </Field>
            <label className="check">
              <input
                name="enabled"
                type="checkbox"
                defaultChecked={item?.payload.enabled !== false}
              />
              Использовать при генерации
            </label>
          </>
        )}
        {mode === "exports" && (
          <>
            <Field title="Приложение">
              <SelectEntity
                name="app_id"
                type="applications"
                defaultValue={item?.id}
                defaultLabel={item?.name}
              />
            </Field>
            <ExportOptions />
          </>
        )}
        {mode === "knowledge" && (
          <>
            {input("title", "Название", item?.title, true)}
            <div className="two">
              <Field title="Тип источника">
                <select
                  name="category"
                  defaultValue={item?.category || "Внутренний стандарт"}
                >
                  {[
                    "Официальное требование",
                    "Техническая документация",
                    "Рекомендация",
                    "Внутренний стандарт",
                    "Наблюдение",
                    "Гипотеза",
                    "Шаблон промпта",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field title="Область">
                <SelectEntity
                  name="brand_id"
                  type="brands"
                  required={false}
                  blank="Все бренды"
                  defaultValue={item?.brand_id}
                  defaultLabel={item?.brand}
                />
              </Field>
            </div>
            {input("source", "Источник", item?.source)}
            <Field title="Импорт Markdown или TXT">
              <input
                type="file"
                accept=".md,.txt"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f && f.size <= 200000) setBody(await f.text());
                  else setError("Максимум 200 КБ");
                }}
              />
            </Field>
            <Field title="Текст">
              <textarea
                rows={8}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
              />
            </Field>
            <label className="check">
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={item?.enabled ?? true}
              />
              Использовать документ
            </label>
          </>
        )}
        {mode === "invite" && (
          <>
            <Field title="Электронная почта">
              <input type="email" name="email" required />
            </Field>
            <Field title="Роль">
              <select name="role">
                {[
                  "viewer",
                  "operator",
                  "designer",
                  "aso",
                  "manager",
                  "administrator",
                ].map((v) => (
                  <option value={v} key={v}>
                    {label(v === "aso" ? "asoRole" : v)}
                  </option>
                ))}
              </select>
            </Field>
            <Field title="Доступ к брендам">
              <SelectEntity
                type="brands"
                name="brand_id"
                required={false}
                blank="Все бренды"
              />
            </Field>
            {invite && (
              <Field title="Ссылка на 48 часов">
                <input
                  readOnly
                  value={invite}
                  onFocus={(e) => e.target.select()}
                />
              </Field>
            )}
          </>
        )}
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button type="button" onClick={close}>
            Закрыть
          </button>
          <button className="primary" disabled={busy}>
            {mode === "upload" ? (
              <UploadCloud size={16} />
            ) : mode === "exports" ? (
              <Check size={16} />
            ) : (
              <Save size={16} />
            )}{" "}
            {busy
              ? "Сохранение…"
              : mode === "exports"
                ? "Скачать"
                : mode === "invite"
                  ? "Создать ссылку"
                  : "Сохранить"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

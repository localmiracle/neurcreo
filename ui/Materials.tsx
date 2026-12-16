"use client";
import { creativeName } from "@/lib/creative-files";
import { ageNote, isTemporaryPackage, packageCount, withNotice, withoutNotice } from "@/lib/listing-options";
import { tr } from "@/lib/i18n";
import CreativeWorkbench from "./CreativeWorkbench";
import { roles } from "@/lib/roles";
import { percent } from "@/lib/aso-display";
import { localeName } from "@/lib/locales";
import NlpReport from "./NlpReport";
import { useState, type FormEvent, useRef } from "react";
import {
  Check,
  Download,
  MessageSquare,
  Save,
  ScanLine,
  Send,
  Trash2,
  WandSparkles,
} from "lucide-react";
import {
  type Context,
  type Entity,
  type Detail,
  type Page,
  type Quality,
  api,
  nav,
  useLoad,
  date,
  label,
  fileUrl,
} from "@/lib/client";
import { Modal, Field, Empty, Loading, Badge, Panel, Head } from "./common";
import { SelectEntity } from "./Forms";
import Generation from "./Generation";
import { LocaleOptions } from "./LocalePicker";
const string = (v: unknown) => String(v ?? "");
function MatchedListing({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const result = useLoad<Detail>(open ? "detail?id=" + id : null);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Текст для сравнения</summary>
      {open &&
        (result.data ? (
          <>
            <small>
              {result.data.app} · {localeName(result.data.locale)} · v{result.data.version}
            </small>
            <p className="preserve">{string(result.data.payload.full)}</p>
          </>
        ) : (
          <Loading error={result.error} />
        ))}
    </details>
  );
}
export function QualityPanel({ q }: { q: Quality }) {
  return (
    <div className="quality">
      <div className="score">
        <ScanLine size={20} />
        <strong>
          {q.points} <small>/ {q.available}</small>
        </strong>
        <span>
          {q.partial ? "Частичная оценка" : "Внутренняя оценка"}
          <br />
          Правила v{q.version}
        </span>
      </div>
      {q.issues?.map((i) => (
        <p className="alert" key={i}>
          {i}
        </p>
      ))}
      <details className="report-block">
        <summary>Состав оценки</summary>
        {q.components?.map((c) => (
          <div className="quality-row" key={c.key}>
            <div>
              <b>{label(c.key)}</b>
              <small>{c.reason}</small>
            </div>
            <strong>
              {c.points ?? "—"} / {c.weight}
            </strong>
          </div>
        ))}
      </details>
      <details className="report-block" open>
        <summary>Ключи и плотность</summary>
        {q.brandTerm && (
          <p className="brand-count">
            <strong>{q.brandTerm.keyword}</strong> · упоминаний бренда в полном
            описании: {q.brandTerm.hits} ({percent(q.brandTerm.density)})
          </p>
        )}
        {q.keywords?.length ? (
          <>
            <p className="report-note">
              Вхождения по полям. Плотность — доля слов полного описания,
              занятых фразой.
              {q.fullWords !== undefined &&
                " Слов в описании — " + q.fullWords + "."}
            </p>
            <div
              className="table-scroll"
              role="region"
              aria-label="Таблица плотности ключевых фраз"
              tabIndex={0}
            >
              <table
                className="metric-table term-metrics"
                aria-label="Плотность ключевых фраз"
              >
                <thead>
                  <tr>
                    {[
                      "Фраза",
                      "Название",
                      "Краткое",
                      "Полное",
                      "Плотность",
                    ].map((h) => (
                      <th scope="col" key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {q.keywords.map((k, i) => (
                    <tr key={i}>
                      <th scope="row">{k.keyword}</th>
                      <td data-field="Название">{k.titleHits ?? "—"}</td>
                      <td data-field="Краткое">{k.shortHits ?? "—"}</td>
                      <td data-field="Полное">{k.hits}</td>
                      <td data-field="Плотность">{percent(k.density)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="report-note">
            В этой версии нет целевых фраз для подсчёта.
          </p>
        )}
      </details>
      <details className="report-block" open>
        <summary>Сходство текстов</summary>
        <p className="report-note">
          {q.scopeLimited
            ? "Показаны доступные совпадения."
            : q.corpus
              ? "Сравнение с текстами этой локали · " + q.corpus
              : "Корпус для сравнения в этой локали пуст."}
        </p>
        {q.matches?.length
          ? q.matches.map((m) => (
              <div className="match-result" key={m.id}>
                <strong>{m.name}</strong>
                <span>
                  {m.exact
                    ? "Точный дубль после нормализации"
                    : "Сходство по триграммам · " + percent(m.jaccard * 100)}
                </span>
                <small>{m.fragments.join(" · ")}</small>
                <MatchedListing id={m.id} />
              </div>
            ))
          : !!q.corpus && (
              <p className="report-note">
                Совпадающие фрагменты не найдены среди доступных результатов.
              </p>
            )}
      </details>
      {q.intent && (
        <details open>
          <summary>Интенты и проверка фактов</summary>
          <p>{q.intent.explanation}</p>
          <p>{q.intent.readability}</p>
          {q.intent.languageNotes?.map((n) => (
            <p key={n}>{n}</p>
          ))}
          <small>Предполагаемые интенты</small>
          <p>{q.intent.intents.join(" · ")}</p>
          {q.intent.unsupportedClaims.map((c) => (
            <p className="alert" key={c}>
              {c}
            </p>
          ))}
        </details>
      )}
      {q.nlp ? (
        <NlpReport report={q.nlp} keywords={q.keywords || []} />
      ) : (
        <p className="report-note">
          Для этой версии ещё нет отчёта Google NLP.
        </p>
      )}
    </div>
  );
}
export function AssetEditor({
  item,
  ctx,
  close,
}: {
  item: Entity;
  ctx: Context;
  close: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    [caption, setCaption] = useState(""),
    [pos, setPos] = useState(85),
    [size, setSize] = useState(6),
    [color, setColor] = useState("#ffffff"),
    [logo, setLogo] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const logos = useLoad<Page>(
    "materials?kind=logo&status=approved&brand=" + item.brand_id,
  );
  async function draw() {
    const c = ref.current!;
    const load = (url: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });
    const img = await load(fileUrl(item.id));
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext("2d")!;
    if (item.kind === "banner") {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, c.width, c.height);
    }
    g.drawImage(img, 0, 0);
    if (logo) {
      const l = await load(fileUrl(logo));
      const w = c.width * 0.2;
      g.drawImage(
        l,
        c.width * 0.06,
        c.height * 0.06,
        w,
        (w * l.height) / l.width,
      );
    }
    g.font = "600 " + Math.round((c.width * size) / 100) + "px sans-serif";
    g.textAlign = "center";
    g.fillStyle = color;
    g.fillText(caption, c.width / 2, (c.height * pos) / 100, c.width * 0.9);
  }
  async function save() {
    setBusy(true);
    try {
      await draw();
      const blob = await new Promise<Blob | null>((r) =>
        ref.current!.toBlob(
          r,
          item.kind === "banner" ? "image/jpeg" : "image/png",
          0.95,
        ),
      );
      if (!blob) throw new Error("Не удалось сохранить изображение");
      const f = new FormData();
      f.set("file", blob, item.kind === "banner" ? "edit.jpg" : "edit.png");
      for (const [k, v] of Object.entries({
        parent: item.id,
        brand_id: item.brand_id,
        app_id: item.app_id || "",
        kind: item.kind,
        name: item.name,
        rights: string(item.payload.rights),
        tags: string(item.payload.tags),
      }))
        f.set(k, v);
      await api("upload", f);
      ctx.refresh();
      ctx.notify("Новая версия сохранена");
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Редактор изображения" close={close} wide>
      <div className="form-body">
        <canvas ref={ref} className="edit-canvas" />
        <img hidden src={fileUrl(item.id)} alt="" onLoad={() => void draw()} />
        <Field title="Текст поверх изображения">
          <input value={caption} onChange={(e) => setCaption(e.target.value)} />
        </Field>
        <div className="two">
          <Field title="Положение по вертикали">
            <input
              type="range"
              min={5}
              max={98}
              value={pos}
              onChange={(e) => setPos(+e.target.value)}
            />
          </Field>
          <Field title="Размер текста">
            <input
              type="range"
              min={1}
              max={25}
              value={size}
              onChange={(e) => setSize(+e.target.value)}
            />
          </Field>
          <Field title="Цвет">
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
          </Field>
          <Field title="Утверждённый логотип">
            <select value={logo} onChange={(e) => setLogo(e.target.value)}>
              <option value="">Без логотипа</option>
              {logos.data?.items.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {error && <p className="alert">{error}</p>}
        <div className="form-actions">
          <button onClick={() => void draw()}>Предпросмотр</button>
          <button disabled={busy} className="primary" onClick={save}>
            Сохранить новую версию
          </button>
        </div>
      </div>
    </Modal>
  );
}
export function MaterialDetail({
  id,
  ctx,
  close,
}: {
  id: string;
  ctx: Context;
  close: () => void;
}) {
  const [current, setCurrent] = useState(id),
    [compare, setCompare] = useState(""),
    [comment, setComment] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [region, setRegion] = useState<{ x: number; y: number } | null>(null);
  const st = useLoad<Detail>("detail?id=" + current, ctx.revision),
    other = useLoad<Detail>(compare ? "detail?id=" + compare : null);
  const m = st.data;
  const role = ctx.me.user.role;
  const canReview = (
    m?.kind === "metadata" ? roles.text : roles.visual
  ).includes(role);
  const canWriteText = roles.text.includes(role) || role === "operator";
  const canWriteImage =
    roles.visual.includes(role) ||
    (role === "operator" && m?.kind !== "reference");
  const canOperate = roles.operate.includes(role);
  async function decide(decision: string) {
    setBusy(true);
    setError("");
    try {
      await api("review", {
        ids: [current],
        decision,
        comment,
        region: region || undefined,
      });
      setComment("");
      ctx.refresh();
      ctx.notify("Решение сохранено");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={m?.name || "Версия материала"} close={close} wide>
      <div className="form-body">
        {!m ? (
          <Loading error={st.error} />
        ) : (
          <>
            <div className="actions">
              <Badge value={m.status} />
              <span className="muted">
                {m.app && m.app + " · "}v{m.version} · {label(m.kind)} ·{" "}
                {m.locale ? localeName(m.locale) : date(m.created_at)}
              </span>
            </div>
            {m.kind === "metadata" ? (
              <>
                <details className="listing-preview">
                  <summary>Текст листинга</summary>
                  <b>{string(m.payload.title)}</b>
                  <p>{string(m.payload.short)}</p>
                  <p className="preserve">{string(m.payload.full)}</p>
                </details>
                <QualityPanel q={m.quality} />
                {m.status !== "approved" &&
                  ["administrator", "manager", "aso"].includes(
                    ctx.me.user.role,
                  ) && (
                    <details>
                      <summary>Проверка специалиста</summary>
                      <form
                        className="form-body"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          try {
                            await api("assessment", {
                              id: m.id,
                              facts: f.has("facts"),
                              locale: f.has("locale"),
                              reason: f.get("reason"),
                            });
                            ctx.refresh();
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      >
                        <label className="check">
                          <input name="facts" type="checkbox" />
                          Утверждения соответствуют функциям приложения
                        </label>
                        <label className="check">
                          <input name="locale" type="checkbox" />
                          Локализация проверена
                        </label>
                        <Field title="Обоснование">
                          <textarea name="reason" required />
                        </Field>
                        <button>Сохранить проверку</button>
                      </form>
                    </details>
                  )}
              </>
            ) : (
              <>
                <button
                  className="inspect-img"
                  title="Выбрать область комментария"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setRegion({
                      x: (e.clientX - rect.left) / rect.width,
                      y: (e.clientY - rect.top) / rect.height,
                    });
                  }}
                >
                  <img src={fileUrl(m.id)} alt={m.name} />
                  {region && (
                    <i
                      style={{
                        left: region.x * 100 + "%",
                        top: region.y * 100 + "%",
                      }}
                    />
                  )}
                </button>
                <small>
                  {string(m.payload.width)} × {string(m.payload.height)} ·{" "}
                  {string(m.payload.mime)} ·{" "}
                  {Math.round(Number(m.payload.bytes) / 1024)} КБ
                </small>
                {m.quality.issues.map((s) => (
                  <p key={s} className="alert">
                    {s}
                  </p>
                ))}
                <div className="actions">
                  {["png", "jpeg", "webp"].map((v) => (
                    <a
                      className="button"
                      key={v}
                      download={m.package ? creativeName(m.kind, m.package, Math.max(1,m.version || 1), v === "jpeg" ? "jpg" : v) : m.name + "." + v}
                      href={fileUrl(m.id) + "&format=" + v}
                    >
                      <Download size={13} />
                      {v.toUpperCase()}
                    </a>
                  ))}
                  <a href={fileUrl(m.id)} target="_blank" rel="noreferrer">
                    Оригинал ↗
                  </a>
                </div>
              </>
            )}
            <div className="two">
              <Field title="История версий">
                <select
                  value={current}
                  onChange={(e) => {
                    setCurrent(e.target.value);
                    setCompare("");
                  }}
                >
                  {m.versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      v{v.version} · {label(v.status)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field title="Сравнить с версией">
                <select
                  value={compare}
                  onChange={(e) => setCompare(e.target.value)}
                >
                  <option value="">Выбрать</option>
                  {m.versions
                    .filter((v) => v.id !== current)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        v{v.version}
                      </option>
                    ))}
                </select>
              </Field>
            </div>
            {other.data &&
              (other.data.kind === "metadata" ? (
                <pre>{JSON.stringify(other.data.payload, null, 2)}</pre>
              ) : (
                <img
                  className="compare-img"
                  alt="Сравниваемая версия"
                  src={fileUrl(other.data.id)}
                />
              ))}
            <div className="actions">
              {m.kind === "metadata" && canWriteText && (
                <>
                  <button onClick={() => ctx.action("edit-meta", m)}>
                    Редактировать
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await api("recheck", { id: m.id });
                        ctx.refresh();
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    Перепроверить
                  </button>
                  <button onClick={() => ctx.action("nlp", m)}>
                    Google NLP
                  </button>
                  <button onClick={() => ctx.action("intent-analysis", m)}>
                    Интенты и факты
                  </button>
                  <button onClick={() => ctx.action("aso", m)}>
                    Улучшить или локализовать
                  </button>
                </>
              )}
              {m.kind !== "metadata" && canWriteImage && (
                <>
                  <button onClick={() => ctx.action("edit-image", m)}>
                    Редактор
                  </button>
                  {m.kind === "reference" ? (
                    <>
                      <button onClick={() => ctx.action("reference", m)}>
                        Параметры
                      </button>
                      <button
                        onClick={() => ctx.action("reference-analysis", m)}
                      >
                        AI-анализ
                      </button>
                    </>
                  ) : (
                    <button onClick={() => ctx.action("variation", m)}>
                      Создать вариацию
                    </button>
                  )}
                  {roles.visual.includes(role) &&
                    m.status === "approved" &&
                    m.kind !== "reference" && (
                      <button onClick={() => ctx.action("reference", m)}>
                        Сделать референсом
                      </button>
                    )}
                  {roles.visual.includes(role) && (
                    <button
                      disabled={busy}
                      onClick={async () => {
                        if (busy || !window.confirm("Удалить этот креатив?")) return;
                        setBusy(true);
                        try {
                          await api("delete-materials", { ids: [m.id] });
                          close();
                          ctx.notify("Креатив удалён");
                          ctx.refresh();
                          nav(m.app_id ? "application/" + m.app_id + "/creative" : "assets");
                        } catch (e) {
                          setError((e as Error).message);
                        } finally { setBusy(false); }
                      }}
                    >
                      <Trash2 size={13} />
                      Удалить
                    </button>
                  )}
                </>
              )}
              {roles.manage.includes(role) &&
                m.status === "approved" &&
                m.app_id &&
                m.kind !== "reference" && (
                  <button onClick={() => decide("listed")}>
                    Добавить в листинг
                  </button>
                )}
            </div>
            <details>
              <summary>Семантическое сходство</summary>
              {canOperate && (
                <button onClick={() => ctx.action("embedding", m)}>
                  Рассчитать вектор
                </button>
              )}
              {m.semantic?.length ? (
                m.semantic.map((v) => (
                  <p key={v.id + v.model}>
                    {v.name} · {Number(v.similarity).toFixed(3)} · {v.model}
                  </p>
                ))
              ) : (
                <p>Нет сравнимых векторов этой модели и локали.</p>
              )}
            </details>
            <details>
              <summary>История использования и похожие изображения</summary>
              <pre>
                {JSON.stringify(
                  {
                    usage: m.usage,
                    refs: m.payload.refs || [],
                    similar: m.similar.map((r) => ({
                      name: r.name,
                      distance: r.distance,
                    })),
                  },
                  null,
                  2,
                )}
              </pre>
            </details>
            {m.kind !== "reference" && m.kind !== "metadata" && (
              <details>
                <summary>Визуальная проверка</summary>
                {canWriteImage && (
                  <button onClick={() => ctx.action("visual-check", m)}>
                    Анализировать изображение
                  </button>
                )}
                {m.quality.visualEvaluation && (
                  <>
                    {Object.entries(m.quality.visualEvaluation).map(
                      ([key, value]) => (
                        <p key={key}>
                          <b>
                            {
                              {
                                visibleText: "Распознанный текст",
                                readability: "Читаемость",
                                blur: "Резкость",
                                cropping: "Кадрирование",
                                brandRules: "Правила бренда",
                                logo: "Логотип",
                                productAccuracy: "Соответствие продукту",
                                concerns: "На проверку",
                              }[key]
                            }
                          </b>{" "}
                          · {Array.isArray(value) ? value.join(" / ") : value}
                        </p>
                      ),
                    )}
                  </>
                )}
              </details>
            )}
            <h3>Согласование версии</h3>
            {m.reviews.map((r) => (
              <div className="review-line" key={r.id}>
                <b>{r.author}</b> · {label(r.decision)} · {date(r.created_at)}
                <p>{r.comment}</p>
              </div>
            ))}
            {canOperate && (
              <>
                <Field
                  title={
                    region ? "Комментарий к области изображения" : "Комментарий"
                  }
                >
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </Field>
                {error && <div className="alert">{error}</div>}
                <div className="actions">
                  <button
                    disabled={busy || !comment.trim()}
                    onClick={() => decide("comment")}
                  >
                    <MessageSquare size={14} />
                    Добавить
                  </button>
                  {m.status === "pending" && canReview ? (
                    <>
                      <button
                        onClick={() => decide("changes")}
                        disabled={busy || !comment.trim()}
                      >
                        На доработку
                      </button>
                      <button
                        onClick={() => decide("rejected")}
                        disabled={busy || !comment.trim()}
                      >
                        Отклонить
                      </button>
                      <button
                        className="primary"
                        disabled={busy || !!m.quality.issues.length}
                        onClick={() => decide("approved")}
                      >
                        <Check size={15} />
                        Утвердить
                      </button>
                    </>
                  ) : (
                    ["draft", "generated", "changes", "rejected"].includes(
                      m.status,
                    ) && (
                      <button
                        disabled={busy}
                        className="primary"
                        onClick={() => decide("pending")}
                      >
                        <Send size={14} />
                        На согласование
                      </button>
                    )
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
export function MetadataEditor({
  app,
  locale,
  changeLocale,
  initial,
  ctx,
  close,
}: {
  app: Entity;
  initial?: Entity;
  locale?: string;
  changeLocale?: (loc: string) => void;
  ctx: Context;
  close?: () => void;
}) {
  const loc = locale || initial?.locale || app.locales[0],
    mayWrite =
      roles.text.includes(ctx.me.user.role) || ctx.me.user.role === "operator",
    [title, setTitle] = useState(string(initial?.payload.title)),
    [short, setShort] = useState(string(initial?.payload.short)),
    [full, setFull] = useState(string(initial?.payload.full)),
    [resolved, setResolved] = useState<string[]>([]),
    [saved, setSaved] = useState<Entity | undefined>(initial),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const packageId = app.package && !isTemporaryPackage(app.package) ? app.package : "";
  const notice = ageNote(loc);
  const hasNotice = withoutNotice(full,notice) !== full.trimEnd();
  const mentions = packageCount(full,packageId);
  const questions: string[] = Array.isArray(saved?.payload.clarifications)
    ? saved.payload.clarifications.filter(
        (q): q is string => typeof q === "string",
      )
    : [];
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api("metadata", {
        app_id: app.id,
        locale: loc,
        parent: saved?.id,
        fields: {
          title,
          short,
          full,
          clarifications: questions.filter((q) => !resolved.includes(q)),
        },
      });
      setSaved(r);
      setResolved([]);
      ctx.refresh();
      ctx.notify("Сохранена версия " + r.version);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const content = (
    <div className="editor-grid">
      <form className="panel inset form-body" onSubmit={save}>
        <h2>Редактор метаданных</h2>
        <Field title="Локализация">
          <select
            data-tour-anchor="listing-locale"
            name="locale"
            disabled={!changeLocale || busy}
            value={loc}
            onChange={(e) => {
              const dirty =
                title !== string(saved?.payload.title) ||
                short !== string(saved?.payload.short) ||
                full !== string(saved?.payload.full) ||
                resolved.length > 0;
              if (
                !dirty ||
                window.confirm(
                  "Перейти к другой локали и сбросить несохранённые правки?",
                )
              )
                changeLocale?.(e.target.value);
            }}
          >
            <LocaleOptions codes={[...app.locales, loc]} />
          </select>
        </Field>
        {[
          { k: "Название", v: title, set: setTitle, max: 30 },
          { k: "Краткое описание", v: short, set: setShort, max: 80 },
          { k: "Полное описание", v: full, set: setFull, max: 4000 },
        ].map(({ k, v, set, max }) => (
          <Field key={k} title={k}>
            <textarea
              rows={max === 4000 ? 7 : max === 80 ? 2 : 1}
              value={v}
              readOnly={!mayWrite}
              onChange={(e) => set(e.target.value)}
            />
            <small className={Array.from(v).length > max ? "error-text" : ""}>
              {Array.from(v).length} / {max}
              {max === 4000 && packageId && (
                <span className="package-count" data-ready={mentions >= 2}> · {tr("Упоминания")} <bdi translate="no">{packageId}</bdi> · {mentions} / 2{mentions >= 2 && <Check size={13} aria-label={tr("Готово")}/>}</span>
              )}
            </small>
          </Field>
        ))}
        {!packageId && <small className="muted">{tr("Укажите package ID в карточке")}</small>}
        {mayWrite && (
          <label className="check">
            <input type="checkbox" checked={hasNotice}
              onChange={event => setFull(event.target.checked ? withNotice(full, notice)
                : withoutNotice(full,notice))}/>
            {tr("Добавить дисклеймер 18+")}
          </label>
        )}
        {questions.length > 0 && (
          <fieldset className="clarifications">
            <legend>Уточнение фактов</legend>
            <p>
              Отметьте вопросы, которые сверили с брифом. Решение сохранится в
              новой версии.
            </p>
            {questions.map((q, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  disabled={!mayWrite}
                  checked={resolved.includes(q)}
                  onChange={(e) =>
                    setResolved(
                      e.target.checked
                        ? [...resolved, q]
                        : resolved.filter((x) => x !== q),
                    )
                  }
                />
                {q}
              </label>
            ))}
          </fieldset>
        )}
        {error && <p className="alert">{error}</p>}
        <div className="actions">
          {mayWrite && (
            <button className="primary" disabled={busy}>
              <Save size={14} />
              Сохранить версию
            </button>
          )}
          {saved && (
            <button type="button" onClick={() => ctx.action("detail", saved)}>
              Открыть версию
            </button>
          )}
        </div>
      </form>
      <div>
        <Panel title="Предпросмотр листинга">
          <div className="listing-preview">
            <b>{title || app.name}</b>
            <small>{loc} · Google Play</small>
            <p>{short || "Краткое описание"}</p>
            <p className="preserve">{full}</p>
          </div>
        </Panel>
        {saved && (
          <Panel title="Отчёт сохранённой версии">
            <QualityPanel q={saved.quality} />
          </Panel>
        )}
      </div>
    </div>
  );
  return close ? (
    <Modal title="Редактирование метаданных" close={close} wide>
      {content}
    </Modal>
  ) : (
    content
  );
}
export function EditExisting({
  item,
  ctx,
  close,
}: {
  item: Entity;
  ctx: Context;
  close: () => void;
}) {
  const app = useLoad<Entity>("application?app=" + item.app_id);
  return app.data ? (
    <MetadataEditor app={app.data} initial={item} ctx={ctx} close={close} />
  ) : (
    <Modal title="Метаданные" close={close}>
      <Loading error={app.error} />
    </Modal>
  );
}
function LocaleEditor({
  app,
  preferred,
  routed,
  ctx,
}: {
  app: Entity;
  preferred?: string;
  routed: boolean;
  ctx: Context;
}) {
  const [selection, setSelection] = useState(app.locales[0]);
  const loc = preferred && app.locales.includes(preferred)
    ? preferred
    : app.locales.includes(selection) ? selection : app.locales[0];
  const latest = useLoad<Page>(
    "materials?app=" +
      app.id +
      "&kind=metadata&locale=" +
      encodeURIComponent(loc) +
      "&size=1",
    ctx.revision,
  );
  if (!latest.data) return <Loading error={latest.error} />;
  return (
    <MetadataEditor
      key={loc}
      app={app}
      ctx={ctx}
      locale={loc}
      initial={latest.data.items[0]}
      changeLocale={(value) =>
        routed
          ? (ctx.navigate ?? nav)("application/" + app.id + "/aso/" + value)
          : setSelection(value)
      }
    />
  );
}
export function StudioView({
  type,
  app: fixed,
  preferredLocale,
  preferredSeries,
  ctx,
}: {
  type: string;
  app?: Entity;
  preferredLocale?: string;
  preferredSeries?: string;
  ctx: Context;
}) {
  const [id, setId] = useState(fixed?.id || ""),
    [gen, setGen] = useState(false);
  const selected = useLoad<Entity>(
      !fixed && id ? "application?app=" + id : null,
      ctx.revision,
    ),
    app = fixed || selected.data;
  const rows = useLoad<Page>(
    app && type === "aso"
      ? "materials?app=" +
          app.id +
          "&kind=" +
          (type === "aso" ? "metadata" : "visual") +
          "&size=40"
      : null,
    ctx.revision,
  );
  return (
    <>
      {!fixed && (
        <Head
          title={label(type)}
          desc={
            type === "aso"
              ? "Локализация, редактура и проверка текстов листинга"
              : "Генерация и редактирование визуальных материалов"
          }
        />
      )}
      <div className="studio-bar">
        {!fixed && (
          <div data-tour-anchor="choose-app">
            <Field title="Приложение">
              <SelectEntity type="applications" name="app" onSelect={setId} />
            </Field>
          </div>
        )}
        {app &&
          type === "aso" &&
          (roles.text.includes(ctx.me.user.role) ||
            ctx.me.user.role === "operator") && (
            <button className="primary" onClick={() => setGen(true)}>
              <WandSparkles size={15} />
              Генерировать
            </button>
          )}
        {app &&
          type === "creative" &&
          (roles.visual.includes(ctx.me.user.role) ||
            ctx.me.user.role === "operator") && (
            <button
              onClick={() =>
                ctx.action("upload", { ...app, app_id: app.id, kind: "icon" })
              }
            >
              Загрузить исходник
            </button>
          )}
      </div>
      {!app ? (
        <section className="panel">
          <Empty
            title="Выберите приложение"
            text="Профиль бренда и подтверждённые функции загрузятся из карточки приложения."
          />
        </section>
      ) : type === "creative" ? (
        <CreativeWorkbench key={app.id + (preferredSeries || "")} app={app} ctx={ctx} seriesId={preferredSeries} />
      ) : (
        <>
          {type === "aso" && (
            <LocaleEditor
              key={app.id}
              app={app}
              ctx={ctx}
              preferred={preferredLocale}
              routed={!!fixed}
            />
          )}
          <Panel
            title={
              type === "aso" ? "Сохранённые версии" : "Галерея результатов"
            }
          >
            {!rows.data ? (
              <Loading error={rows.error} />
            ) : !rows.data.items.length ? (
              <Empty title="Материалов пока нет" />
            ) : (
              <div className="cards">
                {rows.data.items.map((m) => (
                  <button
                    className="record-card"
                    key={m.id}
                    onClick={() => ctx.action("detail", m)}
                  >
                    {type === "creative" && (
                      <div className="thumb">
                        <img
                          loading="lazy"
                          src={fileUrl(m.id, true)}
                          alt={m.name}
                        />
                      </div>
                    )}
                    <b>{m.name}</b>
                    <small>
                      {m.locale ? localeName(m.locale) : label(m.kind)} · v{m.version}
                    </small>
                    <Badge value={m.status} />
                  </button>
                ))}
              </div>
            )}
          </Panel>
        </>
      )}
      {gen && (
        <Generation
          type={type}
          app={app}
          ctx={ctx}
          close={() => setGen(false)}
        />
      )}
    </>
  );
}

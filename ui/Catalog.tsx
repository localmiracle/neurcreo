"use client";
import { tr } from "@/lib/i18n";
import { roles } from "@/lib/roles";
import { brandLanguageEntries, localeName } from "@/lib/locales";
import AsoPortfolio from "./AsoPortfolio";
import AsoKnowledge from "./AsoKnowledge";
import { useEffect, useState } from "react";
import {
  Plus,
  Search,
  Grid2X2,
  List,
  Upload,
  ArrowUpRight,
  Smartphone,
  Box,
  FileDown,
  FileText,
  Filter,
} from "lucide-react";
import {
  type Entity,
  type Context,
  type Page,
  api,
  useLoad,
  nav,
  date,
  label,
  query,
  fileUrl,
} from "@/lib/client";
import { Badge, Empty, Head, Loading, Pager, Panel } from "./common";
import { LocaleOptions } from "./LocalePicker";
export default function Catalog({
  type,
  initialSearch = "",
  ctx,
  app,
  brand,
}: {
  type: string;
  initialSearch?: string;
  ctx: Context;
  app?: string;
  brand?: string;
}) {
  const [search, setSearch] = useState(initialSearch),
    [status, setStatus] = useState(""),
    [brandFilter, setBrandFilter] = useState(brand || ""),
    [page, setPage] = useState(1),
    [grid, setGrid] = useState(type === "assets"),
    [selected, setSelected] = useState<string[]>([]),
    [error, setError] = useState("");
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [moreFilters, setMoreFilters] = useState(false);
  const viewKey =
    "studio-view:" + ctx.me.user.id + ":" + ctx.me.user.org_id + ":" + type;
  function saveView() {
    localStorage.setItem(
      viewKey,
      JSON.stringify({ search, status, brandFilter, grid, extra }),
    );
    ctx.notify("Вид сохранён");
  }
  function loadView() {
    try {
      const v = JSON.parse(localStorage.getItem(viewKey) || "null");
      if (!v) {
        ctx.notify("Сначала сохраните текущий вид");
        return;
      }
      setSearch(v.search);
      setStatus(v.status);
      setBrandFilter(brand || v.brandFilter);
      setGrid(v.grid);
      setExtra(v.extra || {});
      setPage(1);
    } catch {
      ctx.notify("Не удалось восстановить вид");
    }
  }
  const historyView = type === "history" || type === "app-history";
  const eventView = historyView || type === "notifications";
  const qualityHome = type === "quality" && !app && !brand;
  const analyze =
    type === "applications"
      ? !grid && extra.view !== "registry"
      : qualityHome && extra.view !== "versions";
  const path = analyze
    ? "aso-applications"
    : (
        {
          assets: "materials",
          versions: "materials",
          reviews: "materials",
          quality: "materials",
        } as Record<string, string>
      )[type] || type;
  const applicationFilters = type === "applications" || analyze;
  const materialFilters = path === "materials";
  const materialKind = type === "assets" ? "visual" : type === "quality" ? "metadata" : "";
  const [poll, setPoll] = useState(0);
  const state = useLoad<Page>(
      query(path, {
        ...extra,
        q: search,
        status: type === "reviews" ? status || "pending" : status,
        kind: materialKind,
        app,
        brand: brandFilter,
        page,
      }),
      ctx.revision + poll,
    ),
    brands = useLoad<Page>(
      type === "applications" || analyze ? "brands?size=100" : null,
      ctx.revision,
    );
  const hasActive =
    analyze &&
    state.data?.items.some(
      (r) =>
        r.generation || ["queued", "running"].includes(r.latest_nlp_task || ""),
    );
  const localeOptions = useLoad<{ locales: string[] }>(
    moreFilters && (applicationFilters || materialFilters)
      ? query(applicationFilters ? "application-locales" : "material-locales", {
          brand: brandFilter,
          app,
          kind: materialKind,
        })
      : null,
    ctx.revision,
  );
  useEffect(() => {
    if (!hasActive) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") setPoll((n) => n + 1);
    }, 5000);
    return () => clearInterval(timer);
  }, [hasActive]);
  const manage = ["administrator", "manager"].includes(ctx.me.user.role),
    visual = ["administrator", "manager", "designer", "operator"].includes(
      ctx.me.user.role,
    ),
    text = ["administrator", "manager", "aso"].includes(ctx.me.user.role);
  const rows = state.data?.items || [],
    act = (r: Entity) =>
      type === "applications"
        ? nav("application/" + r.id)
        : type === "brands"
          ? nav("brand/" + r.id)
          : type === "knowledge"
            ? ctx.action("knowledge", r)
            : ["assets", "reviews", "quality", "versions"].includes(type)
              ? ctx.action("detail", r)
              : undefined;
  const tool = (mode: string, title: string, Icon = Plus) => (
    <button
      data-tour-anchor={"new-" + mode}
      className="primary"
      onClick={() =>
        ctx.action(
          mode,
          app || brand
            ? ({ app_id: app, brand_id: brand } as Entity)
            : undefined,
        )
      }
    >
      <Icon size={15} />
      {title}
    </button>
  );
  const changeStatus = async (decision: string) => {
    try {
      await api("review", { ids: selected, decision });
      setSelected([]);
      ctx.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  function choose(id: string) {
    setSelected(
      selected.includes(id)
        ? selected.filter((v) => v !== id)
        : [...selected, id],
    );
  }
  return (
    <>
      {!app && !brand && (
        <Head
          title={label(type)}
          desc={
            (
              {
                applications: "Каталог приложений и локализаций Google Play",
                brands: "Визуальные и семантические профили команды",
                assets: "Референсы, исходники и версии креативов",
                quality: "Технические ограничения, семантика и уникальность",
                reviews: "Проверка и утверждение отдельных версий",
                knowledge: "Источники и инструкции для генерации",
                history: "Журнал изменений рабочего пространства",
                notifications: "События согласования материалов",
              } as Record<string, string>
            )[type]
          }
        >
          {type === "applications" && manage && (
            <>
              <button data-tour-anchor="batch-import" onClick={() => ctx.action("import")}>
                <Upload size={15} /> {tr("Добавить списком")}
              </button>
              {tool("application", "Создать приложение")}
            </>
          )}
          {type === "brands" && manage && tool("brand", "Создать бренд")}
          {type === "assets" && visual && tool("upload", "Загрузить", Upload)}
          {type === "knowledge" &&
            text &&
            tool("knowledge", "Добавить документ")}
          {type === "notifications" && (
            <button
              onClick={async () => {
                await api("notifications", {});
                ctx.refresh();
              }}
            >
              Отметить прочитанными
            </button>
          )}
        </Head>
      )}
      {type === "knowledge" && (
        <>
          <AsoKnowledge />
          <h2 className="subhead">Документы команды</h2>
        </>
      )}
      {qualityHome && (
        <div className="view-switch" aria-label="Область проверок">
          {[
            ["analysis", "По приложениям"],
            ["versions", "По версиям"],
          ].map(([v, name]) => (
            <button
              key={v}
              data-tour-anchor={
                v === "versions" ? "quality-versions" : undefined
              }
              aria-pressed={(analyze ? "analysis" : "versions") === v}
              onClick={() => {
                setStatus("");
                setSelected([]);
                setPage(1);
                setExtra({ view: v });
              }}
            >
              {tr(name)}
            </button>
          ))}
        </div>
      )}
      {type === "applications" && (
        <div className="view-switch" aria-label="Представление каталога">
          <button
            aria-pressed={analyze}
            onClick={() => {
              setGrid(false);
              setExtra({ ...extra, view: "analysis" });
              setPage(1);
            }}
          >
            Анализ текстов
          </button>
          <button
            data-tour-anchor="registry"
            aria-pressed={!analyze && !grid}
            onClick={() => {
              setGrid(false);
              setExtra({ ...extra, view: "registry" });
              setPage(1);
            }}
          >
            {tr("Реестр")}
          </button>
          <button aria-pressed={grid} onClick={() => setGrid(true)}>
            Карточки
          </button>
        </div>
      )}
      <section className="panel">
        <div className="toolbar">
          <div className="searchbox">
            <Search size={15} />
            <input
              data-tour-anchor="catalog-search"
              aria-label={tr("Поиск по разделу")}
              placeholder={
                type === "applications"
                  ? "Название, пакет или бренд…"
                  : "Поиск в разделе…"
              }
              type="search"
              name="q"
              autoComplete="off"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          {["assets", "applications", "quality", "reviews"].includes(type) && (
            <label className="filter">
              <Filter size={13} />
              <select
                data-tour-anchor={
                  type === "reviews" ? "review-status" : undefined
                }
                aria-label={tr("Статус")}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                  setSelected([]);
                }}
              >
                <option value="">
                  {type === "reviews" ? "На согласовании" : "Все статусы"}
                </option>
                {(type === "applications" || analyze
                  ? ["active", "preparation", "archived"]
                  : [
                      "draft",
                      "generated",
                      "pending",
                      "approved",
                      "rejected",
                      "changes",
                    ]
                ).map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {analyze && (
            <select
              aria-label="Состояние анализа"
              value={extra.analysis || ""}
              onChange={(e) => {
                setExtra({ ...extra, analysis: e.target.value });
                setPage(1);
              }}
            >
              <option value="">Все тексты</option>
              <option value="issues">Есть замечания</option>
              <option value="missing">Без метаданных</option>
              <option value="without-nlp">Без отчёта NLP</option>
            </select>
          )}
          {(applicationFilters || materialFilters) && (
            <details className="filter-extra" onToggle={(event) => setMoreFilters(event.currentTarget.open)}>
              <summary data-tour-anchor="more-filters">
                {tr("Ещё фильтры")}
              </summary>
              <div className="two">
                <label className="field">
                  Локаль
                  <select
                    name="locale"
                    value={extra.locale || ""}
                    disabled={!localeOptions.data && !extra.locale}
                    onChange={(e) => {
                      setExtra({ ...extra, locale: e.target.value });
                      setPage(1);
                      setSelected([]);
                    }}
                  >
                    <option value="">{tr("Все языки")}</option>
                    <LocaleOptions codes={[...(localeOptions.data?.locales || []), ...(extra.locale ? [extra.locale] : [])]} />
                  </select>
                  {localeOptions.error && <small className="error-text">{localeOptions.error}</small>}
                </label>
                {applicationFilters && [
                  ["market", "Рынок"],
                  ["owner", "Ответственный"],
                  ["category", "Категория"],
                ].map(([k, l]) => (
                  <label className="field" key={k}>
                    {l}
                    <input
                      value={extra[k] || ""}
                      onChange={(e) => {
                        setExtra({ ...extra, [k]: e.target.value });
                        setPage(1);
                      }}
                    />
                  </label>
                ))}
                {applicationFilters && <label className="check">
                  <input
                    type="checkbox"
                    checked={extra.errors === "1"}
                    onChange={(e) => {
                      setExtra({
                        ...extra,
                        errors: e.target.checked ? "1" : "",
                      });
                      setPage(1);
                    }}
                  />
                  Есть ошибки
                </label>}
              </div>
            </details>
          )}
          {brands.data && (
            <select
              aria-label="Фильтр брендов"
              value={brandFilter}
              onChange={(e) => {
                setBrandFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Все бренды</option>
              {brands.data.items.map((b) => (
                <option value={b.id} key={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          {(app || brand) &&
            type === "assets" &&
            visual &&
            tool("upload", "Загрузить", Upload)}
          {["applications", "assets", "brands"].includes(type) && (
            <div className="actions right">
              <button
                title="Сохранить вид"
                aria-label="Сохранить вид"
                onClick={saveView}
              >
                <FileDown size={14} />
              </button>
              <button
                title="Восстановить вид"
                aria-label="Восстановить вид"
                onClick={loadView}
              >
                <Filter size={14} />
              </button>
              {type !== "applications" && (
                <div className="seg">
                  <button
                    data-tour-anchor="asset-table"
                    aria-label={tr("Таблица")}
                    className={!grid ? "on" : ""}
                    onClick={() => setGrid(false)}
                  >
                    <List size={15} />
                  </button>
                  <button
                    aria-label="Карточки"
                    className={grid ? "on" : ""}
                    onClick={() => setGrid(true)}
                  >
                    <Grid2X2 size={15} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
        {(type === "reviews" || type === "quality") && selected.length > 0 && (
          <div className="bulk">
            Выбрано {selected.length}
            <button
              onClick={() =>
                changeStatus(type === "reviews" ? "approved" : "pending")
              }
            >
              {type === "reviews" ? "Утвердить" : "На согласование"}
            </button>
            <button onClick={() => setSelected([])}>Снять выбор</button>
          </div>
        )}
        {error && <p className="alert">{error}</p>}
        {!state.data ? (
          <Loading error={state.error} />
        ) : !rows.length ? (
          <Empty
            title={
              search ||
              status ||
              brandFilter ||
              Object.entries(extra).some(([k, v]) => k !== "view" && !!v)
                ? "Совпадений нет"
                : type === "reviews"
                  ? "Очередь согласования пуста"
                  : "Записей пока нет"
            }
            text={
              type === "reviews"
                ? "Отправьте версию материала на проверку из редактора."
                : type === "quality"
                  ? "Отчёт появится после сохранения метаданных."
                  : undefined
            }
          />
        ) : analyze ? (
          <AsoPortfolio
            key={JSON.stringify([
              brandFilter,
              status,
              search,
              page,
              extra,
              rows.map((r) => r.id),
            ])}
            rows={rows}
            ctx={ctx}
            locale={extra.locale}
          />
        ) : grid ? (
          <div className="cards">
            {rows.map((r) => (
              <button key={r.id} className="record-card" onClick={() => act(r)}>
                {type === "assets" ? (
                  <div className="thumb">
                    <img
                      alt={r.name}
                      loading="lazy"
                      src={fileUrl(r.id, true)}
                    />
                  </div>
                ) : (
                  <span className="tile">
                    {type === "brands" ? <Box /> : <Smartphone />}
                  </span>
                )}
                <b>{r.name}</b>
                <small>
                  {r.brand ||
                    r.profile?.category ||
                    (r.kind && label(r.kind)) ||
                    r.package}
                  {r.locale && " · " + localeName(r.locale)}
                </small>
                <Badge value={r.status || r.profile?.status} />
              </button>
            ))}
          </div>
        ) : (
          <div
            className="table-scroll"
            tabIndex={eventView ? 0 : undefined}
            role={eventView ? "region" : undefined}
            aria-label={eventView ? "События" : undefined}
          >
            <table>
              <thead>
                <tr>
                  {(type === "reviews" || type === "quality") && (
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Выбрать страницу"
                        checked={rows.every((r) => selected.includes(r.id))}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked ? rows.map((r) => r.id) : [],
                          )
                        }
                      />
                    </th>
                  )}
                  <th>{eventView ? "Событие" : "Название"}</th>
                  {(type === "applications"
                    ? [
                        "Бренд",
                        "Локали",
                        "Креативы",
                        "Статус",
                        "Платформа",
                        "Категория",
                        "Оценка",
                        "Google NLP",
                        "Согласование",
                        "Ответственный",
                        "Обновлено",
                      ]
                    : type === "brands"
                      ? ["Категория", "Приложения", "Версия"]
                      : historyView
                        ? ["Объект", "Сотрудник", "Дата"]
                        : type === "notifications"
                          ? ["Дата", "Состояние"]
                          : type === "knowledge"
                            ? ["Тип", "Версия", "Источник"]
                            : type === "quality"
                              ? [
                                  "Приложение",
                                  "Локаль",
                                  "Оценка",
                                  "Нарушения",
                                  "Google NLP",
                                ]
                              : ["Бренд", "Тип", "Версия", "Статус"]
                  ).map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                  {!eventView && <th aria-label="Действия" />}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    {(type === "reviews" || type === "quality") && (
                      <td>
                        <input
                          type="checkbox"
                          aria-label={"Выбрать " + r.name}
                          checked={selected.includes(r.id)}
                          onChange={() => choose(r.id)}
                        />
                      </td>
                    )}
                    <td>
                      {eventView ? (
                        <b>
                          {r.subject && type === "notifications"
                            ? r.subject
                            : label(r.event)}
                        </b>
                      ) : (
                        <button className="table-name" onClick={() => act(r)}>
                          {type === "assets" ? (
                            <img
                              src={fileUrl(r.id, true)}
                              alt=""
                              loading="lazy"
                            />
                          ) : type === "applications" ? (
                            r.cover_id ? (
                              <img alt="" src={fileUrl(r.cover_id, true)} />
                            ) : (
                              <Smartphone size={16} />
                            )
                          ) : type === "knowledge" ? (
                            <FileText size={16} />
                          ) : null}
                          <span>
                            {r.name || r.title}
                            {r.package && <small>{r.package}</small>}
                          </span>
                        </button>
                      )}
                    </td>
                    {type === "applications" ? (
                      <>
                        <td>{r.brand}</td>
                        <td>
                          {r.translations} / {r.locales.length}
                        </td>
                        <td>{r.assets}</td>
                        <td>
                          <Badge value={r.status} />
                        </td>
                        <td>Android</td>
                        <td>{r.category || "—"}</td>
                        <td>
                          {r.latest_quality
                            ? r.latest_quality.points +
                              " / " +
                              r.latest_quality.available
                            : "—"}
                        </td>
                        <td>{r.latest_quality?.nlp ? "Есть отчёт" : "—"}</td>
                        <td>
                          {r.latest_status ? (
                            <Badge value={r.latest_status} />
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>{r.owner_name || "—"}</td>
                        <td>{date(r.updated_at)}</td>
                      </>
                    ) : type === "brands" ? (
                      <>
                        <td>{r.profile.category || "—"}</td>
                        <td>{r.apps}</td>
                        <td>v{r.version}</td>
                      </>
                    ) : historyView ? (
                      <>
                        <td>{r.subject}</td>
                        <td>{r.author}</td>
                        <td>{date(r.created_at)}</td>
                      </>
                    ) : type === "notifications" ? (
                      <>
                        <td>{date(r.created_at)}</td>
                        <td>{r.seen ? "Прочитано" : "Новое"}</td>
                      </>
                    ) : type === "knowledge" ? (
                      <>
                        <td>{r.category}</td>
                        <td>v{r.version}</td>
                        <td>{r.source || "—"}</td>
                      </>
                    ) : type === "quality" ? (
                      <>
                        <td>{r.app}</td>
                        <td>{r.locale ? localeName(r.locale) : "—"}</td>
                        <td>
                          {r.quality.points} / {r.quality.available}{" "}
                          {r.quality.partial ? "· частичная" : ""}
                        </td>
                        <td>{r.quality.issues.length}</td>
                        <td>{r.quality.nlp ? "Есть отчёт" : "—"}</td>
                      </>
                    ) : (
                      <>
                        <td>{r.brand}</td>
                        <td>{label(r.kind)}</td>
                        <td>v{r.version}</td>
                        <td>
                          <Badge value={r.status} />
                        </td>
                      </>
                    )}
                    {!eventView && (
                      <td>
                        <button
                          className="icon"
                          title="Открыть"
                          onClick={() => act(r)}
                        >
                          <ArrowUpRight size={14} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} more={!!state.data?.more} set={setPage} />
      </section>
    </>
  );
}
export function BrandPage({ id, ctx }: { id: string; ctx: Context }) {
  const [page, setPage] = useState(1);
  const keys = useLoad<{
    items: {
      id: string;
      keyword: string;
      locale: string;
      cluster: string;
      priority: number;
    }[];
    more: boolean;
  }>("keywords?brand=" + id + "&page=" + page, ctx.revision);
  const versions = useLoad<Page>("brand-versions?brand=" + id, ctx.revision);
  const st = useLoad<Entity>("brand?id=" + id, ctx.revision);
  if (!st.data) return <Loading error={st.error} />;
  const b = st.data;
  return (
    <>
      <Head title={b.name} desc={"Профиль бренда · v" + b.version}>
        <button onClick={() => ctx.action("brand", b)}>Редактировать</button>
      </Head>
      <div className="two">
        <Panel title="Визуальный профиль">
          <p className="inset">{b.profile.style || "Стиль пока не задан"}</p>
        </Panel>
        <Panel title="Семантический профиль">
          <p className="inset">
            {b.profile.keywords || "Ключевые фразы пока не заданы"}
          </p>
          {b.profile.languages && (
            <p className="inset muted">
              {tr("Языки бренда")} · {brandLanguageEntries(b.profile.languages).map(localeName).join(", ")}
            </p>
          )}
        </Panel>
      </div>
      <h2 className="subhead">Ключевые фразы</h2>
      <section className="panel inset">
        <button onClick={() => ctx.action("keywords", b)}>
          Импорт TXT, CSV, JSON
        </button>
        {keys.data?.items.map((k) => (
          <div className="flow" key={k.id}>
            <b>{k.keyword}</b>
            <span>
              {localeName(k.locale)} · {k.cluster}
            </span>
            <small>{k.priority}</small>
          </div>
        ))}
        <Pager page={page} set={setPage} more={!!keys.data?.more} />
      </section>
      <h2 className="subhead">Референсы и ассеты</h2>
      <Catalog type="assets" ctx={ctx} brand={id} />
      <details className="panel inset">
        <summary>История профиля бренда</summary>
        {versions.data?.items.map((v) => (
          <details key={v.version}>
            <summary>
              v{v.version} · {v.author} · {date(v.created_at)}
            </summary>
            <pre>{JSON.stringify(v.profile, null, 2)}</pre>
          </details>
        ))}
      </details>
      <h2 className="subhead">Приложения бренда</h2>
      <Catalog type="applications" ctx={ctx} brand={id} />
    </>
  );
}
export function ApplicationPage({
  id,
  tab,
  ctx,
  studio,
}: {
  id: string;
  tab: string;
  ctx: Context;
  studio: (type: string, app: Entity) => React.ReactNode;
}) {
  const st = useLoad<Entity>("application?app=" + id, ctx.revision);
  if (!st.data) return <Loading error={st.error} />;
  const r = st.data;
  return (
    <>
      <Head title={r.name} desc={r.package}>
        {roles.manage.includes(ctx.me.user.role) && (
          <>
            <button onClick={() => ctx.action("application", r)}>
              Редактировать
            </button>

            <button
              onClick={() =>
                ctx.action("application", {
                  ...r,
                  id: "",
                  name: r.name + " (копия)",
                  package: "",
                })
              }
            >
              Создать на основе
            </button>
          </>
        )}
        <button
          className="primary"
          data-tour-anchor="export"
          onClick={() => ctx.action("exports", r)}
        >
          <FileDown size={15} />
          {tr("Экспорт")}
        </button>
      </Head>
      <div className="tabs">
        {Object.entries({
          overview: "Обзор",
          creative: "Креативы",
          aso: "Метаданные",
          quality: "Отчёты",
          assets: "Ассеты",
          reviews: "Согласование",
          localizations: "Локализации",
          versions: "Версии",
          "app-history": "История",
        }).map(([k, v]) => (
          <button
            key={k}
            className={(tab || "overview") === k ? "on" : ""}
            data-tour-anchor={"tab-" + k}
            onClick={() => (ctx.navigate ?? nav)("application/" + id + "/" + k)}
          >
            {tr(v)}
          </button>
        ))}
      </div>
      {tab === "creative" || tab === "aso" ? (
        studio(tab, r)
      ) : tab === "localizations" ? (
        <Panel title="Языки приложения">
          {roles.manage.includes(ctx.me.user.role) && (
            <div className="inset">
              <button onClick={() => ctx.action("application", r)}>{tr("Изменить языки")}</button>
            </div>
          )}
          {r.locales.map((l) => (
            <div className="flow" key={l}>
              <b>{localeName(l)}</b>
              <button
                data-tour-anchor={"editor-" + l}
                onClick={() =>
                  (ctx.navigate ?? nav)("application/" + r.id + "/aso/" + l)
                }
              >
                {tr("Открыть редактор")}
              </button>
            </div>
          ))}
        </Panel>
      ) : ["quality", "assets", "reviews", "versions", "app-history"].includes(
          tab,
        ) ? (
        <Catalog key={tab} type={tab} ctx={ctx} app={id} brand={r.brand_id} />
      ) : (
        <div className="two">
          <Panel title="Подтверждённая функциональность">
            <p className="inset preserve">{r.facts}</p>
          </Panel>
          <Panel title="Параметры листинга">
            <dl className="props">
              <dt>Статус</dt>
              <dd>
                <Badge value={r.status} />
              </dd>
              <dt>Категория</dt>
              <dd>{r.category || "—"}</dd>
              <dt>Локализации</dt>
              <dd>{r.locales.map(localeName).join(", ")}</dd>
              <dt>Бренд</dt>
              <dd>
                <button
                  className="link"
                  data-tour-anchor="brand-profile"
                  onClick={() => (ctx.navigate ?? nav)("brand/" + r.brand_id)}
                >
                  {r.brand || tr("Открыть профиль")}
                </button>
              </dd>
            </dl>
          </Panel>
        </div>
      )}
    </>
  );
}

"use client";
import { BrandOrigin } from "./BrandPreparation";
import { useState, useEffect } from "react";
import { Layers3, ArrowUpRight, Download, Trash2 } from "lucide-react";
import {
  type Context,
  type Entity,
  type Page,
  useLoad,
  api,
  fileUrl,
  label,
  date,
} from "@/lib/client";
import { Panel, Empty, Loading, Badge, Field, Pager, Modal } from "./common";
import { roles } from "@/lib/roles";
import Generation from "./Generation";
import { creativeFiles, downloadCreatives } from "@/lib/creative-files";
type Carousel = { id: string; position: number; total: number; concept: boolean };
type GalleryFilter = "visual" | "icon" | "banner" | "screens";

const galleryFilters: { id: GalleryFilter; title: string }[] = [
  { id: "visual", title: "Все" },
  { id: "icon", title: "Иконка" },
  { id: "banner", title: "Баннер" },
  { id: "screens", title: "Скрины" },
];

// Keep keyboard and screen-reader order aligned with the two-column layout.
// The original list still determines download numbering and version order.
function pairIcons(rows: Entity[]) {
  const icons = rows.filter(row => row.kind === "icon");
  let index = 0;
  return rows.flatMap(row => {
    if (row.kind !== "icon") return [row];
    const start = index++;
    return start % 2 === 0 ? icons.slice(start, start + 2) : [];
  });
}

export default function CreativeWorkbench({
  app,
  ctx,
  seriesId,
}: {
  app: Entity;
  ctx: Context;
  seriesId?: string;
}) {
  const canDelete = roles.visual.includes(ctx.me.user.role);
  const [removing, setRemoving] = useState(false);
  const [received, setReceived] = useState(0);
  const [page, setPage] = useState(1),
    [filter, setFilter] = useState<GalleryFilter>("visual"),
    [focus, setFocus] = useState(""),
    [compare, setCompare] = useState(""),
    [preview, setPreview] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 8000);
    return () => clearInterval(timer);
  }, []);
  const setPath = "materials?kind=mockup&app=" + app.id + "&set=";
  const studioLink = "#application/" + app.id + "/creative";
  const positionOf = (r: Entity) => (r.payload.carousel as Carousel).position;
  const st = useLoad<Page>(
    seriesId
      ? setPath + encodeURIComponent(seriesId)
      : "materials?app=" + app.id + "&kind=" + filter + "&page=" + page,
    ctx.revision + tick,
  );

  function applyFilter(next: GalleryFilter) {
    setError("");
    setFilter(next);
    setPage(1);
    setFocus("");
    setCompare("");
    setSelected([]);
  }
  const rows = st.data?.items || [];
  const sorted = seriesId ? [...rows].sort((a, b) => positionOf(a) - positionOf(b)) : rows;
  const current = sorted.find((r) => r.id === focus) || sorted[0];
  const other = sorted.find((r) => r.id === compare && r.id !== current?.id);
  const carousel = current?.payload.carousel as Carousel | undefined;
  const ids = sorted.map((r) => r.id);
  const picked = selected.filter((id) => ids.includes(id));
  const allPicked = ids.length > 0 && picked.length === ids.length;

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleAll() {
    setSelected(allPicked ? [] : ids);
  }

  const files = creativeFiles(sorted.map(r => ({
    id: r.id, name: r.name, kind: r.kind, mime: String(r.payload.mime), app: app.name, package: app.package,
  })));
  const currentFile = files.find(item => item.id === current?.id)?.file;
  async function deleteIds(keys: string[]) {
    if (!keys.length || !canDelete || busy) return;
    if (!window.confirm(keys.length === 1 ? "Удалить этот креатив?" : "Удалить выбранные креативы ("+keys.length+")?")) return;
    setBusy(true);
    setRemoving(true);
    setError("");
    try {
      await api("delete-materials",{ids:keys});
      setSelected(prev=>prev.filter(id=>!keys.includes(id)));
      if (keys.includes(focus)) setFocus("");
      if (keys.includes(compare)) setCompare("");
      setPreview(false);
      if(keys.length === rows.length && page>1) setPage(n=>n-1);
      ctx.refresh();
      ctx.notify(keys.length === 1 ? "Креатив удалён" : "Удалено креативов · "+keys.length);
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); setRemoving(false); }
  }

  async function downloadPicked() {
    const items = files.filter(r => picked.includes(r.id));
    if (!items.length) return;
    setBusy(true);
    setError("");
    try {
      setReceived(0);
      await downloadCreatives(items, (app.package || app.name) + "-creatives",false,undefined,setReceived);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workbench">
      <aside>
        {ctx.me.user.role !== "viewer" && ctx.me.user.role !== "aso" ? (
          <Generation
            embedded
            type="creative"
            app={app}
            ctx={ctx}
            close={() => {}}
          />
        ) : (
          <Panel title="Профиль приложения">
            <p className="inset">{app.facts}</p>
          </Panel>
        )}
      </aside>
      <Panel title="Галерея результатов" tourAnchor="gallery">
        {seriesId && <a className="mockup-return" href={studioLink}>Все креативы</a>}
        {!seriesId && (
          <div className="gallery-filters chips" role="group" aria-label="Фильтр материалов">
            {galleryFilters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => applyFilter(f.id)}
              >
                {f.title}
              </button>
            ))}
          </div>
        )}
        {!st.data ? (
          <Loading error={st.error} />
        ) : !rows.length ? (
          <Empty
            title={seriesId ? "Серия недоступна" : "Здесь появятся креативы"}
            text={
              seriesId
                ? "Проверьте ссылку и рабочее пространство."
                : filter === "visual"
                  ? "Настройте генерацию или загрузите исходное изображение."
                  : "В этом фильтре пока нет материалов."
            }
          />
        ) : (
          <div className="work-gallery">
            {carousel && !seriesId && (
              <p className="gallery-series-link">
                <a href={studioLink + "/" + carousel.id}>
                  Открыть серию скриншотов · {carousel.total} слайдов
                </a>
              </p>
            )}
            <div className="gallery-toolbar">
              <label>
                <input
                  type="checkbox"
                  checked={allPicked}
                  onChange={toggleAll}
                />
                Выбрать все
              </label>
              <div className="actions">
                <button
                  type="button"
                  className="primary"
                  disabled={!picked.length || busy}
                  onClick={() => void downloadPicked()}
                >
                  <Download size={14} />
                  {busy && !removing
                    ? (received === picked.length ? "Готовим…" : received + " / " + picked.length)
                    : picked.length
                      ? "Скачать " + picked.length
                      : "Скачать"}
                </button>
                {canDelete && <button className="gallery-remove" type="button" disabled={busy || !picked.length}
                  onClick={()=>void deleteIds(picked)}>
                  <Trash2 size={14}/>{removing ? "Удаляем…" : picked.length ? "Удалить "+picked.length : "Удалить"}
                </button>}
              </div>
            </div>
            {error && <p role="alert" className="alert">{error}</p>}
            <ul className="gallery-list">
              {pairIcons(sorted).map((r) => (
                <li
                  key={r.id}
                  data-kind={r.kind}
                  className={r.id === current?.id ? "chosen" : ""}
                >
                  <label className="gallery-check">
                    <input
                      type="checkbox"
                      checked={picked.includes(r.id)}
                      onChange={() => toggle(r.id)}
                      aria-label={"Выбрать " + r.name}
                    />
                  </label>
                  <button
                    type="button"
                    className="preview-open"
                    onClick={() => {
                      setFocus(r.id);
                      setPreview(true);
                    }}
                    aria-label={"Открыть превью: " + r.name}
                  >
                    <img
                      src={fileUrl(r.id)}
                      alt={r.name}
                      loading="lazy"
                    />
                  </button>
                  <button
                    type="button"
                    className="gallery-item-meta"
                    onClick={() => setFocus(r.id)}
                  >
                    <b title={r.name}>{r.name}</b>
                    <small>
                      <span>{label(r.kind)} · </span>
                      {String(r.payload.width)} × {String(r.payload.height)} · v
                      {r.version}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
            {other && (
              <div className="compare-box">
                <small>Сравнение · {other.name}</small>
                <img src={fileUrl(other.id)} alt={other.name} />
              </div>
            )}
          </div>
        )}
        {!seriesId && <Pager
          page={page}
          more={!!st.data?.more}
          set={(n) => {
            setError("");
            setPage(n);
            setFocus("");
            setCompare("");
            setSelected([]);
          }}
        />}
      </Panel>
      <Panel title="Свойства">
        {current ? (
          <div className="form-body">
            <b>{current.name}</b>
            <Badge value={current.status} />
            <BrandOrigin value={current.payload.preparation} themeOnly={current.payload.themeOnly} />
            <dl className="property-list">
              <dt>Материал</dt>
              <dd>{label(current.kind)}</dd>
              <dt>Размеры</dt>
              <dd>
                {String(current.payload.width)} ×{" "}
                {String(current.payload.height)}
              </dd>
              <dt>Версия</dt>
              <dd>
                v{current.version} · бренд v{current.brand_version}
              </dd>
              <dt>Создан</dt>
              <dd>{date(current.created_at)}</dd>
            </dl>
            {rows.length > 1 && (
              <Field title="Сравнить с вариантом">
                <select
                  value={compare}
                  onChange={(e) => setCompare(e.target.value)}
                >
                  <option value="">Выберите</option>
                  {rows
                    .filter((r) => r.id !== current.id)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} · {r.id.slice(0, 4)}
                      </option>
                    ))}
                </select>
              </Field>
            )}
            <div className="actions">
              {["png", "jpeg", "webp"].map((v) => (
                <a
                  className="button"
                  key={v}
                  download={currentFile?.replace(/\.[^.]+$/, "." + (v === "jpeg" ? "jpg" : v))}
                  href={fileUrl(current.id) + "&format=" + v}
                >
                  <Download size={13} />
                  {v.toUpperCase()}
                </a>
              ))}
            </div>
            <button onClick={() => setPreview(true)}>
              Открыть превью
            </button>
            <button onClick={() => ctx.action("detail", current)}>
              <ArrowUpRight size={14} />
              Открыть версию
            </button>
            {canDelete && <button type="button" disabled={busy} onClick={()=>void deleteIds([current.id])}>
              <Trash2 size={14}/>Удалить креатив
            </button>}
            {ctx.me.user.role !== "viewer" && (
              <button onClick={() => ctx.action("variation", current)}>
                Создать вариацию
              </button>
            )}
          </div>
        ) : (
          <div className="empty">
            <Layers3 size={19} />
            <small>Выберите результат в галерее</small>
          </div>
        )}
      </Panel>
      {preview && current && (
        <Modal
          title={current.name}
          close={() => setPreview(false)}
          lightbox
        >
          <div className="lightbox-body">
            <img src={fileUrl(current.id)} alt={current.name} />
            <div className="actions">
              {["png", "jpeg", "webp"].map((v) => (
                <a
                  className="button"
                  key={v}
                  download={currentFile?.replace(/\.[^.]+$/, "." + (v === "jpeg" ? "jpg" : v))}
                  href={fileUrl(current.id) + "&format=" + v}
                >
                  <Download size={13} />
                  {v.toUpperCase()}
                </a>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

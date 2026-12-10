"use client";
import { useState, useEffect } from "react";
import { Layers3, ArrowUpRight } from "lucide-react";
import {
  type Context,
  type Entity,
  type Page,
  useLoad,
  fileUrl,
  label,
  date,
} from "@/lib/client";
import { Panel, Empty, Loading, Badge, Field, Pager } from "./common";
import Generation from "./Generation";
type Carousel = { id: string; position: number; total: number; concept: boolean };

export default function CreativeWorkbench({
  app,
  ctx,
  seriesId,
}: {
  app: Entity;
  ctx: Context;
  seriesId?: string;
}) {
  const [page, setPage] = useState(1),
    [focus, setFocus] = useState(""),
    [compare, setCompare] = useState(""),
    [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 8000);
    return () => clearInterval(timer);
  }, []);
  const setPath = "materials?kind=mockup&app=" + app.id + "&set=";
  const studioLink = "#application/" + app.id + "/creative";
  const positionOf = (r: Entity) => (r.payload.carousel as Carousel).position;
  const st = useLoad<Page>(
    seriesId ? setPath + encodeURIComponent(seriesId) : "materials?app=" + app.id + "&kind=visual&page=" + page,
    ctx.revision + tick,
  );
  const rows = st.data?.items || [];
  const sorted = seriesId ? [...rows].sort((a, b) => positionOf(a) - positionOf(b)) : rows;
  const current = sorted.find((r) => r.id === focus) || sorted[0];
  const other = sorted.find((r) => r.id === compare && r.id !== current?.id);
  const carousel = current?.payload.carousel as Carousel | undefined;
  const set = useLoad<Page>(carousel && !seriesId ? setPath + carousel.id : null, ctx.revision + tick);
  const slides = seriesId ? sorted : [...(set.data?.items || [])].sort((a, b) => positionOf(a) - positionOf(b));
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
        {!st.data ? (
          <Loading error={st.error} />
        ) : !rows.length ? (
          <Empty
            title={seriesId ? "Серия недоступна" : "Здесь появятся креативы"}
            text={seriesId ? "Проверьте ссылку и рабочее пространство." : "Настройте генерацию или загрузите исходное изображение."}
          />
        ) : (
          <div className="work-gallery">
            {carousel && (
              <figure className="mockup-series">
                <figcaption>
                  <span>{carousel.concept ? "Концепт серии" : "Серия скриншотов"} · {carousel.total} слайдов</span>
                  {!seriesId && <a href={studioLink + "/" + carousel.id}>Открыть серию</a>}
                </figcaption>
                {set.error && <p role="alert">{set.error}</p>}
                {!seriesId && !set.data && !set.error && <p role="status">Загружаем серию…</p>}
                <div className="mockup-series-strip" style={{ gridTemplateColumns: `repeat(${carousel.total}, minmax(0, 1fr))` }}>
                  {slides.map((slide) => (
                    <a key={slide.id} href={fileUrl(slide.id)} target="_blank" rel="noreferrer" aria-label={`Слайд ${positionOf(slide)}: ${slide.payload.title}`}>
                      <img src={fileUrl(slide.id, true)} alt="" width={180} height={320} />
                    </a>
                  ))}
                </div>
              </figure>
            )}
            <a href={fileUrl(current.id)} target="_blank" rel="noreferrer">
              <img src={fileUrl(current.id)} alt={current.name} />
            </a>
            {other && (
              <div className="compare-box">
                <small>Сравнение · {other.name}</small>
                <img src={fileUrl(other.id)} alt={other.name} />
              </div>
            )}
            <div className="gallery-strip">
              {sorted.map((r) => (
                <button
                  className={r.id === current.id ? "chosen" : ""}
                  key={r.id}
                  aria-label={r.name}
                  onClick={() => setFocus(r.id)}
                >
                  <img src={fileUrl(r.id, true)} alt={r.name} loading="lazy" />
                </button>
              ))}
            </div>
          </div>
        )}
        {!seriesId && <Pager
          page={page}
          more={!!st.data?.more}
          set={(n) => {
            setPage(n);
            setFocus("");
            setCompare("");
          }}
        />}
      </Panel>
      <Panel title="Свойства">
        {current ? (
          <div className="form-body">
            <b>{current.name}</b>
            <Badge value={current.status} />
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
            <button onClick={() => ctx.action("detail", current)}>
              <ArrowUpRight size={14} />
              Открыть версию
            </button>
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
    </div>
  );
}

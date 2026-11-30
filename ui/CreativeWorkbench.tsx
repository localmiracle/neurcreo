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
export default function CreativeWorkbench({
  app,
  ctx,
}: {
  app: Entity;
  ctx: Context;
}) {
  const [page, setPage] = useState(1),
    [focus, setFocus] = useState(""),
    [compare, setCompare] = useState(""),
    [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 8000);
    return () => clearInterval(timer);
  }, []);
  const st = useLoad<Page>(
      "materials?app=" + app.id + "&kind=visual&page=" + page,
      ctx.revision + tick,
    ),
    rows = st.data?.items || [],
    current = rows.find((r) => r.id === focus) || rows[0],
    other = rows.find((r) => r.id === compare && r.id !== current?.id);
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
        {!st.data ? (
          <Loading error={st.error} />
        ) : !rows.length ? (
          <Empty
            title="Здесь появятся креативы"
            text="Настройте генерацию или загрузите исходное изображение."
          />
        ) : (
          <div className="work-gallery">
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
              {rows.map((r) => (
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
        <Pager
          page={page}
          more={!!st.data?.more}
          set={(n) => {
            setPage(n);
            setFocus("");
            setCompare("");
          }}
        />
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

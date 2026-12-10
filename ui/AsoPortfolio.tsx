"use client";
import { useState } from "react";
import { ArrowUpRight, Files, ListChecks, Smartphone } from "lucide-react";
import { type Context, type Entity, fileUrl, date, label } from "@/lib/client";
import Generation from "./Generation";

import { nlpState, percent } from "@/lib/aso-display";
import { localeName } from "@/lib/locales";
export default function AsoPortfolio({
  rows,
  ctx,
  locale,
}: {
  rows: Entity[];
  ctx: Context;
  locale?: string;
}) {
  const [ids, setIds] = useState<string[]>([]),
    [batch, setBatch] = useState(false);
  const canBatch = ["administrator", "manager", "operator", "aso"].includes(
    ctx.me.user.role,
  );
  const all = ids.length === rows.length;
  const selected = rows.filter((r) => ids.includes(r.id));
  const firstLocale = selected[0]?.latest_locale;
  const commonLocale = selected.every(
    (r) => r.latest_locale === firstLocale && r.latest_id,
  )
    ? firstLocale
    : undefined;
  const batchLocale = locale || commonLocale;
  function toggle(id: string) {
    setIds((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id],
    );
  }
  return (
    <>
      {canBatch && ids.length > 0 && (
        <div className="bulk">
          <strong role="status">Выбрано {ids.length}</strong>
          <button onClick={() => setBatch(true)}>
            <ListChecks size={15} />
            Пакетная обработка
          </button>
          <button onClick={() => setIds([])}>Снять выбор</button>
        </div>
      )}
      <div className="portfolio-scroll">
        <table className="portfolio" aria-label="Анализ текстов приложений">
          <thead>
            <tr>
              {canBatch && (
                <th className="selection">
                  <input
                    type="checkbox"
                    aria-label="Выбрать страницу"
                    checked={all}
                    ref={(el) => {
                      if (el) el.indeterminate = ids.length > 0 && !all;
                    }}
                    onChange={() => setIds(all ? [] : rows.map((r) => r.id))}
                  />
                </th>
              )}
              {[
                "Приложение",
                "Оценка версии",
                "Google NLP",
                "Ключи в описании",
                "Сходство текстов",
                "",
              ].map((h, i) => (
                <th key={i} scope="col">
                  {h || <span className="sr-only">Действие</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const q = r.latest_quality,
                a = r.aso,
                match = a?.match,
                c = a?.category;
              const task = (
                {
                  queued: "В очереди",
                  running: "В работе",
                  failed: "Ошибка NLP",
                  cancelled: "Отменено",
                } as Record<string, string>
              )[r.latest_nlp_task || ""];
              return (
                <tr
                  key={r.id}
                  className={[
                    ids.includes(r.id) ? "chosen" : "",
                    q ? "" : "no-listing",
                  ].join(" ")}
                >
                  {canBatch && (
                    <td className="selection">
                      <input
                        type="checkbox"
                        aria-label={"Выбрать " + r.name}
                        checked={ids.includes(r.id)}
                        onChange={() => toggle(r.id)}
                      />
                    </td>
                  )}
                  <td className="app-cell">
                    <a
                      href={"#application/" + r.id}
                      data-tour-anchor={"open-app-" + r.id}
                      className="app-identity"
                    >
                      <span className="app-symbol">
                        {r.cover_id ? (
                          <img
                            width="32"
                            height="32"
                            loading="lazy"
                            alt=""
                            src={fileUrl(r.cover_id, true)}
                          />
                        ) : (
                          <Smartphone size={16} aria-hidden />
                        )}
                      </span>
                      <span>
                        <b>{r.name}</b>
                        <small>
                          {r.brand} · {r.translations}/{r.locales.length} лок. ·{" "}
                          {label(r.status)}
                        </small>
                      </span>
                    </a>
                  </td>
                  <td data-title="Оценка версии">
                    {q ? (
                      <>
                        <b className={q.issues.length ? "caution" : ""}>
                          {q.points} / {q.available}
                        </b>
                        <small>
                          {r.latest_locale && localeName(r.latest_locale)} · v{r.latest_version}
                          {q.issues.length || a?.mismatch
                            ? " · требуется проверка"
                            : ""}
                        </small>
                        {q.checkedAt && (
                          <small>Проверено {date(q.checkedAt)}</small>
                        )}
                      </>
                    ) : (
                      <span className="muted">Нет текста</span>
                    )}
                    {r.generation && (
                      <small className="task-state">
                        {r.generation.status === "running"
                          ? "Генерация"
                          : "В очереди"}{" "}
                        · {localeName(r.generation.locale)}
                      </small>
                    )}
                  </td>
                  <td data-title="Google NLP">
                    {c ? (
                      <>
                        <b>
                          {c.name.split("/").filter(Boolean).at(-1)} ·{" "}
                          {percent(c.confidence * 100)}
                        </b>
                        <small>{a?.entities?.join(" · ")}</small>
                      </>
                    ) : (
                      <span className="muted">
                        {q ? nlpState(a?.nlpStatus) : "—"}
                      </span>
                    )}
                    {task && <small className="task-state">{task}</small>}
                  </td>
                  <td data-title="Ключи">
                    {a?.terms ? (
                      <>
                        <b>
                          {a.covered} из {a.terms}
                        </b>
                        <small>
                          {a.peak?.keyword} · {percent(a.peak?.density ?? 0)}
                        </small>
                        {a.entityHits != null && (
                          <small>
                            В сущностях NLP · {a.entityHits} из {a.terms}
                          </small>
                        )}
                      </>
                    ) : (
                      <span className="muted">{q ? "Нет ключей" : "—"}</span>
                    )}
                  </td>
                  <td data-title="Сходство">
                    {match ? (
                      <>
                        <b className={match.exact ? "caution" : ""}>
                          {match.exact
                            ? "Точный дубль"
                            : percent(match.jaccard * 100)}
                        </b>
                        <small>{match.name}</small>
                      </>
                    ) : (
                      <span className="muted">
                        {!q
                          ? "—"
                          : q.scopeLimited
                            ? "Нет видимых совпадений"
                            : q.corpus
                              ? "Нет совпадений"
                              : "Нет сравнения"}
                      </span>
                    )}
                  </td>
                  <td className="portfolio-action">
                    {r.latest_id ? (
                      <button
                        title="Открыть отчёт"
                        aria-label={"Отчёт · " + r.name}
                        onClick={() =>
                          ctx.action("detail", { id: r.latest_id! } as Entity)
                        }
                      >
                        <Files size={15} aria-hidden />
                        <span>Отчёт</span>
                      </button>
                    ) : (
                      <a
                        className="button"
                        href={"#application/" + r.id + "/aso"}
                        aria-label={"К редактору · " + r.name}
                      >
                        <ArrowUpRight size={15} aria-hidden />
                        <span>К редактору</span>
                      </a>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {batch && (
        <Generation
          type="automation"
          selectedRows={selected}
          initialSelection={{
            apps: ids,
            types: commonLocale ? ["quality"] : [],
            locales: batchLocale ? [batchLocale] : undefined,
          }}
          ctx={ctx}
          close={() => setBatch(false)}
        />
      )}
    </>
  );
}

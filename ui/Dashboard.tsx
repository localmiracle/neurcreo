"use client";
import { useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  CircleDot,
  Clock3,
  Layers3,
  Plus,
  ScanLine,
  Smartphone,
  TextCursorInput,
} from "lucide-react";
import {
  type Context,
  type Dash,
  useLoad,
  nav,
  label,
  date,
} from "@/lib/client";
import { tr, uiLocale } from "@/lib/i18n";
import { Badge, Empty, Head, Loading, Panel } from "./common";
export function Trend({ data }: { data: Dash["trend"] }) {
  if (data.every((day) => day.creative === 0 && day.metadata === 0))
    return (
      <div className="trend-empty">
        <Activity size={20} aria-hidden />
        <div>
          <strong>{tr("За этот период нет материалов")}</strong>
          <p>
            {tr("График появится после сохранения креатива или метаданных.")}
          </p>
        </div>
      </div>
    );
  const locale = uiLocale();
  const numbers = new Intl.NumberFormat(locale);
  const dates = new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });
  const step = Math.max(
    1,
    Math.ceil(
      Math.max(...data.flatMap((day) => [day.creative, day.metadata])) / 4,
    ),
  );
  const divisions = [4, 3, 2, 1, 0];
  const ticks = Math.min(5, data.length);
  const points = (field: "creative" | "metadata") =>
    data
      .map(
        (day, i) =>
          `${(100 * i) / Math.max(1, data.length - 1)},${100 - (25 * day[field]) / step}`,
      )
      .join(" ");
  return (
    <div className="trend">
      <div className="legend">
        {(["creative", "metadata"] as const).map((field) => (
          <span key={field}>
            <i />
            {tr(field === "creative" ? "Креативы" : "Метаданные")}{" "}
            <b>
              {numbers.format(data.reduce((sum, day) => sum + day[field], 0))}
            </b>
          </span>
        ))}
      </div>
      <div
        className="trend-plot"
        role="img"
        aria-label={tr("Производство материалов по дням")}
      >
        <div className="trend-scale" aria-hidden>
          {divisions.map((n) => (
            <span key={n}>{numbers.format(step * n)}</span>
          ))}
        </div>
        <div className="trend-lines">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {divisions.map((n) => (
              <line
                key={n}
                x1="0"
                x2="100"
                y1={n * 25}
                y2={n * 25}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <polyline
              points={points("creative")}
              fill="none"
              stroke="var(--series-creative)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            <polyline
              points={points("metadata")}
              fill="none"
              stroke="var(--series-meta)"
              strokeWidth="2"
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div className="trend-dates" aria-hidden>
            {Array.from({ length: ticks }, (_, i) => {
              const idx = Math.round(
                (i * (data.length - 1)) / Math.max(1, ticks - 1),
              );
              return (
                <span
                  key={idx}
                  style={{
                    left: (100 * idx) / Math.max(1, data.length - 1) + "%",
                  }}
                >
                  {dates.format(new Date(data[idx].day + "T00:00:00Z"))}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
export default function Dashboard({ ctx }: { ctx: Context }) {
  const [days, setDays] = useState(7),
    state = useLoad<Dash>("dashboard?days=" + days, ctx.revision);
  if (!state.data) return <Loading error={state.error} />;
  const { stats, trend, activity, apps } = state.data;
  const canManage = ["administrator", "manager"].includes(ctx.me.user.role);
  return (
    <div className="overview">
      <Head
        title="Обзор производства"
        desc={new Intl.DateTimeFormat(uiLocale(), {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(new Date())}
      >
        {canManage && (
          <button
            className="primary"
            onClick={() => ctx.action(stats.brands ? "application" : "brand")}
          >
            <Plus size={16} />
            {tr(stats.brands ? "Создать приложение" : "Создать бренд")}
          </button>
        )}
      </Head>
      <div className="overview-metrics">
        {[
          ["apps", "Приложения", "applications"],
          ["assets", "Креативы", "assets"],
          ["pending", "На согласовании", "reviews"],
          ["ready", "Готовые комплекты", "applications"],
        ].map(([key, title, to]) => (
          <a href={"#" + to} key={key}>
            <span>
              {tr(title)}
              <ArrowUpRight size={13} aria-hidden />
            </span>
            <strong>
              {new Intl.NumberFormat(uiLocale()).format(stats[key] || 0)}
            </strong>
          </a>
        ))}
      </div>
      <div className="dash-grid">
        <Panel title="Последние приложения" action={() => nav("applications")}>
          {apps.length ? (
            apps.map((app) => (
              <a
                key={app.id}
                className="app-row"
                href={"#application/" + app.id}
              >
                <span className="tile">
                  <Smartphone size={18} />
                </span>
                <div>
                  <b>{app.name}</b>
                  <small>{app.package}</small>
                </div>
                <Badge value={app.status} />
              </a>
            ))
          ) : (
            <Empty
              title="Приложений пока нет"
              text={
                stats.brands
                  ? "Добавьте приложение и укажите его функции."
                  : "Создайте бренд, чтобы добавить первое приложение."
              }
            />
          )}
        </Panel>
        <Panel title="Производственный цикл">
          {[
            {
              name: "В подготовке",
              n: stats.preparing,
              Icon: CircleDot,
              to: "applications",
            },
            {
              name: "Фоновые задания",
              n: stats.running,
              Icon: Clock3,
              to: "automation",
            },
            {
              name: "На согласовании",
              n: stats.pending,
              Icon: ScanLine,
              to: "reviews",
            },
            {
              name: "Утверждено",
              n: stats.approved,
              Icon: CheckCheck,
              to: "assets",
            },
          ].map(({ name, n, Icon, to }, i) => (
            <button
              key={name}
              className={"flow flow-" + i}
              onClick={() => nav(to)}
            >
              <Icon size={16} />
              <span>{tr(name)}</span>
              <b>{n || 0}</b>
              <ArrowRight size={14} />
            </button>
          ))}
        </Panel>
        <section className="panel">
          <div className="panel-head">
            <h2>{tr("Динамика производства")}</h2>
            <select
              aria-label={tr("Период")}
              value={days}
              onChange={(e) => setDays(+e.target.value)}
            >
              {[7, 14, 30, 90].map((v) => (
                <option key={v} value={v}>
                  {v} {tr("дней")}
                </option>
              ))}
            </select>
          </div>
          <Trend data={trend} />
        </section>
        <Panel title="Лента действий" action={() => nav("history")}>
          <div className="feed">
            {activity.slice(0, 4).map((e) => (
              <div key={e.id}>
                <span>
                  <Activity size={14} />
                </span>
                <article>
                  <b>{label(e.event)}</b>
                  <p>{e.subject}</p>
                  <small>
                    {e.author} · {date(e.created_at)}
                  </small>
                </article>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <section className="attention panel">
        <h2>{tr("Требует внимания")}</h2>
        {[
          ["Без локализаций", stats.missing, "applications"],
          ["Устаревший профиль", stats.stale, "assets"],
          ["Ошибки метаданных", stats.issues, "quality"],
          ["Сбои заданий", stats.failed, "automation"],
        ].map(([l, n, to]) => (
          <button key={l} onClick={() => nav(String(to))}>
            {tr(String(l))}
            <b>{n || 0}</b>
          </button>
        ))}
      </section>
      <div className="shortcuts">
        {[
          {
            to: "creative",
            title: "Creative Studio",
            summary: "Создать визуал",
            Icon: Layers3,
          },
          {
            to: "aso",
            title: "ASO Studio",
            summary: "Подготовить метаданные",
            Icon: TextCursorInput,
          },
          {
            to: "automation",
            title: "Автоматизации",
            summary: "Запустить пакет",
            Icon: ArrowDownToLine,
          },
        ].map(({ to, title, summary, Icon }) => (
          <button key={to} onClick={() => nav(to)}>
            <Icon size={20} />
            <span>
              <b>{tr(title)}</b>
              <small>{tr(summary)}</small>
            </span>
            <ArrowUpRight size={15} />
          </button>
        ))}
      </div>
    </div>
  );
}

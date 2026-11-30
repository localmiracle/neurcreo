"use client";
import { useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CheckCheck,
  CircleDot,
  Clock3,
  Image as ImageIcon,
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
import { Badge, Empty, Head, Loading, Panel } from "./common";
export function Trend({ data }: { data: Dash["trend"] }) {
  const max = Math.max(4, ...data.flatMap((d) => [d.creative, d.metadata]));
  const chart = (key: "creative" | "metadata") =>
    data
      .map((v, i) =>
        [
          40 + (i / (data.length - 1 || 1)) * 622,
          139 - (119 * v[key]) / max,
        ].join(","),
      )
      .join(" ");
  return (
    <div className="trend">
      <div className="legend">
        <span>
          <i />
          Креативы
        </span>
        <span>
          <i />
          Метаданные
        </span>
      </div>
      <svg
        viewBox="0 0 680 175"
        role="img"
        aria-label="Производство материалов по дням"
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1="40" x2="663" y1={139 - i * 29.75} y2={139 - i * 29.75} />
            <text x="24" y={143 - i * 29.75} textAnchor="end">
              {Math.round((max * i) / 4)}
            </text>
          </g>
        ))}
        <polyline
          points={chart("creative")}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3"
        />
        <polyline
          points={chart("metadata")}
          fill="none"
          stroke="#7292dc"
          strokeDasharray="5 4"
          strokeWidth="2"
        />
        {data
          .filter((_, i) => i % Math.max(1, Math.ceil(data.length / 7)) === 0)
          .map((d) => (
            <text
              key={d.day}
              x={40 + (data.indexOf(d) / (data.length - 1 || 1)) * 622}
              y="164"
              textAnchor="middle"
            >
              {d.day.slice(8)}.{d.day.slice(5, 7)}
            </text>
          ))}
      </svg>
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
    <>
      <Head
        title="Обзор производства"
        desc="Приложения, материалы и состояние команды"
      >
        {canManage && (
          <button
            className="primary"
            onClick={() => ctx.action(stats.brands ? "application" : "brand")}
          >
            <Plus size={16} />
            {stats.brands ? "Создать приложение" : "Создать бренд"}
          </button>
        )}
      </Head>
      <div className="kpis">
        {[
          {
            key: "apps",
            title: "Приложения",
            Icon: Smartphone,
            detail: stats.brands + " брендов",
            to: "applications",
          },
          {
            key: "assets",
            title: "Креативы",
            Icon: ImageIcon,
            detail: "В библиотеке ассетов",
            to: "assets",
          },
          {
            key: "pending",
            title: "На согласовании",
            Icon: ScanLine,
            detail: "Версии на проверке",
            to: "reviews",
          },
          {
            key: "ready",
            title: "Готовые комплекты",
            Icon: Boxes,
            detail: "Для экспорта",
            to: "applications",
          },
        ].map(({ key, title, Icon, detail, to }, i) => (
          <button className={"kpi kpi-" + i} key={key} onClick={() => nav(to)}>
            <div>
              <span className="kpi-icon">
                <Icon size={17} />
              </span>
              <ArrowUpRight size={14} />
            </div>
            <span>{title}</span>
            <strong>{stats[key] || 0}</strong>
            <small>{detail}</small>
          </button>
        ))}
      </div>
      <div className="dash-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Динамика производства</h2>
            <select
              aria-label="Период"
              value={days}
              onChange={(e) => setDays(+e.target.value)}
            >
              {[7, 14, 30, 90].map((v) => (
                <option key={v} value={v}>
                  {v} дней
                </option>
              ))}
            </select>
          </div>
          <Trend data={trend} />
        </section>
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
              <span>{name}</span>
              <b>{n || 0}</b>
              <ArrowRight size={14} />
            </button>
          ))}
        </Panel>
        <Panel title="Последние приложения" action={() => nav("applications")}>
          {apps.length ? (
            apps.map((app) => (
              <button
                key={app.id}
                className="app-row"
                onClick={() => nav("application/" + app.id)}
              >
                <span className="tile">
                  <Smartphone size={18} />
                </span>
                <div>
                  <b>{app.name}</b>
                  <small>{app.package}</small>
                </div>
                <Badge value={app.status} />
              </button>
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
        <h2>Требует внимания</h2>
        {[
          ["Без локализаций", stats.missing, "applications"],
          ["Устаревший профиль", stats.stale, "assets"],
          ["Ошибки метаданных", stats.issues, "quality"],
          ["Сбои заданий", stats.failed, "automation"],
        ].map(([l, n, to]) => (
          <button key={l} onClick={() => nav(String(to))}>
            {l}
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
              <b>{title}</b>
              <small>{summary}</small>
            </span>
            <ArrowUpRight size={15} />
          </button>
        ))}
      </div>
    </>
  );
}

"use client";
import { useId } from "react";
import { tr } from "@/lib/i18n";
import type { Preparation } from "@/server/brand-direction";

export function ThemeOnlyToggle({
  enabled, change, busy, withText, importing = false,
}: {
  enabled: boolean;
  change: (enabled: boolean) => void;
  busy: boolean;
  withText: boolean;
  importing?: boolean;
}) {
  const hint = useId();
  return (
    <div className="brand-note theme-only">
      <label className="check">
        <input type="checkbox" name="themeOnly" checked={enabled} disabled={busy}
          aria-describedby={hint} onChange={event => change(event.currentTarget.checked)} />
        {tr("Полностью белая заглушка")}
      </label>
      <span className="muted" id={hint} aria-live="polite">
        {enabled ? tr(importing
          ? "Для каждой картинки берём только тему из карточки. Укажите theme или facts для новых приложений."
          : "Для картинки берём только «Подтверждённые функции» из карточки. Поиск и референсы отключены.")
          : tr("Только тема приложения, без бренда, надписей и азартной символики.")}
        {enabled && withText && " " + tr("Настройки описаний не меняются.")}
      </span>
    </div>
  );
}

export function BrandSearch({
  enabled,
  change,
  available,
  busy,
}: {
  enabled: boolean;
  change: (enabled: boolean) => void;
  available: boolean;
  busy: boolean;
}) {
  const hint = useId();
  return (
    <div className="brand-note">
      <label className="check">
        <input
          type="checkbox"
          name="searchBrand"
          checked={available && enabled}
          disabled={!available || busy}
          aria-describedby={hint}
          onChange={(event) => change(event.currentTarget.checked)}
        />
        {tr("Искать бренд в интернете")}
      </label>
      <span className="muted" id={hint}>
        {!available
          ? tr("Для поиска подключите текстовую модель OpenAI.")
          : enabled
            ? tr(
                "Без образцов и стиля ищем по названию через OpenAI. Поиск платный.",
              )
            : null}{" "}
        {tr("Если стиль не найден, используем настройки сюжета.")}
      </span>
    </div>
  );
}

const reasons = {
  disabled: "Поиск выключен",
  unavailable: "Поиск недоступен",
  timeout: "Истекло время поиска",
  unverified: "Стиль не подтверждён",
  budget: "Недостаточно бюджета для поиска",
  invalid: "Уточните название бренда",
};

export function BrandOrigin({ value, themeOnly }: { value: unknown; themeOnly?: unknown }) {
  if (themeOnly === true) return <strong>{tr("Полностью белая заглушка")}</strong>;
  if (!value || typeof value !== "object") return null;
  const { mode, sources, reason, logo, indexed } = value as Preparation;
  const label = {
    library: "Референсы из библиотеки",
    profile: "Стиль из профиля бренда",
    search: "Подготовка бренда",
    web: indexed
      ? "Сохранённый логотип из поиска"
      : logo
        ? "Логотип из поиска"
        : "Стиль из поиска",
    fallback: "Дизайн по названию: фирменный стиль не найден",
  }[mode];
  if (!label) return null;
  return (
    <div className="brand-note">
      <strong>{tr(label)}</strong>
      {mode === "fallback" && (
        <span className="muted">
          {tr("Ползунок соответствия бренду здесь не восстанавливает официальный стиль.")}
        </span>
      )}
      {reason && <span className="muted">{tr(reasons[reason])}</span>}
      {sources?.map((href, index) => {
        if (!URL.canParse(href) || new URL(href).protocol !== "https:")
          return null;
        return (
          <a key={href} href={href} target="_blank" rel="noopener noreferrer">
            {tr("Источник")} {index + 1} · {new URL(href).hostname}
          </a>
        );
      })}
    </div>
  );
}

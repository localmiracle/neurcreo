"use client";
import { useId, useMemo, useState } from "react";
import { ChevronDown, RotateCcw } from "lucide-react";
import { uiLocale } from "@/lib/i18n";
import {
  countries,
  type Scene,
  type Motif,
  maxMotifs,
  subjects,
  accentProps,
  gambleProps,
  treatments,
  sceneSettings,
  motifAllowed,
  effectiveScene,
  subjectOf,
  sceneForApp,
  type Subject,
} from "@/lib/creative-scene";

const names: Record<Motif | Scene["style"], [string, string]> = {
  auto: ["Авто", "Auto"],
  amber: ["Янтарь и золото", "Amber and gold"],
  emerald: ["Изумруд и латунь", "Emerald and brass"],
  frost: ["Лёд и серебро", "Ice and silver"],
  neon: ["Коралловый неон", "Coral neon"],
  ruby: ["Рубин и оникс", "Ruby and onyx"],
  midnight: ["Индиго и бронза", "Indigo and bronze"],
  coins: ["Монеты", "Coins"],
  gift: ["Подарок", "Gift"],
  gems: ["Кристаллы", "Gems"],
  crown: ["Корона", "Crown"],
  jester: ["Колпак шута", "Jester hat"],
  plane: ["Самолёт", "Plane"],
  cards: ["Карты", "Cards"],
  chips: ["Фишки", "Chips"],
  roulette: ["Рулетка", "Roulette"],
  reels: ["Барабаны", "Reels"],
  sevens: ["Слот 777", "777 slot"],
  dice: ["Кости", "Dice"],
  tiger: ["Тигр", "Tiger"],
  mascot: ["Маскот", "Mascot"],
  woman: ["Девушка", "Woman"],
  man: ["Мужчина", "Man"],
  pilot: ["Лётчица", "Pilot"],
};
export function SceneFields({
  value: shared,
  apps = [],
  change,
  batch = false,
  busy,
  controls = {},
  mockup = false,
  paired = false,
  mixedBrands = false,
}: {
  value: Scene;
  apps?: { id: string; name: string; package?: string }[];
  change: (value: Scene) => void;
  batch?: boolean;
  busy: boolean;
  controls?: Record<string, string>;
  mockup?: boolean;
  paired?: boolean;
  mixedBrands?: boolean;
}) {
  const locale = uiLocale();
  const t = (ru: string, en: string) => (locale === "ru" ? ru : en);
  const label = (key: keyof typeof names) => t(...names[key]);
  const regions = useMemo(() => {
    const display = new Intl.DisplayNames([locale], { type: "region" });
    const compare = new Intl.Collator(locale);
    return countries
      .map((code) => ({ code, name: display.of(code) || code }))
      .sort((a, b) => compare.compare(a.name, b.name));
  }, [locale]);
  const hint = useId();
  const focusId = useId();
  const [target, setTarget] = useState("");
  const appId = apps.some((app) => app.id === target) ? target : "";
  const value = sceneForApp(shared, appId);
  const individual = shared.byApp?.[appId];
  const customized = Object.keys(shared.byApp || {}).length;
  function update(patch: Partial<Subject>) {
    if (!appId) return change({ ...shared, ...patch });
    change({
      ...shared,
      byApp: { ...shared.byApp, [appId]: subjectOf({ ...value, ...patch }) },
    });
  }
  function inherit() {
    const next = { ...shared.byApp };
    delete next[appId];
    change({ ...shared, byApp: next });
  }
  const chosen = value.motifs;
  const minimalAllowed = effectiveScene(
    { ...value, minimal: true },
    controls,
    mockup,
  ).minimal;
  const picked = value.minimal
    ? t("Только знак", "Wordmark only")
    : chosen.length
      ? chosen.map(label).join(", ")
      : t("Автоподбор", "Automatic selection");
  const paletteHint = !batch
    ? t("Фирменные цвета и референсы в приоритете.", "Brand colors and references take priority.")
    : value.style !== "auto"
      ? t("Выбранная палитра применяется ко всей партии.", "The selected palette applies to the whole batch.")
      : mixedBrands
        ? t(
            "Разные бренды получают свою палитру, если фирменный стиль не найден.",
            "Different brands get their own palette when no brand style is found.",
          )
        : t(
            "Автоподбор меняет сюжет для каждого приложения. Фирменные цвета в приоритете.",
            "Auto varies scenes across apps. Brand colors take priority.",
          );
  const group = (title: string, items: readonly Motif[]) => (
    <fieldset className="scene-group" aria-describedby={hint}>
      <legend>{title}</legend>
      {motifAllowed(items[0], controls) ? (
        <div>
          {items.map((key) => {
            const active = chosen.includes(key);
            return (
              <label className="check" key={key}>
                <input
                  type="checkbox"
                  name="sceneMotif"
                  value={key}
                  checked={active}
                  disabled={!active && chosen.length >= maxMotifs}
                  onChange={() =>
                    update({
                      motifs: active
                        ? chosen.filter((v) => v !== key)
                        : [...chosen, key],
                    })
                  }
                />
                {label(key)}
              </label>
            );
          })}
        </div>
      ) : (
        <span className="muted">
          {t("Исключены в контроле элементов", "Excluded in element controls")}
        </span>
      )}
    </fieldset>
  );
  return (
    <details className="scene-options">
      <summary>
        <strong>{t("Сюжет и стиль", "Scene and style")}</strong>
        <ChevronDown size={16} aria-hidden="true" />
        <span>
          {[
            value.style !== "auto" ? label(value.style) : "",
            picked,
            value.country,
            customized
              ? t("Своих сюжетов", "Custom scenes") + " · " + customized
              : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </summary>
      <fieldset disabled={busy} className="scene-fields">
        <div className="scene-line">
          <label className="field">
            <span>{t("Палитра и свет", "Palette and lighting")}</span>
            <select
              name="sceneStyle"
              value={value.style}
              onChange={(e) =>
                change({ ...shared, style: e.target.value as Scene["style"] })
              }
            >
              {treatments.map((key) => (
                <option key={key} value={key}>
                  {label(key)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="scene-reset"
            onClick={() => {
              setTarget("");
              change(sceneSettings());
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            {customized
              ? t("Сбросить всё", "Reset all")
              : t("Сбросить", "Reset")}
          </button>
        </div>
        {batch && value.style === "auto" && !mixedBrands && (
          <label className="check">
            <input
              type="checkbox"
              name="sharedStyle"
              checked={value.shared}
              onChange={(e) => change({ ...shared, shared: e.target.checked })}
            />
            {t("Единый стиль для партии", "One style for the batch")}
          </label>
        )}
        <span className="muted">{paletteHint}</span>
        {(apps.length > 1 || customized > 0) && (
          <>
            <label className="field">
              <span>{t("Для кого настроить сюжет", "Scene scope")}</span>
              <select
                name="sceneTarget"
                value={appId}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">{t("Вся партия", "Whole batch")}</option>
                {apps.map((app) => (
                  <option key={app.id} value={app.id}>
                    {shared.byApp?.[app.id]
                      ? t("Свой сюжет · ", "Custom · ")
                      : ""}
                    {app.name}
                    {app.package ? " · " + app.package : ""}
                  </option>
                ))}
              </select>
            </label>
            {appId ? (
              individual ? (
                <button type="button" onClick={inherit}>
                  {t("Вернуть сюжет партии", "Use batch scene")}
                </button>
              ) : (
                <span className="muted">
                  {t(
                    "Пока используется общий сюжет. Изменения ниже коснутся только этого приложения.",
                    "Inherits the batch scene. Changes below affect only this app.",
                  )}
                </span>
              )
            ) : (
              customized > 0 && (
                <span className="muted">
                  {t(
                    "Приложения со своим сюжетом сохранят его.",
                    "Custom scenes will be kept.",
                  )}
                </span>
              )
            )}
          </>
        )}
        {minimalAllowed && (
          <label className="check">
            <input
              type="checkbox"
              name="sceneMinimal"
              checked={value.minimal}
              onChange={(e) =>
                update({
                  minimal: e.target.checked,
                  motifs: [],
                  country: "",
                  flag: false,
                })
              }
            />
            {t("Только знак без декора", "Wordmark without decoration")}
          </label>
        )}
        {!value.minimal && (
          <>
            <div id={hint} className="scene-hint">
              <span>
                {chosen.length
                  ? paired
                    ? t("На иконке", "On icon") + " · " + label(chosen[0])
                    : t("Выбрано", "Selected")
                  : t(
                      "Оставьте пустым для автоподбора",
                      "Leave empty for automatic selection",
                    )}
              </span>
              <strong aria-live="polite">
                {chosen.length} / {maxMotifs}
              </strong>
            </div>
            {paired && !chosen.length && (
              <span className="muted">
                {t(
                  "На иконке останется первая выбранная деталь, на баннере появится весь сюжет.",
                  "The icon uses the first pick. The banner tells the full story.",
                )}
              </span>
            )}
            {group(t("Персонажи", "Characters"), subjects)}
            {group(t("Декор", "Accents"), accentProps)}
            {controls["Объекты"] !== "excluded" && (
              <>
                {group(t("Гембл", "Gambling"), gambleProps)}
                <span className="muted">
                  {t(
                    "Если бренд не найден, рулетку, барабаны и слот 777 добавляем только по вашему выбору.",
                    "For unknown brands, roulette, reels and the 777 slot appear only when selected.",
                  )}
                </span>
              </>
            )}
            {paired && chosen.length > 1 && (
              <div className="field">
                <label htmlFor={focusId}>
                  {t("Деталь на иконке", "Icon detail")}
                </label>
                <select
                  id={focusId}
                  aria-describedby={focusId + "-hint"}
                  name="sceneFocus"
                  value={chosen[0]}
                  onChange={(e) => {
                    const focus = e.target.value as Motif;
                    update({
                      motifs: [focus, ...chosen.filter((m) => m !== focus)],
                    });
                  }}
                >
                  {chosen.map((key) => (
                    <option key={key} value={key}>
                      {label(key)}
                    </option>
                  ))}
                </select>
                <span className="muted" id={focusId + "-hint"}>
                  {t(
                    "На баннере появятся все выбранные элементы.",
                    "The banner uses all selected elements.",
                  )}
                </span>
              </div>
            )}
            {controls["Фон"] !== "excluded" && (
              <>
                <label className="field">
                  <span>
                    {t("Страна для оформления", "Country for visual accents")}
                  </span>
                  <select
                    name="sceneCountry"
                    value={value.country}
                    onChange={(e) =>
                      update({ country: e.target.value, flag: false })
                    }
                  >
                    <option value="">{t("Без привязки", "No country")}</option>
                    {regions.map(({ code, name }) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                {value.country && (
                  <>
                    {controls["Объекты"] !== "excluded" && (
                      <label className="check">
                        <input
                          type="checkbox"
                          name="sceneFlag"
                          checked={value.flag}
                          onChange={(e) => update({ flag: e.target.checked })}
                        />
                        {t("Добавить небольшой флаг", "Include a small flag")}
                      </label>
                    )}
                    <span className="muted">
                      {mockup
                        ? t(
                            "Один акцент на всей панораме. Экраны останутся без изменений.",
                            "One accent across the panorama. Screens stay unchanged.",
                          )
                        : t(
                            "Один акцент на приложение в первом варианте. Язык текста не изменится.",
                            "One accent per app in the first variant. Text language stays unchanged.",
                          )}
                    </span>
                  </>
                )}
              </>
            )}
          </>
        )}
      </fieldset>
    </details>
  );
}

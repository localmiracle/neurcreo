"use client";
import { useId, useState, type ReactNode } from "react";
import { gambleIntensity } from "@/lib/creative-scene";
import { tr } from "@/lib/i18n";
import { localeName, playLocales } from "@/lib/locales";
import { BrandSearch } from "./BrandPreparation";
import { Field } from "./common";

const elementControls = [
  {
    key: "Логотип",
    hint: "Фирменный знак или название бренда",
  },
  {
    key: "Персонаж",
    hint: "Люди и маскоты",
  },
  {
    key: "Объекты",
    hint: "Декор и игровые предметы",
  },
  {
    key: "Фон",
    hint: "Окружение главного объекта",
  },
  {
    key: "Текст",
    hint: "Надпись помимо названия бренда",
  },
] as const;
const elementModes = [
  ["auto", "Авто", "Модель решает"],
  ["required", "Добавить", "Обязательно в кадре"],
  ["excluded", "Убрать", "Не показывать"],
  ["preserve", "Сохранить", "Как на референсе"],
] as const;
const objectExamples: Record<string, string> = {
  required: "Например, золотые монеты слева от знака",
  excluded: "Например, слот-машину и рулетку",
  preserve: "Например, сундук справа как на референсе",
};

export function useCreativeOptions(initial?: Record<string, unknown>) {
  const [value, setValue] = useState(() => ({
    strength: Number(initial?.strength ?? 65),
    searchBrand: initial?.searchBrand !== false,
    useBrandRefs: initial?.useBrandRefs !== false,
    obscureBrandMark: !!initial?.obscureBrandMark,
    brandMaskPercent: Number(initial?.brandMaskPercent ?? 55),
    appStubStyle: !!initial?.appStubStyle,
    appStubPercent: initial?.themeOnly
      ? 70
      : Number(initial?.appStubPercent ?? 70),
    gamblePercent: initial?.themeOnly
      ? 0
      : Number(initial?.gamblePercent ?? 50),
    creativeTextLocale: String(initial?.creativeTextLocale || "en-US"),
    objectDetails: String(initial?.objectDetails || ""),
    elements: (initial?.elements || {}) as Record<string, string>,
  }));
  function update(patch: Partial<typeof value>) {
    setValue((prev) => ({ ...prev, ...patch }));
  }
  const controls = value.elements;
  const stubEnabled = value.appStubStyle && value.appStubPercent > 0;
  const mask = controls["Логотип"] !== "excluded" && value.obscureBrandMark;
  const settings = {
    ...value,
    elements: Object.fromEntries(
      elementControls.map(({ key }) => [key, controls[key] || "auto"]),
    ),
    objectDetails:
      controls["Объекты"] && controls["Объекты"] !== "auto"
        ? value.objectDetails
        : "",
    obscureBrandMark: mask,
    brandMaskPercent: mask ? value.brandMaskPercent : 55,
    appStubPercent: value.appStubStyle ? value.appStubPercent : 70,
    gamblePercent:
      stubEnabled || controls["Объекты"] === "excluded" ? 0 : value.gamblePercent,
  };
  return { value, update, controls, stubEnabled, settings };
}

function Range({
  label,
  value,
  change,
  min = 0,
  max = 100,
  step = 5,
  disabled = false,
  describedBy,
  tourAnchor,
}: {
  label: string;
  value: number;
  change: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  describedBy?: string;
  tourAnchor?: string;
}) {
  return (
    <label className="field creative-range">
      <span>
        {tr(label)} <b>{value} %</b>
      </span>
      <input
        type="range"
        data-tour-anchor={tourAnchor}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-describedby={describedBy}
        aria-valuetext={value + " %"}
        onChange={(event) => change(event.currentTarget.valueAsNumber)}
      />
    </label>
  );
}

export function CreativeFields({
  options,
  busy,
  locales = [],
  allowSearch = true,
  searchAvailable,
  importing = false,
  children,
}: {
  options: ReturnType<typeof useCreativeOptions>;
  busy: boolean;
  locales?: string[];
  allowSearch?: boolean;
  searchAvailable: boolean;
  importing?: boolean;
  children?: ReactNode;
}) {
  const { value, update, controls, stubEnabled } = options;
  const {
    strength,
    searchBrand,
    useBrandRefs,
    obscureBrandMark,
    brandMaskPercent,
    appStubStyle,
    appStubPercent,
    gamblePercent,
    creativeTextLocale,
    objectDetails,
  } = value;
  const objectsOff = controls["Объекты"] === "excluded";
  const gambleHintId = useId();
  const gambleHint = {
    off: "Без азартных предметов в автоподборе. Выбранные вручную детали сохранятся.",
    light: "В автоподборе возможен один небольшой игровой акцент.",
    medium: "Игровые предметы заметны, в центре внимания остаётся бренд.",
    strong: "Игровые предметы крупные и хорошо видны.",
  }[gambleIntensity(gamblePercent)];
  const controlId = useId();
  const hideCopy = controls["Текст"] === "excluded";
  const hideLogo = controls["Логотип"] === "excluded";
  const languages = new Set([
    "en-US",
    "en-GB",
    "ru-RU",
    ...locales,
    creativeTextLocale,
    ...playLocales,
  ]);
  languages.delete("none");
  return (
    <>
      <fieldset
        className={"creative-fields" + (importing ? " for-list" : "")}
        disabled={busy}
      >
        {importing && <legend>{tr("Настройки для всей партии")}</legend>}
        <Range
          label="Соответствие стилю бренда"
          value={strength}
          step={1}
          change={(strength) => update({ strength })}
        />
        <p className="muted">
          {tr(
            "100 % действует, только если найден фирменный стиль, референс или подтверждённый поиск. Иначе студия рисует дизайн по названию.",
          )}
        </p>
        <Field title="Язык текста на креативе">
          <select
            value={hideCopy ? "none" : creativeTextLocale}
            disabled={hideCopy}
            onChange={(e) => update({ creativeTextLocale: e.target.value })}
          >
            {[...languages].map((code) => (
              <option key={code} value={code}>
                {localeName(code)} ({code})
              </option>
            ))}
            <option
              value="none"
              disabled={["required", "preserve"].includes(controls["Текст"])}
            >
              {tr("Без текста на картинке")}
            </option>
          </select>
        </Field>
        <div className="creative-group">
          <label className="check">
            <input
              type="checkbox"
              checked={!hideLogo && obscureBrandMark}
              disabled={hideLogo}
              onChange={(e) => update({ obscureBrandMark: e.target.checked })}
            />
            {tr("Прикрыть логотип элементами поверх бренда")}
          </label>
          {!hideLogo && obscureBrandMark && (
            <Range
              label="Закрытие логотипа"
              min={20}
              max={90}
              value={brandMaskPercent}
              change={(brandMaskPercent) => update({ brandMaskPercent })}
            />
          )}
          {importing && (
            <label className="check">
              <input
                type="checkbox"
                checked={hideLogo}
                onChange={(e) =>
                  update({
                    elements: {
                      ...controls,
                      Логотип: e.target.checked ? "excluded" : "auto",
                    },
                  })
                }
              />
              {tr("Убрать логотип полностью")}
            </label>
          )}
          {!importing && hideLogo && (
            <span className="muted">
              {tr("Логотип выключен в контроле элементов.")}
            </span>
          )}
        </div>
        <div className="creative-group">
          <label className="check">
            <input
              type="checkbox"
              checked={appStubStyle}
              onChange={(e) => update({ appStubStyle: e.target.checked })}
            />
            {tr("Стиль заглушки приложения (как казуальная игра)")}
          </label>
          {appStubStyle && (
            <Range
              label="Сила заглушки"
              value={appStubPercent}
              change={(appStubPercent) => update({ appStubPercent })}
            />
          )}
          {appStubStyle && (
            <span className="muted">
              {tr(
                stubEnabled
                  ? "Используем тему приложения. Поиск бренда и выбор сюжета отключены."
                  : "Заглушка выключена. Используем стиль бренда без темы приложения.",
              )}
            </span>
          )}
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={useBrandRefs}
            onChange={(e) => update({ useBrandRefs: e.target.checked })}
          />
          {tr("Подбирать активные референсы бренда")}
        </label>
        {!stubEnabled && allowSearch && (
          <BrandSearch
            enabled={searchBrand}
            change={(searchBrand) => update({ searchBrand })}
            available={searchAvailable}
            busy={busy}
          />
        )}
      </fieldset>
      {children}
      <details className="element-controls">
        <summary data-tour-anchor="element-controls">{tr("Контроль элементов")}</summary>
        {!stubEnabled && (
          <p className="muted element-controls-lead">
            {tr(
              "Персонажей, предметы и палитру выберите в разделе «Сюжет и стиль».",
            )}
          </p>
        )}
        <div className="two">
          {elementControls.map(({ key, hint }) => {
            const isObjects = key === "Объекты";
            const mode = controls[key] || "auto";
            return (
              <div className="element-control" key={key}>
                <Field title={key}>
                  <select
                    name={key}
                    aria-describedby={controlId + key}
                    disabled={busy}
                    value={mode}
                    onChange={(event) =>
                      update({
                        elements: { ...controls, [key]: event.target.value },
                      })
                    }
                  >
                    {elementModes.map(([value, name, note]) => (
                      <option
                        key={value}
                        value={value}
                        disabled={
                          key === "Текст" &&
                          creativeTextLocale === "none" &&
                          (value === "required" || value === "preserve")
                        }
                      >
                        {tr(name + " · " + note)}
                      </option>
                    ))}
                  </select>
                </Field>
                <p className="muted element-hint" id={controlId + key}>
                  {key === "Текст" && creativeTextLocale === "none"
                    ? tr("Чтобы добавить текст, выберите язык креатива.")
                    : tr(hint)}
                </p>
                {isObjects && mode !== "auto" && (
                  <Field title="Уточнение к объектам">
                    <textarea
                      name="objectDetails"
                      rows={2}
                      disabled={busy}
                      maxLength={600}
                      value={objectDetails}
                      onChange={(event) =>
                        update({ objectDetails: event.target.value })
                      }
                      placeholder={tr(objectExamples[mode])}
                    />
                  </Field>
                )}
              </div>
            );
          })}
        </div>
        {!stubEnabled && !objectsOff && (
          <div className="element-gamble">
            <Range
              label="Сила гембла"
              tourAnchor="gamble-intensity"
              describedBy={gambleHintId}
              value={gamblePercent}
              disabled={busy}
              change={(gamblePercent) => update({ gamblePercent })}
            />
            <p id={gambleHintId} className="muted element-hint">{tr(gambleHint)}</p>
          </div>
        )}
      </details>
    </>
  );
}

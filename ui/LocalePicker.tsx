"use client";

import { useId, useRef } from "react";
import { X } from "lucide-react";
import { tr, uiLocale } from "@/lib/i18n";
import { localeName, playLocales } from "@/lib/locales";

function languageOptions(codes: readonly string[]) {
  const choices = [...new Set(codes)].map((code) => ({ code, name: localeName(code) }));
  choices.sort((a, b) => a.name.localeCompare(b.name, uiLocale()) || a.code.localeCompare(b.code));
  return choices.map(({ code, name }) => (
    <option value={code} key={code}>{name === code ? name : name + " · " + code}</option>
  ));
}

export function LocaleOptions({
  codes = playLocales,
  additionalCodes = [],
}: {
  codes?: readonly string[];
  additionalCodes?: readonly string[];
}) {
  if (!additionalCodes.length) return languageOptions(codes);
  return (
    <>
      {!!codes.length && (
        <optgroup label={tr("В карточках")}>{languageOptions(codes)}</optgroup>
      )}
      <optgroup label={tr("Добавить при запуске")}>{languageOptions(additionalCodes)}</optgroup>
    </>
  );
}

export default function LocalePicker({
  title,
  value,
  onChange,
  codes = playLocales,
  additionalCodes = [],
  placeholder = "Выбрать язык…",
  disabled,
  required,
}: {
  title: string;
  value: string[];
  onChange: (codes: string[]) => void;
  codes?: readonly string[];
  additionalCodes?: readonly string[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const id = useId();
  const control = useRef<HTMLSelectElement>(null);
  const remaining = codes.filter((code) => !value.includes(code));
  const remainingAdditional = additionalCodes.filter((code) => !value.includes(code));
  const locked = (!remaining.length && !remainingAdditional.length) || value.length >= 40;
  return (
    <div className="locale-picker">
      <label htmlFor={id}>{tr(title)}</label>
      <select
        id={id}
        name="pick-locale"
        ref={control}
        value=""
        disabled={disabled || locked}
        required={required && !value.length}
        onChange={(event) => {
          if (event.target.value) onChange([...value, event.target.value]);
        }}
      >
        <option value="">
          {tr(value.length >= 40
            ? "Выбрано 40 языков"
            : locked && value.length
              ? "Все доступные языки выбраны"
              : value.length ? "Добавить язык…" : placeholder)}
        </option>
        <LocaleOptions codes={remaining} additionalCodes={remainingAdditional} />
      </select>
      {!!value.length && (
        <ul className="locale-selection" aria-label={tr("Выбранные языки")}>
          {value.map((code) => (
            <li key={code}>
              <span>{localeName(code)}</span>
              <button
                type="button"
                aria-label={tr("Убрать язык") + " " + localeName(code) + " · " + code}
                disabled={disabled}
                onClick={(event) => {
                  const nextFocus = event.currentTarget.closest("li")?.nextElementSibling?.querySelector("button");
                  onChange(value.filter((current) => current !== code));
                  if (nextFocus) nextFocus.focus();
                  else requestAnimationFrame(() => control.current?.focus());
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";
import { ChevronDown, Moon, Sun } from "lucide-react";
import { tr, type UiLocale } from "@/lib/i18n";

export default function AppearanceControls({
  dark,
  locale,
  onTheme,
  onLanguage,
}: {
  dark: boolean;
  locale: UiLocale;
  onTheme: () => void;
  onLanguage: (value: UiLocale) => void;
}) {
  return (
    <div className="appearance-tools">
      <label className="language-tool">
        <select
          aria-label={tr("Язык интерфейса")}
          value={locale}
          onChange={(e) => onLanguage(e.target.value === "en" ? "en" : "ru")}
        >
          <option value="ru">RU</option>
          <option value="en">EN</option>
        </select>
        <ChevronDown size={12} aria-hidden />
      </label>
      <button
        className="shell-icon"
        type="button"
        aria-label={tr("Сменить тему")}
        title={tr("Сменить тему")}
        aria-pressed={dark}
        onClick={onTheme}
      >
        {dark ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
      </button>
    </div>
  );
}

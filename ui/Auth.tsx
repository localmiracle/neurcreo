"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import { api } from "@/lib/client";
import { tr } from "@/lib/i18n";
import { Brand, Field } from "./common";

export default function Auth({
  done,
  appearance,
}: {
  done: () => void;
  appearance: ReactNode;
}) {
  const invite =
    typeof window === "undefined"
      ? ""
      : new URLSearchParams(window.location.search).get("invite") || "";
  const [signup, setSignup] = useState(!!invite),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [visible, setVisible] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      await api(signup ? "register" : "login", {
        ...fields,
        invite: invite || undefined,
      });
      if (invite)
        history.replaceState(null, "", location.pathname + location.hash);
      done();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const heading = signup
    ? invite
      ? "Принять приглашение"
      : "Создать пространство"
    : "Вход в студию";
  return (
    <main className="entry">
      <header className="entry-header">
        <Brand />
        {appearance}
      </header>
      <div className="entry-main">
        <section className="entry-form" aria-labelledby="entry-title">
          <h1 id="entry-title">{tr(heading)}</h1>
          <p>
            {tr(
              invite
                ? "Вас пригласили в рабочее пространство."
                : signup
                  ? "Настройте рабочее пространство вашей команды."
                  : "Войдите с рабочей почтой.",
            )}
          </p>
          <form onSubmit={submit} key={String(signup)} aria-busy={busy}>
            {signup && (
              <>
                <Field title="Ваше имя">
                  <input name="name" autoComplete="name" required />
                </Field>
                {!invite && (
                  <Field title="Рабочее пространство">
                    <input
                      name="organization"
                      autoComplete="organization"
                      required
                    />
                  </Field>
                )}
              </>
            )}
            <Field title="Электронная почта">
              <input
                name="email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                autoCapitalize="none"
                placeholder="name@company.com"
                required
              />
            </Field>
            <div className="entry-password">
              <label htmlFor="entry-password">{tr("Пароль")}</label>
              <div className="password-box">
                <input
                  id="entry-password"
                  name="password"
                  type={visible ? "text" : "password"}
                  required
                  autoComplete={signup ? "new-password" : "current-password"}
                  minLength={signup ? 12 : 1}
                  placeholder={tr(
                    signup ? "Минимум 12 символов" : "Введите пароль",
                  )}
                />
                <button
                  type="button"
                  className="shell-icon"
                  onClick={() => setVisible((v) => !v)}
                  aria-label={tr(visible ? "Скрыть пароль" : "Показать пароль")}
                >
                  {visible ? (
                    <EyeOff size={17} aria-hidden />
                  ) : (
                    <Eye size={17} aria-hidden />
                  )}
                </button>
              </div>
            </div>
            {error && (
              <div className="alert" role="alert">
                {tr(error)}
              </div>
            )}
            <button className="entry-submit" disabled={busy}>
              {tr(busy ? "Подождите…" : signup ? "Создать аккаунт" : "Войти")}
              <ArrowRight size={18} aria-hidden />
            </button>
          </form>
          <div className="entry-switch">
            <span>{tr(signup ? "Уже есть аккаунт?" : "Первый вход?")}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSignup((v) => !v);
                setVisible(false);
                setError("");
              }}
            >
              {tr(signup ? "Войти" : "Зарегистрироваться")}
            </button>
          </div>
        </section>
      </div>
      <figure className="entry-cover">
        <Image
          src="/art/atlas-ridge.webp"
          alt={tr("Оранжевая палатка на заснеженном горном хребте")}
          width={1122}
          height={1402}
          sizes="(max-width: 740px) 100vw, 55vw"
          loading="eager"
          fetchPriority="high"
        />
        <figcaption>
          <strong>{tr("Атлас маршрутов")}</strong>
          <span>{tr("Пример обложки приложения")}</span>
        </figcaption>
      </figure>
    </main>
  );
}

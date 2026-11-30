"use client";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Frame,
  Languages,
  Layers3,
} from "lucide-react";
import { api } from "@/lib/client";
import { Brand, Field } from "./common";
export default function Auth({ done }: { done: () => void }) {
  const [signup, setSignup] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const invite =
    typeof window === "undefined"
      ? ""
      : new URLSearchParams(window.location.search).get("invite") || "";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const f = Object.fromEntries(new FormData(e.currentTarget));
      await api(signup ? "register" : "login", {
        ...f,
        invite: invite || undefined,
      });
      if (invite) history.replaceState(null, "", location.pathname);
      done();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <aside className="auth-art">
        <Brand />
        <div className="auth-intro">
          <span className="overline">
            <i className="live-dot" /> Рабочая платформа
          </span>
          <h1>
            Студия страниц
            <br />
            приложений<span>.</span>
          </h1>
          <p>
            Креативы, локализации и согласование материалов для Google Play в
            одном пространстве.
          </p>
        </div>
        <div className="format-art" aria-label="Форматы материалов Google Play">
          <div className="art-grid" />
          <div className="artboard art-banner">
            <div className="fold fold1" />
            <div className="fold fold2" />
            <span>Feature Graphic</span>
            <small>1024 × 500</small>
          </div>
          <div className="artboard art-icon">
            <div className="icon-flower">✳</div>
            <small>512 × 512</small>
          </div>
          <div className="art-label">
            <Frame size={13} /> Форматы Google Play
          </div>
        </div>
        <div className="auth-foot">
          <Layers3 size={14} /> App Studio Workspace
        </div>
      </aside>
      <section className="auth-form">
        <div className="auth-inner">
          <span className="section-icon">
            <Box size={23} />
          </span>
          <h2>{signup ? "Создать пространство" : "Вход в App Studio"}</h2>
          <p>
            {invite
              ? "Вас пригласили в рабочее пространство."
              : signup
                ? "Настройте рабочее пространство вашей команды."
                : "Войдите в рабочее пространство команды."}
          </p>
          <form onSubmit={submit} key={String(signup)}>
            {signup && (
              <>
                <Field title="Ваше имя">
                  <input name="name" autoComplete="name" required autoFocus />
                </Field>
                {!invite && (
                  <Field title="Рабочее пространство">
                    <input
                      name="organization"
                      required
                      placeholder="Название команды"
                    />
                  </Field>
                )}
              </>
            )}
            <Field title="Электронная почта">
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                placeholder="name@company.ru"
              />
            </Field>
            <Field title="Пароль">
              <input
                type="password"
                name="password"
                required
                autoComplete={signup ? "new-password" : "current-password"}
                minLength={signup ? 12 : 1}
                placeholder={signup ? "Минимум 12 символов" : "Введите пароль"}
              />
            </Field>
            {error && (
              <div className="alert" role="alert">
                {error}
              </div>
            )}
            <button className="primary full" disabled={busy}>
              {busy ? "Подождите…" : signup ? "Создать аккаунт" : "Войти"}
              <ArrowRight size={16} />
            </button>
          </form>
          <div className="switch-auth">
            {signup ? "Уже есть аккаунт?" : "Первый вход?"}{" "}
            <button
              className="link"
              onClick={() => {
                setSignup(!signup);
                setError("");
              }}
            >
              {signup ? "Войти" : "Зарегистрироваться"}
              <ArrowUpRight size={13} />
            </button>
          </div>
        </div>
        <span className="auth-locale">
          <Languages size={15} /> Русский
        </span>
      </section>
    </main>
  );
}

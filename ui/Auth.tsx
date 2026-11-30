"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Frame,
  PanelTop,
  RectangleVertical,
  Square,
} from "lucide-react";
import Image from "next/image";
import { api } from "@/lib/client";
import { tr } from "@/lib/i18n";
import { Brand, Field } from "./common";

const formats = [
  { id: "cover", title: "Обложка", width: 1024, height: 500, Icon: PanelTop },
  { id: "icon", title: "Иконка", width: 512, height: 512, Icon: Square },
  {
    id: "screen",
    title: "Скриншот",
    width: 1080,
    height: 1920,
    Icon: RectangleVertical,
  },
] as const;

function FormatPreview() {
  const [selected, setSelected] = useState<(typeof formats)[number]>(
    formats[0],
  );
  return (
    <figure className="format-proof" aria-label={tr("Предпросмотр форматов")}>
      <div className="proof-top">
        <span>
          <Frame size={15} aria-hidden />
          {tr("Предпросмотр форматов")}
        </span>
        <span translate="no">Google Play</span>
      </div>
      <div className="proof-stage">
        <Image
          src="/art/fold-study.webp"
          width={1536}
          height={1024}
          sizes="(max-width: 760px) 100vw, (max-width: 1800px) 54vw, 1050px"
          loading="eager"
          fetchPriority="high"
          alt={tr("Оранжевая лента из складчатой бумаги на синем фоне")}
        />
        <div className={"proof-crop crop-" + selected.id} aria-hidden>
          <i />
          <i />
          <i />
          <i />
        </div>
      </div>
      <figcaption className="proof-caption">
        <div className="proof-name">
          <h2 lang="en">Fold Study</h2>
          <span aria-live="polite">
            {selected.width} × {selected.height} px
          </span>
        </div>
        <div
          className="proof-choices"
          role="group"
          aria-label={tr("Формат превью")}
        >
          {formats.map((f) => (
            <button
              type="button"
              key={f.id}
              aria-pressed={f.id === selected.id}
              onClick={() => setSelected(f)}
            >
              <f.Icon size={15} aria-hidden />
              {tr(f.title)}
            </button>
          ))}
        </div>
      </figcaption>
    </figure>
  );
}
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
    <div className="entry">
      <header className="entry-header">
        <Brand />
        {appearance}
      </header>
      <main className="entry-main">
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
        <FormatPreview />
      </main>
    </div>
  );
}

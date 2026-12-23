"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Download,
  Search,
  X,
} from "lucide-react";
import { tr, uiLocale } from "@/lib/i18n";
import type { GuideTopic } from "./guideTopics";

const normalize = (text: string) => text.toLowerCase().replaceAll("ё", "е");

function highlight(text: string, needle: string) {
  const pos = normalize(text).indexOf(needle);
  const end = pos < 0 ? 0 : pos + needle.length;
  const from = Math.max(0, pos - 45);
  const to = Math.max(120, end + 85);
  return (
    <>
      {from > 0 && "…"}
      {pos >= 0 && (
        <>
          {text.slice(from, pos)}
          <mark>{text.slice(pos, end)}</mark>
        </>
      )}
      {text.slice(end, to)}
      {text.length > to && "…"}
    </>
  );
}

// Prefer exact topic and subsection headings over a passing mention in prose.
function searchGuide(topics: GuideTopic[], needle: string) {
  const matches = [];
  for (const topic of topics) {
    const parts = [[topic.title, topic.intro], ...topic.sections];
    const heading = parts.findIndex(([title]) =>
      normalize(title).includes(needle),
    );
    const at =
      heading >= 0
        ? heading
        : parts.findIndex(([, text]) => normalize(text).includes(needle));
    if (at < 0) continue;
    const [label, body] = parts[at];
    matches.push({
      topic,
      section: at - 1,
      rank: heading === 0 ? 0 : heading > 0 ? 1 : 2,
      title: highlight(
        at === 0 ? topic.title : topic.title + " · " + label,
        needle,
      ),
      excerpt: highlight(body, needle),
    });
  }
  return matches.sort((a, b) => a.rank - b.rank);
}

export default function StudioGuide({
  close,
  shortcut,
}: {
  close: () => void;
  shortcut: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const reading = useRef<HTMLDivElement>(null);
  const locale = uiLocale();
  const t = (ru: string, en: string) => (locale === "en" ? en : ru);
  const [topics, setTopics] = useState<GuideTopic[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selection, setSelection] = useState({ id: "start", section: -1 });
  const [query, setQuery] = useState("");
  const needle = normalize(query.trim());
  const current = topics.findIndex((topic) => topic.id === selection.id);
  const active = topics[current];
  const matches = needle ? searchGuide(topics, needle) : [];

  useLayoutEffect(() => {
    const el = dialog.current!;
    const trigger = document.activeElement;
    el.showModal();
    if (window.matchMedia("(pointer:fine)").matches)
      search.current?.focus({ preventScroll: true });
    return () => {
      el.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    import("./guideTopics")
      .then(({ guideTopics }) => {
        if (mounted) setTopics(guideTopics(locale));
      })
      .catch(() => {
        if (mounted) setFailed(true);
      });
    return () => {
      mounted = false;
    };
  }, [locale, attempt]);

  useLayoutEffect(() => {
    const container = reading.current;
    if (!container) return;
    container.scrollTop = 0;
    if (needle || !active) return;
    const target = container.querySelector<HTMLElement>(
      '[data-part="' + selection.section + '"]',
    );
    if (selection.section >= 0)
      target?.closest("section")?.scrollIntoView({ block: "nearest" });
    if (document.activeElement !== search.current)
      target?.focus({ preventScroll: true });
  }, [selection, needle, active]);

  function open(id: string, section = -1) {
    search.current?.blur();
    setQuery("");
    setSelection({ id, section });
  }
  function reset() {
    setQuery("");
    search.current?.focus();
  }

  return (
    <dialog
      className="modal studio-guide"
      aria-labelledby="guide-title"
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => {
        if (
          (e.ctrlKey || e.metaKey) &&
          (e.code === "KeyK" || e.key.toLowerCase() === "k")
        ) {
          e.preventDefault();
          e.stopPropagation();
          search.current?.focus();
          search.current?.select();
        }
        if (e.key === "Escape" && query) {
          e.preventDefault();
          reset();
        }
      }}
    >
      <div className="guide-frame">
        <header className="guide-head">
          <h2 id="guide-title">
            <BookOpenText size={19} aria-hidden />
            {tr("Документация")}
          </h2>
          <button
            type="button"
            className="shell-icon guide-close"
            aria-label={tr("Закрыть")}
            onClick={close}
          >
            <X size={19} aria-hidden />
          </button>
          <form
            role="search"
            className="guide-search"
            onSubmit={(e) => {
              e.preventDefault();
              const first = matches[0];
              if (first) open(first.topic.id, first.section);
            }}
          >
            <Search size={16} aria-hidden />
            <input
              ref={search}
              type="search"
              name="guide-search"
              autoComplete="off"
              spellCheck={false}
              aria-label={t("Поиск по документации", "Search documentation")}
              placeholder={t("Поиск по документации…", "Search documentation…")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query ? (
              <button
                className="shell-icon"
                type="button"
                aria-label={t("Очистить поиск", "Clear search")}
                onClick={reset}
              >
                <X size={15} aria-hidden />
              </button>
            ) : (
              <kbd aria-hidden>{shortcut}</kbd>
            )}
          </form>
        </header>
        {failed ? (
          <div className="guide-state">
            <p role="alert">
              {t(
                "Не удалось загрузить документацию. Проверьте подключение.",
                "Could not load documentation. Check your connection.",
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                setAttempt((n) => n + 1);
              }}
            >
              {tr("Повторить загрузку")}
            </button>
          </div>
        ) : !active ? (
          <div className="guide-state" role="status">
            {tr("Загрузка…")}
          </div>
        ) : (
          <div className="guide-layout">
            <nav
              aria-label={t("Разделы документации", "Documentation topics")}
              className="guide-nav"
            >
              {topics.map(({ id, icon: Icon, title }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => open(id)}
                  aria-current={
                    !needle && id === active.id ? "page" : undefined
                  }
                >
                  <Icon size={16} aria-hidden />
                  {title}
                </button>
              ))}
            </nav>
            <select
              className="guide-picker"
              aria-label={t("Раздел документации", "Documentation topic")}
              name="guide-topic"
              value=""
              onChange={(e) => open(e.target.value)}
            >
              <option value="" disabled>
                {t("Все разделы", "All topics")}
              </option>
              {topics.map(({ id, title }) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
            <div
              className="guide-reading"
              ref={reading}
              tabIndex={0}
              role="region"
              aria-label={
                needle ? t("Результаты поиска", "Search results") : active.title
              }
            >
              {needle ? (
                <>
                  <h3 aria-live="polite" aria-atomic="true">
                    {matches.length
                      ? t("Найдено разделов", "Matching topics") +
                        " · " +
                        matches.length
                      : t("Ничего не найдено", "No matches")}
                  </h3>
                  {matches.length === 0 ? (
                    <>
                      <p>
                        {t(
                          "Попробуйте «баннер», «языки» или «лимит».",
                          "Try “banner”, “languages” or “limit”.",
                        )}
                      </p>
                      <button type="button" onClick={reset}>
                        {t("Сбросить поиск", "Reset search")}
                      </button>
                    </>
                  ) : (
                    matches.map(({ topic, section, title, excerpt }) => (
                      <button
                        key={topic.id}
                        className="guide-result"
                        type="button"
                        onClick={() => open(topic.id, section)}
                      >
                        <strong>{title}</strong>
                        <span>{excerpt}</span>
                      </button>
                    ))
                  )}
                </>
              ) : (
                <article key={active.id}>
                  <h3 data-part={-1} tabIndex={-1}>
                    {active.title}
                  </h3>
                  <p className="guide-intro">{active.intro}</p>
                  {active.sections.map(([title, text], i) => (
                    <section key={title}>
                      <h4 data-part={i} tabIndex={-1}>
                        {title}
                      </h4>
                      <p>{text}</p>
                    </section>
                  ))}
                  {active.id === "batch" && (
                    <a
                      className="button guide-template"
                      href="/api/batch-template"
                      download="BATCH_APP_IMPORT_AI.md"
                    >
                      <Download size={15} aria-hidden />
                      {t("Скачать шаблон для AI", "Download AI template")}
                    </a>
                  )}
                  <footer className="guide-pages">
                    {current > 0 && (
                      <button
                        type="button"
                        onClick={() => open(topics[current - 1].id)}
                      >
                        <ArrowLeft size={15} aria-hidden />
                        {t("Назад", "Previous")}
                      </button>
                    )}
                    {current < topics.length - 1 && (
                      <button
                        type="button"
                        onClick={() => open(topics[current + 1].id)}
                      >
                        {topics[current + 1].title}
                        <ArrowRight size={15} aria-hidden />
                      </button>
                    )}
                  </footer>
                </article>
              )}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}

"use client";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type SyntheticEvent,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  Crosshair,
  FileArchive,
  MousePointer2,
  X,
} from "lucide-react";
import { useLoad, type Entity, type Page } from "@/lib/client";
import { tr } from "@/lib/i18n";
import { ExportOptions } from "./Forms";
import {
  formatInstruction,
  tourChapters,
  tourLessons,
  type TourRenderer,
} from "./tourLessons";
import { useTourSpotlight } from "./useTourSpotlight";

interface Props {
  origin: string;
  showSection: (section: string) => void;
  renderPage: TourRenderer;
  index: number;
  move: (index: number) => void;
  close: (finished: boolean) => void;
}

export default function WorkspaceTour({
  origin,
  showSection,
  renderPage,
  index,
  move,
  close,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const [destination, setDestination] = useState("");
  const [done, setDone] = useState(false);
  const [correction, setCorrection] = useState("");
  const [attempt, setAttempt] = useState(0);
  const source = origin.startsWith("application/") ? origin.split("/")[1] : "";
  const result = useLoad<Page | Entity>(
    source
      ? "application?app=" + encodeURIComponent(source)
      : "applications?size=1",
    attempt,
  );
  const data = result.data;
  const app = data && ("items" in data ? data.items[0] : data);
  const lessons = tourLessons(app),
    lesson = lessons[index];
  const last = index === lessons.length - 1;
  const loading = !data && !result.error;
  const chapter = tourChapters[index];
  const route = destination || lesson.route;
  const format = route === "export-options";
  const instruction = format ? tr(formatInstruction) : lesson.instruction;
  const anchor = format ? "export-format" : lesson.target;
  const scene = index + "/" + attempt + "/" + route;
  const { stage, content, card, ring, target, availability, cueKey, locate } =
    useTourSpotlight(anchor, done, scene);
  const missing = !loading && availability === "missing";
  const waiting = loading || availability === "loading";
  const complete = done && !waiting && !missing;
  useEffect(() => {
    const section = route.split("/")[0];
    showSection(
      section === "application" || format
        ? "applications"
        : section === "brand"
          ? "brands"
          : section,
    );
  }, [route, format, showSection]);
  useLayoutEffect(() => {
    const root = dialog.current!;
    root.showModal();
    return () => root.close();
  }, []);
  useLayoutEffect(() => {
    if (complete) next.current?.focus({ preventScroll: true });
  }, [complete]);

  useLayoutEffect(() => {
    if (destination && anchor !== "listing-locale")
      stage.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [destination, anchor, stage]);

  function go(to: number) {
    setDone(false);
    setDestination("");
    setCorrection("");
    move(to);
    stage.current?.scrollTo({ top: 0, behavior: "instant" });
  }
  function navigate(path: string) {
    const exercise = lesson.exercise;
    if (done || exercise.kind !== "navigate") return;
    if (path === exercise.destination) {
      setDestination(path);
      setCorrection("");
      setDone(true);
    } else if (
      anchor === "listing-locale" &&
      app?.locales.some((l) => path === "application/" + app.id + "/aso/" + l)
    ) {
      setDestination(path);
    }
  }
  function permitted(event: SyntheticEvent) {
    if (!done && target.current?.contains(event.target as Node)) return true;
    event.preventDefault();
    event.stopPropagation();
    return false;
  }
  function retry() {
    setCorrection("");
    setAttempt((n) => n + 1);
  }
  const helper = missing
    ? tr("Элемент недоступен. Повторите загрузку или пропустите шаг.")
    : waiting
      ? tr("Загружаем рабочую область…")
      : done
        ? lesson.outcome
        : [correction, instruction].filter(Boolean).join(" ");
  return (
    <dialog
      ref={dialog}
      className="studio-tour"
      data-done={complete}
      aria-label={tr("Тур по студии")}
      onCancel={(e) => {
        e.preventDefault();
        close(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Tab" && card.current) {
          const stops = [
            target.current,
            ...card.current.querySelectorAll<HTMLElement>(
              "button:enabled, select:enabled",
            ),
          ].filter(
            (el): el is HTMLElement =>
              !!el && el.isConnected && !el.closest("[inert]"),
          );
          const first = stops[0],
            last = stops.at(-1);
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last?.focus({ preventScroll: true });
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first?.focus({ preventScroll: true });
          }
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <div
        ref={stage}
        className="tour-stage"
        onSubmitCapture={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onAuxClickCapture={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onClickCapture={(e) => {
          if (!permitted(e)) return;
          if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          const link = (e.target as HTMLElement).closest("a");
          if (link) {
            e.preventDefault();
            e.stopPropagation();
            navigate((link.getAttribute("href") || "").replace(/^#/, ""));
          }
        }}
        onClick={(e) => {
          if (permitted(e) && lesson.exercise.kind === "click") setDone(true);
        }}
        onChange={(e) => {
          if (!permitted(e)) return;
          if (e.target instanceof HTMLInputElement && e.target.value.trim())
            setCorrection("");
          if (!(e.target instanceof HTMLSelectElement)) return;
          const expected = format
            ? "json"
            : lesson.exercise.kind === "choose"
              ? lesson.exercise.value
              : undefined;
          if (e.target.value === expected) setDone(true);
          else if (expected || anchor === "listing-locale") {
            const selected = e.target.selectedOptions[0]?.label;
            if (selected)
              setCorrection(
                tr("Сейчас выбрано «{value}».").replace("{value}", selected),
              );
          }
        }}
        onKeyDownCapture={(e) => {
          if (e.key === "Tab" || e.key === "Escape" || !permitted(e)) return;
          if (
            lesson.exercise.kind === "search" &&
            e.key === "Enter" &&
            !e.nativeEvent.isComposing &&
            e.target instanceof HTMLInputElement
          ) {
            e.preventDefault();
            if (e.target.value.trim()) setDone(true);
            else setCorrection(tr("Поле поиска пока пустое."));
          }
        }}
      >
        <div className="content tour-content" ref={content} key={scene}>
          {!loading &&
            (format ? (
              <section className="tour-export panel inset">
                <FileArchive size={22} aria-hidden />
                <h2>{tr("Параметры экспорта")}</h2>
                <p>{app?.name || tr("Учебный экспорт")}</p>
                <ExportOptions />
              </section>
            ) : (
              renderPage(
                route,
                navigate,
                (mode) => {
                  if (
                    !done &&
                    mode === "exports" &&
                    lesson.exercise.kind === "export"
                  )
                    setDestination("export-options");
                },
                route === lesson.route ? lesson.search : undefined,
              )
            ))}
        </div>
      </div>
      <div className="tour-veil" aria-hidden />
      <div className="tour-ring" ref={ring} aria-hidden>
        <span key={scene + "/" + cueKey} className="tour-pointer">
          <MousePointer2 size={23} />
        </span>
      </div>
      <div ref={card} className="tour-card">
        <div className="tour-top">
          <span>
            <Compass size={16} aria-hidden />
            {tr("Тур по студии")}
          </span>
          <button
            type="button"
            className="shell-icon"
            aria-label={tr("Закрыть тур")}
            onClick={() => close(false)}
          >
            <X size={16} />
          </button>
        </div>
        <div className="tour-progress" aria-hidden>
          {tourChapters.map((s, i) => (
            <i
              key={s}
              className={
                i < index || (i === index && complete)
                  ? "passed"
                  : i === index
                    ? "current"
                    : ""
              }
            />
          ))}
        </div>
        <div className="tour-copy">
          <h2 key={index}>{tr(chapter)}</h2>
          {complete && (
            <strong className="tour-confirm">
              <Check size={15} />
              {tr("Шаг выполнен")}
            </strong>
          )}
          <p id="tour-instruction" role="status" aria-live="polite">
            {helper}
          </p>
        </div>
        {result.error && (
          <p className="tour-note">
            {tr("Карточка приложения недоступна. Тур покажет разделы студии.")}
          </p>
        )}
        <div className="tour-actions">
          <label className="tour-jump">
            <span aria-hidden>
              {index + 1} / {lessons.length} <ChevronDown size={13} />
            </span>
            <select
              value={index}
              aria-label={tr("Перейти к шагу")}
              onChange={(e) => go(Number(e.target.value))}
            >
              {tourChapters.map((s, i) => (
                <option key={s} value={i}>
                  {i + 1}. {tr(s)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="tour-back"
            aria-label={tr("Предыдущий шаг")}
            disabled={!index}
            onClick={() => go(index - 1)}
          >
            <ArrowLeft size={15} />
          </button>
          {complete ? (
            <button
              type="button"
              ref={next}
              aria-describedby="tour-instruction"
              className="primary"
              onClick={() => (last ? close(true) : go(index + 1))}
            >
              {tr(last ? "Завершить тур" : "Далее")}
              {last ? <Check size={15} /> : <ArrowRight size={15} />}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="tour-skip"
                onClick={() => (last ? close(true) : go(index + 1))}
              >
                {tr("Пропустить шаг")}
              </button>
              {missing ? (
                <button type="button" onClick={retry}>
                  {tr("Повторить загрузку")}
                </button>
              ) : (
                <button
                  type="button"
                  className="tour-locate"
                  disabled={waiting}
                  title={tr("Найти элемент")}
                  aria-label={tr("Найти элемент")}
                  onClick={locate}
                >
                  <Crosshair size={16} />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

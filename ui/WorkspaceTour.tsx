"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  X,
} from "lucide-react";
import { useLoad, type Entity, type Page } from "@/lib/client";
import { roles } from "@/lib/roles";
import { tr } from "@/lib/i18n";

export function tourSteps(role: string, appId?: string) {
  const manage = roles.manage.includes(role);
  const app = appId ? "application/" + appId + "/" : "";
  return [
    {
      route: "brands",
      target: manage ? "new-brand" : "catalog-search",
      title: "Профиль бренда",
      body: manage
        ? "Начните с бренда. В его профиле команда хранит тон текстов, палитру и референсы для будущих материалов."
        : "Найдите бренд команды. В его профиле собраны правила для текстов, палитра и визуальные референсы.",
    },
    {
      route: "applications",
      target: manage ? "new-application" : "catalog-search",
      title: "Карточка приложения",
      body: manage
        ? "Добавьте приложение в каталог. Укажите бренд, целевые языки и подтверждённые функции — на них будут опираться редакторы."
        : "Найдите приложение по названию или пакету. В карточке собраны его функции, языки и все версии материалов.",
    },
    {
      route: app + "creative",
      target: app ? "gallery" : "choose-app",
      title: "Графика для листинга",
      body: !app
        ? "Когда в каталоге появится приложение, выберите его здесь. В галерее будут храниться иконки, обложки и скриншоты."
        : roles.visual.includes(role) || role === "operator"
          ? "В галерее можно сравнить варианты и открыть нужную версию. Для новых креативов загрузите исходник или выберите генерацию."
          : "В галерее собраны варианты иконок, обложек и скриншотов. Откройте версию, чтобы посмотреть её размеры и историю.",
    },
    {
      route: app + "aso",
      target: app ? "listing-locale" : "choose-app",
      title: "Тексты по локалям",
      body: !app
        ? "Выберите приложение в ASO Studio, чтобы открыть его языковые версии. У каждой локали свои название и описания."
        : roles.text.includes(role) || role === "operator"
          ? "Выберите язык листинга. Редактор откроет последнюю версию этой локали, а после сохранения правки появятся в истории."
          : "Переключите язык, чтобы посмотреть название, описания и отчёт именно этой версии листинга.",
    },
    {
      route: "quality",
      target: "quality-views",
      title: "Проверка метаданных",
      body: "Переключайтесь между сводкой по приложениям и отдельными версиями. В отчёте можно проверить ограничения, плотность ключей и совпадения текстов.",
    },
    {
      route: "reviews",
      target: "review-status",
      title: "Согласование версий",
      body:
        roles.text.includes(role) || roles.visual.includes(role)
          ? "Фильтр показывает версии на согласовании. Откройте материал, чтобы изучить замечания. Решение принимает специалист с правами на этот тип материала."
          : "Фильтр помогает найти версию на согласовании или увидеть принятое решение. В карточке версии доступна история комментариев.",
    },
    {
      route: app ? app + "overview" : "applications",
      target: app ? "export" : "catalog-search",
      title: "Экспорт комплекта",
      body: app
        ? "Экспорт в карточке приложения собирает утверждённые тексты и изображения в ZIP. Внутри также будут манифест версий и отчёт качества."
        : "Когда появятся приложение и утверждённые материалы, откройте его карточку и нажмите «Экспорт», чтобы скачать готовый комплект.",
    },
  ];
}
type Step = ReturnType<typeof tourSteps>[number];

interface TourControls {
  index: number;
  move: (index: number) => void;
  close: (finished: boolean) => void;
}
export default function WorkspaceTour({
  role,
  origin,
  renderPage,
  index,
  move,
  close,
}: TourControls & {
  role: string;
  origin: string;
  renderPage: (route: string) => ReactNode;
}) {
  const preview = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState("");
  const source = origin.startsWith("application/") ? origin.split("/")[1] : "";
  const result = useLoad<Page | Entity>(
    source
      ? "application?app=" + encodeURIComponent(source)
      : "applications?size=1",
  );
  const data = result.data;
  const app = data && ("items" in data ? data.items[0] : data);
  const steps = tourSteps(role, app?.id);
  const step = steps[index];
  const languages = app?.locales || [];
  const locale = languages.includes(selection) ? selection : languages[0];
  const listing = step.target === "listing-locale" && locale;
  const path = listing
    ? step.route + "/" + encodeURIComponent(locale)
    : step.route;
  const localeControl =
    listing && languages.length > 1 ? (
      <label className="tour-language">
        <span>{tr("Попробуйте сменить локаль")}</span>
        <select value={locale} onChange={(e) => setSelection(e.target.value)}>
          {languages.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
    ) : null;
  return (
    <>
      <div ref={preview} className="content" key={step.route}>
        {renderPage(path)}
      </div>
      <TourGuide
        steps={steps}
        index={index}
        preview={preview}
        move={move}
        close={close}
      >
        {result.error && (
          <p role="status">
            {tr("Карточка приложения недоступна. Тур покажет разделы студии.")}
          </p>
        )}
        {localeControl}
      </TourGuide>
    </>
  );
}
function TourGuide({
  steps,
  index,
  preview,
  move,
  close,
  children,
}: TourControls & {
  steps: Step[];
  preview: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const step = steps[index];
  const last = index === steps.length - 1;

  useLayoutEffect(() => {
    const root = dialog.current!;
    root.showModal();
    return () => root.close();
  }, []);

  useLayoutEffect(() => {
    const main = preview.current!,
      panel = card.current!,
      outline = ring.current!;
    let frame = 0;
    let previousTarget: HTMLElement | null = null;
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
    function layout() {
      const target = main.querySelector<HTMLElement>(
        '[data-tour-anchor="' + step.target + '"]',
      );
      const margin = 12,
        gap = 16;
      const width = document.documentElement.clientWidth,
        height = dialog.current!.clientHeight;
      if (target && target !== previousTarget) {
        previousTarget = target;
        const top = target.getBoundingClientRect().top;
        const header =
          document.querySelector(".desk-header")?.getBoundingClientRect()
            .bottom || 0;
        if (
          top < header ||
          top + target.offsetHeight > height - panel.offsetHeight - gap
        )
          window.scrollBy({ top: top - header - 28, behavior: "instant" });
      }
      const rect = target?.getBoundingClientRect();
      outline.hidden = !rect;
      if (rect) {
        Object.assign(outline.style, {
          left: rect.left - 4 + "px",
          top: rect.top - 4 + "px",
          width: rect.width + 8 + "px",
          height: rect.height + 8 + "px",
        });
      }
      const maxLeft = width - panel.offsetWidth - margin;
      const maxTop = height - panel.offsetHeight - margin;
      let left = (width - panel.offsetWidth) / 2,
        top = maxTop;
      if (width >= 700 && rect) {
        left = Math.min(rect.left, maxLeft);
        const below = rect.bottom + gap;
        top = below <= maxTop ? below : rect.top - gap - panel.offsetHeight;
        if (top < margin && rect.right + gap <= maxLeft) {
          left = rect.right + gap;
          top = rect.top;
        }
      }
      panel.style.left = Math.max(margin, Math.min(left, maxLeft)) + "px";
      panel.style.top = Math.max(margin, Math.min(top, maxTop)) + "px";
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(layout);
    }
    const changes = new MutationObserver(schedule);
    changes.observe(main, { childList: true, subtree: true });
    const sizes = new ResizeObserver(schedule);
    sizes.observe(main);
    sizes.observe(panel);
    const resize = () => {
      previousTarget = null;
      schedule();
    };
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", schedule, true);
    layout();
    return () => {
      cancelAnimationFrame(frame);
      changes.disconnect();
      sizes.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [step.route, step.target, preview]);

  return (
    <dialog
      ref={dialog}
      className="studio-tour"
      aria-label={tr("Тур по студии")}
      aria-describedby="tour-description"
      onCancel={(event) => {
        event.preventDefault();
        close(false);
      }}
      onKeyDown={(event) => {
        if (
          (event.ctrlKey || event.metaKey) &&
          event.key.toLowerCase() === "k"
        ) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (
          event.target instanceof HTMLSelectElement ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey
        )
          return;
        if (event.key === "ArrowRight" && !last) {
          event.preventDefault();
          move(index + 1);
        }
        if (event.key === "ArrowLeft" && index > 0) {
          event.preventDefault();
          move(index - 1);
        }
      }}
    >
      <div className="tour-ring" ref={ring} hidden aria-hidden="true" />
      <div className="tour-card" ref={card}>
        <div className="tour-top">
          <span>
            <Compass size={16} aria-hidden="true" />
            {tr("Тур по студии")}
          </span>
          <button
            className="shell-icon"
            type="button"
            aria-label={tr("Закрыть тур")}
            title={tr("Закрыть тур")}
            onClick={() => close(false)}
          >
            <X size={16} />
          </button>
        </div>
        <div className="tour-progress" aria-hidden="true">
          {steps.map((s, i) => (
            <i key={s.title} className={i <= index ? "passed" : undefined} />
          ))}
        </div>
        <h2 ref={heading} tabIndex={-1} aria-describedby="tour-description">
          {tr(step.title)}
        </h2>
        <p id="tour-description">{tr(step.body)}</p>
        {children}
        <div className="tour-actions">
          <label className="tour-jump">
            <span aria-hidden="true">
              {index + 1} / {steps.length} <ChevronDown size={13} />
            </span>
            <select
              value={index}
              aria-label={tr("Перейти к шагу")}
              onChange={(event) => move(Number(event.target.value))}
            >
              {steps.map((s, i) => (
                <option key={s.title} value={i}>
                  {i + 1}. {tr(s.title)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="tour-back"
            aria-label={tr("Предыдущий шаг")}
            title={tr("Предыдущий шаг")}
            disabled={!index}
            onClick={() => move(index - 1)}
          >
            <ArrowLeft size={16} />
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => (last ? close(true) : move(index + 1))}
          >
            {tr(last ? "Завершить тур" : "Далее")}
            {last ? <Check size={15} /> : <ArrowRight size={15} />}
          </button>
        </div>
      </div>
    </dialog>
  );
}

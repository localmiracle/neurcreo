"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  Bell,
  BookOpen,
  BookOpenText,
  Boxes,
  GalleryHorizontalEnd,
  PanelsTopLeft,
  ChevronRight,
  Compass,
  ChevronsUpDown,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  Search,
  Settings2,
  ShieldCheck,
  Smartphone,
  TextCursorInput,
  PenTool,
  Workflow,
  X,
} from "lucide-react";
import StudioGuide from "./StudioGuide";
import WorkspaceTour from "./WorkspaceTour";
import { tourChapters, type TourRenderer } from "./tourLessons";
import { api, ApiError, type Me, label } from "@/lib/client";
import { tr } from "@/lib/i18n";
import { Brand } from "./common";

export const groups: {
  title: string;
  items: [string, typeof LayoutDashboard][];
}[] = [
  { title: "", items: [["dashboard", LayoutDashboard]] },
  {
    title: "Библиотека",
    items: [
      ["applications", Smartphone],
      ["brands", Boxes],
      ["assets", GalleryHorizontalEnd],
    ],
  },
  {
    title: "Студии",
    items: [
      ["creative", PenTool],
      ["aso", TextCursorInput],
    ],
  },
  {
    title: "Производство",
    items: [
      ["quality", ScanLine],
      ["reviews", ShieldCheck],
      ["automation", Workflow],
    ],
  },
  {
    title: "Управление",
    items: [
      ["analytics", Activity],
      ["knowledge", BookOpen],
      ["settings", Settings2],
    ],
  },
];

interface Props {
  me: Me;
  active: string;
  route: string;
  renderTourPage: TourRenderer;
  pending: number;
  appearance: ReactNode;
  children: ReactNode;
  search: () => void;
  switchOrg: (id: string) => Promise<void>;
  logout: () => Promise<void>;
}
export default function WorkspaceShell({
  me,
  active: currentModule,
  route,
  renderTourPage,
  pending,
  appearance,
  children,
  search,
  switchOrg,
  logout,
}: Props) {
  const [compact, setCompact] = useState(
    () => localStorage.getItem("studio-compact-nav") === "true",
  );
  const [guide, setGuide] = useState(false);
  const [mobile, setMobile] = useState(false),
    [switching, setSwitching] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    menuTrigger = useRef<HTMLButtonElement>(null);
  const workspace = me.orgs.find((o) => o.id === me.user.org_id);
  const tourKey = "studio-tour-v1/" + me.user.id + "/" + me.user.org_id;
  const [tour, setTour] = useState<{ scope: string; step: string } | null>(
    null,
  );
  // The shell is keyed by account. Reuse this ID for retries and Strict Mode.
  const [firstVisit] = useState(me.tourVisit);
  const claimHandled = useRef(false);
  const openedManually = useRef(false);
  const launch = useRef<HTMLButtonElement>(null);
  const originalScroll = useRef(0);
  const touring = tour?.scope === tourKey;
  const steps = tourChapters(me.user.role);
  const [tourModule, setTourModule] = useState("brands");
  const active = touring ? tourModule : currentModule;
  useEffect(() => {
    if (!firstVisit || claimHandled.current) return;
    let active = true;
    let retry: number | undefined;
    async function claim(again: boolean) {
      try {
        const { show } = await api<{ show: boolean }>("tour-claim", {
          userId: me.user.id,
          visitId: firstVisit,
        });
        if (!active) return;
        claimHandled.current = true;
        if (show && !openedManually.current) {
          originalScroll.current = window.scrollY;
          setTour({ scope: tourKey, step: "0" });
        }
      } catch (error) {
        if (
          active &&
          again &&
          (!(error instanceof ApiError) || error.status >= 500)
        )
          retry = window.setTimeout(() => void claim(false), 1000);
      }
    }
    function whenVisible() {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", whenVisible);
      void claim(true);
    }
    document.addEventListener("visibilitychange", whenVisible);
    whenVisible();
    return () => {
      active = false;
      window.clearTimeout(retry);
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }, [firstVisit, me.user.id, tourKey]);
  function startTour() {
    openedManually.current = true;
    originalScroll.current = window.scrollY;
    let step = "0";
    try {
      step = localStorage.getItem(tourKey) || step;
    } catch {}
    setTour({ scope: tourKey, step });
  }
  function moveTour(index: number) {
    setTour({ scope: tourKey, step: steps[index].id });
    try {
      localStorage.setItem(tourKey, steps[index].id);
    } catch {}
  }
  function closeTour(finished: boolean) {
    if (finished) {
      try {
        localStorage.removeItem(tourKey);
      } catch {}
    }
    setTour(null);
    requestAnimationFrame(() => {
      window.scrollTo({ top: originalScroll.current, behavior: "instant" });
      launch.current?.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    if (!touring) return;
    const leave = () => setTour(null);
    window.addEventListener("hashchange", leave);
    return () => window.removeEventListener("hashchange", leave);
  }, [touring]);
  const groupTitle = groups.find((group) =>
    group.items.some(([key]) => key === active),
  )?.title;
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform)
    ? "⌘ K"
    : "Ctrl K";
  useEffect(() => {
    if (!mobile) return;
    const el = dialog.current,
      trigger = menuTrigger.current;
    el?.showModal();
    const desktop = window.matchMedia("(min-width: 821px)");
    const resize = () => {
      if (desktop.matches) setMobile(false);
    };
    desktop.addEventListener("change", resize);
    return () => {
      desktop.removeEventListener("change", resize);
      el?.close();
      trigger?.focus({ preventScroll: true });
    };
  }, [mobile]);
  function links(inDrawer: boolean) {
    return (
      <>
        <label className="desk-org" title={workspace?.name}>
          <span className="org-monogram" aria-hidden>
            {workspace?.name.trim().slice(0, 1).toLocaleUpperCase()}
          </span>
          <span className="org-context">
            <small>{tr("Пространство")}</small>
            <span className="desk-org-name" aria-hidden>
              {workspace?.name}
            </span>
          </span>
          <ChevronsUpDown size={14} aria-hidden />
          <select
            aria-label={tr("Рабочее пространство")}
            value={me.user.org_id}
            disabled={switching}
            onChange={async (e) => {
              const id = e.target.value;
              setSwitching(true);
              try {
                await switchOrg(id);
              } finally {
                setSwitching(false);
              }
            }}
          >
            {me.orgs.map((o) => (
              <option value={o.id} key={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <nav className="desk-nav" aria-label={tr("Основная навигация")}>
          {groups.map((g) => (
            <section
              key={g.title}
              className={g.title ? "nav-section" : "nav-home"}
              aria-label={g.title ? tr(g.title) : undefined}
            >
              {g.title && <h2>{tr(g.title)}</h2>}
              {g.items.map(([key, Icon]) => (
                <a
                  key={key}
                  href={"#" + key}
                  aria-label={label(key)}
                  title={label(key)}
                  data-module={key}
                  aria-current={active === key ? "page" : undefined}
                  onClick={() => {
                    if (inDrawer) setMobile(false);
                  }}
                >
                  <span className="nav-glyph">
                    <Icon size={17} strokeWidth={1.8} aria-hidden />
                  </span>
                  <span className="nav-title">
                    {label(key)}
                    {key === "creative" && <small>{tr("Изображения")}</small>}
                    {key === "aso" && (
                      <small>{tr("Тексты и локализации")}</small>
                    )}
                  </span>
                  {key === "reviews" && pending > 0 && (
                    <span className="nav-count">{pending}</span>
                  )}
                </a>
              ))}
            </section>
          ))}
        </nav>
        <div className="desk-user">
          <span className="user-initial" aria-hidden>
            {me.user.name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part.slice(0, 1))
              .join("")
              .toLocaleUpperCase()}
          </span>
          <div>
            <strong title={me.user.name}>{me.user.name}</strong>
            <small>
              {label(me.user.role === "aso" ? "asoRole" : me.user.role)}
            </small>
          </div>
          <button
            className="shell-icon"
            aria-label={tr("Выйти")}
            title={tr("Выйти")}
            onClick={logout}
          >
            <LogOut size={16} aria-hidden />
          </button>
        </div>
      </>
    );
  }
  return (
    <div className={"desk" + (compact ? " desk-compact" : "")}>
      <a
        className="skip-link"
        href="#workspace-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("workspace-content")?.focus();
        }}
      >
        {tr("К содержимому")}
      </a>
      <header className="desk-header">
        <div className="desk-brand">
          <button
            ref={menuTrigger}
            className="shell-icon drawer-trigger"
            aria-label={tr("Меню")}
            aria-expanded={mobile}
            aria-controls={mobile ? "desk-drawer" : undefined}
            onClick={() => setMobile(true)}
          >
            <Menu size={19} aria-hidden />
          </button>
          <a
            className="brand-home"
            href="#dashboard"
            aria-label={tr("NeurCreo App Studio — обзор")}
          >
            <Brand />
          </a>
        </div>
        <div className="desk-commands">
          <button
            className="shell-icon compact-trigger"
            aria-controls="desk-sidebar"
            aria-expanded={!compact}
            title={tr(compact ? "Развернуть меню" : "Свернуть меню")}
            aria-label={tr(compact ? "Развернуть меню" : "Свернуть меню")}
            onClick={() => {
              localStorage.setItem("studio-compact-nav", String(!compact));
              setCompact(!compact);
            }}
          >
            {compact ? (
              <PanelLeftOpen size={16} aria-hidden />
            ) : (
              <PanelLeftClose size={16} aria-hidden />
            )}
          </button>
          <div className="desk-location">
            <PanelsTopLeft className="location-symbol" size={15} aria-hidden />
            <span className="location-name">
              {groupTitle ? tr(groupTitle) : workspace?.name}
            </span>
            <ChevronRight size={13} aria-hidden />
            <strong>{label(active)}</strong>
          </div>
          <button
            className="desk-search"
            aria-label={tr("Поиск")}
            onClick={search}
          >
            <Search size={16} aria-hidden />
            <span>{tr("Поиск в студии")}</span>
            <kbd aria-hidden>{shortcut}</kbd>
          </button>
          <div className="desk-tools">
            <button
              type="button"
              className="shell-icon tour-launch"
              ref={launch}
              onClick={startTour}
              title={tr("Тур по студии")}
              aria-label={tr("Тур по студии")}
              aria-haspopup="dialog"
            >
              <Compass size={17} aria-hidden="true" />
              <span>{tr("Тур")}</span>
            </button>
            <button
              type="button"
              className="shell-icon guide-launch"
              onClick={() => setGuide(true)}
              title={tr("Документация")}
              aria-label={tr("Документация")}
              aria-haspopup="dialog"
            >
              <BookOpenText size={17} aria-hidden />
              <span>{tr("Документация")}</span>
            </button>
            <a
              className="shell-icon"
              href="#notifications"
              aria-label={tr("Уведомления")}
              title={tr("Уведомления")}
              aria-current={active === "notifications" ? "page" : undefined}
            >
              <Bell size={17} aria-hidden />
            </a>
            {appearance}
          </div>
        </div>
      </header>
      <aside id="desk-sidebar" className="desk-rail">
        {links(false)}
      </aside>
      {guide && !touring && (
        <StudioGuide shortcut={shortcut} close={() => setGuide(false)} />
      )}
      {mobile && (
        <dialog
          ref={dialog}
          className="desk-drawer"
          id="desk-drawer"
          aria-label={tr("Меню")}
          onCancel={(e) => {
            e.preventDefault();
            setMobile(false);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobile(false);
          }}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")
              setMobile(false);
          }}
        >
          <div className="drawer-inner">
            <div className="drawer-head">
              <Brand />
              <button
                className="shell-icon"
                aria-label={tr("Закрыть меню")}
                onClick={() => setMobile(false)}
              >
                <X size={19} aria-hidden />
              </button>
            </div>
            {links(true)}
          </div>
        </dialog>
      )}
      <main className="main desk-main">
        <div className="desk-session" hidden={touring}>
          {children}
        </div>
        {touring && (
          <WorkspaceTour
            key={tourKey + "/" + me.user.role}
            origin={route}
            showSection={setTourModule}
            renderPage={renderTourPage}
            steps={steps}
            index={Math.max(
              0,
              steps.findIndex((s) => s.id === tour.step),
            )}
            move={moveTour}
            close={closeTour}
          />
        )}
      </main>
    </div>
  );
}

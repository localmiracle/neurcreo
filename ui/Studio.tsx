"use client";
import { useState, useEffect, useCallback } from "react";
import {
  Activity,
  Bell,
  BookOpen,
  Boxes,
  Check,
  ChevronsUpDown,
  ChevronRight,
  GalleryHorizontalEnd,
  LayoutDashboard,
  Layers3,
  LogOut,
  Menu,
  Moon,
  ScanLine,
  Search,
  Settings2,
  ShieldCheck,
  Smartphone,
  Sun,
  TextCursorInput,
  WandSparkles,
  Workflow,
} from "lucide-react";
import {
  api,
  ApiError,
  type Context,
  type Entity,
  type Me,
  type Page,
  type Dash,
  useLoad,
  label,
  nav,
} from "@/lib/client";
import { tr, uiLocale, setUiLocale } from "@/lib/i18n";
import Auth from "./Auth";
import KeywordImport from "./KeywordImport";
import { Brand, Loading, Modal, Empty } from "./common";
import Dashboard from "./Dashboard";
import Catalog, { ApplicationPage, BrandPage } from "./Catalog";
import { formTitles, GeneralForm } from "./Forms";
import {
  AssetEditor,
  EditExisting,
  MaterialDetail,
  StudioView,
} from "./Materials";
import { Analytics, Automation, Settings } from "./Operations";
import Generation from "./Generation";
const groups: { title: string; items: [string, typeof LayoutDashboard][] }[] = [
  {
    title: "Пространство",
    items: [
      ["dashboard", LayoutDashboard],
      ["applications", Smartphone],
      ["brands", Boxes],
    ],
  },
  {
    title: "Производство",
    items: [
      ["creative", WandSparkles],
      ["aso", TextCursorInput],
      ["assets", GalleryHorizontalEnd],
      ["quality", ScanLine],
      ["reviews", ShieldCheck],
    ],
  },
  {
    title: "Управление",
    items: [
      ["automation", Workflow],
      ["analytics", Activity],
      ["knowledge", BookOpen],
      ["settings", Settings2],
    ],
  },
];
function SearchModal({ close, ctx }: { close: () => void; ctx: Context }) {
  const [q, setQ] = useState("");
  const apps = useLoad<Page>(
      q ? "applications?size=6&q=" + encodeURIComponent(q) : null,
    ),
    brands = useLoad<Page>(
      q ? "brands?size=6&q=" + encodeURIComponent(q) : null,
    ),
    assets = useLoad<Page>(
      q ? "materials?size=6&q=" + encodeURIComponent(q) : null,
    );
  return (
    <Modal title="Поиск в пространстве" close={close}>
      <div className="form-body">
        <div className="searchbox">
          <Search size={16} />
          <input
            autoFocus
            placeholder="Раздел, приложение, бренд, материал…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {groups
          .flatMap((g) => g.items)
          .filter(([k]) => label(k).toLowerCase().includes(q.toLowerCase()))
          .map(([k, Icon]) => (
            <button
              className="search-result"
              key={k}
              onClick={() => {
                close();
                nav(k);
              }}
            >
              <Icon size={15} />
              {label(k)}
              <ChevronRight size={14} />
            </button>
          ))}
        {[
          [apps, "application"],
          [brands, "brand"],
          [assets, "detail"],
        ].map(
          ([data, kind]) =>
            typeof data !== "string" &&
            data.data?.items.map((r) => (
              <button
                className="search-result"
                key={r.id}
                onClick={() => {
                  close();
                  if (kind === "detail") ctx.action("detail", r);
                  else nav(String(kind) + "/" + r.id);
                }}
              >
                {r.name}
                <small>
                  {kind === "detail"
                    ? label(r.kind)
                    : kind === "brand"
                      ? "Бренд"
                      : "Приложение"}
                </small>
              </button>
            )),
        )}
      </div>
    </Modal>
  );
}
export default function Studio() {
  const [me, setMe] = useState<Me | null>(),
    [authError, setAuthError] = useState(""),
    [rev, setRev] = useState(0),
    [route, setRoute] = useState("dashboard"),
    [modal, setModal] = useState<{ mode: string; item?: Entity }>(),
    [toast, setToast] = useState(""),
    [mobile, setMobile] = useState(false),
    [dark, setDark] = useState(
      () =>
        typeof window !== "undefined" &&
        localStorage.getItem("studio-theme") === "dark",
    ),
    [workspace, setWorkspace] = useState(false);
  const refresh = useCallback(() => setRev((n) => n + 1), []);
  useEffect(() => {
    let alive = true;
    api<Me>("me")
      .then((x) => {
        if (alive) {
          setMe(x);
          setAuthError("");
        }
      })
      .catch((e) => {
        if (alive) {
          if (e instanceof ApiError && e.status === 401) setMe(null);
          else setAuthError(e.message);
        }
      });
    return () => {
      alive = false;
    };
  }, [rev]);
  useEffect(() => {
    document.documentElement.lang = uiLocale();
    const route = () => {
      setRoute(location.hash.slice(1) || "dashboard");
      setMobile(false);
      window.scrollTo(0, 0);
    };
    route();
    window.addEventListener("hashchange", route);
    const d = localStorage.getItem("studio-theme") === "dark";
    document.documentElement.dataset.theme = d ? "dark" : "light";
    return () => window.removeEventListener("hashchange", route);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && me) {
        e.preventDefault();
        setModal({ mode: "search" });
      }
      if (e.key === "Escape") {
        setMobile(false);
        setWorkspace(false);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [me]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 4000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  const stats = useLoad<Dash>(me ? "dashboard?days=7" : null, rev);
  const [page, id, tab] = route.split("/");
  const active =
    page === "application"
      ? "applications"
      : page === "brand"
        ? "brands"
        : page;
  const close = () => setModal(undefined);
  if (authError)
    return (
      <main className="boot">
        <Brand />
        <Loading error={authError} />
        <button onClick={refresh}>Повторить</button>
      </main>
    );
  if (me === undefined)
    return (
      <main className="boot">
        <Brand />
        <Loading />
      </main>
    );
  if (!me) return <Auth done={refresh} />;
  const org = me.orgs.find((v) => v.id === me.user.org_id);
  const ctx: Context = {
    me,
    refresh,
    revision: rev,
    notify: setToast,
    action: (mode, item) => setModal({ mode, item }),
  };
  const current =
    page === "dashboard" ? (
      <Dashboard ctx={ctx} />
    ) : page === "brand" ? (
      <BrandPage id={id} ctx={ctx} />
    ) : page === "application" ? (
      <ApplicationPage
        id={id}
        tab={tab}
        ctx={ctx}
        studio={(type, app) => <StudioView type={type} app={app} ctx={ctx} />}
      />
    ) : page === "creative" || page === "aso" ? (
      <StudioView key={page} type={page} ctx={ctx} />
    ) : page === "automation" ? (
      <Automation ctx={ctx} />
    ) : page === "settings" ? (
      <Settings ctx={ctx} />
    ) : page === "analytics" ? (
      <Analytics ctx={ctx} />
    ) : [
        "applications",
        "brands",
        "assets",
        "quality",
        "reviews",
        "knowledge",
        "history",
        "notifications",
      ].includes(page) ? (
      <Catalog key={route} type={page} ctx={ctx} />
    ) : (
      <Empty title="Раздел не найден">
        <button onClick={() => nav("dashboard")}>К обзору</button>
      </Empty>
    );
  return (
    <div className="shell">
      <a
        className="skip-link"
        href="#workspace-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("workspace-content")?.focus();
        }}
      >
        К содержимому
      </a>
      {mobile && (
        <button
          className="scrim"
          aria-label="Закрыть меню"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        id="studio-sidebar"
        className={"sidebar " + (mobile ? "visible" : "")}
      >
        <div className="side-brand">
          <Brand />
        </div>
        <button
          className="workspace"
          aria-expanded={workspace}
          onClick={() => setWorkspace(!workspace)}
        >
          <span className="workspace-symbol">
            <Layers3 size={17} />
          </span>
          <span>
            <small>Рабочее пространство</small>
            <b>{org?.name}</b>
          </span>
          <ChevronsUpDown size={14} />
        </button>
        {workspace && (
          <div className="workspace-pop">
            {me.orgs.map((o) => (
              <button
                key={o.id}
                onClick={async () => {
                  try {
                    await api("switch", { org_id: o.id });
                    setWorkspace(false);
                    close();
                    nav("dashboard");
                    refresh();
                  } catch (e) {
                    setToast((e as Error).message);
                  }
                }}
              >
                {o.name}
                {org?.id === o.id && <Check size={14} />}
              </button>
            ))}
          </div>
        )}
        <nav>
          {groups.map((g) => (
            <section key={g.title}>
              <h3>{tr(g.title)}</h3>
              {g.items.map(([k, Icon]) => (
                <button
                  className={active === k ? "selected" : ""}
                  key={k}
                  onClick={() => nav(k)}
                >
                  <Icon size={17} strokeWidth={1.7} />
                  <span>{label(k)}</span>
                  {k === "reviews" && !!stats.data?.stats.pending && (
                    <small>{stats.data.stats.pending}</small>
                  )}
                </button>
              ))}
            </section>
          ))}
        </nav>
        <div className="side-user">
          <span className="avatar">
            {me.user.name.slice(0, 2).toLocaleUpperCase()}
          </span>
          <div>
            <b>{me.user.name}</b>
            <small>
              {label(me.user.role === "aso" ? "asoRole" : me.user.role)}
            </small>
          </div>
          <button
            aria-label="Выйти"
            className="icon"
            onClick={async () => {
              await api("logout", {});
              close();
              setMe(null);
              nav("dashboard");
            }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <button
            className="icon mobile-toggle"
            aria-label="Меню"
            aria-controls="studio-sidebar"
            aria-expanded={mobile}
            onClick={() => setMobile(true)}
          >
            <Menu size={19} />
          </button>
          <div className="breadcrumb">
            <Layers3 size={15} />
            <span>{tr("Пространство")}</span>
            <ChevronRight size={12} />
            <b>{label(active)}</b>
          </div>
          <button
            className="global-search"
            aria-label={tr("Поиск")}
            onClick={() => setModal({ mode: "search" })}
          >
            <Search size={14} />
            <span>{tr("Поиск")}</span>
            <kbd>⌘ K</kbd>
          </button>
          <select
            className="ui-lang"
            aria-label="Язык интерфейса"
            value={uiLocale()}
            onChange={(e) => {
              setUiLocale(e.target.value === "en" ? "en" : "ru");
              refresh();
            }}
          >
            <option value="ru">RU</option>
            <option value="en">EN</option>
          </select>
          <button
            className="icon"
            aria-label="Сменить тему"
            onClick={() => {
              const v = !dark;
              setDark(v);
              localStorage.setItem("studio-theme", v ? "dark" : "light");
              document.documentElement.dataset.theme = v ? "dark" : "light";
            }}
          >
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            className="icon"
            aria-label="Уведомления"
            onClick={() => nav("notifications")}
          >
            <Bell size={17} />
          </button>
        </header>
        <div
          className="content"
          tabIndex={-1}
          id="workspace-content"
          key={me.user.org_id}
        >
          {current}
        </div>
        <footer className="studio-foot">
          <span>
            <i className="live-dot" /> Рабочее пространство
          </span>
          <button onClick={() => nav("automation")}>
            <CircleStatus />
            {stats.data?.stats.running || 0} задач в очереди
          </button>
        </footer>
      </main>
      {toast && (
        <div role="status" className="toast">
          <Check size={15} />
          {toast}
        </div>
      )}
      {modal &&
        (formTitles[modal.mode] ? (
          <GeneralForm
            key={modal.mode + modal.item?.id}
            mode={modal.mode}
            item={modal.item}
            ctx={ctx}
            close={close}
          />
        ) : modal.mode === "keywords" ? (
          <KeywordImport item={modal.item!} ctx={ctx} close={close} />
        ) : modal.mode === "search" ? (
          <SearchModal close={close} ctx={ctx} />
        ) : modal.mode === "detail" ? (
          <MaterialDetail
            key={modal.item!.id}
            id={modal.item!.id}
            ctx={ctx}
            close={close}
          />
        ) : modal.mode === "edit-meta" ? (
          <EditExisting item={modal.item!} ctx={ctx} close={close} />
        ) : modal.mode === "edit-image" ? (
          <AssetEditor item={modal.item!} ctx={ctx} close={close} />
        ) : (
          <Generation
            type={modal.mode}
            source={modal.item}
            ctx={ctx}
            close={close}
          />
        ))}
    </div>
  );
}
function CircleStatus() {
  return <Activity size={13} />;
}

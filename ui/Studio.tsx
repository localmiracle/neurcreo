"use client";
import { useState, useEffect, useCallback } from "react";
import { Activity, Check, ChevronRight, Search } from "lucide-react";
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
import { tr, uiLocale, setUiLocale, type UiLocale } from "@/lib/i18n";
import Auth from "./Auth";
import AppearanceControls from "./AppearanceControls";
import WorkspaceShell, { groups } from "./WorkspaceShell";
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
import AppBatchImport from "./AppBatchImport";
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
  const matches = groups
    .flatMap((g) => g.items)
    .filter(([key]) =>
      label(key).toLocaleLowerCase().includes(q.toLocaleLowerCase()),
    );
  const collections = [apps, brands, assets];
  const error = collections.find((result) => result.error)?.error;
  const searching =
    !!q && collections.some((result) => !result.data && !result.error);
  return (
    <Modal title="Поиск в пространстве" close={close}>
      <div className="form-body">
        <div className="searchbox">
          <Search size={16} />
          <input
            autoFocus
            aria-label={tr("Поиск в пространстве")}
            placeholder={tr("Раздел, приложение, бренд, материал…")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {matches.map(([k, Icon]) => (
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
        {error && (
          <div role="alert" className="alert">
            {error}
          </div>
        )}
        {searching && <p role="status">{tr("Идёт поиск…")}</p>}
        {q &&
          !searching &&
          !error &&
          !matches.length &&
          collections.every((result) => !result.data?.items.length) && (
            <p role="status">
              {tr("Совпадений нет. Попробуйте другое название.")}
            </p>
          )}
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
                      ? tr("Бренд")
                      : tr("Приложение")}
                </small>
              </button>
            )),
        )}
      </div>
    </Modal>
  );
}
function workspacePage(route: string, ctx: Context, initialSearch?: string) {
  const [page, id, tab, routeLocale] = route.split("/");
  return page === "dashboard" ? (
    <Dashboard ctx={ctx} />
  ) : page === "brand" ? (
    <BrandPage id={id} ctx={ctx} />
  ) : page === "application" ? (
    <ApplicationPage
      id={id}
      tab={tab}
      ctx={ctx}
      studio={(type, app) => (
        <StudioView
          type={type}
          app={app}
          preferredLocale={type === "aso" ? routeLocale : undefined}
          preferredSeries={type === "creative" ? routeLocale : undefined}
          ctx={ctx}
        />
      )}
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
    <Catalog key={route} type={page} ctx={ctx} initialSearch={initialSearch} />
  ) : (
    <Empty title="Раздел не найден">
      <button onClick={() => nav("dashboard")}>К обзору</button>
    </Empty>
  );
}
export default function Studio() {
  const [me, setMe] = useState<Me | null>(),
    [authError, setAuthError] = useState(""),
    [rev, setRev] = useState(0),
    [route, setRoute] = useState("dashboard"),
    [modal, setModal] = useState<{ mode: string; item?: Entity }>(),
    [toast, setToast] = useState(""),
    [locale, setLanguage] = useState<UiLocale>(uiLocale),
    [dark, setDark] = useState(
      () =>
        typeof window !== "undefined" &&
        localStorage.getItem("studio-theme") === "dark",
    );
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
  const [page] = route.split("/");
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
  const appearance = (
    <AppearanceControls
      dark={dark}
      locale={locale}
      onLanguage={(v) => {
        setUiLocale(v);
        setLanguage(v);
      }}
      onTheme={() => {
        const v = !dark;
        setDark(v);
        localStorage.setItem("studio-theme", v ? "dark" : "light");
        document.documentElement.dataset.theme = v ? "dark" : "light";
      }}
    />
  );
  if (!me) return <Auth done={refresh} appearance={appearance} />;
  const ctx: Context = {
    me,
    refresh,
    revision: rev,
    notify: setToast,
    action: (mode, item) => setModal({ mode, item }),
  };
  return (
    <>
      <WorkspaceShell
        key={me.user.id}
        route={route}
        renderTourPage={(path, navigate, action, search) =>
          workspacePage(path, { ...ctx, navigate, action }, search)
        }
        me={me}
        active={active}
        pending={stats.data?.stats.pending || 0}
        appearance={appearance}
        search={() => setModal({ mode: "search" })}
        switchOrg={async (id) => {
          try {
            await api("switch", { org_id: id });
            close();
            nav("dashboard");
            refresh();
          } catch (e) {
            setToast((e as Error).message);
          }
        }}
        logout={async () => {
          try {
            await api("logout", {});
            close();
            setMe(null);
            nav("dashboard");
          } catch (e) {
            setToast((e as Error).message);
          }
        }}
      >
        <div
          className="content"
          tabIndex={-1}
          id="workspace-content"
          key={me.user.org_id}
        >
          {workspacePage(route, ctx)}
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
      </WorkspaceShell>
      {toast && (
        <div role="status" className="toast">
          <Check size={15} />
          {toast}
        </div>
      )}
      {modal &&
        (modal.mode === "import" ? (
          <AppBatchImport ctx={ctx} close={close} />
        ) : formTitles[modal.mode] ? (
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
    </>
  );
}
function CircleStatus() {
  return <Activity size={13} />;
}

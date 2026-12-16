"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import {
  Layers3,
  ChevronLeft,
  ChevronRight,
  X,
  ArrowUpRight,
  LoaderCircle,
} from "lucide-react";
import { tr } from "@/lib/i18n";
import { label } from "@/lib/client";
export function Brand() {
  return (
    <div className="wordmark" translate="no">
      <img
        className="mark"
        src="/neurcreo-mark.svg"
        width={32}
        height={32}
        alt=""
      />
      <span className="wordmark-name">
        NeurCreo <span>App Studio</span>
      </span>
    </div>
  );
}
export function Badge({ value }: { value: string }) {
  return (
    <span className={"badge " + value}>
      <i />
      {label(value)}
    </span>
  );
}
export function Empty({
  title = "Здесь пока пусто",
  text,
  children,
}: {
  title?: string;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Layers3 size={22} />
      </div>
      <b>{tr(title)}</b>
      {text && <p>{tr(text)}</p>}
      {children}
    </div>
  );
}
export function Loading({ error }: { error?: string }) {
  return (
    <div
      role={error ? "alert" : "status"}
      className={error ? "alert" : "loading"}
    >
      {error || (
        <>
          <LoaderCircle className="spin" size={18} /> Загрузка…
        </>
      )}
    </div>
  );
}
export function Pager({
  page,
  more,
  set,
}: {
  page: number;
  more: boolean;
  set: (p: number) => void;
}) {
  return page > 1 || more ? (
    <div className="pager">
      <button disabled={page === 1} onClick={() => set(page - 1)}>
        <ChevronLeft size={14} /> Назад
      </button>
      <span>{page}</span>
      <button disabled={!more} onClick={() => set(page + 1)}>
        Далее <ChevronRight size={14} />
      </button>
    </div>
  ) : null;
}
export function Head({
  title,
  desc,
  children,
}: {
  title: string;
  desc?: string;
  children?: ReactNode;
}) {
  return (
    <div className="pagehead">
      <div>
        <h1>{tr(title)}</h1>
        {desc && <p>{tr(desc)}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}
export function Panel({
  title,
  tourAnchor,
  action,
  children,
}: {
  title: string;
  action?: () => void;
  tourAnchor?: string;
  children: ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-head" data-tour-anchor={tourAnchor}>
        <h2>{tr(title)}</h2>
        {action && (
          <button className="icon" title={"Открыть " + title} onClick={action}>
            <ArrowUpRight size={17} />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}
export function Modal({
  title,
  close,
  children,
  wide = false,
  lightbox = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  lightbox?: boolean;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    const trigger =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    el?.showModal();
    return () => {
      el?.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={
        "modal " + (lightbox ? "lightbox" : wide ? "wide" : "")
      }
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal-inner">
        <div className="modal-head">
          <h2 id={titleId}>{tr(title)}</h2>
          <button className="icon" onClick={close} aria-label={tr("Закрыть")}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Field({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{tr(title)}</span>
      {children}
    </label>
  );
}

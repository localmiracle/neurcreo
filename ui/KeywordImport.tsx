"use client";
import { useState } from "react";
import { api, query, useLoad, type Context, type Entity } from "@/lib/client";
import { playLocales } from "@/lib/locales";
import { Field, Modal } from "./common";
import { LocaleOptions } from "./LocalePicker";
export default function KeywordImport({
  ctx,
  item,
  close,
}: {
  ctx: Context;
  item: Entity;
  close: () => void;
}) {
  const [format, setFormat] = useState("txt"),
    [loc, setLoc] = useState("ru-RU"),
    [content, setContent] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const languages = useLoad<{ locales: string[] }>(query("application-locales", { brand: item.id }));
  return (
    <Modal title="Импорт ключевых фраз" close={close}>
      <form
        className="form-body"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const r = await api<{ count: number }>("keywords", {
              brand_id: item.id,
              format,
              locale: loc,
              content,
            });
            ctx.refresh();
            ctx.notify("Обработано фраз: " + r.count);
            close();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="two">
          <Field title="Формат">
            <select value={format} onChange={(e) => setFormat(e.target.value)}>
              {["txt", "csv", "json"].map((k) => (
                <option key={k} value={k}>
                  {k.toUpperCase()}
                </option>
              ))}
            </select>
          </Field>
          <Field title="Язык ключевых фраз">
            <select name="locale" value={loc} required onChange={(e) => setLoc(e.target.value)}>
              <LocaleOptions codes={[...playLocales, ...(languages.data?.locales || [])]} />
            </select>
          </Field>
        </div>
        <Field title="Файл">
          <input
            type="file"
            accept=".txt,.csv,.json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f && f.size < 250000) {
                setContent(await f.text());
                setFormat(f.name.split(".").pop()?.toLowerCase() || "txt");
              }
            }}
          />
        </Field>
        <Field
          title={
            format === "txt"
              ? "По одной фразе на строку"
              : format === "csv"
                ? "CSV с заголовком keyword,locale,cluster,priority,relevance,source,status,notes"
                : "Массив строк или объектов с полем keyword"
          }
        >
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={8}
            required
          />
        </Field>
        {error && <p className="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          Импортировать
        </button>
      </form>
    </Modal>
  );
}

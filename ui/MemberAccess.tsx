"use client";
import { useState } from "react";
import {
  api,
  useLoad,
  type Context,
  type Entity,
  type Page,
  label,
} from "@/lib/client";
import { Field, Modal } from "./common";
export default function MemberAccess({
  ctx,
  member,
  close,
}: {
  ctx: Context;
  member: Entity;
  close: () => void;
}) {
  const [role, setRole] = useState(member.role),
    [all, setAll] = useState(member.brand_scope == null),
    [ids, setIds] = useState<string[]>(member.brand_scope || []),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [q, setQ] = useState("");
  const brands = useLoad<Page>("brands?size=100&q=" + encodeURIComponent(q));
  return (
    <Modal title={"Доступ · " + member.name} close={close}>
      <form
        className="form-body"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api("member-access", {
              id: member.id,
              role,
              brands: all || role === "administrator" ? null : ids,
            });
            ctx.refresh();
            close();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field title="Роль">
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {[
              "administrator",
              "manager",
              "designer",
              "aso",
              "operator",
              "viewer",
            ].map((v) => (
              <option key={v} value={v}>
                {label(v === "aso" ? "asoRole" : v)}
              </option>
            ))}
          </select>
        </Field>
        {role !== "administrator" && (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={all}
                onChange={(e) => setAll(e.target.checked)}
              />
              Все бренды пространства
            </label>
            {!all && (
              <>
                <Field title="Искать бренд">
                  <input value={q} onChange={(e) => setQ(e.target.value)} />
                </Field>
                {brands.data?.items.map((b) => (
                  <label className="check" key={b.id}>
                    <input
                      type="checkbox"
                      checked={ids.includes(b.id)}
                      onChange={(e) =>
                        setIds(
                          e.target.checked
                            ? [...ids, b.id]
                            : ids.filter((v) => v !== b.id),
                        )
                      }
                    />
                    {b.name}
                  </label>
                ))}
              </>
            )}
          </>
        )}
        {error && <p className="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          Сохранить доступ
        </button>
      </form>
    </Modal>
  );
}

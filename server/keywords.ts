import { z } from "zod";
import { parse } from "csv-parse/sync";
import { id, locale } from "../lib/schema";
import {
  brand,
  permit,
  roles,
  audit,
  Problem,
  type Tx,
  type Actor,
} from "./db";
import { bumpBrand } from "./materials";
const word = z.object({
  keyword: z.string().trim().min(1).max(180),
  locale,
  cluster: z.string().max(130).default(""),
  priority: z.coerce.number().int().min(0).max(100).default(50),
  relevance: z.coerce.number().min(0).max(1).default(1),
  source: z.string().max(400).default("Импорт"),
  status: z.enum(["active", "disabled", "excluded"]).default("active"),
  notes: z.string().max(1000).default(""),
});
export async function importKeywords(t: Tx, a: Actor, raw: unknown) {
  permit(a, roles.text);
  const x = z
    .object({
      brand_id: id,
      format: z.enum(["csv", "txt", "json"]),
      locale,
      content: z.string().min(1).max(250000),
    })
    .parse(raw);
  const b = await brand(t, a, x.brand_id);
  let parsed: unknown;
  try {
    parsed =
      x.format === "csv"
        ? parse(x.content, { columns: true, skip_empty_lines: true, bom: true })
        : x.format === "json"
          ? JSON.parse(x.content)
          : x.content
              .split(/\r?\n/)
              .map((s) => s.trim())
              .filter(Boolean)
              .map((keyword) => ({ keyword }));
  } catch {
    throw new Problem(422, "Не удалось разобрать документ");
  }
  const rows = z
    .array(z.union([z.string(), z.record(z.string(), z.unknown())]))
    .min(1)
    .max(500)
    .parse(parsed);
  for (const raw of rows) {
    const k = word.parse({
      locale: x.locale,
      ...(typeof raw === "string" ? { keyword: raw } : raw),
    });
    await t`insert into brand_keywords(brand_id,keyword,locale,cluster,priority,relevance,source,status,notes) values(${b.id},${k.keyword},${k.locale},${k.cluster},${k.priority},${k.relevance},${k.source},${k.status},${k.notes}) on conflict(brand_id,locale,keyword) do update set cluster=excluded.cluster,priority=excluded.priority,relevance=excluded.relevance,source=excluded.source,status=excluded.status,notes=excluded.notes`;
  }
  await bumpBrand(t, a, b.id);
  await audit(t, a, "keywords.imported", b.name, { count: rows.length });
  return { count: rows.length };
}

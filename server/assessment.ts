import { z } from "zod";
import { id, listing } from "../lib/schema";
import {
  check,
  material,
  permit,
  roles,
  json,
  audit,
  type Actor,
  type Tx,
} from "./db";
import { report } from "./materials";
export async function assess(t: Tx, a: Actor, raw: unknown) {
  permit(a, roles.text);
  const x = z
    .object({
      id,
      facts: z.boolean(),
      locale: z.boolean(),
      reason: z.string().trim().min(1).max(2000),
    })
    .parse(raw);
  const m = await material(t, a, x.id);
  check(
    m.status !== "approved",
    409,
    "Для изменения утверждённого решения создайте новую версию",
  );
  check(m.kind === "metadata", 422, "Выберите метаданные");
  await t`insert into quality_assessments(material_id,author,facts,locale,reason) values(${m.id},${a.id},${x.facts},${x.locale},${x.reason}) on conflict(material_id) do update set author=excluded.author,facts=excluded.facts,locale=excluded.locale,reason=excluded.reason,at=now()`;
  const q = await report(
    t,
    a,
    m.app_id,
    m.locale,
    listing.parse(m.payload),
    m.series,
    m.id,
  );
  await t`update materials set quality=${json({ ...q, nlp: m.quality.nlp, intent: m.quality.intent })} where id=${m.id}`;
  await audit(t, a, "quality.assessed", m.name, { ...x, author: a.id });
  return q;
}

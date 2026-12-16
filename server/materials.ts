import { randomUUID } from "node:crypto";
import {
  json,
  brand,
  application,
  material,
  check,
  audit,
  type Actor,
  type Tx,
} from "./db";
import { evaluate } from "./quality";
import { listing, presetSizes, type Listing } from "../lib/schema";
export async function report(
  t: Tx,
  a: Actor,
  appId: string,
  loc: string,
  data: Listing,
  series?: string,
  materialId?: string,
) {
  const app = await application(t, a, appId),
    b = await brand(t, a, app.brand_id);
  const [org] =
    await t`select weights,rule_version from organizations where id=${a.org_id}`;
  const others = await t<
    { id: string; name: string; full: string }[]
  >`select distinct on (m.series) m.id,ap.name,m.payload->>'full' as full from visible_materials m join visible_applications ap on ap.id=m.app_id where m.org_id=${a.org_id} and kind='metadata' and locale=${loc} and (${series || null}::uuid is null or series<>${series || null}) order by m.series,version desc`;
  const keywords =
    await t`select keyword,status from brand_keywords where brand_id=${b.id} and locale=${loc} order by priority desc`;
  const keyList = (status: string) =>
    keywords
      .filter((k) => k.status === status)
      .map((k) => k.keyword)
      .join(",");
  const q = evaluate(
    data,
    [b.profile.keywords, keyList("active")].filter(Boolean).join(","),
    [b.profile.excluded, keyList("excluded")].filter(Boolean).join(","),
    others,
    org.weights,
    org.rule_version,
    b.name,
  );
  if (materialId) {
    const [v] =
      await t`select * from quality_assessments where material_id=${materialId}`;
    if (v) {
      for (const c of q.components.filter((c) =>
        ["facts", "locale"].includes(c.key),
      )) {
        c.points = v[c.key] ? c.weight : 0;
        c.fraction = v[c.key] ? 1 : 0;
        c.reason = v.reason;
        if (!v[c.key])
          q.issues.push("Замечание специалиста: " + c.key + " — " + v.reason);
        q.available += c.weight;
        q.points += c.points;
      }
      q.partial = q.components.some((c) => c.points === null);
    }
  }
  return q;
}
export type NewMaterial = {
  brandId: string;
  appId?: string | null;
  brandVersion?: number;
  kind: string;
  name: string;
  locale?: string;
  payload: Record<string, unknown>;
  parent?: string;
  status?: string;
};
export async function saveMaterial(t: Tx, a: Actor, v: NewMaterial) {
  const b = await brand(t, a, v.brandId);
  if (v.appId)
    check(
      (await application(t, a, v.appId)).brand_id === b.id,
      422,
      "Приложение другого бренда",
    );
  let series = randomUUID() as string,
    version = 1;
  if (v.parent) {
    const p = await material(t, a, v.parent);
    check(
      p.brand_id === b.id &&
        p.app_id === (v.appId || null) &&
        p.kind === v.kind &&
        p.locale === (v.locale || ""),
      422,
      "Другая серия версий",
    );
    series = p.series;
    await t`select pg_advisory_xact_lock(hashtextextended(${series},0))`;
    const [latest] =
      await t`select version from visible_materials where series=${series} order by version desc limit 1`;
    check(
      latest.version === p.version,
      409,
      "Есть новая версия. Обновите страницу",
    );
    // A soft-deleted version still owns its number in the series.
    const [last] = await t`select max(version)::int n from materials where org_id=${a.org_id}
      and brand_id=${b.id} and series=${series}`;
    version = last.n + 1;
  }
  let quality: unknown = { issues: [] };
  if (v.kind === "metadata")
    quality = await report(
      t,
      a,
      v.appId!,
      v.locale!,
      listing.parse(v.payload),
      series,
    );
  else if (presetSizes[v.kind]) {
    const [w, h] = presetSizes[v.kind];
    const issues =
      v.payload.width === w && v.payload.height === h
        ? []
        : ["Требуется размер " + w + " × " + h];
    if (
      v.kind === "icon" &&
      (v.payload.mime !== "image/png" ||
        Number(v.payload.bytes) > 1048576 ||
        !v.payload.alpha ||
        v.payload.channels !== 4)
    )
      issues.push(
        "Иконка должна быть 32-битным PNG с альфа-каналом до 1024 КБ",
      );
    if (
      v.kind === "banner" &&
      !(
        v.payload.mime === "image/jpeg" ||
        (v.payload.mime === "image/png" &&
          !v.payload.alpha &&
          v.payload.channels === 3)
      )
    )
      issues.push(
        "Feature Graphic требует JPEG или 24-битный PNG без прозрачности",
      );
    if (
      v.kind === "mockup" &&
      !(["image/jpeg", "image/png"].includes(String(v.payload.mime)) &&
        !v.payload.alpha && Number(v.payload.bytes) <= 8_000_000)
    )
      issues.push("Для Google Play нужен PNG или JPEG без прозрачности, до 8 МБ");
    quality = { issues };
  }
  const [row] =
    await t`insert into materials(org_id,brand_id,app_id,brand_version,kind,name,locale,series,version,parent_id,payload,quality,status,author) values(${a.org_id},${b.id},${v.appId || null},${v.brandVersion || b.version},${v.kind},${v.name},${v.locale || ""},${series},${version},${v.parent || null},${json(v.payload)},${json(quality)},${v.status || "draft"},${a.id}) returning *`;
  await audit(t, a, "material.created", v.name, { id: row.id, version });
  return row;
}
export async function bumpBrand(t: Tx, a: Actor, id: string) {
  const [b] =
    await t`update brands set version=version+1,updated_at=now() where org_id=${a.org_id} and id=${id} returning *`;
  const keywords =
    await t`select keyword,locale,cluster,priority,relevance,source,status,notes from brand_keywords where brand_id=${id} order by locale,priority desc`;
  const refs =
    await t`select distinct on(series) id,payload from visible_materials where org_id=${a.org_id} and brand_id=${id} and kind='reference' order by series,version desc`;
  await t`insert into brand_versions(brand_id,version,profile,author) values(${id},${b.version},${json({ ...b.profile, name: b.name, keywordsByLocale: keywords, references: refs.filter((r) => r.payload.enabled !== false).map((r) => r.id) })},${a.id})`;
  return b;
}

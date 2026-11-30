import JSZip from "jszip";
import { randomUUID } from "node:crypto";
import {
  application,
  brand,
  check,
  json,
  audit,
  type Tx,
  type Actor,
} from "./db";
import { bytes } from "./storage";
const slug = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}._-]+/gu, "-")
    .replace(/^[.\-]+|[.\-]+$/g, "")
    .slice(0, 90) || "app";
export async function exportPackage(
  t: Tx,
  a: Actor,
  id: string,
  draft: boolean,
  format: string,
) {
  const app = await application(t, a, id),
    b = await brand(t, a, app.brand_id);
  const rows =
    await t`select distinct on (case when kind in ('metadata','icon','banner') then kind||locale else series::text end) * from visible_materials where org_id=${a.org_id} and app_id=${id} and kind<>'reference' and (${format === "zip"} or kind='metadata') and (${draft} or status='approved') order by (case when kind in ('metadata','icon','banner') then kind||locale else series::text end),created_at desc,version desc,id desc`;
  check(rows.length, 422, "Нет материалов для выбранного режима экспорта");
  const zip = new JSZip(),
    exportId = randomUUID(),
    root = slug(b.name) + "/" + slug(app.name) + (draft ? "-DRAFT" : "") + "/";
  const manifest = {
    exportId,
    draft,
    createdAt: new Date().toISOString(),
    brand: { id: b.id, name: b.name },
    application: { id: app.id, name: app.name, package: app.package },
    locales: app.locales,
    materials: rows.map((m) => ({
      id: m.id,
      version: m.version,
      brandVersion: m.brand_version,
      name: m.name,
      kind: m.kind,
      locale: m.locale,
      status: m.status,
    })),
  };
  const metadata = rows
    .filter((m) => m.kind === "metadata")
    .map((m) => ({
      locale: m.locale,
      title: m.payload.title,
      short: m.payload.short,
      full: m.payload.full,
    }));
  let body: Buffer, mime: string;
  if (format === "json") {
    body = Buffer.from(JSON.stringify({ manifest, metadata }, null, 2));
    mime = "application/json";
  } else if (format === "csv") {
    const cell = (s: string) =>
      '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
    body = Buffer.from(
      "\uFEFF" +
        [
          "locale,title,short,full",
          ...metadata.map((r) => Object.values(r).map(cell).join(",")),
        ].join("\r\n"),
    );
    mime = "text/csv; charset=utf-8";
  } else {
    check(
      rows.reduce((n, m) => n + (Number(m.payload.bytes) || 0), 0) <
        180 * 1024 * 1024,
      413,
      "Комплект превышает 180 МБ",
    );
    zip.file(root + "manifest.json", JSON.stringify(manifest, null, 2));
    for (const m of rows) {
      if (m.kind === "metadata") {
        for (const [field, file] of Object.entries({
          title: "title",
          short: "short-description",
          full: "full-description",
        }))
          zip.file(
            root + "metadata/" + m.locale + "/" + file + ".txt",
            m.payload[field],
          );
      } else {
        const ext = String(m.payload.mime).split("/")[1];
        const folder =
          {
            icon: "icon",
            banner: "feature-graphic",
            screenshot: "screenshots",
          }[String(m.kind)] || slug(m.kind);
        const filename =
          m.kind === "icon" || m.kind === "banner"
            ? m.kind
            : slug(m.name) + "-" + m.id;
        const path = [folder, m.locale && slug(m.locale), filename]
          .filter(Boolean)
          .join("/");
        zip.file(root + path + "." + ext, await bytes(m.payload.key));
      }
    }
    zip.file(
      root + "reports/quality-report.json",
      JSON.stringify(
        rows.map((m) => ({ id: m.id, version: m.version, quality: m.quality })),
        null,
        2,
      ),
    );
    body = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 2 },
    });
    mime = "application/zip";
  }
  await t`insert into exports(id,org_id,app_id,draft,manifest) values(${exportId},${a.org_id},${id},${draft},${json(manifest)})`;
  for (const m of rows)
    await t`insert into asset_usage values(${m.id},'export',${exportId},now())`;
  await audit(t, a, "export.created", app.name, { exportId, draft, format });
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": mime,
      "Content-Disposition":
        "attachment; filename*=UTF-8''" +
        encodeURIComponent(
          slug(app.name) + (draft ? "-DRAFT" : "") + "." + format,
        ),
      "Cache-Control": "private, no-store",
    },
  });
}

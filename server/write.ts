import { isTemporaryPackage, temporaryPackagePattern } from "../lib/listing-options";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { put } from "./storage";
import { importKeywords } from "./keywords";
import { assess } from "./assessment";
import { z } from "zod";
import { parse } from "csv-parse/sync";
import { randomBytes } from "node:crypto";
import {
  permit,
  roles,
  brand,
  material,
  application,
  audit,
  check,
  json,
  Problem,
  type Actor,
  type Tx,
} from "./db";
import {
  appInput,
  brandInput,
  knowledgeInput,
  role,
  id,
  name,
  locale,
  listing,
  kinds,
  taskInput,
} from "../lib/schema";
import { saveMaterial, bumpBrand, report } from "./materials";
import { batchImportInput, batchMissingFacts, batchPackagePrefix, batchRows } from "./batch-apps";
import { hash } from "./auth";
import { normalizeThemeOnly } from "./theme-only";
import { enqueue, referenceAnalysis } from "./jobs";
import { configure } from "./providers";
import { imageFile } from "./storage";
import { playPreview, playImages } from "./play";
export async function upload(t: Tx, a: Actor, form: FormData) {
  permit(a, roles.visual.concat("operator"));
  const brandId = id.parse(form.get("brand_id")),
    appId = form.get("app_id") ? id.parse(form.get("app_id")) : null;
  const b = await brand(t, a, brandId);
  const app = appId ? await application(t, a, appId) : null;
  if (app) check(app.brand_id === b.id, 422, "Неверный бренд");
  const kind = z.enum(kinds).parse(form.get("kind") || "reference");
  if (kind === "reference") permit(a, roles.visual);
  const parent = form.get("parent")
    ? await material(t, a, id.parse(form.get("parent")))
    : null;
  const loc = form.get("locale")
    ? locale.parse(form.get("locale"))
    : parent?.locale || "";
  if (parent)
    check(
      parent.brand_id === brandId &&
        parent.app_id === appId &&
        parent.kind === kind &&
        parent.locale === loc,
      422,
      "Другая серия версий",
    );
  if (loc)
    check(
      app && (app.locales.includes(loc) || parent?.locale === loc),
      422,
      "Добавьте локаль в приложение",
    );
  const file = form.get("file");
  check(file instanceof File, 422, "Выберите файл");
  const info = await imageFile(
    a.org_id,
    Buffer.from(await file.arrayBuffer()),
    file.type,
  );
  const m = await saveMaterial(t, a, {
    brandId,
    appId,
    kind,
    name: name.parse(form.get("name") || file.name),
    parent: parent?.id,
    locale: loc,
    payload: {
      ...info,
      source: "upload",
      tags: String(form.get("tags") || "").slice(0, 500),
      rights: String(form.get("rights") || b.profile.rights || "").slice(
        0,
        1000,
      ),
      role: String(form.get("role") || "style").slice(0, 100),
      priority: 50,
      enabled: true,
    },
  });
  if (kind === "reference") {
    await bumpBrand(t, a, b.id);
    await referenceAnalysis(t, a, m.id);
  }
  return m;
}
export async function write(t: Tx, a: Actor, path: string, body: unknown) {
  if (path === "tour-claim") {
    const { userId, visitId } = z
      .object({ userId: id, visitId: id })
      .parse(body);
    check(userId === a.id, 409, "Активная учётная запись изменилась");
    const rows = await t`update users set first_tour_visit=${visitId}
      where id=${a.id} and (first_tour_visit is null or first_tour_visit=${visitId}) returning id`;
    return { show: rows.length === 1 };
  }
  if (path === "reference-analysis") {
    const x = z
      .object({ id, provider: z.enum(["openai", "gemini", "compatible"]) })
      .parse(body);
    return (await referenceAnalysis(t, a, x.id, x.provider))!;
  }
  if (path === "keywords") return importKeywords(t, a, body);
  if (path === "assessment") return assess(t, a, body);
  if (path === "brands") {
    const x = brandInput.parse(body);
    if (x.id) {
      const existing = await brand(t, a, x.id);
      if (!roles.manage.includes(a.role)) {
        permit(a, [...roles.visual, ...roles.text]);
        check(x.name === existing.name, 403, "Требуется менеджер");
        const allowed =
          a.role === "designer"
            ? ["style", "colors", "rules"]
            : ["keywords", "excluded", "intents", "claims", "tone", "examples"];
        check(
          Object.entries(x.profile).every(
            ([k, v]) => allowed.includes(k) || v === existing.profile[k],
          ),
          403,
          "Нельзя менять эти поля",
        );
      }
      const changed =
        await t`update brands set name=${x.name},profile=${json(x.profile)} where id=${x.id} and org_id=${a.org_id} and version=${x.version || 0} returning id`;
      check(changed.length, 409, "Профиль уже изменён");
      await bumpBrand(t, a, x.id);
      await audit(t, a, "brand.updated", x.name);
      return { id: x.id };
    }
    permit(a, roles.manage);
    check(!a.brand_scope, 403, "Доступ ограничен назначенными брендами");
    const [b] =
      await t`insert into brands(org_id,name,profile) values(${a.org_id},${x.name},${json(x.profile)}) returning *`;
    await t`insert into brand_versions(brand_id,version,profile,author) values(${b.id},1,${json({ ...x.profile, name: x.name, references: [] })},${a.id})`;
    await audit(t, a, "brand.created", x.name);
    return b;
  }
  if (path === "applications") {
    permit(a, roles.manage);
    const x = appInput.parse(body);
    const b = await brand(t, a, x.brand_id);
    let row;
    if (x.id) {
      const prev = await application(t, a, x.id, true);
      if (prev.brand_id !== x.brand_id) {
        const [busy] = await t`select 1 from tasks where app_id=${x.id} and status in ('queued','running') limit 1`;
        check(!busy,409,"Дождитесь завершения заданий приложения перед сменой бренда.");
        await audit(t,a,"app.brand.changed",x.name,{id:x.id,from:prev.brand_id,to:x.brand_id});
      }
      [row] =
        await t`update applications set brand_id=${x.brand_id},owner_name=${x.owner_name},markets=${x.markets},creative_notes=${x.creative_notes},semantic_notes=${x.semantic_notes},name=${x.name},package=${x.package},facts=${x.facts},category=${x.category},locales=${x.locales},status=${x.status},updated_at=now() where id=${x.id} returning *`;
      if (prev.brand_id !== x.brand_id) {
        await t`update materials set brand_id=${x.brand_id},brand_version=${b.version} where org_id=${a.org_id} and app_id=${x.id}`;
      }
    } else
      [row] =
        await t`insert into applications(org_id,brand_id,name,package,facts,category,locales,status,owner_name,markets,creative_notes,semantic_notes) values(${a.org_id},${x.brand_id},${x.name},${x.package},${x.facts},${x.category},${x.locales},${x.status},${x.owner_name},${x.markets},${x.creative_notes},${x.semantic_notes}) returning *`;
    await audit(t, a, x.id ? "app.updated" : "app.created", x.name, {
      id: row.id,
      brand_id: row.brand_id,
    });
    return row;
  }
  if (path === "import-apps") {
    permit(a, roles.manage);
    if (body && typeof body === "object" && "input" in body) {
      const x = batchImportInput.parse(body);
      const rows = batchRows(x.input, x.generation || x.forGeneration ? 40 : 200);
      await t`select id from organizations where id=${a.org_id} for update`;
      if (x.generation) {
        const [existing] = await t`select j.id,j.author,v.id is not null as visible,
          (select count(*)::int from tasks where job_id=j.id) as tasks
          from jobs j left join visible_jobs v on v.id=j.id
          where j.org_id=${a.org_id} and j.request_key=${x.generation.requestKey}`;
        if (existing) {
          check(existing.visible && existing.author === a.id, 409, "Не удалось повторить запуск партии");
          return { job: { id: existing.id, tasks: existing.tasks } };
        }
      }
      const shared = x.brand_id ? await brand(t, a, x.brand_id) : null;
      const apps = new Map<string, Record<string, unknown>>();
      const needsFacts = new Set<string>();
      let created = 0;
      for (const row of rows) {
        const rowLocales = x.locales
          ? [...new Set([...x.locales, ...(row.explicitLocales ? row.locales : [])])]
          : row.locales;
        const [byPackage] = row.package
          ? await t`select * from visible_applications where org_id=${a.org_id} and package=${row.package}`
          : [];
        let owner = !row.separateBrand && shared
          ? shared
          : byPackage && !row.separateBrand
            ? await brand(t, a, byPackage.brand_id)
            : null;
        if (!owner) {
          const matchingBrands = await t`select id,name from visible_brands where org_id=${a.org_id} and lower(name)=lower(${row.brand}) order by (name=${row.brand}) desc limit 2`;
          const exact = matchingBrands.find((b) => b.name === row.brand);
          check(exact || matchingBrands.length <= 1, 422, "Строка " + row.line + ": выберите бренд с точным названием");
          owner = exact || matchingBrands[0] || await write(t, a, "brands", {
            name: row.brand, profile: { status: "draft" },
          });
        }
        check(!byPackage || byPackage.brand_id === owner.id, 409, "Строка " + row.line + ": package ID уже относится к другому бренду");
        const matches = byPackage ? [] : await t`select * from visible_applications where org_id=${a.org_id} and brand_id=${owner.id} and lower(name)=lower(${row.name}) and (${!row.package} or package ~ ${temporaryPackagePattern}) limit 2`;
        check(matches.length <= 1, 422, "Строка " + row.line + ": укажите package ID, есть приложения с таким названием");
        let app = byPackage || matches[0];
        if (!app) {
          app = await write(t, a, "applications", {
            name: row.name,
            brand_id: owner.id,
            package: row.package || batchPackagePrefix + hash(owner.id + ":" + row.name.toLocaleLowerCase()).slice(0, 24),
            facts: row.facts || batchMissingFacts,
            locales: rowLocales,
          });
          created++;
        } else {
          const fillFacts = app.facts === batchMissingFacts && row.facts;
          const placeholder = isTemporaryPackage(app.package);
          const replacePackage = placeholder && row.package;
          const combinedLocales = x.locales
            ? [...new Set<string>([...app.locales, ...rowLocales])]
            : null;
          const locales = combinedLocales && combinedLocales.length > app.locales.length
            ? combinedLocales
            : !x.locales && placeholder && row.explicitLocales ? row.locales : app.locales;
          if (fillFacts || replacePackage || locales !== app.locales)
            app = await write(t, a, "applications", {
              ...app,
              facts: fillFacts || app.facts,
              package: replacePackage || app.package,
              locales,
            });
        }
        if (app.facts === batchMissingFacts) needsFacts.add(app.id);
        else needsFacts.delete(app.id);
        apps.set(app.id, { ...app, brand: owner.name });
      }
      if (x.generation) {
        const job = await enqueue(t, a, { ...x.generation, apps: [...apps.keys()], locales: x.locales });
        return { job };
      }
      return { count: apps.size, created, missingFacts: needsFacts.size, apps: [...apps.values()] };
    }

    const x = z
      .object({ brand_id: id, csv: z.string().max(200000) })
      .parse(body);
    let rows: Record<string, string>[];
    try {
      rows = parse(x.csv, {
        columns: true,
        skip_empty_lines: true,
        bom: true,
        max_record_size: 30000,
      });
    } catch {
      throw new Problem(422, "Неверный формат CSV");
    }
    check(rows.length > 0 && rows.length <= 200, 422, "Допустимо 1–200 строк");
    for (const row of rows)
      await write(t, a, "applications", {
        ...row,
        brand_id: x.brand_id,
        locales: (row.locales || "ru-RU").split(";"),
      });
    return { count: rows.length };
  }
  if (path === "metadata") {
    permit(a, roles.text.concat("operator"));
    const x = z
      .object({ app_id: id, locale, fields: listing, parent: id.optional() })
      .parse(body);
    const app = await application(t, a, x.app_id);
    check(app.locales.includes(x.locale), 422, "Добавьте локаль в приложение");
    return saveMaterial(t, a, {
      appId: app.id,
      brandId: app.brand_id,
      kind: "metadata",
      locale: x.locale,
      name: x.fields.title || app.name,
      payload: x.fields,
      parent: x.parent,
    });
  }
  if (path === "reference") {
    permit(a, roles.visual);
    const x = z
      .object({
        id,
        name,
        description: z.string().max(4000).default(""),
        category: z.string().max(100).default("style"),
        role: z.string().max(300),
        rights: z.string().max(3000),
        tags: z.string().max(500),
        priority: z.number().int().min(0).max(100),
        enabled: z.boolean(),
        analysis: z.record(z.string(), z.string().max(1000)).default({}),
      })
      .parse(body);
    const old = await material(t, a, x.id);
    check(
      old.kind === "reference" ||
        (old.status === "approved" && old.kind !== "metadata"),
      422,
      "Выберите референс или утверждённый креатив",
    );
    const m = await saveMaterial(t, a, {
      brandId: old.brand_id,
      appId: old.kind === "reference" ? old.app_id : null,
      kind: "reference",
      locale: old.kind === "reference" ? old.locale : "",
      name: x.name,
      parent: old.kind === "reference" ? old.id : undefined,
      payload: { ...old.payload, ...x, sourceId: old.id },
    });
    await bumpBrand(t, a, old.brand_id);
    await t`insert into asset_usage values(${old.id},'reference',${m.id},now())`;
    return m;
  }
  if (path === "review") {
    const x = z
      .object({
        ids: z.array(id).min(1).max(100),
        decision: z.enum([
          "pending",
          "approved",
          "rejected",
          "changes",
          "comment",
          "listed",
        ]),
        comment: z.string().max(4000).default(""),
        region: z
          .object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
          .optional(),
      })
      .parse(body);
    permit(a, roles.operate);
    for (const key of [...new Set(x.ids)].sort()) {
      await t`select id from materials where org_id=${a.org_id} and id=${key} and studio_brand_visible(brand_id) for update`;
      const m = await material(t, a, key);
      if (
        x.decision === "approved" ||
        x.decision === "rejected" ||
        x.decision === "changes"
      ) {
        permit(a, m.kind === "metadata" ? roles.text : roles.visual);
        check(
          m.status === "pending",
          409,
          "Версия должна быть на согласовании",
        );
      }
      if (x.decision === "approved") {
        check(
          !m.quality.issues?.length,
          422,
          "Исправьте критические нарушения перед утверждением",
        );
      }
      if (x.decision === "pending")
        check(
          ["draft", "generated", "rejected", "changes"].includes(m.status),
          409,
          "Эта версия уже рассмотрена",
        );
      if (["changes", "rejected", "comment"].includes(x.decision))
        check(x.comment.trim(), 422, "Добавьте комментарий");
      if (x.decision === "listed") {
        permit(a, roles.manage);
        check(
          m.app_id && m.kind !== "reference" && m.status === "approved",
          422,
          "Требуется утверждённый материал приложения",
        );
        await t`insert into listing_assets values(${m.app_id},${key}) on conflict do nothing`;
        await t`insert into asset_usage values(${key},'listing',${m.app_id},now()) on conflict do nothing`;
      } else if (x.decision !== "comment")
        await t`update materials set status=${x.decision} where id=${key}`;
      await t`insert into reviews(material_id,author,decision,comment,region) values(${key},${a.id},${x.decision},${x.comment},${json(x.region || null)})`;
      await t`insert into notifications(org_id,subject) values(${a.org_id},${m.name + " · " + x.decision})`;
      await audit(t, a, "review." + x.decision, m.name, {
        id: key,
        version: m.version,
      });
    }
    return { count: x.ids.length };
  }
  if (path === "recheck") {
    permit(a, roles.text.concat("operator"));
    const m = await material(t, a, id.parse(z.object({ id }).parse(body).id));
    check(m.kind === "metadata", 422, "Выберите текст");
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
    return q;
  }
  if (path === "jobs") return enqueue(t, a, body);
  if (path === "job-action") {
    permit(a, roles.operate);
    const x = z.object({ id, action: z.enum(["retry", "cancel"]) }).parse(body);
    const [j] =
      await t`select * from visible_jobs where org_id=${a.org_id} and id=${x.id} for update`;
    check(j, 404, "Задание не найдено");
    check(
      j.author === a.id || roles.manage.includes(a.role),
      403,
      "Нет доступа",
    );
    if (x.action === "retry") {
      const [moved] = await t`select 1 from tasks k join visible_applications ap on ap.id=k.app_id
        where k.job_id=${x.id} and k.status='failed' and ap.org_id=${a.org_id}
          and k.input->>'brandId'<>ap.brand_id::text limit 1`;
      check(!moved,409,"Бренд изменился. Создайте новое задание для текущего бренда.");
      const changes =
        await t`update tasks set status='queued',error=null,finished_at=null,available_at=now() where job_id=${x.id} and status='failed' and attempts<5 returning id`;
      check(changes.length, 409, "Доступных для повтора задач нет");
    } else
      await t`update tasks set status='cancelled',lease=null,finished_at=now() where job_id=${x.id} and status in ('queued','running')`;
    await audit(t, a, "job." + x.action, x.id);
    return { id: x.id };
  }
  if (path === "knowledge") {
    permit(a, roles.text);
    const x = knowledgeInput.parse(body);
    if (x.id) {
      const [doc] =
        await t`select * from visible_knowledge where org_id=${a.org_id} and id=${x.id}`;
      check(
        doc && (!a.brand_scope || doc.brand_id),
        403,
        "Нет доступа к документу",
      );
    }
    check(!a.brand_scope || x.brand_id, 403, "Выберите назначенный бренд");
    if (x.brand_id) await brand(t, a, x.brand_id);
    let row;
    if (x.id) {
      [row] =
        await t`update knowledge set title=${x.title},body=${x.body},category=${x.category},brand_id=${x.brand_id},source=${x.source},enabled=${x.enabled},version=version+1 where id=${x.id} and org_id=${a.org_id} returning *`;
      check(row, 404, "Документ не найден");
    } else
      [row] =
        await t`insert into knowledge(org_id,brand_id,title,category,source,enabled,body) values(${a.org_id},${x.brand_id},${x.title},${x.category},${x.source},${x.enabled},${x.body}) returning *`;
    await t`insert into knowledge_versions values(${row.id},${row.version},${json(x)})`;
    await audit(t, a, "knowledge.saved", x.title);
    return row;
  }
  if (path === "presets") {
    permit(a, roles.operate);
    const x = z
      .object({ name, settings: taskInput.omit({ requestKey: true }) })
      .parse(body);
    normalizeThemeOnly(x.settings);
    for (const id of x.settings.apps) await application(t, a, id);
    const [r] =
      await t`insert into presets(org_id,name,settings) values(${a.org_id},${x.name},${json(x.settings)}) returning *`;
    return r;
  }
  if (path === "integrations") {
    permit(a, roles.admin);
    await configure(t, a, body);
    await audit(t, a, "integration.updated", "Настройки провайдера");
    return { ok: true };
  }
  if (path === "rules") {
    permit(a, roles.admin);
    const w = z.number().int().min(0).max(100),
      x = z
        .object({
          monthly_usd: z.number().min(0).nullable().default(null),
          weights: z.object({
            semantic: w,
            facts: w,
            natural: w,
            unique: w,
            locale: w,
            technical: w,
          }),
          daily_tasks: z.number().int().min(1).max(10000),
        })
        .parse(body);
    check(
      Object.values(x.weights).reduce((n, v) => n + v, 0) === 100,
      422,
      "Сумма весов должна составлять 100",
    );
    const [o] =
      await t`update organizations set weights=${json(x.weights)},rule_version=rule_version+1,daily_tasks=${x.daily_tasks},monthly_usd=${x.monthly_usd} where id=${a.org_id} returning *`;
    await t`insert into rule_history values(${a.org_id},${o.rule_version},${json(x.weights)})`;
    await audit(t, a, "rules.saved", "Версия " + o.rule_version);
    return o;
  }
  if (path === "member-access") {
    permit(a, roles.admin);
    const x = z
      .object({ id, role, brands: z.array(id).max(200).nullable() })
      .parse(body);
    check(
      x.role !== "administrator" || x.brands === null,
      422,
      "Администратору нужен полный доступ",
    );
    await t`select id from organizations where id=${a.org_id} for update`;
    const [member] =
      await t`select * from members where id=${x.id} and org_id=${a.org_id} for update`;
    check(member, 404, "Участник не найден");
    if (member.role === "administrator" && x.role !== "administrator") {
      const [admins] =
        await t`select count(*)::int n from members where org_id=${a.org_id} and role='administrator'`;
      check(admins.n > 1, 409, "Нужен хотя бы один администратор");
    }
    for (const b of x.brands || []) await brand(t, a, b);
    await t`update members set role=${x.role},brand_scope=${x.brands} where org_id=${a.org_id} and id=${x.id}`;
    await audit(t, a, "member.access", x.id, {
      role: x.role,
      brands: x.brands,
    });
    return { id: x.id };
  }
  if (path === "invite") {
    permit(a, roles.admin);
    const x = z
      .object({
        email: z.string().email().max(250),
        role,
        brands: z.array(id).max(200).nullable().default(null),
      })
      .parse(body);
    if (x.brands) {
      check(
        x.role !== "administrator",
        422,
        "Администратору нужен доступ ко всем брендам",
      );
      for (const k of x.brands) await brand(t, a, k);
    }
    const raw = randomBytes(32).toString("base64url");
    await t`insert into invites(token,org_id,email,role,expires_at,brand_scope) values(${hash(raw)},${a.org_id},${x.email.toLowerCase()},${x.role},now()+interval '48 hours',${x.brands})`;
    await audit(t, a, "member.invited", x.email);
    return { invite: raw };
  }
  if (path === "notifications") {
    await t`insert into notification_reads select id,${a.id} from notifications where org_id=${a.org_id} on conflict do nothing`;
    return { ok: true };
  }
  if (path === "play-images") {
    const x = z
      .object({
        app_id: id,
        locale,
        type: z.enum(["icon", "featureGraphic", "phoneScreenshots"]),
        image_id: z.string().min(1).max(200).optional(),
      })
      .parse(body);
    return playImages(t, a, x.app_id, x.locale, x.type, x.image_id);
  }
  if (path === "play-preview") {
    permit(a, roles.manage);
    return playPreview(t, a, z.object({ app_id: id }).parse(body).app_id);
  }
  if (path === "delete-materials") {
    permit(a, roles.visual);
    const x = z
      .object({ ids: z.array(id).min(1).max(40) })
      .parse(body);
    let count = 0;
    for (const key of [...new Set(x.ids)].sort()) {
      await t`select id from materials where org_id=${a.org_id} and id=${key} and studio_brand_visible(brand_id) for update`;
      const m = await material(t, a, key);
      check(m.kind !== "metadata", 422, "Текстовые версии через удаление креативов не снимаются");
      await t`update materials set deleted_at=now() where id=${m.id} and deleted_at is null`;
      await audit(t, a, "material.deleted", m.name, {
        id: m.id,
        kind: m.kind,
        app_id: m.app_id,
      });
      count += 1;
    }
    return { count };
  }
  throw new Problem(404, "Маршрут не найден");
}

export async function saveMask(t: Tx, a: Actor, f: FormData) {
  permit(a, roles.visual.concat("operator"));
  const source = await material(t, a, id.parse(f.get("source_id")));
  check(source.kind !== "metadata", 422, "Выберите изображение");
  const file = f.get("file");
  check(
    file instanceof File && file.type === "image/png",
    422,
    "Требуется PNG с альфа-каналом",
  );
  const raw = Buffer.from(await file.arrayBuffer());
  const img = sharp(raw, { limitInputPixels: 24000000 });
  const meta = await img.metadata().catch(() => null);
  check(
    meta &&
      meta.format === "png" &&
      meta.hasAlpha &&
      meta.width === source.payload.width &&
      meta.height === source.payload.height,
    422,
    "Маска должна совпадать с размерами исходника и иметь прозрачность",
  );
  const stats = await img.stats();
  check(!stats.isOpaque, 422, "Выделите область для редактирования");
  const key = a.org_id + "/" + randomUUID() + ".png";
  await put(key, await img.png().toBuffer(), "image/png");
  const [m] =
    await t`insert into edit_masks(org_id,source_id,object_key,width,height,author) values(${a.org_id},${source.id},${key},${meta.width},${meta.height},${a.id}) returning id`;
  return m;
}

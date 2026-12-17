import { jobDetails } from "./job-details";
import { productionAnalytics } from "./analytics";
import {
  Problem,
  brand,
  material,
  application,
  check,
  type Actor,
  type Tx,
} from "./db";
import { capabilities } from "./providers";
import { id } from "../lib/schema";
export async function dashboard(t: Tx, a: Actor, days: number) {
  const org = a.org_id;
  const [stats] =
    await t`select (select count(*)::int from visible_brands where org_id=${org}) brands,(select count(*)::int from visible_applications where org_id=${org}) apps,(select count(*)::int from visible_applications where org_id=${org} and status='active') active,(select count(*)::int from visible_applications where org_id=${org} and status='preparation') preparing,(select count(*)::int from visible_materials where org_id=${org} and kind not in ('metadata','reference')) assets,(select count(*)::int from visible_materials where org_id=${org} and kind='metadata') texts,(select count(*)::int from visible_materials where org_id=${org} and status='pending') pending,(select count(*)::int from visible_materials where org_id=${org} and status='approved') approved,(select count(*)::int from visible_materials where org_id=${org} and kind='metadata' and jsonb_array_length(quality->'issues')>0) issues,(select count(*)::int from visible_applications ap where org_id=${org} and exists(select 1 from unnest(ap.locales) l where not exists(select 1 from visible_materials m where m.app_id=ap.id and m.kind='metadata' and m.locale=l))) missing,(select count(distinct m.app_id)::int from visible_materials m join visible_brands b on b.id=m.brand_id where m.org_id=${org} and m.brand_version<b.version) stale,(select count(*)::int from tasks t join visible_jobs j on j.id=t.job_id where j.org_id=${org} and t.status in ('queued','running')) running,(select count(*)::int from tasks t join visible_jobs j on j.id=t.job_id where j.org_id=${org} and t.status='failed') failed,(select sum((usage->>'estimatedUSD')::numeric) from tasks t join visible_jobs j on j.id=t.job_id where j.org_id=${org} and t.created_at>=current_date-(${days}::int-1)) cost,(select count(*)::int from visible_applications ap where ap.org_id=${org} and not exists(select 1 from unnest(ap.locales) l where not exists(select 1 from visible_materials m where m.app_id=ap.id and m.locale=l and kind='metadata' and status='approved')) and (select count(distinct kind) from visible_materials m where m.app_id=ap.id and m.kind in ('icon','banner') and m.status='approved')=2) ready`;
  const trend =
    await t`select d::date::text as day,count(m.id) filter(where kind='metadata')::int metadata,count(m.id) filter(where kind not in ('metadata','reference'))::int creative from generate_series(current_date-(${days}::int-1),current_date,'1 day') d left join visible_materials m on m.org_id=${org} and m.created_at>=d and m.created_at<d+interval '1 day' group by d order by d`;
  const activity =
    await t`select l.id,l.event,l.subject,l.detail,l.created_at,u.name author from visible_audit_logs l left join users u on u.id=l.actor where org_id=${org} order by l.id desc limit 8`;
  const apps =
    await t`select ap.*,b.name brand from visible_applications ap join visible_brands b on b.id=ap.brand_id where ap.org_id=${org} order by ap.updated_at desc limit 5`;
  return { stats, trend, activity, apps };
}
export async function read(t: Tx, a: Actor, path: string, url: URL) {
  const params = url.searchParams,
    org = a.org_id;
  const size = Math.min(100, Math.max(1, Number(params.get("size")) || 30)),
    page = Math.min(100000, Math.max(1, Number(params.get("page")) || 1)),
    offset = (page - 1) * size;
  const search = "%" + (params.get("q") || "").slice(0, 150) + "%",
    appId = params.get("app"),
    brandId = params.get("brand"),
    kind = params.get("kind") || "",
    status = params.get("status") || "";
  if (appId) id.parse(appId);
  if (brandId) id.parse(brandId);
  if (path === "job-details") return jobDetails(t, a, id.parse(params.get("job")), params.get("edit") === "1");
  if (path === "me") {
    const orgs =
      await t`select o.id,o.name,m.role from members m join organizations o on o.id=m.org_id where m.id=${a.id} order by o.name`;
    const [account] =
      await t`select case when first_tour_visit is null then gen_random_uuid() end as visit from users where id=${a.id}`;
    return {
      user: a,
      orgs,
      tourVisit: account.visit,
      capabilities: await capabilities(t, a),
    };
  }
  if (path === "dashboard")
    return dashboard(
      t,
      a,
      [7, 14, 30, 90].includes(Number(params.get("days")))
        ? Number(params.get("days"))
        : 7,
    );
  if (path === "application-locales") {
    const [row] = await t`select coalesce(array_agg(distinct language), '{}'::text[]) as locales
      from visible_applications ap cross join lateral unnest(ap.locales) as language
      where ap.org_id=${org} and (${!brandId} or ap.brand_id=${brandId})`;
    return { locales: row.locales };
  }
  if (path === "material-locales") {
    const [row] = await t`select coalesce(array_agg(distinct m.locale), '{}'::text[]) as locales
      from visible_materials m
      where m.org_id=${org} and m.locale<>''
        and (${!appId} or m.app_id=${appId}) and (${!brandId} or m.brand_id=${brandId})
        and (${!kind} or m.kind=${kind} or (${kind === "visual"} and m.kind<>'metadata'))`;
    return { locales: row.locales };
  }
  let rows;
  if (path === "brands")
    rows =
      await t`select b.*,(select count(*)::int from visible_applications where brand_id=b.id) apps from visible_brands b where org_id=${org} and name ilike ${search} order by name limit ${size + 1} offset ${offset}`;
  else if (path === "applications" || path === "aso-applications") {
    const locale = params.get("locale") || "";
    const view = path === "aso-applications";
    const filter = view ? params.get("analysis") : null;
    rows = await t`select ap.*, b.name brand, mq.status latest_status,
        mq.id latest_id, mq.locale latest_locale, mq.version latest_version,
        ${view ? t`mq.quality - 'nlp' - 'intent' - 'components' - 'matches' - 'keywords'` : t`mq.quality`} latest_quality,
        ${
          view
            ? t`jsonb_build_object(
          'category', (select c from jsonb_array_elements(mq.quality #> '{nlp,classifyText,data,categories}') c order by (c->>'confidence')::numeric desc limit 1),
          'mismatch', mq.quality #> '{intent,mismatch}',
          'nlpStatus', mq.quality #>> '{nlp,classifyText,status}',
          'entities', (select jsonb_agg(e->>'name') from (select e from jsonb_array_elements(mq.quality #> '{nlp,analyzeEntities,data,entities}') e order by (e->>'salience')::numeric desc nulls last limit 2) top_entities),
          'entityHits', case when mq.quality #>> '{nlp,analyzeEntities,status}'='ok' then
            (select count(*) from jsonb_array_elements(mq.quality->'keywords') k where exists(
              select 1 from jsonb_array_elements(mq.quality #> '{nlp,analyzeEntities,data,entities}') e
              where lower(normalize(trim(e->>'name'), NFKC)) = lower(normalize(trim(k->>'keyword'), NFKC)))) end,
          'terms', jsonb_array_length(mq.quality->'keywords'),
          'covered', (select count(*) from jsonb_array_elements(mq.quality->'keywords') k where (k->>'hits')::int > 0),
          'peak', (select k from jsonb_array_elements(mq.quality->'keywords') k order by (k->>'density')::numeric desc limit 1),
          'match', mq.quality #> '{matches,0}'
        )`
            : t`null`
        } aso,
        ${
          view
            ? t`(select k.status from tasks k join visible_jobs j on j.id=k.job_id left join tasks d on d.id=k.depends_on
          where k.app_id=ap.id and j.org_id=ap.org_id and k.kind='nlp' and coalesce(d.result_id::text,k.input->>'materialId')=mq.id::text
          order by k.created_at desc,k.id desc limit 1)`
            : t`null`
        } latest_nlp_task,
        ${
          view
            ? t`(select jsonb_build_object('status',k.status,'locale',k.input->>'locale') from tasks k join visible_jobs j on j.id=k.job_id
          where j.org_id=ap.org_id and k.app_id=ap.id and k.kind='metadata' and k.status in ('queued','running')
            and (${!locale} or k.input->>'locale'=${locale}) order by k.created_at desc,k.id desc limit 1)`
            : t`null`
        } generation,
        (select id from visible_materials where app_id=ap.id and kind='icon' order by (status='approved') desc,created_at desc limit 1) cover_id,
        (select count(*)::int from visible_materials where app_id=ap.id and kind not in ('metadata','reference')) assets,
        (select count(distinct locale)::int from visible_materials where app_id=ap.id and kind='metadata' and locale=any(ap.locales)) translations
      from visible_applications ap join visible_brands b on b.id=ap.brand_id
      left join lateral (select id, quality,status,locale,version from visible_materials
        where app_id=ap.id and org_id=ap.org_id and kind='metadata' and (${!view || !locale} or locale=${locale})
        order by created_at desc,id desc limit 1) mq on true
      where ap.org_id=${org} and (ap.name ilike ${search} or ap.package ilike ${search} or b.name ilike ${search})
        and (${!brandId} or b.id=${brandId}) and (${!status} or ap.status=${status})
        and ap.category ilike ${"%" + (params.get("category") || "") + "%"} and ap.owner_name ilike ${"%" + (params.get("owner") || "") + "%"}
        and ap.markets ilike ${"%" + (params.get("market") || "") + "%"} and (${!locale} or ${locale}=any(ap.locales))
        and (${params.get("errors") !== "1" && filter !== "issues"} or jsonb_array_length(mq.quality->'issues')>0 or (${filter === "issues"} and mq.quality #>> '{intent,mismatch}'='true'))
        and (${filter !== "missing"} or mq.id is null)
        and (${filter !== "without-nlp"} or (mq.id is not null and not mq.quality ? 'nlp'))
      order by ap.updated_at desc, ap.id limit ${size + 1} offset ${offset}`;
  } else if (path === "materials") {
    const locale = params.get("locale") || "";
    const set = params.has("set") ? id.parse(params.get("set")) : "";
    rows =
      await t`select m.*,b.name brand,ap.name app from visible_materials m join visible_brands b on b.id=m.brand_id left join visible_applications ap on ap.id=m.app_id where m.org_id=${org} and (${!appId} or m.app_id=${appId}) and (${!brandId} or m.brand_id=${brandId}) and (${!kind} or m.kind=${kind} or (${kind === "visual"} and m.kind<>'metadata') or (${kind === "screens"} and m.kind in ('mockup','screenshot')) or (${kind === "brand-assets"} and m.app_id is null and m.kind in ('reference','icon','banner','logo'))) and (${!locale} or m.locale=${locale}) and (${!set} or m.payload #>> '{carousel,id}'= ${set}) and (${!status} or m.status=${status}) and (m.name ilike ${search} or b.name ilike ${search} or ap.name ilike ${search} or m.payload->>'tags' ilike ${search}) order by m.created_at desc,m.version desc,m.id desc limit ${size + 1} offset ${offset}`;
  } else if (path === "jobs")
    rows =
      await t`with recent as materialized (
        select j.* from visible_jobs j where j.org_id=${org}
        order by j.created_at desc,j.id desc limit ${size + 1} offset ${offset}
      )
      select j.*,stats.*,images.preview_count,images.previews,ap.name app,
        issue.error,issue.failed_kind,issue.failed_app
      from recent j cross join lateral (
        select count(distinct k.app_id)::int app_count,count(*)::int total,
          count(*) filter(where k.status='completed')::int done,
          count(*) filter(where k.status='failed')::int failed,
          count(*) filter(where k.status in ('queued','running') and k.input ? 'lastImageIssue')::int retrying,
          count(*) filter(where k.status='cancelled')::int cancelled,
          count(*) filter(where k.status='running')::int running,
          (array_agg(k.app_id order by k.created_at,k.id) filter(where k.app_id is not null))[1] as app_id
        from tasks k where k.job_id=j.id
      ) stats cross join lateral (
        select count(*)::int preview_count,
          coalesce((array_agg(image_id order by created_at,id,pos,image_id))[1:${params.get("compact")==="1" ? 9 : 1000}], '{}') previews
        from (
          select k.id,k.created_at,k.result_id image_id,0 pos from tasks k
          join visible_materials m on m.id=k.result_id and m.app_id=k.app_id and m.org_id=${org}
          where k.job_id=j.id and k.status='completed' and k.result_id is not null
            and k.kind in ('icon','banner','screenshot','square','portrait','landscape','custom','background','character','logo')
          union all
          select k.id,k.created_at,m.id image_id,(m.payload#>>'{carousel,position}')::int pos
          from tasks k join visible_materials m on m.org_id=${org} and m.app_id=k.app_id
            and m.kind='mockup' and m.payload#>>'{carousel,id}'=k.id::text
          where k.job_id=j.id and k.status='completed' and k.kind='mockup'
        ) files
      ) images
      left join lateral (
        select k.error,k.kind failed_kind,a.name failed_app
        from tasks k left join visible_applications a on a.id=k.app_id and a.org_id=j.org_id
        where stats.failed>0 and k.job_id=j.id and k.status='failed' and nullif(btrim(k.error),'') is not null
        order by k.finished_at desc nulls last,k.created_at desc,k.id limit 1
      ) issue on true
      left join visible_applications ap on ap.id=stats.app_id and ap.org_id=j.org_id
      where stats.total>0 order by j.created_at desc,j.id desc`;
  else if (path === "tasks") {
    const job = id.parse(params.get("job"));
    rows =
      await t`select k.*,coalesce(ap.name,b.name) app,
        (k.result_id is not null and not exists(select 1 from visible_materials m where m.org_id=j.org_id and m.id=k.result_id)) result_missing,
        exists(select 1 from visible_materials m where m.org_id=j.org_id and m.id=k.result_id
          and m.payload->>'key' is not null and m.payload->>'preview' is not null) as has_preview
        from tasks k join visible_jobs j on j.id=k.job_id left join visible_applications ap on ap.id=k.app_id left join visible_brands b on b.id=k.reference_brand where j.org_id=${org} and j.id=${job}
        order by case when ${params.get("errorsFirst")==="1"} and k.status='failed' then k.finished_at end desc nulls last,
        k.created_at,k.id limit ${size + 1} offset ${offset}`;
  } else if (path === "knowledge")
    rows =
      await t`select * from visible_knowledge where org_id=${org} and (title ilike ${search} or body ilike ${search}) order by title limit ${size + 1} offset ${offset}`;
  else if (path === "presets")
    rows =
      await t`select * from visible_presets where org_id=${org} order by name limit ${size + 1} offset ${offset}`;
  else if (path === "notifications")
    rows =
      await t`select n.*,r.user_id is not null as seen from visible_notifications n left join notification_reads r on r.notification_id=n.id and r.user_id=${a.id} where n.org_id=${org} and n.subject ilike ${search} order by n.created_at desc limit ${size + 1} offset ${offset}`;
  else if (path === "history")
    rows =
      await t`select l.*,u.name author from visible_audit_logs l left join users u on u.id=l.actor where l.org_id=${org} and (l.subject ilike ${search} or l.event ilike ${search} or u.name ilike ${search}) order by l.id desc limit ${size + 1} offset ${offset}`;
  else if (path === "members") {
    check(a.role === "administrator", 403, "Доступ администратора");
    rows =
      await t`select u.id,u.name,u.email,m.role,m.brand_scope from members m join users u on u.id=m.id where org_id=${org} order by u.name limit ${size + 1} offset ${offset}`;
  } else if (path === "settings") {
    const [o] = await t`select * from organizations where id=${org}`;
    return {
      organization: o,
      providers: await capabilities(t, a),
      play:
        !!process.env.GOOGLE_APPLICATION_CREDENTIALS &&
        process.env.PLAY_ORGANIZATION_ID === org,
    };
  } else if (path === "detail") {
    const m = await material(t, a, id.parse(params.get("id")));
    const reviews =
      await t`select r.*,u.name author from reviews r join users u on u.id=r.author where material_id=${m.id} order by created_at`;
    const versions =
      await t`select id,version,status,name,created_at from visible_materials where series=${m.series} order by version desc limit 100`;
    const usage =
      await t`select * from asset_usage where material_id=${m.id} order by created_at desc limit 100`;
    const similar = m.payload.dhash
      ? await t`select id,name,bit_count((('x'||(payload->>'dhash'))::bit(64)) # (('x'||${m.payload.dhash}::text)::bit(64))) distance from visible_materials where org_id=${org} and id<>${m.id} and payload ? 'dhash' order by distance limit 6`
      : [];
    const semantic =
      await t`select other.id,other.name,src.model,studio_cosine(src.values,candidate.values) similarity from embeddings src join embeddings candidate on candidate.model=src.model and candidate.material_id<>src.material_id join visible_materials other on other.id=candidate.material_id where src.material_id=${m.id} and other.org_id=${org} and (other.kind='metadata')=(${m.kind}='metadata') and other.locale=${m.locale} and cardinality(src.values)=cardinality(candidate.values) order by similarity desc nulls last limit 8`;
    const app = m.app_id ? await application(t, a, m.app_id) : null;
    return {
      ...m,
      app: app?.name,
      package: app?.package,
      reviews,
      versions,
      usage,
      similar,
      semantic,
    };
  } else if (path === "keywords") {
    const b = await brand(t, a, id.parse(brandId));
    rows =
      await t`select * from brand_keywords where brand_id=${b.id} order by locale,priority desc limit ${size + 1} offset ${offset}`;
  } else if (path === "brand") return brand(t, a, id.parse(params.get("id")));
  else if (path === "app-history") {
    const app = await application(t, a, id.parse(appId));
    rows =
      await t`select l.*,u.name author from audit_logs l join users u on u.id=l.actor where l.org_id=${org} and (l.detail->>'id'=${app.id} or l.detail->>'id' in (select id::text from visible_materials where app_id=${app.id}) or l.detail->>'result' in (select id::text from visible_materials where app_id=${app.id}) or l.detail->>'exportId' in (select id::text from exports where app_id=${app.id}) or (l.event in ('job.queued','job.retry','job.cancel') and exists(select 1 from tasks task join visible_jobs job on job.id=task.job_id where task.app_id=${app.id} and job.org_id=${org} and job.id::text in (l.subject,l.detail->>'job')))) and (l.subject ilike ${search} or l.event ilike ${search} or u.name ilike ${search}) order by l.id desc limit ${size + 1} offset ${offset}`;
  } else if (path === "brand-versions") {
    const b = await brand(t, a, id.parse(brandId));
    rows =
      await t`select v.*,u.name author from brand_versions v join users u on u.id=v.author where brand_id=${b.id} order by version desc limit ${size + 1} offset ${offset}`;
  } else if (path === "application") {
    const [row] = await t`select ap.*, b.name brand from visible_applications ap
      join visible_brands b on b.id=ap.brand_id and b.org_id=ap.org_id
      where ap.org_id=${org} and ap.id=${id.parse(appId)}`;
    check(row, 404, "Приложение не найдено");
    return row;
  } else if (path === "analytics") {
    const days = [7, 14, 30, 90].includes(Number(params.get("days")))
      ? Number(params.get("days"))
      : 30;
    const byModel =
      await t`select input->>'model' model,b.name brand,ap.name app,count(*)::int tasks,sum((usage->>'estimatedUSD')::numeric) cost,avg(duration_ms) duration, sum(greatest(0,attempts-1)) retries from tasks k join visible_applications ap on ap.id=k.app_id join visible_brands b on b.id=ap.brand_id where ap.org_id=${org} and k.created_at>=current_date-(${days}::int-1) group by 1,2,3 order by tasks desc limit 100`;
    const review =
      await t`select r.decision,count(*)::int n,avg(extract(epoch from r.created_at-m.created_at)) seconds from reviews r join visible_materials m on m.id=r.material_id where m.org_id=${org} and r.created_at>=current_date-(${days}::int-1) group by r.decision`;
    return {
      byModel,
      review,
      ...(await productionAnalytics(t, a, days)),
      ...(await dashboard(t, a, days)),
    };
  } else throw new Problem(404, "Маршрут не найден");
  return { items: rows.slice(0, size), page, more: rows.length > size };
}

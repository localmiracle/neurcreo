import { check, material, type Actor, type Tx } from "./db";
import { roles } from "../lib/roles";

type Task = {
  kind: string;
  input: Record<string, unknown>;
  app_id: string;
};
type Settings = Record<string, unknown>;

// Earlier releases persisted the per-task prompts, before the editable form was saved.
function recoverSettings(tasks: Task[], apps: string[]): Settings {
  const visual = tasks.find(t => !["metadata", "quality", "nlp"].includes(t.kind));
  const first = visual || tasks.find(t => t.kind === "metadata") || tasks[0];
  const input = first.input;
  let prompt: Settings = {};
  if (typeof input.prompt === "string") {
    try { prompt = JSON.parse(input.prompt) || {}; } catch { /* Older free text */ }
  }
  // Different language sets indicate the original "use app languages" mode.
  const languages = new Map(apps.map(id => [id, new Set<string>()]));
  for (const task of tasks) {
    if (typeof task.input.locale === "string" && task.input.locale)
      languages.get(task.app_id)?.add(task.input.locale);
  }
  const sets = [...languages.values()];
  const locales = sets.every(set => set.size === sets[0].size && [...set].every(l => sets[0].has(l)))
    ? [...sets[0]] : [];
  const refs = (input.refs as {id: string}[] || []).map(r => r.id).filter(v => v !== input.source);
  const screens = (input.screens as {id: string}[] || []).map(r => r.id);
  const variants = tasks.filter(t => t.app_id === first.app_id && t.kind === first.kind &&
    t.input.locale === input.locale).length;
  return {
    apps, types: [...new Set(tasks.map(t => t.kind))],
    provider: input.provider === "nlp" ? "openai" : input.provider,
    locales, count: input.panels || variants, width: input.width, height: input.height,
    field: input.field, review: input.review, source: input.source,
    strength: prompt.brandStrength, elements: prompt.elements,
    objectDetails: (prompt.objects as Settings)?.details,
    creativeTextLocale: (prompt.creativeText as Settings)?.locale,
    themeOnly: input.themeOnly === true,
    appStubStyle: (prompt.appStub as Settings)?.enabled,
    appStubPercent: (prompt.appStub as Settings)?.strengthPercent,
    gamblePercent: (prompt.gambling as Settings)?.strengthPercent ?? 50,
    brandMaskPercent: (prompt.brandMasking as Settings)?.coveragePercent,
    obscureBrandMark: (prompt.brandMasking as Settings)?.enabled,
    prompt: input.note || prompt.guidance || "",
    refs: apps.length === 1 && !screens.length ? refs : [],
    useBrandRefs: apps.length > 1 ? tasks.some(t => (t.input.refs as unknown[])?.length) : false,
    screens,
  };
}

export async function jobDetails(t: Tx, actor: Actor, job: string, editing: boolean) {
  const org = actor.org_id;
  const [allowed] = await t`select id from visible_jobs where id=${job} and org_id=${org}`;
  check(allowed, 404, "Задание недоступно");
  const apps = await t`select ap.id,ap.name,ap.package,ap.locales,ap.brand_id
    from visible_applications ap where ap.org_id=${org}
    and exists(select from tasks k where k.job_id=${job} and k.app_id=ap.id)
    order by ap.name,ap.id`;

  if (editing) {
    check(roles.operate.includes(actor.role), 403, "Недостаточно прав для повторного запуска");
    const [snapshot] = await t`select input->'jobSettings' settings from tasks
      where job_id=${job} and input ? 'jobSettings' limit 1`;
    let settings = snapshot?.settings as Settings | undefined;
    if (!settings) {
      // Only legacy batches need their prompts decoded.
      const tasks = await t<Task[]>`select app_id,kind,input from tasks where job_id=${job} order by created_at,id`;
      check(tasks.length,404,"Задание недоступно");
      settings = recoverSettings(tasks, apps.map(a => a.id));
    }
    const kinds = settings.types as string[];
    check(apps.length && kinds.every(kind => !["embedding","intent-analysis","visual-check","reference-analysis"].includes(kind)),
      422, "Повторите анализ из карточки исходного материала");
    const source = settings.source ? await material(t, actor, String(settings.source)) : undefined;
    const ids = [...(settings.screens as string[] || []), ...(settings.refs as string[] || [])];
    const originals = ids.length ? await t`select m.id,m.app_id,m.kind,m.name,
      jsonb_build_object('source',m.payload->'source','width',m.payload->'width','height',m.payload->'height',
        'enabled',m.payload->'enabled') payload from visible_materials m
      where m.org_id=${org} and m.id in ${t(ids)}` : [];
    return { apps, settings, recovered: !snapshot, source, originals };
  }
  // One mockup task produces a whole set, while result_id points at the first slide.
  const images = await t`select m.id,m.app_id,m.kind,m.name,m.version,
      m.payload->>'mime' mime,ap.name app,ap.package,coalesce(m.payload#>>'{carousel,position}', '0')::int as position,
      m.payload->'preparation' preparation, m.created_at
    from tasks k
    join visible_materials m on m.org_id=${org} and m.app_id=k.app_id and
      (m.id=k.result_id or (k.kind='mockup' and m.kind='mockup' and m.payload#>>'{carousel,id}'=k.id::text))
    join visible_applications ap on ap.id=m.app_id and ap.org_id=m.org_id
    where k.job_id=${job} and k.status='completed' and m.payload->>'key' is not null
      and m.payload->>'preview' is not null
    order by k.created_at,k.id,position,m.id`;
  return { apps, images: [...new Map(images.map(image => [image.id, image])).values()] };
}

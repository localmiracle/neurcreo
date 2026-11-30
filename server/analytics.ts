import type { Actor, Tx } from "./db";
export async function productionAnalytics(t: Tx, a: Actor, days: number) {
  const periods =
    await t`select d::date::text as day,coalesce(j.n,0) as tasks,coalesce(v.n,0) as decisions,j.usd,j.unknown from generate_series(current_date-(${days}::int-1),current_date,'1 day') d left join lateral(select count(*)::int n,sum((k.usage->>'estimatedUSD')::float) usd,count(*) filter(where k.usage->>'estimatedUSD' is null)::int unknown from tasks k join visible_jobs j on j.id=k.job_id where j.org_id=${a.org_id} and k.finished_at>=d and k.finished_at<d+interval '1 day' and k.status='completed' and k.kind not in ('quality','nlp')) j on true left join lateral(select count(*)::int n from reviews r join visible_materials m on m.id=r.material_id where m.org_id=${a.org_id} and r.decision in ('approved','changes','rejected') and r.created_at>=d and r.created_at<d+interval '1 day') v on true order by d`;
  const reasons =
    await t`select r.comment,count(*)::int n from reviews r join visible_materials m on m.id=r.material_id where m.org_id=${a.org_id} and r.decision in ('rejected','changes') and r.created_at>=current_date-(${days}::int-1) group by r.comment order by n desc limit 10`;
  const distribution =
    await t`select case when (quality->>'partial')::boolean then 'Частичная проверка' when (quality->>'points')::numeric>=80 then '80–100' when (quality->>'points')::numeric>=50 then '50–79' else '0–49' end bucket,count(*)::int n from visible_materials where org_id=${a.org_id} and kind='metadata' and created_at>=current_date-(${days}::int-1) group by 1 order by 1`;
  return { periods, reasons, distribution };
}

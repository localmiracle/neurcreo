import { db, check } from "./db";
export async function reserve(
  org: string,
  task: string,
  amount: number | null | undefined,
) {
  return db.begin(async (t) => {
    const [o] =
      await t`select monthly_usd from organizations where id=${org} for update`;
    if (o.monthly_usd != null) {
      check(
        amount != null && amount > 0,
        409,
        "Для бюджета задайте резерв на задачу в интеграции",
      );
      const [r] =
        await t`select coalesce(sum(coalesce(estimated,reserved)),0) used from billing_reservations where org_id=${org} and created_at>=date_trunc('month',now())`;
      check(
        Number(r.used) + amount <= Number(o.monthly_usd),
        409,
        "Достигнут месячный бюджет пространства",
      );
    }
    const [row] =
      await t`insert into billing_reservations(org_id,task_id,reserved) values(${org},${task},${amount || 0}) returning id`;
    return row.id as string;
  });
}

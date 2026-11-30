import postgres from "postgres";
const shared = globalThis as typeof globalThis & {
  studioSql?: ReturnType<typeof postgres>;
};
export const db = (shared.studioSql ??= postgres(
  process.env.DATABASE_URL || "postgres://localhost/app_studio",
  { max: 8, connect_timeout: 5, idle_timeout: 30, onnotice: () => {} },
));
export type SQL = Pick<typeof db, "json" | "array" | "unsafe"> & postgres.ISql;
export type Tx = postgres.TransactionSql;
export const json = (value: unknown) =>
  db.json(JSON.parse(JSON.stringify(value)));
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "Problem";
  }
}
export function check(
  value: unknown,
  status: number,
  message: string,
): asserts value {
  if (!value) throw new Problem(status, message);
}
export type Actor = {
  id: string;
  org_id: string;
  role: string;
  name: string;
  email: string;
  brand_scope?: string[] | null;
};
export async function audit(
  t: Tx,
  a: Actor,
  event: string,
  subject: string,
  detail: unknown = {},
) {
  await t`insert into audit_logs(org_id,actor,event,subject,detail) values(${a.org_id},${a.id},${event},${subject},${json(detail)})`;
}
export const roles = {
  manage: ["administrator", "manager"],
  visual: ["administrator", "manager", "designer"],
  text: ["administrator", "manager", "aso"],
  operate: ["administrator", "manager", "designer", "aso", "operator"],
  admin: ["administrator"],
};
export function permit(a: Actor, allowed: string[]) {
  check(allowed.includes(a.role), 403, "Недостаточно прав для этого действия");
}
export async function brand(t: Tx, a: Actor, id: string) {
  const [v] =
    await t`select * from visible_brands where org_id=${a.org_id} and id=${id}`;
  check(v, 404, "Бренд не найден");
  return v;
}
export async function application(t: Tx, a: Actor, id: string) {
  const [v] =
    await t`select * from visible_applications where org_id=${a.org_id} and id=${id}`;
  check(v, 404, "Приложение не найдено");
  return v;
}
export async function material(t: Tx, a: Actor, id: string) {
  const [v] =
    await t`select * from visible_materials where org_id=${a.org_id} and id=${id}`;
  check(v, 404, "Материал не найден");
  return v;
}

export function scoped<T>(a: Actor, run: (t: Tx) => Promise<T>) {
  return db.begin(async (t) => {
    await t`select set_config('studio.brand_scope',${a.brand_scope ? a.brand_scope.join(",") || "-" : "*"},true)`;
    return run(t);
  });
}

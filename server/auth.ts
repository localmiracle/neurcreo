import {
  randomBytes,
  scrypt as derive,
  timingSafeEqual,
  createHash,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { promisify } from "node:util";
import { db, check, type Actor, type Tx } from "./db";
const scrypt = promisify(derive);
export const hash = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");
export async function passwordHash(pass: string) {
  const salt = randomBytes(16).toString("hex");
  return (
    salt + "." + ((await scrypt(pass, salt, 64)) as Buffer).toString("hex")
  );
}
export async function verify(pass: string, stored: string) {
  const [salt, digest] = stored.split(".");
  return timingSafeEqual(
    (await scrypt(pass, salt, 64)) as Buffer,
    Buffer.from(digest, "hex"),
  );
}
export function secret() {
  const key = process.env.STUDIO_SECRET || "";
  check(
    /^[a-f0-9]{64}$/i.test(key),
    503,
    "Администратору нужно настроить STUDIO_SECRET",
  );
  return Buffer.from(key, "hex");
}
export function encrypt(value: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", secret(), iv);
  return [
    iv,
    Buffer.concat([cipher.update(value, "utf8"), cipher.final()]),
    cipher.getAuthTag(),
  ]
    .map((b) => b.toString("base64"))
    .join(".");
}
export function decrypt(value: string) {
  const [iv, data, tag] = value.split(".").map((s) => Buffer.from(s, "base64"));
  const cipher = createDecipheriv("aes-256-gcm", secret(), iv);
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(data), cipher.final()]).toString("utf8");
}
export async function session(t: Tx, id: string, org: string) {
  const raw = randomBytes(32).toString("base64url");
  await t`insert into sessions(token,user_id,org_id,expires_at) values(${hash(raw)},${id},${org},now()+interval '7 days')`;
  return raw;
}
export function token(req: Request) {
  return (
    (req.headers.get("cookie") || "").match(
      /(?:^|;\s*)studio_session=([\w-]+)/,
    )?.[1] || ""
  );
}
export function cookie(raw: string) {
  return (
    "studio_session=" +
    raw +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
    (raw ? "604800" : "0") +
    (process.env.COOKIE_SECURE === "false" ? "" : "; Secure")
  );
}
export async function actor(req: Request) {
  const [a] = await db<
    Actor[]
  >`select u.id,u.name,u.email,s.org_id,m.role,m.brand_scope from sessions s join users u on u.id=s.user_id join members m on m.org_id=s.org_id and m.id=u.id where token=${hash(token(req))} and expires_at>now()`;
  check(a, 401, "Войдите в рабочее пространство");
  return a;
}
export async function limit(key: string, max: number) {
  const [row] =
    await db`insert into rate_limits values(${hash(key)},now(),1) on conflict(key) do update set hits=case when rate_limits.starts_at<now()-interval '1 minute' then 1 else rate_limits.hits+1 end,starts_at=case when rate_limits.starts_at<now()-interval '1 minute' then now() else rate_limits.starts_at end returning hits`;
  check(
    row.hits <= max,
    429,
    "Слишком много запросов. Повторите через минуту.",
  );
}

import { readFile } from "node:fs/promises";
import { publishListing } from "@/server/play";
import { z, ZodError } from "zod";
import { db, scoped, check, Problem, material, audit, json } from "@/server/db";
import {
  token,
  actor,
  hash,
  session,
  cookie,
  verify,
  passwordHash,
  limit,
} from "@/server/auth";
import { read } from "@/server/read";
import { saveMask, upload, write } from "@/server/write";
import { id, name } from "@/lib/schema";
import { exportPackage } from "@/server/exports";
import { bytes, signed, maxFile } from "@/server/storage";
import sharp from "sharp";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ path: string[] }> };
function reply(value: unknown, headers: Record<string, string> = {}) {
  return Response.json(value, {
    headers: { "Cache-Control": "no-store", ...headers },
  });
}
async function limited(req: Request, max: number) {
  check(
    Number(req.headers.get("content-length") || 0) <= max,
    413,
    "Слишком большой запрос",
  );
  const reader = req.body?.getReader();
  check(reader, 400, "Пустой запрос");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new Problem(413, "Слишком большой запрос");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
async function handle(req: Request, context: Ctx) {
  try {
    const path = (await context.params).path.join("/"),
      url = new URL(req.url),
      post = req.method === "POST";
    if (post) {
      const origin = req.headers.get("origin");
      check(
        !origin || new URL(origin).host === req.headers.get("host"),
        403,
        "Источник запроса не разрешён",
      );
      check(
        req.headers.get("x-studio-request") === "1",
        403,
        "Отсутствует заголовок запроса",
      );
    }
    let body: unknown = {};
    if (post && !["upload", "mask"].includes(path)) {
      check(
        req.headers.get("content-type")?.startsWith("application/json"),
        415,
        "Ожидается JSON",
      );
      body = JSON.parse((await limited(req, 512000)).toString("utf8"));
    }
    if (post && ["login", "register"].includes(path)) {
      const credentials = z
        .object({
          email: z
            .string()
            .email()
            .max(254)
            .transform((v) => v.toLowerCase()),
          password: z
            .string()
            .min(path === "register" ? 12 : 1)
            .max(300),
          name: name.optional(),
          organization: name.optional(),
          invite: z.string().max(90).optional(),
        })
        .parse(body);
      await limit("entry:all", 100);
      await limit("entry:" + credentials.email, 10);
      const raw = await db.begin(async (t) => {
        let [user] =
          await t`select * from users where email=${credentials.email}`;
        let org: string;
        if (path === "register") {
          check(
            process.env.REGISTRATION_OPEN === "true" || credentials.invite,
            403,
            "Регистрация доступна по приглашению",
          );
          check(!user, 409, "Такой адрес уже зарегистрирован");
          check(
            credentials.name &&
              (credentials.organization || credentials.invite),
            422,
            "Укажите имя и рабочее пространство",
          );
          [user] =
            await t`insert into users(email,name,password_hash) values(${credentials.email},${credentials.name},${await passwordHash(credentials.password)}) returning id,name`;
        } else
          check(
            user && (await verify(credentials.password, user.password_hash)),
            401,
            "Неверный email или пароль",
          );
        if (credentials.invite) {
          const [i] =
            await t`delete from invites where token=${hash(credentials.invite)} and email=${credentials.email} and expires_at>now() returning *`;
          check(i, 422, "Приглашение недействительно");
          org = i.org_id;
          await t`insert into members(org_id,id,role,brand_scope) values(${org},${user.id},${i.role},${i.brand_scope}) on conflict do nothing`;
        } else if (path === "register") {
          const [o] =
            await t`insert into organizations(name) values(${credentials.organization!}) returning *`;
          org = o.id;
          await t`insert into members values(${org},${user.id},'administrator')`;
          await t`insert into rule_history values(${org},1,${json(o.weights)})`;
          await audit(
            t,
            {
              id: user.id,
              org_id: org,
              role: "administrator",
              email: credentials.email,
              name: user.name,
            },
            "workspace.created",
            credentials.organization!,
          );
        } else {
          const [m] =
            await t`select org_id from members where id=${user.id} order by org_id limit 1`;
          check(m, 403, "Нет доступного пространства");
          org = m.org_id;
        }
        return session(t, user.id, org);
      });
      return reply({ ok: true }, { "Set-Cookie": cookie(raw) });
    }
    const a = await actor(req);
    if (post) await limit("write:" + a.id, 180);
    if (!post && path === "batch-template") {
      const template = await readFile("docs/BATCH_APP_IMPORT_AI.md", "utf8");
      return new Response(template, { headers: {
        "Content-Type":"text/markdown; charset=utf-8",
        "Content-Disposition":'attachment; filename="BATCH_APP_IMPORT_AI.md"',
        "Cache-Control":"private, no-store",
      }});
    }
    if (!post && path === "file") {
      const m = await scoped(a, (t) =>
        material(t, a, id.parse(url.searchParams.get("id"))),
      );
      check(m.payload.key, 404, "Файл отсутствует");
      const preview = url.searchParams.has("thumb"),
        key = preview ? m.payload.preview : m.payload.key;
      const format = z
        .enum(["png", "jpeg", "webp"])
        .nullable()
        .parse(url.searchParams.get("format"));
      const link = !format && (await signed(key));
      if (link) return Response.redirect(link, 307);
      const raw = await bytes(key);
      return new Response(
        new Uint8Array(
          format ? await sharp(raw).toFormat(format).toBuffer() : raw,
        ),
        {
          headers: {
            "Content-Type": format
              ? "image/" + format
              : preview
                ? "image/webp"
                : m.payload.mime,
            "Cache-Control": "private, no-store",
          },
        },
      );
    }
    if (!post) return reply(await scoped(a, (t) => read(t, a, path, url)));
    if (path === "logout") {
      await db`delete from sessions where token=${hash(token(req))}`;
      return reply({ ok: true }, { "Set-Cookie": cookie("") });
    }
    if (path === "switch") {
      const org = z.object({ org_id: id }).parse(body).org_id;
      const [m] =
        await db`select id from members where id=${a.id} and org_id=${org}`;
      check(m, 403, "Нет доступа");
      await db`update sessions set org_id=${org} where token=${hash(token(req))}`;
      return reply({ ok: true });
    }
    if (path === "upload" || path === "mask") {
      const raw = await limited(req, maxFile + 64000);
      const form = await new Response(new Uint8Array(raw), {
        headers: { "Content-Type": req.headers.get("Content-Type") || "" },
      }).formData();
      return reply(
        await scoped(a, (t) =>
          path === "mask" ? saveMask(t, a, form) : upload(t, a, form),
        ),
      );
    }
    if (path === "play-publish") {
      const x = z
        .object({ change_id: id, confirm_package: z.string().max(220) })
        .parse(body);
      return reply(await publishListing(a, x.change_id, x.confirm_package));
    }
    if (path === "exports") {
      const x = z
        .object({
          app_id: id,
          draft: z.boolean().default(false),
          format: z.enum(["zip", "json", "csv"]).default("zip"),
        })
        .parse(body);
      return await scoped(a, (t) =>
        exportPackage(t, a, x.app_id, x.draft, x.format),
      );
    }
    return reply(await scoped(a, (t) => write(t, a, path, body)));
  } catch (e) {
    const status =
      e instanceof Problem
        ? e.status
        : e instanceof ZodError
          ? 422
          : e instanceof SyntaxError
            ? 400
            : (e as { code?: string }).code === "23505"
              ? 409
              : 500;
    const message =
      e instanceof Problem
        ? e.message
        : e instanceof ZodError
          ? e.issues
              .map((i) => i.path.join(".") + " — " + i.message)
              .slice(0, 3)
              .join(", ")
          : status === 409
            ? "Значение уже используется"
            : status === 400
              ? "Некорректный JSON"
              : "Ошибка сервера. Проверьте доступность базы и интеграций.";
    if (status === 500)
      console.error(
        "Studio request failed",
        e instanceof Error ? e.name : "Error",
        (e as { code?: string }).code || "",
      );
    return Response.json(
      { error: { code: status, message } },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
export { handle as GET, handle as POST };

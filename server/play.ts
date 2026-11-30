import { saveMaterial } from "./materials";
import { imageFile, maxFile } from "./storage";
import { GoogleAuth } from "google-auth-library";
import {
  check,
  Problem,
  scoped,
  permit,
  roles,
  db,
  json,
  audit,
  material,
  application,
  type Actor,
  type Tx,
} from "./db";
type Listing = {
  language: string;
  title?: string;
  shortDescription?: string;
  fullDescription?: string;
};
function fields(r?: Listing) {
  return {
    title: r?.title || "",
    short: r?.shortDescription || "",
    full: r?.fullDescription || "",
  };
}
export interface PlayTransport {
  request<T>(url: string, method: string, data?: unknown): Promise<T>;
}
async function transport(): Promise<PlayTransport> {
  const auth = new GoogleAuth({
    scopes: ["https://www.googleapis.com/auth/androidpublisher"],
  });
  const client = await auth.getClient();
  return {
    async request<T>(url: string, method: string, data?: unknown) {
      try {
        return (
          await client.request<T>({
            url,
            method: method as "POST" | "GET" | "PUT" | "DELETE",
            ...(data ? { data } : {}),
            timeout: 20000,
            retry: false,
          })
        ).data;
      } catch {
        throw new Problem(
          502,
          "Google Play не подтвердил операцию. Проверьте доступ к приложению в Play Console.",
        );
      }
    },
  };
}
function configured(a: Actor) {
  check(
    process.env.PLAY_ORGANIZATION_ID === a.org_id &&
      process.env.GOOGLE_APPLICATION_CREDENTIALS,
    409,
    "Настройте сервисный аккаунт Google Play для этой организации",
  );
}
async function edit<T>(
  pack: string,
  run: (
    api: PlayTransport,
    url: string,
    commit: () => Promise<void>,
  ) => Promise<T>,
  injected?: PlayTransport,
) {
  const api = injected || (await transport());
  const base =
    "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/" +
    encodeURIComponent(pack) +
    "/edits";
  const { id } = await api.request<{ id: string }>(base, "POST", {});
  const url = base + "/" + encodeURIComponent(id);
  let dispatched = false;
  try {
    return await run(api, url, async () => {
      dispatched = true;
      await api.request(url + ":commit", "POST", {});
    });
  } finally {
    if (!dispatched) await api.request(url, "DELETE").catch(() => {});
  }
}
export async function playPreview(
  t: Tx,
  a: Actor,
  id: string,
  injected?: PlayTransport,
) {
  if (!injected) configured(a);
  const app = await application(t, a, id);
  return edit(
    app.package,
    async (api, url) => {
      const data = await api.request<{ listings?: Listing[] }>(
        url + "/listings",
        "GET",
      );
      const local =
        await t`select distinct on(locale) id,locale,payload,status from visible_materials where org_id=${a.org_id} and app_id=${id} and kind='metadata' order by locale,created_at desc`;
      const locales = new Set([
        ...(data.listings || []).map((l) => l.language),
        ...local.map((l) => String(l.locale)),
      ]);
      const results = [];
      for (const loc of locales) {
        const r = data.listings?.find((l) => l.language === loc),
          m = local.find((l) => l.locale === loc);
        let changeId = null;
        if (
          m?.status === "approved" &&
          process.env.PLAY_ALLOW_PUBLISH === "true" &&
          a.role === "administrator"
        ) {
          const [change] =
            await t`insert into play_changes(org_id,app_id,material_id,actor,before_data) values(${a.org_id},${id},${m.id},${a.id},${json({ listing: r ? fields(r) : null })}) returning id`;
          changeId = change.id;
        }
        results.push({
          locale: loc,
          published: r ? fields(r) : null,
          prepared: m?.payload || null,
          changeId,
        });
      }
      return { listings: results, package: app.package };
    },
    injected,
  );
}
export async function publishListing(
  a: Actor,
  changeId: string,
  confirmation: string,
  injected?: PlayTransport,
) {
  permit(a, roles.admin);
  if (!injected) configured(a);
  check(
    process.env.PLAY_ALLOW_PUBLISH === "true",
    403,
    "Включён режим предварительного просмотра",
  );
  const x = await scoped(a, async (t) => {
    const [c] =
      await t`select * from play_changes where id=${changeId} and org_id=${a.org_id} and actor=${a.id} and created_at>now()-interval '10 minutes' and status='preview' for update`;
    check(c, 409, "Обновите предпросмотр");
    const app = await application(t, a, c.app_id),
      m = await material(t, a, c.material_id);
    check(
      app.package === confirmation &&
        m.status === "approved" &&
        !m.quality.issues.length,
      422,
      "Проверьте package name и утверждение версии",
    );
    await t`update play_changes set status='submitting',updated_at=now() where id=${c.id}`;
    await audit(t, a, "play.submitting", app.package, {
      id: c.id,
      version: m.id,
    });
    return { c, app, m };
  });
  let commitStarted = false;
  try {
    await edit(
      x.app.package,
      async (api, url, commit) => {
        const list = await api.request<{ listings?: Listing[] }>(
          url + "/listings",
          "GET",
        );
        const previous = list.listings?.find((v) => v.language === x.m.locale);
        const remote = previous ? fields(previous) : null;
        const before = x.c.before_data.listing;
        check(
          (!remote && !before) ||
            (remote &&
              before &&
              remote.title === before.title &&
              remote.short === before.short &&
              remote.full === before.full),
          409,
          "Опубликованные данные изменились. Обновите предпросмотр",
        );
        await api.request(
          url + "/listings/" + encodeURIComponent(x.m.locale),
          "PUT",
          {
            language: x.m.locale,
            title: x.m.payload.title,
            shortDescription: x.m.payload.short,
            fullDescription: x.m.payload.full,
          },
        );
        await api.request(url + ":validate", "POST", {});
        commitStarted = true;
        await commit();
      },
      injected,
    );
    await db.begin(async (t) => {
      await t`update play_changes set status='committed',updated_at=now() where id=${changeId}`;
      await t`insert into asset_usage values(${x.m.id},'play_edit_committed',${changeId},now())`;
      await audit(t, a, "play.committed", x.app.package, {
        version: x.m.id,
        changeId,
      });
    });
    return { status: "committed" };
  } catch (e) {
    await db`update play_changes set status=${commitStarted ? "unconfirmed" : "failed"},updated_at=now() where id=${changeId}`;
    throw e;
  }
}
const imageTypes = {
  icon: "icon",
  featureGraphic: "banner",
  phoneScreenshots: "screenshot",
} as const;
export type PlayImageType = keyof typeof imageTypes;
export async function playImages(
  t: Tx,
  a: Actor,
  appId: string,
  loc: string,
  type: PlayImageType,
  selected?: string,
  injected?: PlayTransport,
) {
  permit(a, roles.manage);
  if (!injected) configured(a);
  const app = await application(t, a, appId);
  check(
    app.locales.includes(loc),
    422,
    "Добавьте локаль в карточку приложения",
  );
  return edit(
    app.package,
    async (api, url) => {
      const { images = [] } = await api.request<{
        images?: { id: string; url: string; sha256?: string }[];
      }>(url + "/listings/" + encodeURIComponent(loc) + "/" + type, "GET");
      if (!selected)
        return { images: images.map((i) => ({ id: i.id, sha256: i.sha256 })) };
      const chosen = images.find((i) => i.id === selected);
      check(chosen, 404, "Графический материал не найден");
      const remote = new URL(chosen.url);
      check(
        remote.protocol === "https:" &&
          !remote.port &&
          !remote.username &&
          !remote.password &&
          /^(?:[a-z0-9-]+\.)*(?:googleusercontent\.com|ggpht\.com)$/.test(
            remote.hostname,
          ),
        422,
        "Google Play вернул неподдерживаемый источник изображения",
      );
      const response = await fetch(remote, {
        redirect: "error",
        signal: AbortSignal.timeout(18000),
      });
      check(
        response.ok && response.body,
        502,
        "Ошибка загрузки изображения Google Play",
      );
      const reader = response.body.getReader(),
        chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > maxFile) {
          await reader.cancel();
          throw new Problem(413, "Изображение больше 12 МБ");
        }
        chunks.push(value);
      }
      const file = await imageFile(a.org_id, Buffer.concat(chunks));
      const imported = await saveMaterial(t, a, {
        brandId: app.brand_id,
        appId: app.id,
        locale: loc,
        kind: imageTypes[type],
        name: app.name + " · " + type,
        payload: { ...file, source: "google-play", remoteId: selected },
      });
      return { id: imported.id };
    },
    injected,
  );
}

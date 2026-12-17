"use client";
import { BrandOrigin } from "./BrandPreparation";
import MemberAccess from "./MemberAccess";
import { useState, useEffect, type FormEvent } from "react";
import { FileDown, KeyRound, Play, Plus, RotateCcw, Images } from "lucide-react";
import {
  type Context,
  type Entity,
  type Page,
  type Provider,
  type Dash,
  type Obj,
  useLoad,
  api,
  label,
  jobStatus,
  date,
  nav,
  fileUrl,
} from "@/lib/client";
import {
  Modal,
  Empty,
  Field,
  Panel,
  Badge,
  Head,
  Loading,
  Pager,
} from "./common";
import { Trend } from "./Dashboard";
import Generation from "./Generation";
import { JobResults, type JobAction } from "./JobResults";
import { roles } from "@/lib/roles";
import { tr } from "@/lib/i18n";
import { LocaleOptions } from "./LocalePicker";
import { dataOf, SelectEntity } from "./Forms";
export function Automation({ ctx }: { ctx: Context }) {
  const [tick, setTick] = useState(0),
    [page, setPage] = useState(1),
    [taskPage, setTaskPage] = useState(1),
    [job, setJob] = useState(""),
    [generate, setGenerate] = useState(false),
    [preset, setPreset] = useState<Entity>(),
    [result, setResult] = useState<JobAction | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) setTick(x => x+1);
    };
    const t = setInterval(refresh, 5000);
    document.addEventListener("visibilitychange",refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange",refresh);
    };
  }, []);
  const st = useLoad<Page>("jobs?page=" + page + "&compact=1", tick + ctx.revision),
    tasks = useLoad<Page>(
      job ? "tasks?job=" + job + "&errorsFirst=1&page=" + taskPage : null,
      tick + ctx.revision,
    ),
    presets = useLoad<Page>("presets", ctx.revision);
  async function act(id: string, action: string) {
    try {
      await api("job-action", { id, action });
      ctx.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <>
      <Head
        title="Автоматизации"
        desc="Пакетная генерация и состояние фоновых заданий"
      >
        <button
          className="primary"
          onClick={() => {
            setPreset(undefined);
            setGenerate(true);
          }}
        >
          <Plus size={16} />
          Создать задание
        </button>
      </Head>
      {!!presets.data?.items.length && (
        <div className="chips">
          {presets.data.items.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                setPreset(p);
                setGenerate(true);
              }}
            >
              <Play size={13} />
              {p.name}
            </button>
          ))}
        </div>
      )}
      <Panel title="Очередь заданий">
        {!st.data ? (
          <Loading error={st.error} />
        ) : !st.data.items.length ? (
          <Empty
            title="Очередь пуста"
            text="Здесь появятся задачи генерации и проверок, в том числе после закрытия вкладки."
          />
        ) : (
          <div className="table-scroll" tabIndex={0} role="region" aria-label={tr("Очередь заданий")}>
            <table className="jobs-table">
              <thead>
                <tr>
                  {[
                    "Задание",
                    "Превью",
                    "Создано",
                    "Готово",
                    "Статус",
                    "Действия",
                  ].map((h) => (
                    <th key={h} scope="col">{tr(h)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {st.data.items.map((j) => {
                  const previews = j.previews || [];
                  const shown = previews.slice(0, 8);
                  const more = (j.preview_count ?? previews.length) - shown.length;
                  const destination = previews.length ? "creative" : "aso";
                  const canOpen = j.done > 0 && j.app_id && (previews.length || j.name.split(" + ").some(k => ["metadata","quality","nlp"].includes(k)));
                  const title = j.name.split(" + ").map(label).join(" + ");
                  return (
                    <tr key={j.id}>
                      <td>
                        <button
                          className="link"
                          onClick={() => {
                            setJob(j.id);
                            setTaskPage(1);
                          }}
                        >
                          {title}
                        </button>
                        {j.app && <small className="job-app-name" title={j.app}>
                          <bdi>{j.app}</bdi>
                          {(j.app_count || 0) > 1 && <span>+{(j.app_count || 1)-1}</span>}
                        </small>}
                      </td>
                      <td>
                        {shown.length ? (
                          <div className="job-previews">
                            {shown.map((id, index) => (
                              <button
                                key={id}
                                type="button"
                                className="job-preview"
                                aria-label={tr("Открыть превью") + " " + (index + 1) + " · " + title}
                                title={tr("Открыть превью")}
                                onClick={() =>
                                  setResult({ job: j.id, mode: "preview", image: id })
                                }
                              >
                                <img
                                  src={fileUrl(id, true)}
                                  alt="" width="40" height="40"
                                  loading="lazy"
                                />
                              </button>
                            ))}
                            {more > 0 && (
                              <button className="job-preview-more" aria-label={tr("Все изображения")}
                                onClick={() => setResult({job:j.id,mode:"preview",image:previews[8]})}>+{more}</button>
                            )}
                          </div>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>{date(j.created_at)}</td>
                      <td>
                        {j.done} / {j.total}
                      </td>
                      <td>
                        <div className="job-status-cell">
                          <Badge value={jobStatus(j)} />
                          {!!j.retrying && <small className="muted">{tr("Повторная попытка")} · {j.retrying}</small>}
                          {j.failed > 0 && j.error && (
                            <button type="button" className="link job-issue" title={j.error}
                              onClick={() => {setJob(j.id); setTaskPage(1);}}>
                              {j.failed_kind && <span className="job-issue-name">
                                {label(j.failed_kind)}{j.failed_app && <> · <bdi>{j.failed_app}</bdi></>}
                              </span>}
                              <span className="job-error">
                                {j.error.replace(/^Сервис вернул HTTP (400|429) · /, "").split(" ID запроса req_")[0]}
                              </span>
                            </button>
                          )}
                          {j.failed > 0 && !j.error && (
                            <button
                              type="button"
                              className="link job-error-link"
                              onClick={() => {
                                setJob(j.id);
                                setTaskPage(1);
                              }}
                            >
                              Смотреть причину
                            </button>
                          )}
                          {j.failed > 1 && j.error && (
                            <button
                              type="button"
                              className="link job-error-link"
                              onClick={() => {
                                setJob(j.id);
                                setTaskPage(1);
                              }}
                            >
                              Ещё ошибки · {j.failed}
                            </button>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="actions job-actions">
                          {!!canOpen && (
                            <button onClick={() => {
                              if ((j.app_count || 0) > 1) setResult({ job:j.id,mode:"apps", destination });
                              else (ctx.navigate ?? nav)("application/" + j.app_id + "/" + destination);
                            }}>
                              <Images size={14} />{tr(destination === "creative" ? "Галерея" : "Метаданные")}
                            </button>
                          )}
                          {j.app_id && roles.operate.includes(ctx.me.user.role) &&
                            !["embedding","intent-analysis","visual-check","reference-analysis"].includes(j.name) && (
                            <button onClick={() => setResult({ job:j.id,mode:"repeat" })}>
                              <RotateCcw size={14}/>{tr("Повторить")}
                            </button>
                          )}
                          {!!previews.length && (
                            <button onClick={() => setResult({job:j.id, mode:"download"})}>
                              <FileDown size={14}/>{tr("Скачать")}
                            </button>
                          )}
                          {j.failed > 0 && roles.operate.includes(ctx.me.user.role) && (
                            <button onClick={() => act(j.id, "retry")}>
                              <RotateCcw size={13} />{tr("Повторить ошибки")}
                            </button>
                          )}
                          {roles.operate.includes(ctx.me.user.role) && j.total > j.done + j.failed + j.cancelled && (
                            <button onClick={() => act(j.id, "cancel")}>
                              Отменить
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} more={!!st.data?.more} set={setPage} />
      </Panel>
      {error && <p className="alert">{error}</p>}
      {generate && (
        <Generation
          type="automation"
          preset={preset}
          ctx={ctx}
          close={() => setGenerate(false)}
        />
      )}{" "}
      {job && (
        <Modal title="История задания" close={() => setJob("")} wide>
          <div className="form-body">
            {!tasks.data ? (
              <Loading error={tasks.error} />
            ) : (
              tasks.data.items.map((t) => (
                <details key={t.id} open={t.status === "failed"}>
                  <summary>
                    {t.app} · {label(t.kind)} · {label(t.status)}
                  </summary>
                  {t.error && <p className="alert">{t.error}</p>}
                  <small>
                    Попыток {t.attempts} · {date(t.created_at)}
                  </small>
                  <BrandOrigin value={t.input.preparation} themeOnly={t.input.themeOnly} />
                  {t.has_preview && t.result_id && (
                    <button
                      type="button"
                      className="job-preview task-preview"
                      aria-label={tr("Открыть превью") + " · " + t.app + " · " + label(t.kind)}
                      onClick={() =>
                        setResult({ job, mode: "preview", image: t.result_id })
                      }
                    >
                      <img
                        src={fileUrl(t.result_id, true)}
                        alt=""
                        loading="lazy"
                      />
                    </button>
                  )}
                  <pre>
                    {JSON.stringify(
                      { parameters: {...t.input,jobSettings:undefined}, usage: t.usage },
                      null,
                      2,
                    )}
                  </pre>
                  <div className="actions">
                    {t.app_id && !t.result_missing && t.status === "completed" && (
                      <button
                        onClick={() => {
                          setJob("");
                          (ctx.navigate ?? nav)(
                            "application/" + t.app_id + (t.has_preview ? "/creative" : "/aso"),
                          );
                        }}
                      >
                        <Images size={13} />
                        {tr(t.has_preview ? "Галерея" : "Метаданные")}
                      </button>
                    )}
                    {t.result_missing && <small>{tr("Результат недоступен")}</small>}
                    {t.result_id && !t.result_missing && (
                      <button
                        onClick={() => {
                          setJob("");
                          ctx.action("detail", { id: t.result_id } as Entity);
                        }}
                      >
                        Открыть результат
                      </button>
                    )}
                  </div>
                </details>
              ))
            )}
            <Pager
              page={taskPage}
              more={!!tasks.data?.more}
              set={setTaskPage}
            />
          </div>
        </Modal>
      )}
      {result && <JobResults key={result.job + result.mode} action={result} completed={st.data?.items.find(row => row.id === result.job)?.done} ctx={ctx} close={() => setResult(null)}/>}
    </>
  );
}
type SettingsData = {
  organization: {
    name: string;
    weights: Record<string, number>;
    rule_version: number;
    daily_tasks: number;
    monthly_usd: number | null;
  };
  providers: Provider[];
  play: boolean;
};
export function Settings({ ctx }: { ctx: Context }) {
  const [tab, setTab] = useState("integrations"),
    [provider, setProvider] = useState<Provider>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState<
      {
        locale: string;
        published: Obj | null;
        prepared: Obj | null;
        changeId: string | null;
      }[]
    >(),
    [graphics, setGraphics] = useState<{
      appId: string;
      locale: string;
      type: string;
      images: { id: string }[];
    }>(),
    [playApp, setPlayApp] = useState(""),
    [playLocale, setPlayLocale] = useState(""),
    [confirmPackage, setConfirmPackage] = useState("");
  const [member, setMember] = useState<Entity>();
  const admin = ctx.me.user.role === "administrator",
    st = useLoad<SettingsData>("settings", ctx.revision),
    people = useLoad<Page>(
      admin && tab === "team" ? "members" : null,
      ctx.revision,
    );
  if (!st.data) return <Loading error={st.error} />;
  const data = st.data;
  const listing = preview?.find((entry) => entry.locale === playLocale) ?? preview?.[0];
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = dataOf(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (provider) {
        await api("integrations", {
          provider: provider.provider,
          key: f.key || undefined,
          embeddingModel: f.embeddingModel || "",
          textModel: f.textModel || "",
          imageModel: f.imageModel || "",
          analyzeUploads: f.analyzeUploads === "on",
          imageInput: f.imageInput === "on",
          multi: f.multi === "on",
          masks: f.masks === "on",
          reserveUSD: f.reserveUSD ? +f.reserveUSD : null,
          inputPrice: f.inputPrice ? +f.inputPrice : null,
          outputPrice: f.outputPrice ? +f.outputPrice : null,
        });
        setProvider(undefined);
      } else
        await api("rules", {
          daily_tasks: +f.daily_tasks,
          monthly_usd: f.monthly_usd ? +f.monthly_usd : null,
          weights: Object.fromEntries(
            Object.keys(data.organization.weights).map((k) => [k, +f[k]]),
          ),
        });
      ctx.refresh();
      ctx.notify("Настройки сохранены");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Head title="Настройки" desc={data.organization.name} />
      <div className="tabs">
        {[
          ["integrations", "Интеграции"],
          ["rules", "Правила и лимиты"],
          ...(admin ? [["team", "Команда"]] : []),
          ["play", "Google Play"],
        ].map(([k, v]) => (
          <button
            key={k}
            className={tab === k ? "on" : ""}
            onClick={() => {
              setTab(k);
              setError("");
            }}
          >
            {v}
          </button>
        ))}
      </div>
      {tab === "integrations" && (
        <Panel title="AI-провайдеры">
          {data.providers.map((p) => (
            <div className="provider" key={p.provider}>
              <span className="tile">
                <KeyRound size={18} />
              </span>
              <div>
                <b>{label(p.provider)}</b>
                <small>
                  {[p.textModel, p.imageModel].filter(Boolean).join(" · ") ||
                    (p.provider === "nlp"
                      ? "Категории и сущности текста"
                      : "Текст и визуальные материалы")}
                </small>
              </div>
              <span className={p.connected ? "online" : "muted"}>
                {p.connected ? "Ключ настроен" : "Нет ключа"}
              </span>
              {admin && (
                <button
                  onClick={() => {
                    setProvider(p);
                    setError("");
                  }}
                >
                  Настроить
                </button>
              )}
            </div>
          ))}
        </Panel>
      )}
      {tab === "rules" && (
        <Panel title={"Версия правил " + data.organization.rule_version}>
          <form className="form-body" onSubmit={submit}>
            <div className="two">
              {Object.entries(data.organization.weights).map(([k, v]) => (
                <Field key={k} title={label(k)}>
                  <input
                    name={k}
                    type="number"
                    min={0}
                    max={100}
                    defaultValue={v}
                    required
                    disabled={!admin}
                  />
                </Field>
              ))}
            </div>
            <Field title="Лимит задач за сутки">
              <input
                type="number"
                min={1}
                max={10000}
                name="daily_tasks"
                defaultValue={data.organization.daily_tasks}
                disabled={!admin}
              />
            </Field>
            <Field title="Месячный бюджет USD">
              <input
                name="monthly_usd"
                type="number"
                min="0"
                step="any"
                disabled={!admin}
                defaultValue={data.organization.monthly_usd ?? ""}
                placeholder="Без ограничения"
              />
            </Field>
            {admin && (
              <button className="primary" disabled={busy}>
                Сохранить новую версию
              </button>
            )}
          </form>
        </Panel>
      )}
      {member && (
        <MemberAccess
          member={member}
          ctx={ctx}
          close={() => setMember(undefined)}
        />
      )}
      {tab === "team" && (
        <Panel title="Участники пространства">
          <div className="inset">
            <button onClick={() => ctx.action("invite")}>
              <Plus size={14} />
              Пригласить
            </button>
          </div>
          {people.data?.items.map((m) => (
            <div className="provider" key={m.id}>
              <span className="avatar">{m.name[0]}</span>
              <div>
                <b>{m.name}</b>
                <small>{m.email}</small>
              </div>
              <span>{label(m.role === "aso" ? "asoRole" : m.role)}</span>
              <button onClick={() => setMember(m)}>Доступ</button>
            </div>
          ))}
        </Panel>
      )}
      {tab === "play" && (
        <Panel title="Предпросмотр Google Play">
          <div className="form-body">
            <p>
              {data.play
                ? "Сервисный аккаунт настроен."
                : "Для загрузки листингов укажите сервисный аккаунт Google Play на сервере."}
            </p>
            <div>
              <Field title="Приложение">
                <SelectEntity
                  type="applications"
                  name="app"
                  onSelect={(id) => {
                    setPlayApp(id);
                    setPreview(undefined);
                    setPlayLocale("");
                    setGraphics(undefined);
                    setConfirmPackage("");
                  }}
                />
              </Field>
            </div>
            <button
              disabled={!playApp || !data.play || busy}
              onClick={async () => {
                try {
                  setBusy(true);
                  setPlayLocale("");
                  setGraphics(undefined);
                  setConfirmPackage("");
                  setPreview(
                    (
                      await api<{ listings: typeof preview }>("play-preview", {
                        app_id: playApp,
                      })
                    ).listings,
                  );
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Сравнить с опубликованным
            </button>
            {listing && (
              <Field title="Язык листинга">
                <select
                  name="locale"
                  value={listing.locale}
                  disabled={busy}
                  onChange={(event) => {
                    setPlayLocale(event.target.value);
                    setGraphics(undefined);
                    setConfirmPackage("");
                  }}
                >
                  <LocaleOptions codes={preview?.map((entry) => entry.locale)} />
                </select>
              </Field>
            )}
            {listing && (
              <section key={listing.locale}>
                <pre>
                  {JSON.stringify(
                    { published: listing.published, prepared: listing.prepared },
                    null,
                    2,
                  )}
                </pre>
                <button
                  disabled={!listing.published}
                  onClick={async () => {
                    try {
                      await api("metadata", {
                        app_id: playApp,
                        locale: listing.locale,
                        fields: listing.published,
                      });
                      ctx.refresh();
                      ctx.notify(tr("Референс сохранён"));
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  {tr("Импортировать как референс")}
                </button>
                <div className="actions">
                  {[
                    ["icon", "Иконки"],
                    ["featureGraphic", "Баннеры"],
                    ["phoneScreenshots", "Скриншоты"],
                  ].map(([type, name]) => (
                    <button
                      key={type}
                      onClick={async () => {
                        try {
                          const r = await api<{ images: { id: string }[] }>(
                            "play-images",
                            { app_id: playApp, locale: listing.locale, type },
                          );
                          setGraphics({
                            appId: playApp,
                            locale: listing.locale,
                            type,
                            images: r.images,
                          });
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                {graphics?.appId === playApp && graphics.locale === listing.locale && (
                  <div>
                    {graphics.images.length ? (
                      graphics.images.map((img) => (
                        <button
                          key={img.id}
                          onClick={async () => {
                            try {
                              await api("play-images", {
                                app_id: playApp,
                                locale: listing.locale,
                                type: graphics.type,
                                image_id: img.id,
                              });
                              ctx.refresh();
                              ctx.notify("Изображение импортировано");
                            } catch (e) {
                              setError((e as Error).message);
                            }
                          }}
                        >
                          Импортировать {img.id.slice(0, 12)}
                        </button>
                      ))
                    ) : (
                      <small>Изображений этого типа нет</small>
                    )}
                  </div>
                )}
                {listing.changeId && (
                  <div className="form-body">
                    <Field title="Для отправки изменений в Google Play введите package name">
                      <input
                        value={confirmPackage}
                        onChange={(e) => setConfirmPackage(e.target.value)}
                      />
                    </Field>
                    <button
                      disabled={!confirmPackage || busy}
                      onClick={async () => {
                        try {
                          setBusy(true);
                          await api("play-publish", {
                            change_id: listing.changeId,
                            confirm_package: confirmPackage,
                          });
                          setPreview(undefined);
                          ctx.notify(
                            "Google Play подтвердил отправку изменений",
                          );
                        } catch (e) {
                          setError((e as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Отправить утверждённую версию в Google Play
                    </button>
                  </div>
                )}
              </section>
            )}
            <button onClick={() => ctx.action("exports")}>
              <FileDown size={15} />
              Ручной экспорт
            </button>
          </div>
        </Panel>
      )}
      {error && !provider && <p className="alert">{error}</p>}
      {provider && (
        <Modal
          title={label(provider.provider)}
          close={() => setProvider(undefined)}
        >
          <form className="form-body" onSubmit={submit}>
            <Field title="API-ключ">
              <input
                name="key"
                autoComplete="off"
                type="password"
                placeholder={
                  provider.connected
                    ? "Оставьте пустым, чтобы сохранить ключ"
                    : "Введите ключ"
                }
              />
            </Field>
            <Field title="Резерв USD на платную задачу">
              <input
                name="reserveUSD"
                type="number"
                min="0.000001"
                step="any"
                defaultValue={provider.reserveUSD ?? ""}
              />
            </Field>
            {provider.provider !== "nlp" && (
              <>
                <Field title="Модель embeddings">
                  <input
                    name="embeddingModel"
                    defaultValue={provider.embeddingModel}
                  />
                </Field>
                <Field title="Модель текста">
                  <input
                    name="textModel"
                    defaultValue={provider.textModel}
                    placeholder="Идентификатор модели"
                  />
                </Field>
                {provider.provider !== "compatible" && (
                  <Field title="Модель изображений">
                    <input
                      name="imageModel"
                      defaultValue={provider.imageModel}
                    />
                  </Field>
                )}
                <label className="check">
                  <input
                    type="checkbox"
                    name="analyzeUploads"
                    defaultChecked={provider.analyzeUploads}
                  />
                  Автоматически анализировать новые референсы
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    name="imageInput"
                    defaultChecked={provider.imageInput}
                  />
                  Модель принимает изображения
                </label>
                {provider.provider === "openai" && (
                  <label className="check">
                    <input
                      type="checkbox"
                      name="masks"
                      defaultChecked={provider.masks}
                    />
                    Локальное редактирование с маской
                  </label>
                )}
                <label className="check">
                  <input
                    type="checkbox"
                    name="multi"
                    defaultChecked={provider.multi}
                  />
                  Несколько референсов
                </label>
                <div className="two">
                  {["inputPrice", "outputPrice"].map((k, i) => (
                    <Field
                      key={k}
                      title={
                        i
                          ? "USD / 1 млн выходных токенов"
                          : "USD / 1 млн входных токенов"
                      }
                    >
                      <input
                        name={k}
                        type="number"
                        min={0}
                        step="any"
                        defaultValue={
                          (i ? provider.outputPrice : provider.inputPrice) ?? ""
                        }
                      />
                    </Field>
                  ))}
                </div>
              </>
            )}
            {error && <p className="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              Сохранить интеграцию
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Analytics({ ctx }: { ctx: Context }) {
  const [days, setDays] = useState(30);
  const st = useLoad<
    Dash & {
      periods: {
        day: string;
        tasks: number;
        decisions: number;
        usd: number | null;
        unknown: number;
      }[];
      reasons: { comment: string; n: number }[];
      distribution: { bucket: string; n: number }[];
      byModel: {
        model: string;
        brand: string;
        app: string;
        tasks: number;
        duration: string;
        cost: string | null;
        retries: number;
      }[];
      review: { decision: string; n: number; seconds: string }[];
    }
  >("analytics?days=" + days, ctx.revision);
  if (!st.data) return <Loading error={st.error} />;
  const d = st.data;
  const approved = d.review.find((v) => v.decision === "approved")?.n || 0;
  const decisions = d.review
    .filter((v) => ["approved", "rejected", "changes"].includes(v.decision))
    .reduce((n, r) => n + r.n, 0);
  return (
    <>
      <Head
        title="Производственная аналитика"
        desc="Материалы, загрузка команды и учёт запросов"
      >
        <select
          aria-label="Период аналитики"
          value={days}
          onChange={(e) => setDays(+e.target.value)}
        >
          {[7, 14, 30, 90].map((n) => (
            <option key={n} value={n}>
              {n} дней
            </option>
          ))}
        </select>
      </Head>
      <div className="kpis">
        {[
          ["Создано креативов", d.stats.assets],
          ["Версий метаданных", d.stats.texts],
          [
            "Доля утверждений",
            decisions ? Math.round((100 * approved) / decisions) + "%" : "—",
          ],
          [
            "Расходы за " + days + " дней",
            d.stats.cost == null ? "—" : "$" + Number(d.stats.cost).toFixed(3),
          ],
        ].map(([title, n]) => (
          <div className="kpi" key={title}>
            <span>{title}</span>
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <Panel title={"Производство за " + days + " дней"}>
        <Trend data={d.trend} />
      </Panel>
      <div className="two subhead">
        {[
          ["tasks", "Генерации"],
          ["decisions", "Решения команды"],
          ["usd", "Расчётные расходы, USD"],
        ].map(([k, title]) => {
          const points = d.periods.map(
            (r) => r[k as "tasks" | "decisions" | "usd"],
          );
          const max = Math.max(1, ...points.map((n) => Number(n) || 0));
          return (
            <Panel key={k} title={title}>
              {points.every((n) => n === null) ? (
                <Empty title="Нет данных о стоимости" />
              ) : (
                <div className="bars">
                  {d.periods.map((r, i) => (
                    <div
                      key={r.day}
                      title={
                        r.day +
                        " · " +
                        (points[i] ?? "Нет данных") +
                        (r.unknown && k === "usd"
                          ? " · часть тарифов неизвестна"
                          : "")
                      }
                      style={{
                        height:
                          (points[i] === null
                            ? 0
                            : Math.max(2, (Number(points[i]) * 100) / max)) +
                          "%",
                      }}
                    />
                  ))}
                </div>
              )}
            </Panel>
          );
        })}
        <Panel title="Распределение Quality Score">
          {d.distribution.length ? (
            d.distribution.map((r) => (
              <div className="flow" key={r.bucket}>
                <span>{r.bucket}</span>
                <b>{r.n}</b>
              </div>
            ))
          ) : (
            <Empty title="Нет проверок за период" />
          )}
        </Panel>
      </div>
      <Panel title="Причины отклонений">
        {d.reasons.length ? (
          d.reasons.map((r) => (
            <div className="flow" key={r.comment}>
              <span>{r.comment}</span>
              <b>{r.n}</b>
            </div>
          ))
        ) : (
          <Empty title="Нет отклонений за период" />
        )}
      </Panel>
      <Panel title="Использование моделей">
        {d.byModel.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Модель",
                    "Бренд",
                    "Приложение",
                    "Задач",
                    "Повторы",
                    "Среднее время",
                    "Оценка USD",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.byModel.map((m, i) => (
                  <tr key={i}>
                    <td>{m.model || "Локально"}</td>
                    <td>{m.brand}</td>
                    <td>{m.app}</td>
                    <td>{m.tasks}</td>
                    <td>{m.retries}</td>
                    <td>
                      {m.duration
                        ? Math.round(Number(m.duration) / 1000) + " с"
                        : "—"}
                    </td>
                    <td>{m.cost == null ? "—" : Number(m.cost).toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="История запросов пуста" />
        )}
      </Panel>
      <Panel title="Решения согласования">
        {d.review.length ? (
          d.review.map((r) => (
            <div className="flow" key={r.decision}>
              <b>{label(r.decision)}</b>
              <span>{r.n}</span>
              <small>
                {Math.round(Number(r.seconds) / 60)} мин в среднем от создания
              </small>
            </div>
          ))
        ) : (
          <Empty title="Пока нет решений" />
        )}
      </Panel>
    </>
  );
}

"use client";
import { useEffect, useRef, useState, useMemo } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Download, FileArchive } from "lucide-react";
import { fileUrl, nav, useLoad, type Context, type Entity, type Obj } from "@/lib/client";
import { archiveNames, creativeFiles, downloadCreatives, type CreativeFile } from "@/lib/creative-files";
import { tr } from "@/lib/i18n";
import { isTemporaryPackage } from "@/lib/listing-options";
import Generation from "./Generation";
import { BrandOrigin } from "./BrandPreparation";
import { Loading, Modal } from "./common";

export type JobAction = {
  job: string;
  mode: "apps" | "download" | "preview" | "repeat";
  image?: string;
  destination?: "creative" | "aso";
};
type Details = {
  apps: Entity[];
  images: (CreativeFile & { app_id: string })[];
  settings?: Obj;
  source?: Entity;
  originals?: Entity[];
  recovered?: boolean;
};

export function JobResults({ action, ctx, close, completed }: {
  action: JobAction; completed?: number; ctx: Context; close: () => void;
}) {
  const {job, mode} = action;
  const [revision, retry] = useState(0);
  const [query, setQuery] = useState("");
  const live = mode === "apps" || mode === "preview";
  const state = useLoad<Details>("job-details?job=" + job + (mode === "repeat" ? "&edit=1" : ""), revision + (live ? completed || 0 : 0));
  const data = state.data;
  const items = useMemo(() => creativeFiles(data?.images || []),[data?.images]);
  const title = { apps: "Выберите приложение", repeat: "Повторить задание", download: "Скачать результаты", preview: "Просмотр результатов" }[mode];
  if (!data) return (
    <Modal title={title} close={close}>
      <div className="form-body">
        <Loading error={state.error} />
        {state.error && <button onClick={() => retry(n => n+1)}>{tr("Повторить загрузку")}</button>}
      </div>
    </Modal>
  );
  if (mode === "repeat" && data.settings) {
    return <Generation originals={data.originals} type="automation" ctx={ctx} close={close}
      repeatSettings={data.settings} source={data.source} selectedRows={data.apps}
      batchNotice={data.recovered
        ? tr("Настройки восстановлены из истории. Проверьте референсы и параметры перед запуском.")
        : tr("Будет создано новое задание. Исходные результаты сохранятся.")} />;
  }
  if (mode === "apps") {
    const groups = new Map<string,Details["images"]>();
    for (const item of data.images) {
      if (!groups.has(item.app_id)) groups.set(item.app_id, []);
      groups.get(item.app_id)!.push(item);
    }
    const visible = data.apps.filter(app => (app.name+" "+app.package).toLowerCase().includes(query.trim().toLowerCase()));
    return (
    <Modal title={title} close={close}>
      <div className="job-app-list">
        {data.apps.length > 6 && <input type="search" value={query} onChange={event => setQuery(event.target.value)}
          aria-label={tr("Поиск по названию или package ID")} placeholder={tr("Поиск по названию или package ID")}/>}
        {!visible.length && <p className="inset" role="status">{tr("Нет совпадений")}</p>}
        {visible.map(app => {
          const images = groups.get(app.id) || [];
          const thumb = images.find(i => i.kind === "icon") || images[0];
          return <button key={app.id} onClick={() => {
            close();
            (ctx.navigate ?? nav)("application/" + app.id + "/" + (action.destination || "creative"));
          }}>
            {thumb ? <img alt="" src={fileUrl(thumb.id,true)} width="40" height="40"/> : <span className="job-initial">{app.name.slice(0,1)}</span>}
            <span><b>{app.name}</b><small><bdi translate="no">{isTemporaryPackage(app.package) ? tr("Без ID") : app.package}</bdi></small></span>
            {!!data.images.length && <span className="job-image-count">{tr("Файлов")} · {images.length}</span>}
            <ArrowUpRight size={16} aria-hidden />
          </button>;
        })}
      </div>
    </Modal>
  );
  }
  if (!items.length) return <Modal title={title} close={close}><p className="inset">{tr("В задании пока нет готовых изображений.")}</p></Modal>;
  return mode === "download"
    ? <DownloadResults items={items} close={close} job={job} />
    : <Preview items={items} initial={action.image} close={close} />;
}

type Items = ReturnType<typeof creativeFiles>;
function Preview({ items, initial, close }: { items: Items; initial?: string; close: () => void }) {
  const [selected, setSelected] = useState(initial);
  const index = Math.max(0,items.findIndex(i => i.id === selected));
  const [failed, setFailed] = useState("");
  const pointer = useRef<{x:number;y:number} | null>(null);
  const item = items[index];
  const count = items.length;
  const move = (step: number) => setSelected(items[(index+step+count)%count].id);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      let next;
      if (event.key === "Home") next = 0;
      else if (event.key === "End") next = count-1;
      else if (event.key === "ArrowLeft") next = (index-1+count)%count;
      else if (event.key === "ArrowRight") next = (index+1)%count;
      else return;
      event.preventDefault();
      setSelected(items[next].id);
    };
    window.addEventListener("keydown",key);
    return () => window.removeEventListener("keydown",key);
  },[count,items,index]);
  return (
    <Modal title={item.app || item.name} close={close} lightbox>
      <div className="lightbox-body job-viewer"
        onTouchStart={e => {
          const start = e.touches[0];
          pointer.current = e.touches.length === 1 ? { x:start.clientX,y:start.clientY } : null;
        }}
        onTouchCancel={() => {pointer.current = null;}}
        onTouchEnd={e => {
          const start = pointer.current;
          pointer.current = null;
          if (!start) return;
          const dx = e.changedTouches[0].clientX - start.x;
          const dy = e.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)*1.5) move(dx < 0 ? 1 : -1);
        }}>
        {failed === item.id ? <div className="viewer-failed" role="alert">
          <p>{tr("Не удалось загрузить изображение")}</p>
          <button onClick={() => setFailed("")}>{tr("Повторить загрузку")}</button>
        </div> :
          <img key={item.id} alt={item.name} src={fileUrl(item.id)} onError={() => setFailed(item.id)} />}
        <div className="viewer-controls">
          {count > 1 && <button aria-label={tr("Предыдущее изображение")} onClick={() => move(-1)}><ChevronLeft size={18}/></button>}
          <span aria-live="polite" aria-atomic="true">
            <span translate="no" title={item.file}>{item.file}</span>
            <small>{index+1} / {count}</small>
          </span>
          {count > 1 && <button aria-label={tr("Следующее изображение")} onClick={() => move(1)}><ChevronRight size={18}/></button>}
          <a className="button" aria-label={tr("Скачать изображение")} href={fileUrl(item.id)} download={item.file}><Download size={17}/></a>
        </div>
        <BrandOrigin value={item.preparation} />
      </div>
    </Modal>
  );
}

function DownloadResults({items, job, close}: {items:Items; job:string; close:()=>void}) {
  const [picked, setPicked] = useState(() => new Set(items.map(v => v.id)));
  const [scope,setScope] = useState("");
  const apps = useMemo(() => [...new Map(items.map(item => [item.package,item.app]))], [items]);
  const [aliases,setAliases] = useState<Record<string,string>>({});
  const missing = apps.filter(([id]) => (!scope || scope === id) && isTemporaryPackage(id));
  const {items:visible,error:invalid} = useMemo(() => archiveNames(
    scope ? items.filter(item => item.package === scope) : items, aliases,
  ),[items,scope,aliases]);
  const groups = useMemo(() => {
    const folders = new Map<string, Items>();
    for (const item of visible) {
      const folder = item.path.split("/")[0];
      if (!folders.has(folder)) folders.set(folder,[]);
      folders.get(folder)!.push(item);
    }
    return [...folders].map(([name,rows]) => ({ name, rows:rows.sort((a,b) => a.package.localeCompare(b.package)) }));
  },[visible]);
  const selected = visible.filter(item=>picked.has(item.id));
  const [busy, setBusy] = useState(false);
  const [complete,setComplete] = useState(0);
  const [error,setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const all = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (all.current) all.current.indeterminate = selected.length > 0 && selected.length < visible.length;
  }, [visible.length,selected.length]);
  useEffect(() => () => controller.current?.abort(), []);
  function select(rows: Items, on:boolean) {
    setPicked(prev => {
      const next = new Set(prev);
      for (const row of rows) { if (on) next.add(row.id); else next.delete(row.id); }
      return next;
    });
  }
  async function save() {
    if (busy || invalid || !selected.length || controller.current) return;
    const ctl = new AbortController();
    controller.current = ctl;
    setBusy(true);
    setComplete(0);
    setError("");
    try {
      await downloadCreatives(selected, "NeurCreo_" + job.slice(0,8), true, ctl.signal,setComplete);
      if (!ctl.signal.aborted) close();
    } catch (e) {
      if (!ctl.signal.aborted) setError((e as Error).message);
    } finally { controller.current = null; setBusy(false); }
  }
  return <Modal title="Скачать результаты" close={close}>
    <div className="job-download">
      {apps.length > 1 && <label className="download-scope">{tr("Скачать для")}
        <select value={scope} disabled={busy} onChange={e=>{setScope(e.target.value); setError("");}}>
          <option value="">{tr("Все приложения")} · {apps.length}</option>
          {apps.map(([id,name])=><option key={id} value={id}>{name} · {isTemporaryPackage(id) ? tr("Без ID") : id}</option>)}
        </select>
      </label>}
      {!!missing.length && <details className="archive-ids">
        <summary>{tr("Временные ID")} · {missing.length} · {tr("Указать для ZIP")}</summary>
        <small>{tr("Изменения затронут только имена файлов. Пустое поле оставит временный ID.")}</small>
        {missing.map(([id,name])=><label key={id}>{name}
          <input value={aliases[id] || ""} disabled={busy} maxLength={220} placeholder="com.example.app"
            autoComplete="off" autoCapitalize="none" spellCheck={false}
            onChange={event=>setAliases({...aliases,[id]:event.target.value})}/>
        </label>)}
      </details>}
      <label className="check"><input ref={all} type="checkbox" checked={selected.length===visible.length}
        disabled={busy} onChange={e => select(visible,e.target.checked)}/>{tr("Выбрать все")}</label>
      <div className="file-choices">
        {groups.map(({name,rows}) => {
          const count = rows.filter(r => picked.has(r.id)).length;
          return <fieldset key={name}>
            <legend><label className="check"><input type="checkbox" disabled={busy}
              ref={el => { if(el) el.indeterminate = count > 0 && count < rows.length; }}
              checked={count === rows.length} onChange={e => select(rows,e.target.checked)}/>
              {tr(name)} <small>{count} / {rows.length}</small></label></legend>
            {rows.map(item =>
              <label className="file-choice" key={item.id}>
                <input type="checkbox" checked={picked.has(item.id)} disabled={busy}
                  onChange={e => select([item],e.target.checked)}/>
                <img src={fileUrl(item.id,true)} loading="lazy" alt="" width="42" height="42" />
                <span translate="no">{item.file}</span>
              </label>)}
          </fieldset>;
        })}
      </div>
      {busy && <div role="status" className="zip-progress">
        <progress value={complete} max={selected.length} aria-label={tr("Загрузка файлов")}/>
        <span>{complete === selected.length ? tr("Собираем ZIP…") : complete + " / " + selected.length}</span>
      </div>}
      {(invalid || error) && <p className="alert" role="alert">{invalid ? tr(invalid) : error}</p>}
      <div className="form-actions">
        <button onClick={close}>{tr("Отмена")}</button>
        <button className="primary" onClick={save} disabled={busy || !!invalid || !selected.length}>
          <FileArchive size={16}/>{busy ? tr("Готовим…") : tr("Скачать ZIP") + " · " + selected.length}
        </button>
      </div>
    </div>
  </Modal>;
}

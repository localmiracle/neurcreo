export type CreativeFile = {
  id: string;
  kind: string;
  app: string;
  package: string;
  name: string;
  mime: string;
  preparation?: unknown;
};
const folders: Record<string,string> = {
  icon: "Иконки", banner: "Баннеры", mockup: "Мокапы", screenshot: "Скриншоты",
  logo: "Логотипы", reference: "Референсы",
};
export function creativeName(kind: string, appPackage: string, n: number, ext: string) {
  const type = /^[a-z]+$/.test(kind) ? kind : "creative";
  const key = appPackage.replace(/[^A-Za-z0-9._]/g, "_").slice(0,220);
  return type + n + "_" + key + "." + ext;
}

export function filePart(value: string) {
  return Array.from(value.normalize("NFC").replace(/[<>:"/\\|?*\u0000-\u001f]+/g, "_")
    .replace(/\s+/g, " ").trim().replace(/^\.+|\.+$/g, "")).slice(0, 65).join("") || "Креатив";
}

export function creativeFiles(items: CreativeFile[]) {
  const count = new Map<string, number>();
  return items.map(item => {
    const folder = folders[item.kind] || "Креативы";
    const key = item.kind + ":" + item.package.toLowerCase();
    const n = (count.get(key) || 0) + 1;
    count.set(key, n);
    const ext = /jpe?g/i.test(item.mime) ? "jpg" : /webp/i.test(item.mime) ? "webp" : "png";
    const file = creativeName(item.kind, item.package, n, ext);
    return { ...item, file, path: folder + "/" + file };
  });
}

export function archiveNames(items: ReturnType<typeof creativeFiles>, aliases: Record<string,string>) {
  const keys = new Set<string>();
  for (const id of new Set(items.map(item => item.package))) {
    const key = aliases[id]?.trim() || id;
    if (!/^[a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*)+$/.test(key) || key.length > 220)
      return {error:"Проверьте package ID. Пример — com.example.app", items};
    if (keys.has(key.toLowerCase())) return {error:"У приложений совпадают package ID", items};
    keys.add(key.toLowerCase());
  }
  return {error:"",items: items.map(item => {
    const id = aliases[item.package]?.trim();
    if (!id) return item;
    const file = item.file.replace("_"+item.package+".","_"+id+".");
    return {...item,file,path:item.path.split("/")[0]+"/"+file};
  })};
}

// Four requests keep small thumbnails and controls responsive on large jobs.
// Slots preserve input order even when the last response arrives first.
export async function collectOriginals(
  selected: ReturnType<typeof creativeFiles>, signal?: AbortSignal,
  onProgress?: (complete: number) => void,
) {
  const group = new AbortController();
  const cancel = () => group.abort();
  signal?.throwIfAborted();
  signal?.addEventListener("abort", cancel, {once:true});
  const data = new Array<ArrayBuffer>(selected.length);
  let next = 0, complete = 0;
  async function load() {
    while (next < selected.length) {
      group.signal.throwIfAborted();
      const index = next++;
      const item = selected[index];
      try {
        const response = await fetch("/api/file?id=" + encodeURIComponent(item.id),
          { credentials: "same-origin", signal:group.signal });
        if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) throw Error();
        data[index] = await response.arrayBuffer();
        if (!data[index].byteLength) throw Error();
      } catch (error) {
        if (group.signal.aborted) throw error;
        throw Error("Не удалось скачать «" + item.file + "». Повторите загрузку.");
      }
      onProgress?.(++complete);
    }
  }
  try {
    await Promise.all(Array.from({length:Math.min(4, selected.length)},load));
    return data;
  } catch (error) {
    cancel();
    throw error;
  } finally { signal?.removeEventListener("abort",cancel); }
}

// Keep the original bytes and numbering when only a subset is selected.
export async function downloadCreatives(
  selected: ReturnType<typeof creativeFiles>,
  title: string,
  alwaysZip = false,
  signal?: AbortSignal,
  onProgress?: (complete: number) => void,
) {
  if (!selected.length) return;
  const zipped = alwaysZip || selected.length > 1;
  const bundle = zipped ? new (await import("jszip")).default() : null;
  const data = await collectOriginals(selected, signal, onProgress);
  if (signal?.aborted) return;
  let blob: Blob;
  if (bundle) {
    selected.forEach((item,index) => bundle.file(item.path,data[index],{createFolders:false}));
    blob = await bundle.generateAsync({ type: "blob", streamFiles:true });
  } else blob = new Blob(data, {type:selected[0].mime});
  if (!blob || signal?.aborted) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = bundle ? filePart(title) + ".zip" : selected[0].file;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

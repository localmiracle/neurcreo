import test from "node:test";
import assert from "node:assert/strict";
import { collectOriginals, creativeFiles } from "../lib/creative-files";
import { ageNote, isTemporaryPackage, packageCount, withNotice, withoutNotice } from "../lib/listing-options";

test("Имена в архиве сохраняют приложение, тип и номер без путей и перезаписи", () => {
  const app = "TEST";
  const items = creativeFiles(["icon","icon","banner","mockup"].map((kind,i) =>
    ({kind, app, package:"com.asdad.asdsad", id:String(i), name:"result", mime:i===3?"image/jpeg":"image/png"})));
  assert.deepEqual(items.map(i => i.path), [
    "Иконки/icon1_com.asdad.asdsad.png", "Иконки/icon2_com.asdad.asdsad.png",
    "Баннеры/banner1_com.asdad.asdsad.png", "Мокапы/mockup1_com.asdad.asdsad.jpg",
  ]);
});
test("Package ID проверяется с точками, с учётом регистра и границ идентификатора", () => {
  const key="com.asdad.asdsad";
  assert.equal(packageCount("ID com.asdad.asdsad. Код (com.asdad.asdsad)",key),2);
  assert.equal(packageCount("Xcom.asdad.asdsad com.asdad.asdsad.other com.asdad.asdsadX comXasdadXasdsad COM.asdad.asdsad",key),0);
});
test("Предупреждение добавляется один раз и учитывает язык", () => {
  assert.equal(withNotice(withNotice("Text",ageNote("en-US")),ageNote("en-US")), "Text\n\n18+. For adults only.");
  assert.equal(ageNote("hi-IN"),"18+");
  assert.equal(withNotice("Test",""),"Test");
});

test("Проверка отличает временные ID, границы слов и повторные подписи", () => {
  const pkg = "studio.neurcreo.draft.product";
  assert.equal(isTemporaryPackage(pkg),false);
  assert.equal(isTemporaryPackage("studio.neurcreo.draft.p" + "0a".repeat(12)),true);
  assert.equal(packageCount("А"+pkg+" "+pkg+"Б («"+pkg+"»).",pkg),1);
  assert.equal(withoutNotice("Оценка 18+","18+"),"Оценка 18+");
  assert.equal(withNotice("Text\n\n18+\n\n18+","18+"),"Text\n\n18+");
});

test("Загрузка ограничивает параллелизм, сохраняет порядок и останавливается по отмене", async t => {
  const items = creativeFiles(Array.from({length:48},(_,i) => ({
    id:String(i), kind:"icon", package:"com.test.test", name:"TEST", app:"TEST", mime:"image/png",
  })));
  let active=0, peak=0;
  const progress:number[]=[];
  t.mock.method(globalThis,"fetch",async (url:string, init:RequestInit) => {
    const id = Number(url.split("=")[1]);
    active++;
    peak=Math.max(peak,active);
    await new Promise(resolve=>setTimeout(resolve, id%3));
    active--;
    init.signal?.throwIfAborted();
    return new Response(new Uint8Array([id]),{headers:{"Content-Type":"image/png"}});
  });
  const result = await collectOriginals(items,undefined,i=>progress.push(i));
  assert.equal(peak,4);
  assert.deepEqual(result.map(b=>new Uint8Array(b)[0]),items.map(i=>Number(i.id)));
  assert.deepEqual(progress,items.map((_,i)=>i+1));
  const stop = new AbortController();
  await assert.rejects(collectOriginals(items,stop.signal,()=>stop.abort()),{name:"AbortError"});
});

test("Ошибочный ответ не попадает в архив под видом картинки", async t => {
  t.mock.method(globalThis,"fetch", async () => new Response("TEST",{status:404}));
  const items=creativeFiles([{id:"1",kind:"icon",package:"com.test.test",name:"TEST",app:"TEST",mime:"image/png"}]);
  await assert.rejects(collectOriginals(items), /icon1_com.test.test.png/);
});

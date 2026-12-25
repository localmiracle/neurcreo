import {test, expect, type Locator} from "@playwright/test";
import {randomUUID} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import sharp from "sharp";

const sizes = [[1920,1080],[1440,900],[1280,800],[1024,768],[390,844]];

test("Результаты пакета, выбор приложения, ZIP и повтор с редактированием", async ({page}) => {
  test.setTimeout(150000);
  const post = async (endpoint:string, data:unknown) => {
    const response=await page.request.post("/api/"+endpoint,{data,headers:{"X-Studio-Request":"1"}});
    expect(response.status(),await response.text()).toBe(200);
    return response.json();
  };
  const id=randomUUID().slice(0,8);
  await post("register",{name:"TEST дизайнер",email:id+"@example.invalid",password:"TEST-only-password-456",organization:"TEST export "+id});
  await post("integrations",{provider:"openai",key:"TEST-only",imageModel:"fixture-image",textModel:"fixture-text"});
  const brand=await post("brands",{name:"TEST "+id,profile:{intents:"Найти прогулку"}});
  const apps: {id:string;name:string;package:string}[]=[];
  for(const [name,pkg] of [["Лес","com.asdad.asdsad"],["TEST River — Flussufer und natürliche Wasserwege am Abend","com.test.river"]]){
    apps.push(await post("applications",{name,package:pkg,brand_id:brand.id,facts:"Карта прогулок",locales:["ru-RU"]}));
  }
  const job=await post("jobs",{apps:apps.map(a=>a.id),provider:"openai",types:["icon","banner"],
    scene:{motifs:["gift"],byApp:{[apps[0].id]:{motifs:["tiger"],country:"MX"}}},
    count:3,prompt:"TEST светлая карта",strength:57,useBrandRefs:false,review:true,
    creativeTextLocale:"ru-RU",requestKey:randomUUID()});
  const fixture=`
    import sharp from "sharp";
    import {processOne} from "./server/jobs.ts";
    import {db} from "./server/db.ts";
    const pixels = await sharp("public/art/atlas-ridge.webp").resize(800,800).png().toBuffer();
    let fail = process.env.TEST_REPAIR!=="yes";
    globalThis.fetch=async (target,init)=>{
      if(init.headers.Authorization!=="Bearer TEST-only" || !String(target).endsWith("/images/generations")) throw Error("Unexpected fixture request");
      if(fail && JSON.parse(init.body).size==="1536x1024"){
        fail=false;
        return Response.json({error:{param:"prompt",message:"TEST_PRIVATE"}},{status:400});
      }
      return Response.json({data:[{b64_json:pixels.toString("base64")}]});
    };
    await db.unsafe("update tasks set created_at='1990-01-01' where job_id=$1",[process.env.RESULT_JOB]);
    for(let i=0;i<(process.env.TEST_REPAIR==="yes"?1:12);i++)if(!await processOne())throw Error("Missing task");
    await db.end();
  `;
  execFileSync(process.execPath,["--import","tsx","--input-type=module","-e",fixture],{
    env:{...process.env,RESULT_JOB:job.id},timeout:60000});
  const captures=process.env.MOCKUP_CAPTURES;
  const capture=async (tag:string,target:Locator)=>{
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      await target.waitFor();
      if(tag==="remove-creatives" || tag==="creative-strength") {
        const control=tag==="remove-creatives" ? target : page.getByRole("slider",{name:/Закрытие логотипа/});
        await control.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      }
      if(tag === "jobs"){
        await expect(btn("Скачать")).toBeInViewport({ratio:0.99});
        await expect(btn("Галерея")).toBeInViewport({ratio:0.99});
        await expect(btn("Повторить")).toBeInViewport({ratio:0.99});
      }
      await page.evaluate(async () => {await document.fonts.ready; await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await target.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
      if(captures)await page.screenshot({path:path.join(captures,tag+"-"+width+".png")});
    }
    await page.setViewportSize({width:1440,height:900});
  };
  await page.goto("/#automation");
  await page.getByRole("button",{name:"Закрыть тур",exact:true}).click();
  const row=page.locator(".jobs-table tbody tr").first();
  const btn=(name:string)=>row.getByRole("button",{name,exact:true});
  await expect(row).toContainText("11 / 12");
  const problem = row.locator(".job-issue");
  await expect(problem).toContainText("Feature Graphic");
  await expect(problem).toContainText("Проверьте текст");
  await expect(row).not.toContainText("TEST_PRIVATE");
  await capture("failed-image",page.locator(".jobs-table"));
  await problem.press("Enter");
  const history=page.getByRole("dialog",{name:"История задания"});
  await expect(history.locator("details").first().locator(".alert")).toContainText("HTTP 400");
  await page.keyboard.press("Escape");
  const retryResponse = page.waitForResponse(r=>r.url().endsWith("/api/job-action"));
  await btn("Повторить ошибки").click();
  expect((await retryResponse).ok()).toBe(true);
  execFileSync(process.execPath,["--import","tsx","--input-type=module","-e",fixture],{
    env:{...process.env,RESULT_JOB:job.id,TEST_REPAIR:"yes"},timeout:60000});
  await page.reload();
  await expect(row).toContainText("12 / 12");
  await expect(problem).toHaveCount(0);
  await expect(row.locator(".job-preview")).toHaveCount(8);
  await expect(row.locator(".job-preview-more")).toHaveText("+4");
  const compact = (await (await page.request.get("/api/jobs?compact=1")).json()).items[0];
  expect(compact.preview_count).toBe(12);
  expect(compact.previews).toHaveLength(9);
  await row.locator(".job-preview-more").click();
  await expect(page.locator(".viewer-controls small")).toHaveText("9 / 12");
  await page.keyboard.press("Home");
  await expect(page.locator(".viewer-controls small")).toHaveText("1 / 12");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".viewer-controls small")).toHaveText("12 / 12");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".viewer-controls small")).toHaveText("1 / 12");
  await page.keyboard.press("End");
  await expect(page.locator(".viewer-controls small")).toHaveText("12 / 12");
  await page.keyboard.press("Escape");
  await capture("jobs",page.locator(".jobs-table").locator("..").locator(".."));
  const dialog=page.getByRole("dialog");
  const thumb=row.locator(".job-preview").first();
  const originalId=await thumb.locator("img").evaluate((img:HTMLImageElement)=>new URL(img.src).searchParams.get("id"));
  const failOne = async () => page.route(/\/api\/file\?id=[a-f0-9-]+$/,route=>route.fulfill({status:503,body:"TEST unavailable"}),{times:1});
  await failOne();
  await thumb.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText("Не удалось загрузить изображение");
  await dialog.getByRole("button",{name:"Повторить загрузку"}).click();
  const viewer=page.locator(".job-viewer");
  const imageId=()=>viewer.locator("img").evaluate((img:HTMLImageElement)=>new URL(img.src).searchParams.get("id"));
  expect(await imageId()).toBe(originalId);
  await expect(viewer.locator("small")).toHaveText("1 / 12");
  await page.keyboard.press("ArrowRight");
  await expect.poll(imageId).not.toBe(originalId);
  await dialog.getByRole("button",{name:"Предыдущее изображение"}).click();
  await expect.poll(imageId).toBe(originalId);
  await viewer.locator("img").evaluate((img:HTMLImageElement)=>img.decode());
  await expect(viewer.locator(".brand-note")).toContainText("Дизайн по названию: фирменный стиль не найден");
  await expect(viewer.locator(".brand-note")).toContainText("Поиск недоступен");
  await capture("preview-list",dialog);
  await viewer.dispatchEvent("touchstart",{touches:[{identifier:1,clientX:240,clientY:100}]});
  await viewer.dispatchEvent("touchend",{changedTouches:[{identifier:1,clientX:56,clientY:102}]});
  await expect.poll(imageId).not.toBe(originalId);
  await page.keyboard.press("Escape");
  await expect(thumb).toBeFocused();
  await btn("Галерея").click();
  await expect(dialog.locator(".job-app-list button")).toHaveCount(2);
  await capture("pick-app",dialog);
  await dialog.getByRole("button",{name:/com.test.river/}).click();
  await expect(page).toHaveURL("/#application/"+apps[1].id+"/creative");
  await expect(page.locator(".gallery-list li")).toHaveCount(6);
  await page.goto("/#automation");
  await btn("Скачать").click();
  await expect(dialog.locator(".file-choice")).toHaveCount(12);
  const scope = dialog.getByRole("combobox",{name:/Скачать для/});
  await scope.selectOption("com.test.river");
  await expect(dialog.locator(".file-choice")).toHaveCount(6);
  await expect(dialog.getByRole("button",{name:"Скачать ZIP · 6"})).toBeEnabled();
  await expect(dialog.locator(".file-choice").first()).toContainText("com.test.river");
  await scope.selectOption("");
  await expect(dialog.locator(".file-choice")).toHaveCount(12);
  await dialog.getByLabel("Выбрать все").uncheck();
  await expect(dialog.getByRole("button",{name:/Скачать ZIP/})).toBeDisabled();
  const paths=["icon1_com.asdad.asdsad.png","icon2_com.asdad.asdsad.png","banner1_com.test.river.png"];
  for(const name of paths) await dialog.getByRole("checkbox",{name,exact:true}).check();
  await capture("archive",dialog);
  await failOne();
  await dialog.getByRole("button",{name:"Скачать ZIP · 3"}).click();
  await expect(dialog.getByRole("alert")).toContainText("Не удалось скачать");
  await expect(dialog.locator(".file-choice input:checked")).toHaveCount(3);
  const [download]=await Promise.all([page.waitForEvent("download"),dialog.getByRole("button",{name:"Скачать ZIP · 3"}).click()]);
  const zip=await JSZip.loadAsync(await readFile(await download.path()),{checkCRC32:true});
  expect(Object.keys(zip.files).sort()).toEqual(paths.map(name=>(name.startsWith("icon")?"Иконки/":"Баннеры/")+name).sort());
  for(const entry of Object.values(zip.files)){
    const info=await sharp(await entry.async("nodebuffer")).metadata();
    expect(info.format).toBe("png");
    expect(info.width).toBe(entry.name.startsWith("Иконки/")?512:1024);
  }
  // Large-batch fixture keeps the same original files and exercises the UI without paid calls.
  const fakeApps = Array.from({length:40}, (_,i) => ({
    ...apps[i%2],id:randomUUID(),name:"TEST "+String(i).padStart(2,"0")+" · Тестовая карта",
    package:i===0 ? "studio.neurcreo.draft.p"+"a".repeat(24) : "com.test.maps"+i,
  }));
  const batchRoute="**/api/job-details?job="+job.id;
  const thumbRoute=/\/api\/file\?id=[a-f0-9-]+&thumb=1$/;
  const thumbBytes = await (await page.request.get("/api/file?id="+originalId+"&thumb=1")).body();
  await page.route(thumbRoute,r=>r.fulfill({body:thumbBytes,contentType:"image/webp"}));
  await page.route(batchRoute,r=>r.fulfill({json:{
    apps:fakeApps,
    images:fakeApps.flatMap((app,i)=>Array.from({length:5},(_,k)=>({
      id:i===0 && k===0 ? originalId : randomUUID(),app:app.name,package:app.package,app_id:app.id,
      name:"TEST",kind:"icon",mime:"image/png",
    }))),
  }}));
  await page.getByRole("button",{name:"Сменить тему",exact:true}).filter({visible:true}).first().click();
  await btn("Галерея").click();
  const search = dialog.getByRole("searchbox");
  await search.fill("TEST UNKNOWN");
  await expect(dialog.getByRole("status")).toHaveText("Нет совпадений");
  await search.fill("com.test.maps39");
  await expect(dialog.locator(".job-app-list button")).toHaveCount(1);
  await search.fill("");
  await expect(dialog.locator(".job-app-list button")).toHaveCount(40);
  await capture("bulk-apps",dialog);
  await page.keyboard.press("Escape");
  await btn("Скачать").click();
  await expect(dialog.locator(".file-choice")).toHaveCount(200);
  await dialog.locator(".archive-ids summary").click();
  const alias=dialog.locator(".archive-ids input");
  await alias.fill("com.test.maps1");
  await expect(dialog.getByRole("alert")).toContainText("совпадают");
  await expect(dialog.getByRole("button",{name:/Скачать ZIP/})).toBeDisabled();
  await alias.fill("com.test.actual");
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await capture("bulk-download",dialog);
  await scope.selectOption(fakeApps[0].package);
  await dialog.getByLabel("Выбрать все").uncheck();
  await dialog.getByRole("checkbox",{name:"icon1_com.test.actual.png",exact:true}).check();
  const [single] = await Promise.all([page.waitForEvent("download"),dialog.getByRole("button",{name:"Скачать ZIP · 1",exact:true}).click()]);
  const one=await JSZip.loadAsync(await readFile(await single.path()),{checkCRC32:true});
  expect(Object.keys(one.files)).toEqual(["Иконки/icon1_com.test.actual.png"]);
  await page.unroute(batchRoute);
  await page.unroute(thumbRoute);
  await page.getByRole("button",{name:"Сменить тему",exact:true}).filter({visible:true}).first().click();
  await btn("Повторить").click();
  await expect(dialog.getByRole("spinbutton",{name:"Вариантов на материал"})).toHaveValue("3");
  const prompt=dialog.locator("textarea[name=prompt]");
  await expect(prompt).toHaveValue("TEST светлая карта");
  await expect(dialog.locator(".repeat-apps input:checked")).toHaveCount(2);
  await expect(dialog.locator("input[name=review]")).toBeChecked();
  await expect(dialog.getByRole("combobox",{name:"Язык текста на креативе"})).toHaveValue("ru-RU");
  expect((await (await page.request.get("/api/jobs")).json()).items).toHaveLength(1);
  await capture("repeat",dialog);
  const scene=dialog.locator(".scene-options");
  await scene.locator("summary").click();
  await expect(scene.getByLabel("Подарок")).toBeChecked();
  const target=scene.getByLabel("Для кого настроить сюжет");
  await target.selectOption(apps[0].id);
  await expect(scene.getByLabel("Тигр")).toBeChecked();
  await expect(scene.getByLabel("Страна для оформления")).toHaveValue("MX");
  await scene.getByLabel("Кости").check();
  await capture("repeat-scene",dialog);
  await target.selectOption(apps[1].id);
  await expect(scene.getByLabel("Подарок")).toBeChecked();
  await scene.getByLabel("Лётчица").check();
  await scene.getByRole("button",{name:"Вернуть сюжет партии"}).click();
  await expect(scene.getByLabel("Лётчица")).not.toBeChecked();
  await prompt.fill("TEST повтор");
  const queued=page.waitForResponse(r=>r.request().method()==="POST" && r.url().endsWith("/api/jobs"));
  await dialog.getByRole("button",{name:"Запустить",exact:true}).click();
  const response=await queued;
  expect(response.status(),await response.text()).toBe(200);
  const newJob=await response.json();
  expect(newJob.id).not.toEqual(job.id);
  expect(newJob.tasks).toBe(12);
  const items=(await (await page.request.get("/api/tasks?job="+newJob.id)).json()).items;
  for(const item of items){
    const art=JSON.parse(item.input.prompt).artDirection;
    if(item.app_id===apps[0].id){
      expect(art.subject).toMatch(/tiger/);
      if(item.kind==="banner") expect(art.subject).toMatch(/dice/);
    }else expect(art.subject).toMatch(/gift box/);
  }
  expect(response.request().postDataJSON().prompt).toBe("TEST повтор");
  const settings=await (await page.request.get("/api/job-details?edit=1&job="+job.id)).json();
  expect(settings.settings.prompt).toBe("TEST светлая карта");
  await page.goto("/#application/"+apps[0].id+"/aso");
  await page.getByRole("button",{name:"Генерировать",exact:true}).click();
  await expect(dialog.getByText("com.asdad.asdsad",{exact:true})).toBeVisible();
  const age=dialog.getByRole("checkbox",{name:"Добавить дисклеймер 18+"});
  await expect(age).not.toBeChecked();
  await age.check();
  await dialog.getByLabel(/Намерения пользователя/).fill("Найти маршрут");
  await dialog.getByLabel(/Текст дисклеймера/).fill("18+. Тест.");
  await capture("description",dialog);
  const metadata=page.waitForResponse(r=>r.request().method()==="POST" && r.url().endsWith("/api/jobs"));
  await dialog.getByRole("button",{name:"Запустить",exact:true}).click();
  const meta=await metadata;
  expect(meta.status()).toBe(200);
  const task=(await (await page.request.get("/api/tasks?job="+(await meta.json()).id)).json()).items[0];
  expect(task.input.disclaimer).toBe("18+. Тест.");
  expect(task.input.description.packageId).toBe("com.asdad.asdsad");
  expect(JSON.parse(task.input.prompt).userIntents).toEqual(["Найти прогулку","Найти маршрут"]);
  await page.goto("/#application/"+apps[0].id+"/aso/ru-RU");
  const editor = page.locator(".editor-grid form").first();
  const full = editor.getByLabel("Полное описание");
  const copy = "Приложение com.asdad.asdsad. Для поиска укажите com.asdad.asdsad.";
  await full.fill(copy);
  await expect(editor.locator(".package-count")).toContainText("2 / 2");
  const notice = editor.getByRole("checkbox",{name:"Добавить дисклеймер 18+"});
  await notice.check();
  await expect(full).toHaveValue(copy+"\n\n18+. Только для совершеннолетних.");
  await notice.uncheck();
  await expect(full).toHaveValue(copy);
  await page.goto("/#application/"+apps[1].id+"/creative");
  const cards=page.locator(".gallery-list li");
  await expect(cards).toHaveCount(6);
  const gallery = page.locator(".gallery-list");
  const iconCards = gallery.locator('li[data-kind="icon"]');
  const banners = gallery.locator('li[data-kind="banner"]');
  await expect(iconCards).toHaveCount(3);
  await expect(banners).toHaveCount(3);
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await iconCards.first().evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await page.evaluate(async()=>{ await document.fonts.ready; await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))); });
    const [left,right,last] = await iconCards.evaluateAll(nodes => nodes.map(n=>n.getBoundingClientRect().toJSON()));
    const fullWidth = await gallery.evaluate(el => el.getBoundingClientRect().width);
    expect(left.top).toBeCloseTo(right.top);
    expect(left.right).toBeLessThan(right.left);
    expect(right.width).toBeCloseTo(left.width,0);
    expect(last.width).toBeCloseTo(left.width,0);
    expect(last.top).toBeGreaterThan(left.top);
    expect(await banners.evaluateAll((nodes,w)=>nodes.every(n=>Math.abs(n.getBoundingClientRect().width-w)<1),fullWidth)).toBe(true);
    expect(await gallery.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    const preview=iconCards.first().locator(".preview-open");
    await preview.locator("img").evaluate((el:HTMLImageElement)=>el.decode());
    const box=await preview.boundingBox();
    expect(box!.width).toBeCloseTo(box!.height,0);
    if(captures)await page.screenshot({path:path.join(captures,"icon-pair-"+width+".png")});
  }
  await page.setViewportSize({width:1440,height:900});
  const firstIcon=iconCards.first().locator(".preview-open");
  await firstIcon.click();
  await expect(page.locator("dialog.lightbox img")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(firstIcon).toBeFocused();
  const checks=cards.getByRole("checkbox");
  const dropped=await cards.first().locator("img").first().evaluate((el:HTMLImageElement)=>new URL(el.src).searchParams.get("id"));
  await checks.first().check();
  await checks.nth(1).check();
  const del=page.getByRole("button",{name:"Удалить 2",exact:true});
  await del.scrollIntoViewIfNeeded();
  await capture("remove-creatives",page.locator(".gallery-toolbar"));
  page.once("dialog", dialog=>dialog.dismiss());
  await del.click();
  await expect(cards).toHaveCount(6);
  page.once("dialog", dialog=>dialog.accept());
  const deletion=page.waitForResponse(r=>r.request().method()==="POST" && r.url().endsWith("/api/delete-materials"));
  await del.click();
  expect((await deletion).status()).toBe(200);
  await expect(cards).toHaveCount(4);
  expect((await page.request.get("/api/file?id="+dropped)).status()).toBe(404);
  const filtered=await (await page.request.get("/api/job-details?job="+job.id)).json();
  expect(filtered.images).toHaveLength(10);
  expect(filtered.images.map((item:{id:string})=>item.id)).not.toContain(dropped);
  await page.getByRole("checkbox",{name:/Прикрыть логотип/}).check();
  await page.getByRole("checkbox",{name:/Стиль заглушки приложения/}).check();
  const mask=page.getByRole("slider",{name:/Закрытие логотипа/});
  await mask.press("ArrowRight");
  await expect(mask).toHaveValue("60");
  const strength=page.getByRole("slider",{name:/Сила заглушки/});
  await strength.press("ArrowRight");
  await expect(strength).toHaveValue("75");
  await mask.scrollIntoViewIfNeeded();
  await capture("creative-strength",page.locator(".workbench"));
});

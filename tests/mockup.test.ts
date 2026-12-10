import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { deviceSequence } from "../server/mockup-device";
import { backdropPrompt, composeMockups, conceptPrompt, frameInstruction } from "../server/mockup";

test("Модель получает отдельные запросы на цельный фон и на концепт интерфейса", () => {
  const product = { app: "Тропник", brand: "Тропник", facts: "Сохраняет маршруты", locale: "ru-RU" };
  assert.match(backdropPrompt(product), /one continuous cinematic panorama/);
  assert.match(conceptPrompt({ ...product, slide: { title: "Тропы рядом", focus: "Карта" } }), /screen itself, edge to edge/);
  assert.match(frameInstruction("icon", 512, 512), /512×512/);
  assert.match(frameInstruction("banner", 1024, 500), /1024×500/);
});

test("Три слайда образуют одну панораму, исходный экран помещается целиком, JPEG подходит по размеру", async () => {
  const art = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="864" height="512">
    <defs><linearGradient id="scene"><stop stop-color="#f33"/><stop offset="1" stop-color="#33f"/></linearGradient></defs>
    <rect width="864" height="512" fill="url(#scene)"/></svg>`)).png().toBuffer();
  const screen = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="216" height="480">
    <rect width="216" height="480" fill="#32673a"/>
    <rect x="55" y="12" width="106" height="24" fill="#ffff00"/>
    <rect x="55" y="444" width="106" height="24" fill="#00ffff"/>
  </svg>`)).png().toBuffer();
  const raw: Buffer[] = [];
  for await (const panel of composeMockups(art, [
    { title: "Карта маршрута", screen },
    { title: "Выбирай тропы", screen },
    { title: "Весь путь под рукой", screen },
  ])) {
    const { width, height, format, hasAlpha } = await sharp(panel).metadata();
    assert.deepEqual([width, height, format, hasAlpha], [1080, 1920, "jpeg", false]);
    assert.ok(panel.length < 8_000_000);
    raw.push(await sharp(panel).raw().toBuffer());
  }
  assert.equal(raw.length, 3);
  const at = (data: Buffer, x: number, y: number) => [...data.subarray((1080 * y + x) * 3, (1080 * y + x) * 3 + 3)];
  for (let i = 0; i < 2; i++) {
    for (const y of [100, 455, 900, 1480, 1900]) {
      const left = at(raw[i], 1079, y), right = at(raw[i + 1], 0, y);
      assert.ok(left.every((channel, c) => Math.abs(channel - right[c]) <= 4));
    }
  }
  for (const data of raw) {
    let yellow = 0, cyan = 0;
    for (let i = 0; i < data.length; i += 3) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r > 215 && g > 215 && b < 60) yellow++;
      if (r < 60 && g > 215 && b > 215) cyan++;
    }
    assert.ok(yellow > 120 && cyan > 120, "Верх и низ исходного экрана остались видимы");
  }
});

test("Горизонтальный исходник отклоняется", async () => {
  const wide = await sharp({ create: { width: 400, height: 200, channels: 3, background: "#211724" } }).png().toBuffer();
  await assert.rejects(composeMockups(wide, Array(3).fill({ title: "Карта", screen: wide })).next(), /вертикальный скриншот/);
});


test("Ракурсы различаются, дисплей и корпус помещаются в безопасную область", () => {
  for (const count of [3, 4, 5]) {
    const poses = deviceSequence(count);
    const alternate = deviceSequence(count, true);
    assert.notEqual(poses[0].id, alternate[0].id);
    assert.equal(new Set(poses.map((pose) => pose.id)).size, count);
    assert.equal(new Set(alternate.map((pose) => pose.id)).size, count);
    assert.equal(new Set(poses.map((pose) => pose.align)).size, 3);
    for (const pose of poses) {
      assert.ok(pose.left > 30 && pose.left + pose.width < 1050);
      assert.ok(pose.top > pose.titleTop + 165 && pose.top + pose.height < 1890);
      for (const [x, y] of pose.quad) {
        assert.ok(x > 30 && x < 1050 && y > 320 && y < 1890);
      }
    }
  }
});

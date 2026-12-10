import path from "node:path";
import sharp from "sharp";
import { check } from "./db";
import { mockupFrame } from "../lib/schema";
import poses from "../assets/mockup-device/poses.json";

export interface DevicePose {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  quad: number[][];
  screenRatio: number;
  corner: number;
  align: string;
  titleTop: number;
}

const art = path.join(process.cwd(), "assets", "mockup-device");
const byId = new Map(poses.map((pose) => [pose.id, pose]));
const sequence = {
  3: ["cover", "hero", "close"],
  4: ["cover", "angle", "hero", "tilt"],
  5: ["cover", "angle", "hero", "tilt", "close"],
};

const alternateSequence = {
  3: ["close", "tilt", "hero"],
  4: ["angle", "cover", "tilt", "hero"],
  5: ["close", "tilt", "hero", "angle", "cover"],
};

export function deviceSequence(count: number, alternate = false): DevicePose[] {
  const layouts = alternate ? alternateSequence : sequence;
  const ids = layouts[count as keyof typeof layouts];
  check(ids, 422, "Нужны 3–5 слайдов");
  return ids.map((id) => byId.get(id)!);
}

function projection(quad: number[][]) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = quad;
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const gx = (sx * dy2 - sy * dx2) / determinant;
  const gy = (dx1 * sy - dy1 * sx) / determinant;
  return {
    gx, gy, x0, y0,
    ax: x1 - x0 + gx * x1,
    bx: x3 - x0 + gy * x3,
    ay: y1 - y0 + gx * y1,
    by: y3 - y0 + gy * y3,
  };
}

async function projectScreen(source: Buffer, pose: DevicePose) {
  const rotated = await sharp(source, { limitInputPixels: 24_000_000 })
    .rotate().toBuffer({ resolveWithObject: true });
  check(rotated.info.height > rotated.info.width, 422, "Для мокапа нужен вертикальный скриншот");
  const tw = 840, th = Math.round(tw / pose.screenRatio);
  const texture = await sharp(rotated.data)
    .resize(tw, th, { fit: "contain", background: "#111119" })
    .flatten({ background: "#111119" }).toColourspace("srgb").removeAlpha()
    .raw().toBuffer();
  const { width, height, left, top } = pose;
  const result = Buffer.alloc(width * height * 4);
  const p = projection(pose.quad);
  const corner = pose.corner;
  const edgeScale = Math.hypot(pose.quad[1][0] - pose.quad[0][0], pose.quad[1][1] - pose.quad[0][1]);

  for (let y = 0; y < height; y++) {
    const py = y + top + .5;
    const c = p.ay - p.gx * py, d = p.by - p.gy * py, ry = py - p.y0;
    for (let x = 0; x < width; x++) {
      const px = x + left + .5;
      const a = p.ax - p.gx * px, b = p.bx - p.gy * px, rx = px - p.x0;
      const inv = 1 / (a * d - b * c);
      const u = (rx * d - b * ry) * inv, v = (a * ry - rx * c) * inv;
      if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
      const mx = Math.min(u, 1 - u), my = Math.min(v, 1 - v) / pose.screenRatio;
      const arcDistance = corner - Math.hypot(Math.max(0, corner - mx), Math.max(0, corner - my));
      const coverage = Math.min(1, Math.min(mx, my, arcDistance) * edgeScale);
      if (coverage <= 0) continue;
      const tx = u * (tw - 1), ty = v * (th - 1);
      const lx = Math.min(tw - 2, Math.floor(tx)), ly = Math.min(th - 2, Math.floor(ty));
      const fx = tx - lx, fy = ty - ly;
      const index = (ly * tw + lx) * 3, dest = (y * width + x) * 4;
      const edgeReflection = Math.max(0, 1 - 14 * mx) * .052;
      const surfaceLight = Math.max(0, 1 - 4.6 * Math.abs(u - v * .75 - .17)) * .037;
      const gloss = edgeReflection + surfaceLight;
      for (let channel = 0; channel < 3; channel++) {
        const i = index + channel;
        const upper = texture[i] * (1 - fx) + texture[i + 3] * fx;
        const lower = texture[i + tw * 3] * (1 - fx) + texture[i + tw * 3 + 3] * fx;
        result[dest + channel] = Math.round((upper * (1 - fy) + lower * fy) * (1 - gloss) + 243 * gloss);
      }
      result[dest + 3] = Math.round(coverage * 255);
    }
  }
  return sharp(result, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

async function deviceShadow(shell: Buffer, pose: DevicePose) {
  const [width, height] = mockupFrame;
  const top = pose.top + 13, left = pose.left - 4;
  const alpha = await sharp(shell).extractChannel(3)
    .extend({ left, right: width - left - pose.width, top, bottom: height - top - pose.height, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .blur(29).raw().toBuffer();
  for (let x = 0; x < width; x++) {
    const fade = Math.min(1, x / 43, (width - 1 - x) / 43) * .70;
    for (let y = 0; y < height; y++) alpha[y * width + x] *= fade;
  }
  return sharp({ create: { width, height, channels: 3, background: "#08070a" } })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } }).png().toBuffer();
}

export async function renderDevice(source: Buffer, pose: DevicePose) {
  const shell = await sharp(path.join(art, pose.id + ".webp")).png().toBuffer();
  const [screen, shadow] = await Promise.all([projectScreen(source, pose), deviceShadow(shell, pose)]);
  const body = await sharp(shell).composite([{ input: screen }]).png().toBuffer();
  return { body, shadow };
}

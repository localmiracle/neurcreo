// Regenerate the single device and its two aligned screen overlays with:
// node scripts/render-entry-art.mjs /path/to/391x800-iphone-15-pro-frame.png
// Free standard frame and usage terms: https://www.webmobilefirst.com/en/mockups/apple-iphone-15-pro-2023/
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const framePath = process.argv[2];
if (!framePath)
  throw new Error("Pass the original 391 × 800 transparent device frame.");
const frame = sharp(await readFile(framePath));
const dimensions = await frame.metadata();
if (dimensions.width !== 391 || dimensions.height !== 800)
  throw new Error("Unexpected bezel dimensions.");
const bezel = await frame.resize(782, 1600).png().toBuffer();
const photo =
  "data:image/png;base64," +
  (
    await sharp("public/art/atlas-ridge.webp").resize(786).png().toBuffer()
  ).toString("base64");
const ink = "#242a27",
  paper = "#f7f5ee",
  muted = "#626a60",
  orange = "#ce4d27";
const label = (x, y, words, size, weight = 450, color = ink, extra = "") =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${color}" ${extra}>${words}</text>`;
const line = (x1, y1, x2, y2, color, extra = "") =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" ${extra}/>`;
const circle = (x, y, r, color) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const rect = (x, y, w, h, r, fill) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const path = (d, stroke, width = 2, fill = "none", extra = "") =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const eyebrow = (x, y, s, c = muted) =>
  label(x, y, s, 11, 650, c, 'letter-spacing="1.6"');
const status = (c) =>
  label(32, 37, "9:41", 16, 700, c) +
  [0, 1, 2, 3]
    .map((i) => rect(298 + i * 4, 34 - i * 2.2, 3, 4 + i * 2.2, 1, c))
    .join("") +
  path("M319 29q7-6 14 0m-11 3q4-4 8 0m-5 3q1-1 2 0", c, 2.1) +
  `<rect x="340" y="25" width="21" height="11" rx="3.2" fill="none" stroke="${c}"/>` +
  rect(342, 27, 16, 7, 1.8, c) +
  rect(362, 28.5, 1.7, 4, 1, c);
const home = (c) => rect(141, 838, 111, 4, 2, c);
const back = (x, y, bg, c) =>
  circle(x, y, 19, bg) + path(`M${x + 4} ${y - 7}l-7 7 7 7`, c, 2.2);
const bookmark = (x, y, c) =>
  path(`M${x - 6} ${y - 8}h12v17l-6-4-6 4z`, c, 1.7);
const navigation = (x, y, c) =>
  path(`M${x - 8} ${y + 1}l17-10-7 18-3-7z`, c, 1.5, c);
const profile = [
  0.12, 0.17, 0.15, 0.24, 0.2, 0.27, 0.21, 0.31, 0.35, 0.31, 0.38, 0.55, 0.51,
  0.63, 0.72, 0.68, 0.8, 0.74, 0.83, 0.72, 0.63, 0.59, 0.66, 0.53, 0.6, 0.46,
  0.5, 0.37, 0.28, 0.31, 0.23,
];
function elevation(x, y, w, h, stroke, fill, grid) {
  const points = profile.map((v, i) => [
    x + (i * w) / (profile.length - 1),
    y + h - v * h,
  ]);
  const d = points
    .map(([a, b], i) => (i ? "L" : "M") + a.toFixed(1) + " " + b.toFixed(1))
    .join("");
  return (
    [0, 0.5, 1]
      .map((v) =>
        line(x, y + h * v, x + w, y + h * v, grid, 'stroke-dasharray="3 5"'),
      )
      .join("") +
    path(d + `L${x + w} ${y + h}H${x}Z`, "none", 0, fill) +
    path(d, stroke, 2.5)
  );
}
const gradient =
  '<defs><linearGradient id="photo-shade" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#101b20" stop-opacity=".27"/><stop offset=".43" stop-color="#101b20" stop-opacity=".02"/><stop offset="1" stop-color="#111b1c" stop-opacity=".87"/></linearGradient></defs>';
function overview() {
  return (
    rect(0, 0, 393, 852, 0, paper) +
    `<image href="${photo}" width="393" height="469" preserveAspectRatio="xMidYMid slice"/>` +
    gradient +
    rect(0, 0, 393, 469, 0, "url(#photo-shade)") +
    status("#fff") +
    back(41, 90, "#28302ddc", "#fff") +
    circle(351, 90, 19, "#28302ddc") +
    bookmark(351, 90, "white") +
    eyebrow(26, 326, "ШАМОНИ  /  АЛЬПЫ", "#f3e8d7") +
    label(24, 379, "Северный", 52, 710, "#fff", 'letter-spacing="-2.3"') +
    label(24, 433, "гребень", 55, 710, "#fff", 'letter-spacing="-2.6"') +
    eyebrow(26, 503, "ПАРАМЕТРЫ ТРОПЫ") +
    label(26, 545, "12,4", 34, 650) +
    label(99, 545, "км", 15, 480, muted) +
    label(26, 568, "Расстояние", 13, 480, muted) +
    line(143, 522, 143, 569, "#d6d8cd") +
    label(162, 545, "860", 34, 650) +
    label(225, 545, "м", 15, 480, muted) +
    label(162, 568, "Набор", 13, 480, muted) +
    line(264, 522, 264, 569, "#d6d8cd") +
    label(284, 545, "4:20", 32, 650) +
    label(284, 568, "В пути", 13, 480, muted) +
    line(26, 594, 367, 594, "#cdd1c6") +
    label(26, 625, "Профиль высот", 20, 620) +
    label(367, 625, "2 480 м", 13, 520, muted, 'text-anchor="end"') +
    elevation(27, 647, 339, 62, orange, "#eacbb5", "#c4c9ba") +
    label(27, 729, "0 км", 11, 500, muted) +
    label(366, 729, "12,4 км", 11, 500, muted, 'text-anchor="end"') +
    rect(24, 756, 345, 54, 17, ink) +
    navigation(107, 784, "#ffae7f") +
    label(128, 790, "Открыть карту", 18, 600, paper) +
    home(ink)
  );
}

// Offline shaded relief. The contours and the route are original illustrative cartography.
async function relief() {
  const w = 700,
    h = 1030,
    heights = new Float32Array(w * h),
    rgb = Buffer.alloc(w * h * 3);
  const ridge = (x, y, n) =>
    Math.abs(Math.sin(x * n + 0.63 * y * n + 1.3 * Math.sin(y * n * 0.7)));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = (x / w) * 3.1,
        b = (y / w) * 3.1;
      const u = a + 0.25 * Math.sin(2 * b) + 0.08 * Math.cos(6 * b),
        v = b + 0.25 * Math.cos(2 * a);
      heights[y * w + x] =
        0.54 * ridge(u, v, 1.5) +
        0.22 * ridge(v, -u, 3.1) +
        0.095 * ridge(u, v, 6.3) +
        0.038 * ridge(-v, u, 12.7) +
        0.012 * ridge(u, v, 25.2);
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        z = heights[i],
        dx =
          heights[y * w + Math.min(w - 1, x + 1)] -
          heights[y * w + Math.max(0, x - 1)],
        dy =
          heights[Math.min(h - 1, y + 1) * w + x] -
          heights[Math.max(0, y - 1) * w + x];
      const slope = Math.hypot(dx, dy),
        interval = 0.036,
        level = Math.round(z / interval);
      const contour = Math.max(
        0,
        1 -
          Math.abs(z - level * interval) /
            (slope * (level % 5 === 0 ? 0.65 : 0.42) + 0.0001),
      );
      const shade =
        Math.max(-38, Math.min(38, (-dx * 0.8 - dy * 0.6) * 2700)) -
        contour * (level % 5 === 0 ? 36 : 24);
      const high = Math.min(1, Math.max(0, (z - 0.16) * 1.4));
      [159 + high * 67, 179 + high * 42, 152 + high * 49].forEach((v, c) => {
        rgb[i * 3 + c] = Math.max(0, Math.min(255, v + shade));
      });
    }
  return (
    "data:image/png;base64," +
    (
      await sharp(rgb, { raw: { width: w, height: h, channels: 3 } })
        .png()
        .toBuffer()
    ).toString("base64")
  );
}
const track =
  "M57 488l17-18 14-5 3-14 15-5-6-12 17-6 5-16 16-2 10-20-3-14 12-9-5-9 12-13 17 5 8-12 16 3 6-9 17 1 10-14-7-15 17-7 9-15 17-4 12-15 20-5 2-15 13-15";
function mapPage(texture) {
  const stream =
    "M-10 430C56 433 54 472 103 484S198 490 225 526 194 569 249 604 330 596 412 649";
  return (
    rect(0, 0, 393, 852, 0, paper) +
    `<image href="${texture}" width="393" height="648" preserveAspectRatio="xMidYMid slice"/>` +
    path(stream, "#85b6c7", 3) +
    path(
      "M386 146C280 190 279 206 245 262S167 286 128 328 83 351 47 414 26 452-7 464",
      "#806f58",
      1.6,
      "none",
      'stroke-dasharray="5 4"',
    ) +
    label(
      29,
      234,
      "Северный гребень",
      13,
      580,
      "#666e58",
      'transform="rotate(-27 29 234)" letter-spacing="1"',
    ) +
    label(295, 195, "2 480", 11, 550, "#626651") +
    label(39, 512, "Приют", 12, 550, "#495548") +
    path(track, "#fff6d9", 8) +
    path(track, "#c74e28", 4) +
    circle(57, 488, 8, paper) +
    circle(57, 488, 4, ink) +
    circle(321, 228, 7, ink) +
    circle(321, 228, 3, paper) +
    circle(172, 351, 16, "#c462423d") +
    circle(172, 351, 9, "white") +
    circle(172, 351, 6, orange) +
    status(ink) +
    back(39, 90, paper, ink) +
    circle(352, 90, 19, paper) +
    navigation(352, 90, ink) +
    rect(0, 581, 393, 285, 28, paper) +
    rect(173, 593, 47, 4, 2, "#b4b8ab") +
    circle(31, 626, 4, orange) +
    eyebrow(45, 630, "НА МАРШРУТЕ") +
    label(24, 675, "К перевалу", 37, 650, ink, 'letter-spacing="-1.4"') +
    label(25, 705, "Следующая точка через 1,8 км", 17, 500, muted) +
    line(25, 730, 367, 730, "#c9cdbf") +
    label(25, 770, "6,8 км", 29, 630) +
    label(250, 770, "2 140 м", 29, 630) +
    label(26, 796, "Пройдено", 14, 480, muted) +
    label(250, 796, "Высота", 14, 480, muted) +
    home(ink)
  );
}
function journal(texture) {
  const fg = "#f6f2e6",
    secondary = "#abb6a8",
    base = "#1a2423",
    rust = "#ff9b64";
  return (
    rect(0, 0, 393, 852, 0, base) +
    status(fg) +
    back(40, 90, "#35403c", fg) +
    eyebrow(75, 95, "ДНЕВНИК ПОХОДОВ", secondary) +
    label(24, 166, "Северный", 44, 650, fg, 'letter-spacing="-1.7"') +
    label(24, 214, "гребень", 46, 650, fg, 'letter-spacing="-1.8"') +
    `<defs><clipPath id="map-strip"><rect x="24" y="242" width="345" height="180" rx="18"/></clipPath></defs><g clip-path="url(#map-strip)"><image href="${texture}" x="24" y="242" width="345" height="180" preserveAspectRatio="xMidYMid slice"/>` +
    rect(24, 242, 345, 180, 0, "#182a24ce") +
    `<g transform="translate(78 100) scale(.62)">` +
    path(track, rust, 5) +
    circle(57, 488, 6, fg) +
    circle(321, 228, 6, rust) +
    "</g></g>" +
    eyebrow(24, 465, "ИТОГИ ПОХОДА", secondary) +
    label(20, 545, "12,4", 86, 620, fg, 'letter-spacing="-5"') +
    label(197, 542, "км", 29, 500, secondary) +
    line(25, 571, 367, 571, "#46504b") +
    label(25, 616, "4 ч 20 мин", 25, 580, fg) +
    label(235, 616, "↑ 860 м", 25, 580, fg) +
    label(26, 642, "В движении", 14, 450, secondary) +
    label(236, 642, "Набор высоты", 14, 450, secondary) +
    line(25, 669, 367, 669, "#46504b") +
    label(25, 703, "Перепад высот", 18, 570, fg) +
    elevation(25, 725, 343, 65, rust, "#583d31", "#566057") +
    home(fg)
  );
}

const texture = await relief();
const screens = {
  trail: overview(),
  map: mapPage(texture),
  journal: journal(texture),
};
const canvas = (content) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="782" height="1600" viewBox="0 0 391 800">${content}</svg>`,
);
const island = '<rect x="139" y="24" width="114" height="33" rx="16" fill="#080808"/>';
for (const [name, content] of Object.entries(screens)) {
  const glass = `<defs><clipPath id="glass"><rect x="16" y="12" width="359" height="776" rx="52"/></clipPath></defs>
    <g clip-path="url(#glass)"><svg x="16" y="12" width="359" height="776" viewBox="0 0 393 852" preserveAspectRatio="none" font-family="Helvetica Neue, Arial, sans-serif">${content}</svg></g>`;
  const device = name === "trail";
  const image = device
    ? sharp(canvas(glass + island)).composite([{ input: bezel }])
    : sharp(canvas(glass)).composite([
        { input: bezel, blend: "dest-out" },
        { input: canvas(island), blend: "dest-out" },
      ]);
  await image.webp({ quality: 87, alphaQuality: 95 })
    .toFile(`public/art/${device ? "iphone" : "screen"}-${name}.webp`);
}

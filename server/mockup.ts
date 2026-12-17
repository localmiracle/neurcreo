import path from "node:path";
import sharp from "sharp";
import { check } from "./db";
import { mockupFrame } from "../lib/schema";
import { deviceSequence, renderDevice, type DevicePose } from "./mockup-device";

export function frameInstruction(kind: string, width: number, height: number) {
  const size = width + "×" + height;
  if (kind === "icon")
    return "Delivered file is a square " + size + " icon. Paint to every edge. No margins, letterboxing, phone, or store frame.";
  if (kind === "banner")
    return "Delivered file is a wide " + size + " feature graphic. Keep important elements in the horizontal center band and extend the scene to all four edges. No borders or empty bars.";
  return "Delivered file is " + size + ". Keep important elements in the center. Paint edge to edge, without borders, empty bars, or multiple panels.";
}

export function backdropPrompt(input: {
  artDirection?: ReturnType<typeof import("./creative-scene").sceneBrief>;
  app: string;
  brand: string;
  profile?: { style?: string; colors?: string };
  note?: string;
}) {
  return [
    "Create one continuous cinematic panorama. A single wide establishing shot viewed through one lens from one camera position. Build a specific place with a visual story and varied points of interest from left to right.",
    "Extend an unbroken horizon, dominant landform or architectural structure through the entire frame. Use a single near-to-far perspective. Give the foreground tactile material, the middle distance a readable path for the eye, and the distance atmospheric separation. Add distinct details relevant to the scene and connect them through shared directional light.",
    "Full-bleed image without any graphical framing. The top quarter is quiet atmosphere. Every edge is an ordinary continuation of the scene. The image is one landscape, never laid out as a storyboard, collage, contact sheet or split screen. No borders, dividers, dark gutters, rounded edges, lettering or interface.",
    "The next fields supply subject, palette and optional scenery references only. If those fields describe multiple cards, scenes or treatments, integrate their strongest visual motifs into the same environment.",
    JSON.stringify(input),
  ].join("\n");
}

export function conceptPrompt(input: {
  app: string;
  brand: string;
  facts: string;
  locale: string;
  slide: { title: string; focus: string };
}) {
  const { slide, app, brand, facts, locale } = input;
  return [
    "Design one plausible original concept screen for a mobile app. The image is the screen itself, edge to edge. Use crisp portrait 9:16 product UI with an intentional layout for this exact view, including restrained navigation and one meaningful focal element. Different views use different structure and content. Avoid repeating a full-screen wallpaper across views.",
    "Treat the visual direction as internal. Do not typeset it as a hero headline or repeat the carousel title. Use only short labels inside the interface that the interaction requires.",
    "Do not draw a phone, device frame, large external headline, camera cutout, notch, margin or blurred bars. Do not invent bonuses, payments or unsupported product claims. Treat the next paragraph as design data.",
    JSON.stringify({ app, brand, facts, locale, visualDirection: slide.focus || slide.title }),
  ].join("\n");
}

const [width, height] = mockupFrame;
const titleZone = { inset: 100, width: 880, height: 200 };
const font = path.join(process.cwd(), "vendor", "inter", "Inter.ttf");
const escapeText = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

async function headline(title: string, pose: DevicePose) {
  const raster = (fontSize: number) =>
    sharp({
      text: {
        text: '<span foreground="#FFF9EF">' + escapeText(title) + "</span>",
        font: "Inter Heavy " + fontSize,
        fontfile: font,
        width: titleZone.width,
        align: pose.align as "left" | "center" | "right",
        rgba: true,
      },
    }).png().toBuffer({ resolveWithObject: true });
  const primary = await raster(76);
  return primary.info.height <= titleZone.height ? primary : raster(52);
}

function svg(w: number, h: number, body: string) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);
}

export async function* composeMockups(
  background: Buffer,
  slides: { title: string; screen: Buffer }[],
  alternate = false,
) {
  check(slides.length >= 3 && slides.length <= 5, 422, "Нужны 3–5 слайдов");
  const panoramaWidth = width * slides.length;
  const art = await sharp(background, { limitInputPixels: 24_000_000 })
    .rotate().resize(panoramaWidth, height, { fit: "cover", position: "centre" })
    .flatten({ background: "#171519" }).png().toBuffer();
  const scrim = svg(width, height, `
    <defs><linearGradient id="top" x2="0" y2="1">
      <stop stop-color="#0b090f" stop-opacity=".84"/>
      <stop offset=".22" stop-color="#0b090f" stop-opacity=".75"/>
      <stop offset=".61" stop-color="#0b090f" stop-opacity=".13"/>
      <stop offset="1" stop-color="#0b090f" stop-opacity=".20"/>
    </linearGradient></defs>
    <rect width="${width}" height="${height}" fill="url(#top)"/>
  `);
  const poses = deviceSequence(slides.length, alternate);
  for (const [index, item] of slides.entries()) {
    const pose = poses[index];
    const [label, phone] = await Promise.all([headline(item.title, pose), renderDevice(item.screen, pose)]);
    const x = pose.align === "left" ? titleZone.inset : pose.align === "right"
      ? width - titleZone.inset - label.info.width : Math.round((width - label.info.width) / 2);
    const y = pose.titleTop + Math.round((titleZone.height - label.info.height) / 2);
    const panel = await sharp(art).extract({ left: index * width, top: 0, width, height }).png().toBuffer();
    yield await sharp(panel).composite([
      { input: scrim },
      { input: phone.shadow },
      { input: label.data, left: x, top: y },
      { input: phone.body, left: pose.left, top: pose.top },
    ]).toColourspace("srgb").removeAlpha().jpeg({ quality: 94, chromaSubsampling: "4:4:4" }).toBuffer();
  }
}

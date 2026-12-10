import sharp from "sharp";
import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { check } from "./db";
import { hash } from "./auth";
import { coverCrop } from "../vendor/brand-helper/crop";
const dir = path.resolve(
  /* turbopackIgnore: true */ process.env.ASSET_DIR || ".local/assets",
);
const s3 =
  process.env.STORAGE_DRIVER === "s3"
    ? new S3Client({
        endpoint: process.env.S3_ENDPOINT || undefined,
        region: process.env.S3_REGION || "us-east-1",
        forcePathStyle: true,
      })
    : null;
const bucket = process.env.S3_BUCKET || "studio";
export async function put(key: string, b: Buffer, type: string) {
  if (s3)
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: b,
        ContentType: type,
      }),
    );
  else {
    const p = path.join(dir, key);
    await mkdir(/* turbopackIgnore: true */ path.dirname(p), {
      recursive: true,
      mode: 0o700,
    });
    await writeFile(/* turbopackIgnore: true */ p, b, { mode: 0o600 });
  }
}
export async function bytes(key: string) {
  check(/^[\w/-]+\.[\w]+$/.test(key), 400, "Неверный ключ файла");
  if (!s3) return readFile(/* turbopackIgnore: true */ path.join(dir, key));
  const result = await s3.send(
    new GetObjectCommand({ Bucket: bucket, Key: key }),
  );
  return Buffer.from(await result.Body!.transformToByteArray());
}
export async function signed(key: string) {
  return s3 && process.env.S3_PUBLIC_ENDPOINT
    ? getSignedUrl(
        new S3Client({
          endpoint: process.env.S3_PUBLIC_ENDPOINT,
          region: process.env.S3_REGION || "us-east-1",
          forcePathStyle: true,
        }),
        new GetObjectCommand({ Bucket: bucket, Key: key }),
        { expiresIn: 120 },
      )
    : null;
}
export const maxFile = 12 * 1024 * 1024;
export async function imageFile(
  org: string,
  raw: Buffer,
  mime?: string,
  size?: [number, number],
  kind?: string,
) {
  check(
    raw.length > 0 && raw.length <= maxFile,
    413,
    "Допустимый размер файла — 12 МБ",
  );
  const decoder = sharp(raw, { limitInputPixels: 24000000, failOn: "error" });
  const info = await decoder.metadata().catch(() => null);
  check(
    info &&
      info.width &&
      info.height &&
      ["jpeg", "png", "webp"].includes(info.format || "") &&
      (!info.pages || info.pages === 1),
    422,
    "Загрузите статическое изображение PNG, JPEG или WebP до 24 Мп",
  );
  if (mime)
    check(
      mime === "image/" + info.format,
      422,
      "Тип файла расходится с его содержимым",
    );
  const rotated = await decoder.rotate().toBuffer({ resolveWithObject: true });
  let image = sharp(rotated.data);
  if (size) {
    const [w, h] = size;
    image = image
      .extract(coverCrop(rotated.info.width, rotated.info.height, w, h))
      .resize(w, h);
  }
  if (size && kind === "icon")
    image = image.toColourspace("srgb").ensureAlpha();
  if (size && kind === "banner")
    image = image
      .flatten({ background: "#fff" })
      .toColourspace("srgb")
      .removeAlpha();
  if (size && kind === "mockup")
    image = image
      .flatten({ background: "#14060d" })
      .toColourspace("srgb")
      .removeAlpha();
  const file = size ? await image.png({ compressionLevel: 9 }).toBuffer() : raw;
  const meta = await sharp(file).metadata();
  const thumb = await sharp(file)
    .rotate()
    .resize(400, 320, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 75 })
    .toBuffer();
  const palette = (await sharp(file).stats()).dominant;
  const pixels = await sharp(file)
    .resize(9, 8, { fit: "fill" })
    .greyscale()
    .raw()
    .toBuffer();
  let dhash = 0n;
  for (let i = 0; i < 64; i++) {
    const off = i + Math.floor(i / 8);
    dhash = (dhash << 1n) | (pixels[off] > pixels[off + 1] ? 1n : 0n);
  }
  const prefix = org + "/" + randomUUID(),
    key = prefix + "." + meta.format,
    preview = prefix + "-thumb.webp";
  await Promise.all([
    put(key, file, "image/" + meta.format),
    put(preview, thumb, "image/webp"),
  ]);
  return {
    key,
    preview,
    width: meta.width,
    height: meta.height,
    mime: "image/" + meta.format,
    channels: meta.channels,
    alpha: !!meta.hasAlpha,
    bytes: file.length,
    sha256: hash(file),
    dhash: dhash.toString(16).padStart(16, "0"),
    color: [palette.r, palette.g, palette.b],
  };
}

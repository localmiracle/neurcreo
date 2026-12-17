import { resolve4 } from "node:dns";
import { get } from "node:https";
import { isIPv4 } from "node:net";
import sharp from "sharp";

// Restrict each page or image fetch to a single public address. Never follow redirects,
// re-resolve the host at connect time, forward cookies, or decode an SVG.
export function publicAddress(ip: string) {
  if (!isIPv4(ip)) return false;
  const [a, b, c] = ip.split(".").map(Number);
  return (
    a !== 0 &&
    a !== 10 &&
    a !== 127 &&
    a < 224 &&
    !(a === 100 && b >= 64 && b <= 127) &&
    !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b <= 31) &&
    !(a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99))) &&
    !(a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) &&
    !(a === 203 && b === 0 && c === 113) &&
    ip !== "168.63.129.16"
  );
}

async function readPublic(url: URL, deadline: AbortSignal, html: boolean) {
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.search ||
    url.username ||
    url.password ||
    /\.(?:example|invalid|test|localhost)$/.test(url.hostname) ||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(url.hostname)
  )
    return;
  const signal = AbortSignal.any([deadline, AbortSignal.timeout(3000)]);
  const limit = html ? 384 * 1024 : 1024 * 1024;
  const mime = html
    ? /^text\/html(?:;|$)/i
    : /^image\/(?:png|webp|jpeg)(?:;|$)/i;
  return new Promise<Buffer>((resolve, reject) => {
    const stop = () => reject(new Error("Brand image unavailable"));
    signal.throwIfAborted();
    signal.addEventListener("abort", stop, { once: true });
    resolve4(url.hostname, (error, addresses) => {
      if (
        signal.aborted ||
        error ||
        !addresses.length ||
        !addresses.every(publicAddress)
      )
        return stop();
      get(
        {
          hostname: addresses[0],
          servername: url.hostname,
          port: 443,
          path: url.pathname,
          agent: false,
          signal,
          headers: {
            Host: url.hostname,
            Accept: html ? "text/html" : "image/png, image/webp, image/jpeg",
          },
        },
        (res) => {
          if (
            res.statusCode !== 200 ||
            !mime.test(res.headers["content-type"] || "") ||
            (!html && Number(res.headers["content-length"]) > limit)
          ) {
            res.destroy();
            return stop();
          }
          let length = 0;
          const parts: Buffer[] = [];
          res.on("data", (chunk: Buffer) => {
            if (length + chunk.length > limit) {
              // A page header is sufficient. Never accept a truncated image.
              if (html)
                resolve(
                  Buffer.concat([...parts, chunk.subarray(0, limit - length)]),
                );
              else stop();
              res.destroy();
              return;
            }
            length += chunk.length;
            parts.push(chunk);
          });
          res.on("error", stop);
          res.on("end", () => resolve(Buffer.concat(parts)));
        },
      ).on("error", stop);
    });
  });
}

export async function logoPage(url: URL, deadline: AbortSignal) {
  return (await readPublic(url, deadline, true))?.toString("utf8");
}

export async function logoSample(url: URL, deadline: AbortSignal) {
  const data = await readPublic(url, deadline, false);
  if (!data) return;
  const header = data.subarray(0, 12).toString("hex");
  if (!/^(?:89504e470d0a1a0a|ffd8ff|52494646.{8}57454250)/.test(header)) return;
  const img = sharp(data, { limitInputPixels: 4000000, failOn: "error" });
  const meta = await img.metadata();
  if (
    !meta.width ||
    meta.width < 96 ||
    !meta.height ||
    meta.height < 24 ||
    meta.height > meta.width * 1.25 ||
    (meta.pages ?? 1) !== 1 ||
    !["jpeg", "webp", "png"].includes(meta.format || "")
  )
    return;
  return img
    .resize({
      width: 768,
      height: 512,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer();
}

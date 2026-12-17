import { resolve4 } from "node:dns";
import { get } from "node:https";
import { isIPv4 } from "node:net";
import sharp from "sharp";

// Restrict the optional image fetch to a single public address. Never follow redirects,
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

export async function logoSample(url: URL, deadline: AbortSignal) {
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.search ||
    url.username ||
    url.password
  )
    return;
  const signal = AbortSignal.any([deadline, AbortSignal.timeout(3000)]);
  const data = await new Promise<Buffer>((resolve, reject) => {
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
            Accept: "image/png, image/webp, image/jpeg",
          },
        },
        (res) => {
          if (
            res.statusCode !== 200 ||
            !/^image\/(?:png|webp|jpeg)(?:;|$)/i.test(
              res.headers["content-type"] || "",
            )
          ) {
            res.destroy();
            return stop();
          }
          let length = 0;
          const parts: Buffer[] = [];
          res.on("data", (chunk: Buffer) => {
            length += chunk.length;
            if (length > 1024 * 1024) {
              res.destroy();
              stop();
              return;
            }
            parts.push(chunk);
          });
          res.on("error", stop);
          res.on("end", () => resolve(Buffer.concat(parts)));
        },
      ).on("error", stop);
    });
  });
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

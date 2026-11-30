import { z } from "zod";
import { check } from "./db";
import { bytes } from "./storage";
import { VendorError, type Provider } from "./providers";
export async function embed(
  provider: Provider,
  model: string,
  key: string,
  material: { kind: string; payload: Record<string, unknown> },
) {
  const text = material.kind === "metadata";
  const input = text
    ? [
        material.payload.title,
        material.payload.short,
        material.payload.full,
      ].join("\n")
    : "";
  let url: string;
  let headers: Record<string, string>;
  let body: unknown;
  if (provider === "gemini") {
    url =
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      ":embedContent";
    headers = { "x-goog-api-key": key };
    const part = text
      ? { text: input }
      : {
          inlineData: {
            mimeType: material.payload.mime,
            data: (await bytes(String(material.payload.key))).toString(
              "base64",
            ),
          },
        };
    body = { model: "models/" + model, content: { parts: [part] } };
  } else {
    check(text, 422, "Провайдер поддерживает только текстовые векторы");
    const base =
      provider === "compatible"
        ? process.env.COMPATIBLE_BASE_URL
        : "https://api.openai.com/v1";
    check(base?.startsWith("https://"), 422, "Требуется HTTPS endpoint");
    url = base + "/embeddings";
    headers = { Authorization: "Bearer " + key };
    body = { model, input, encoding_format: "float" };
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new VendorError(res.status);
  const data = await res.json();
  const vector = z
    .array(z.number().finite())
    .min(1)
    .max(8192)
    .parse(data.embedding?.values || data.data?.[0]?.embedding);
  return { vector, usage: data.usage || null };
}

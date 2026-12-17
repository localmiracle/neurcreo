// Never persist provider text. Messages and even parameter names may include
// prompt fragments, filenames, signed URLs or other private input.
const advice = {
  moderation: "Провайдер отклонил содержание. Измените задание или референсы.",
  billing: "Проверьте баланс и лимит расходов у провайдера.",
  mask: "Проверьте маску и размеры исходного изображения.",
  size: "Провайдер отклонил размер изображения.",
  model: "Проверьте графическую модель и доступ к ней.",
  quality: "Провайдер не поддерживает выбранное качество для этой модели.",
  prompt: "Проверьте текст задания и его длину.",
  format: "Провайдер не прочитал изображение. Замените исходник или референс.",
  image: "Проверьте формат и размер исходного изображения и референсов.",
  temporary: "Временный сбой сервиса изображений. Повторите позже.",
  rate: "Слишком много запросов. Повторите позже.",
  unknown:
    "Провайдер отклонил запрос без уточнения причины. Откройте детали задачи.",
};
type Reason = keyof typeof advice;
export type ImageIssue = {
  reason: Reason;
  requestId?: string;
  retryAfter?: number;
};

function field(value: unknown) {
  return typeof value === "string" ? value.slice(0, 2048).toLowerCase() : "";
}

export async function imageIssue(res: Response): Promise<ImageIssue> {
  const body = await res.json().catch(() => null);
  const error = body?.error ?? body;
  const code = field(error?.code);
  const param = field(error?.param);
  const type = field(error?.type);
  const message = field(error?.message ?? error);
  const tags = [code, type, message].join(" ");
  function classify(): Reason {
    if (
      error?.moderation_details ||
      /moderation|content[_ -]?policy|safety|safeguard|policy[_ -]?violation|responsible[_ -]?ai/.test(
        tags,
      )
    )
      return "moderation";
    if (
      /billing|insufficient[_ -]?quota|quota exceeded|spend[_ -]?limit|insufficient[_ -]?credits|exceeded your current quota/.test(
        tags,
      )
    )
      return "billing";
    if (res.status === 429) return "rate";
    if (
      param === "mask" ||
      /invalid_mask|mask (size|dimensions|image)/.test(tags)
    )
      return "mask";
    if (param === "model" || code === "model_not_found") return "model";
    if (param === "quality") return "quality";
    if (
      param === "prompt" ||
      /context_length_exceeded|string_above_max_length/.test(code)
    )
      return "prompt";
    if (param === "size" || code === "unsupported_size") return "size";
    if (
      [
        "invalid_image_format",
        "unsupported_image_format",
        "image_parse_error",
        "invalid_image_data",
      ].includes(code) ||
      /unsupported image (format|type)|failed to decode (the )?image|could not parse (the )?image/.test(
        message,
      )
    )
      return "format";
    if (
      /^images?(?:\[\d*\]|\.\d+)?$/.test(param) ||
      /^(invalid_image|image_too_|invalid_file)/.test(code)
    )
      return "image";
    if (
      !param &&
      ([code, type].some((c) =>
        [
          "server_error",
          "internal_error",
          "internal_server_error",
          "service_unavailable",
          "temporarily_unavailable",
        ].includes(c),
      ) ||
        /temporarily unavailable|temporary server error|internal server error/.test(
          message,
        ))
    )
      return "temporary";
    return "unknown";
  }
  const id = res.headers.get("x-request-id");
  const after = res.headers.get("retry-after");
  const seconds =
    after && /^\d+$/.test(after)
      ? Number(after)
      : after
        ? Math.ceil((Date.parse(after) - Date.now()) / 1000)
        : 0;
  return {
    reason: classify(),
    ...(id && /^req_[a-f0-9]{16,64}$/i.test(id) ? { requestId: id } : {}),
    ...(Number.isSafeInteger(seconds) && seconds > 0
      ? { retryAfter: seconds }
      : {}),
  };
}

export function imageAdvice(issue: ImageIssue) {
  return (
    advice[issue.reason] +
    (issue.requestId ? " ID запроса " + issue.requestId : "")
  );
}

export type ImageRecovery = "png" | "landscape" | "temporary";
type RetryInput = {
  provider: string;
  imageQuality?: string;
  maskKey?: string;
  source?: string;
  refs?: unknown[];
  webLogoHash?: string;
  imageRecovery?: ImageRecovery;
};

// Retry only a known, correctable issue. Never remove a reference, change
// the prompt or reduce quality. A mask is tied to the exact input pixels.
export function recoveryFor(
  issue: ImageIssue,
  input: RetryInput,
  kind: string,
): ImageRecovery | undefined {
  if (
    input.provider !== "openai" ||
    input.imageRecovery ||
    !["banner", "icon"].includes(kind) ||
    input.source ||
    input.maskKey ||
    (issue.retryAfter ?? 0) > 3600
  )
    return;
  if (issue.reason === "temporary") return "temporary";
  if (
    issue.reason === "size" &&
    kind === "banner" &&
    input.imageQuality === "high"
  )
    return "landscape";
  if (issue.reason === "format" && (input.refs?.length || input.webLogoHash))
    return "png";
}

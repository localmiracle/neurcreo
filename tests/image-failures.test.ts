import test from "node:test";
import assert from "node:assert/strict";
import { imageIssue, imageAdvice, recoveryFor } from "../server/image-failures";

const input = { provider: "openai", imageQuality: "high", refs: [{}, {}] };
const failure = (error: unknown, status = 400) =>
  imageIssue(
    Response.json(
      { error },
      {
        status,
        headers: {
          "x-request-id": "req_1234567890abcdef",
          "retry-after": "39",
        },
      },
    ),
  );

test("Ошибка изображения не раскрывает ответ, модерация и лимит не вызывают повтор", async () => {
  for (const [error, expected, status] of [
    [{ code: "moderation_blocked", param: "size" }, "moderation", 400],
    [
      { code: "content_policy_violation", param: "image[0]" },
      "moderation",
      400,
    ],
    [
      {
        type: "image_generation_user_error",
        moderation_details: { moderation_stage: "output" },
      },
      "moderation",
      400,
    ],
    [
      { message: "The request was rejected by the safety system." },
      "moderation",
      400,
    ],
    [{ code: "billing_hard_limit_reached" }, "billing", 400],
    [{ code: "insufficient_quota" }, "billing", 429],
    [{ param: "model" }, "model", 400],
    [{ param: "mask" }, "mask", 400],
    [{ param: "prompt" }, "prompt", 400],
    [{ param: "image[0]" }, "image", 400],
    [{ param: "quality" }, "quality", 400],
    [{ param: "TEST_PRIVATE" }, "unknown", 400],
  ] as const) {
    const issue = await failure({ message: "TEST_PRIVATE", ...error }, status);
    assert.equal(issue.reason, expected);
    assert.doesNotMatch(
      JSON.stringify(issue) + imageAdvice(issue),
      /TEST_PRIVATE/,
    );
    assert.equal(issue.requestId, "req_1234567890abcdef");
    assert.equal(recoveryFor(issue, input, "banner"), undefined);
  }
  const opaque = await imageIssue(
    new Response("TEST_PRIVATE", {
      status: 400,
      headers: { "x-request-id": "TEST_PRIVATE" },
    }),
  );
  assert.deepEqual(opaque, { reason: "unknown" });
});

test("Повтор ограничен одним исправлением и сохраняет исходник при редактировании", async () => {
  const size = await failure({ param: "size" });
  assert.equal(recoveryFor(size, input, "banner"), "landscape");
  assert.equal(recoveryFor(size, input, "icon"), undefined);
  const format = await failure({
    code: "invalid_image_format",
    param: "image[0]",
  });
  assert.equal(recoveryFor(format, input, "icon"), "png");
  assert.equal(
    recoveryFor(format, { ...input, refs: [] }, "banner"),
    undefined,
  );
  const temporary = await failure({ code: "server_error" });
  assert.equal(temporary.retryAfter, 39);
  assert.equal(recoveryFor(temporary, input, "icon"), "temporary");
  for (const issue of [format, size, temporary]) {
    for (const extra of [
      { maskKey: "TEST" },
      { source: "TEST" },
      { imageRecovery: "png" as const },
      { provider: "gemini" },
    ])
      assert.equal(
        recoveryFor(issue, { ...input, ...extra }, "banner"),
        undefined,
      );
  }
});

import { describe, expect, it } from "vitest";
import { generateWebhookSignature, verifyWebhookSignature } from "./razorpay";

describe("verifyWebhookSignature", () => {
  const rawBody = '{"event":"payment.captured"}';
  const secret = "test-webhook-secret";

  it("accepts a matching HMAC signature", () => {
    const signature = generateWebhookSignature(rawBody, secret);

    expect(verifyWebhookSignature(rawBody, signature, secret)).toBe(true);
  });

  it("rejects a signature for a different body", () => {
    const signature = generateWebhookSignature(rawBody, secret);

    expect(verifyWebhookSignature(`${rawBody} `, signature, secret)).toBe(false);
  });

  it("rejects malformed or missing signatures", () => {
    expect(verifyWebhookSignature(rawBody, "not-a-signature", secret)).toBe(false);
    expect(verifyWebhookSignature(rawBody, "", secret)).toBe(false);
  });
});

import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { processVerifiedWebhookPayment, recordAuditLog } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const startTime = performance.now();

  try {
    // 1. Read raw request text for exact cryptographic HMAC verification
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";

    const webhookSecret =
      process.env.RAZORPAY_WEBHOOK_SECRET || "agentpay_webhook_secret_test_2026";

    if (!signature) {
      console.warn("[WEBHOOK] Missing x-razorpay-signature header.");
      return NextResponse.json(
        { error: "Missing x-razorpay-signature header" },
        { status: 400 }
      );
    }

    // 2. Compute expected HMAC SHA256 signature
    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    const signatureBuffer = Buffer.from(signature, "utf-8");
    const expectedBuffer = Buffer.from(expectedSignature, "utf-8");

    let isSignatureValid = false;
    if (signatureBuffer.length === expectedBuffer.length) {
      isSignatureValid = crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
    }

    if (!isSignatureValid) {
      console.error("[WEBHOOK REJECTION] Invalid webhook signature detected.");

      await recordAuditLog({
        module: "PAYMENT_GATEWAY",
        tool: "razorpay_webhook",
        message: "Rejected Razorpay webhook with invalid HMAC signature.",
        guardrailStatus: "REJECTED",
        error: "ERR_INVALID_WEBHOOK_SIGNATURE",
        executionTimeMs: Math.round(performance.now() - startTime),
      });

      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 400 }
      );
    }

    // 3. Parse JSON event payload
    const eventPayload = JSON.parse(rawBody);
    const event = eventPayload.event;

    console.log(`[WEBHOOK RECEIVED] Verified event: ${event}`);

    // 4. Handle 'order.paid' and 'payment.captured'
    if (event === "order.paid" || event === "payment.captured") {
      const orderEntity = eventPayload.payload?.order?.entity;
      const paymentEntity = eventPayload.payload?.payment?.entity;

      const razorpayOrderId =
        orderEntity?.id || paymentEntity?.order_id || eventPayload.payload?.order_id;
      const razorpayPaymentId =
        paymentEntity?.id || eventPayload.payload?.payment_id || `pay_${Date.now()}`;

      if (!razorpayOrderId) {
        console.warn("[WEBHOOK] No order_id found in event payload.");
        return NextResponse.json(
          { error: "Missing razorpay order id in event payload" },
          { status: 400 }
        );
      }

      // Execute atomic transaction in SQLite via Prisma
      const result = await processVerifiedWebhookPayment({
        razorpayOrderId,
        razorpayPaymentId,
        event,
        rawPayload: eventPayload,
      });

      const latencyMs = Math.round(performance.now() - startTime);

      return NextResponse.json({
        status: "ok",
        message: `Event ${event} processed successfully.`,
        orderId: razorpayOrderId,
        paymentId: razorpayPaymentId,
        latencyMs,
      });
    }

    // Other events (e.g. payment.failed)
    return NextResponse.json({
      status: "ignored",
      message: `Event ${event} acknowledged without state changes.`,
    });
  } catch (error: any) {
    console.error("[WEBHOOK EXCEPTION]", error);
    return NextResponse.json(
      { error: "Internal server error processing webhook", details: error.message },
      { status: 500 }
    );
  }
}

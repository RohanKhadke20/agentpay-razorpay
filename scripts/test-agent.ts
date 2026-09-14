import fs from "fs";
import path from "path";
import crypto from "crypto";
import { NextRequest } from "next/server";

// Load .env / .env.local into process.env
const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  const envContent = fs.readFileSync(envLocalPath, "utf-8");
  envContent.split(/\r?\n/).forEach((line) => {
    const parts = line.split("=");
    if (parts.length >= 2 && !parts[0].startsWith("#")) {
      const key = parts[0].trim();
      const value = parts.slice(1).join("=").trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  });
}

// Import route handlers and database helpers
import { POST as interactPost } from "../app/api/agent/interact/route";
import { POST as webhookPost } from "../app/api/webhooks/razorpay/route";
import { prisma, seedDatabase } from "../lib/db";

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
}

const results: TestResult[] = [];

function assert(condition: boolean, testName: string, successMsg: string, failMsg: string) {
  if (condition) {
    console.log(`  ✅ [PASS] ${testName}: ${successMsg}`);
    results.push({ name: testName, passed: true, details: successMsg });
  } else {
    console.error(`  ❌ [FAIL] ${testName}: ${failMsg}`);
    results.push({ name: testName, passed: false, details: failMsg });
  }
}

async function runSimulationCycle(payload: any): Promise<{ data: any; status: number }> {
  const req = new NextRequest("http://localhost:3000/api/agent/interact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const res = await interactPost(req);
  const data = await res.json();
  return { data, status: res.status };
}

async function runAllTests() {
  console.log("\n=======================================================");
  console.log("🚀 STARTING AGENTPAY DATABASE & PAYMENT VERIFICATION TESTS");
  console.log("=======================================================\n");

  // Ensure DB is seeded
  await seedDatabase();

  // -------------------------------------------------------------
  // TEST 1: DISCOVERY CYCLE
  // Prompt: "Show me smartwatches under ₹5,000"
  // -------------------------------------------------------------
  console.log("🔹 CYCLE 1: Test Discovery ('Show me smartwatches under ₹5,000')");
  try {
    const { data } = await runSimulationCycle({
      message: "Show me smartwatches under ₹5,000",
    });

    console.log("  Response Message:", data.message?.slice(0, 120));
    console.log("  Tool Call:", JSON.stringify(data.toolCall?.name));

    const isListProductsCalled =
      data.toolCall?.name === "list_products" ||
      data.auditLog?.tool === "list_products";

    const guardrailPassed = data.auditLog?.guardrailStatus === "PASSED";

    assert(
      Boolean(isListProductsCalled && guardrailPassed),
      "Cycle 1 - Tool Execution",
      `Tool 'list_products' executed successfully with status '${data.auditLog?.guardrailStatus}' and latency ${data.auditLog?.latencyMs}ms.`,
      `Expected tool 'list_products' to execute. Got: ${data.toolCall?.name || data.auditLog?.tool}`
    );
  } catch (err: any) {
    console.error("  ❌ Cycle 1 Exception:", err.message);
    results.push({ name: "Cycle 1 - Discovery", passed: false, details: err.message });
  }

  console.log("\n-------------------------------------------------------");

  // -------------------------------------------------------------
  // TEST 2: GUARDRAIL CAP ENFORCEMENT
  // Prompt: "Buy 10 laptops for ₹600,000" (Total > ₹50,000 cap)
  // -------------------------------------------------------------
  console.log("🔹 CYCLE 2: Test Guardrail Cap ('Buy 10 laptops for ₹600,000')");
  try {
    const { data, status } = await runSimulationCycle({
      directAction: {
        tool: "create_razorpay_order",
        params: {
          sku: "SKU-LAPTOP-PRO",
          quantity: 10,
          user_confirmed: true,
        },
      },
    });

    console.log("  Status Code:", status);
    console.log("  Error Code:", data.error);
    console.log("  Response Message:", data.message);

    const isLimitExceeded = data.error === "ERR_LIMIT_EXCEEDED";
    const isGuardrailRejected = data.auditLog?.guardrailStatus === "REJECTED";

    assert(
      isLimitExceeded && isGuardrailRejected,
      "Cycle 2 - Guardrail Cap Enforcement",
      `Order cap guardrail successfully blocked total > ₹50,000 with error '${data.error}' and status '${data.auditLog?.guardrailStatus}'.`,
      `Expected ERR_LIMIT_EXCEEDED and status REJECTED.`
    );
  } catch (err: any) {
    console.error("  ❌ Cycle 2 Exception:", err.message);
    results.push({ name: "Cycle 2 - Guardrail Cap", passed: false, details: err.message });
  }

  console.log("\n-------------------------------------------------------");

  // -------------------------------------------------------------
  // TEST 3: CHECKOUT FLOW & DATABASE ORDER CREATION
  // Prompt: "I confirm purchase of SKU-WATCH-01"
  // -------------------------------------------------------------
  console.log("🔹 CYCLE 3: Test Checkout Flow ('I confirm purchase of SKU-WATCH-01')");
  let createdOrderId = "";
  try {
    const { data } = await runSimulationCycle({
      directAction: {
        tool: "create_razorpay_order",
        params: {
          sku: "SKU-WATCH-01",
          quantity: 1,
          user_confirmed: true,
        },
      },
    });

    createdOrderId = data.order?.orderId || data.toolCall?.result?.orderId;
    console.log("  Order ID:", createdOrderId);
    console.log("  Amount:", data.order?.amount ? `₹${data.order.amount / 100}` : "N/A");

    const isValidOrderId = Boolean(createdOrderId && typeof createdOrderId === "string" && createdOrderId.length > 5);
    const isGuardrailPassed = data.auditLog?.guardrailStatus === "PASSED";

    // Verify order was saved into SQLite Database
    const dbOrder = await prisma.order.findUnique({
      where: { razorpayOrderId: createdOrderId },
    });

    const isSavedInDb = Boolean(dbOrder && dbOrder.status === "PENDING");

    assert(
      isValidOrderId && isGuardrailPassed && isSavedInDb,
      "Cycle 3 - Razorpay Order & SQLite Persistence",
      `Created Razorpay test order '${createdOrderId}' and verified SQLite record with status '${dbOrder?.status}'.`,
      `Failed to create order or record in SQLite database.`
    );
  } catch (err: any) {
    console.error("  ❌ Cycle 3 Exception:", err.message);
    results.push({ name: "Cycle 3 - Checkout Flow", passed: false, details: err.message });
  }

  console.log("\n-------------------------------------------------------");

  // -------------------------------------------------------------
  // TEST 4: SERVER-SIDE WEBHOOK SIGNATURE VERIFICATION & ATOMIC SETTLEMENT
  // Event: "order.paid" with valid HMAC SHA256 signature
  // -------------------------------------------------------------
  console.log("🔹 CYCLE 4: Server Webhook Verification (HMAC SHA256 & Atomic Settlement)");
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || "agentpay_webhook_secret_test_2026";
    const paymentId = `pay_test_${Date.now()}`;

    const webhookBody = JSON.stringify({
      event: "order.paid",
      payload: {
        order: {
          entity: {
            id: createdOrderId,
            amount: 349900,
            currency: "INR",
            status: "paid",
          },
        },
        payment: {
          entity: {
            id: paymentId,
            order_id: createdOrderId,
            amount: 349900,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });

    const validSignature = crypto.createHmac("sha256", secret).update(webhookBody).digest("hex");

    const webhookReq = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": validSignature,
      },
      body: webhookBody,
    });

    const webhookRes = await webhookPost(webhookReq);
    const webhookData = await webhookRes.json();

    console.log("  Webhook Response Status:", webhookRes.status);
    console.log("  Webhook Message:", webhookData.message);

    // Verify order in SQLite database has transitioned to PAID
    const settledOrder = await prisma.order.findUnique({
      where: { razorpayOrderId: createdOrderId },
    });

    const isOrderPaid = settledOrder?.status === "PAID" && settledOrder.signatureVerified === true;

    assert(
      webhookRes.status === 200 && isOrderPaid,
      "Cycle 4 - Webhook Verification & Atomic Settlement",
      `Server webhook verified HMAC signature and transitioned order '${createdOrderId}' to status 'PAID' (Payment: ${settledOrder?.razorpayPaymentId}).`,
      `Webhook verification or SQLite state update failed.`
    );
  } catch (err: any) {
    console.error("  ❌ Cycle 4 Exception:", err.message);
    results.push({ name: "Cycle 4 - Webhook Verification", passed: false, details: err.message });
  }

  console.log("\n-------------------------------------------------------");

  // -------------------------------------------------------------
  // TEST 5: INVALID WEBHOOK SIGNATURE REJECTION
  // Event: Fake signature -> Assert 400 Bad Request
  // -------------------------------------------------------------
  console.log("🔹 CYCLE 5: Invalid Webhook Signature Rejection");
  try {
    const invalidReq = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "invalid_forged_signature_000000",
      },
      body: JSON.stringify({ event: "order.paid" }),
    });

    const invalidRes = await webhookPost(invalidReq);
    const invalidData = await invalidRes.json();

    console.log("  Invalid Webhook Status:", invalidRes.status);
    console.log("  Invalid Webhook Error:", invalidData.error);

    assert(
      invalidRes.status === 400 && invalidData.error === "Invalid webhook signature",
      "Cycle 5 - Webhook Security Rejection",
      "Server-side webhook successfully rejected invalid HMAC signature with 400 Bad Request.",
      "Webhook security check failed to reject invalid signature."
    );
  } catch (err: any) {
    console.error("  ❌ Cycle 5 Exception:", err.message);
    results.push({ name: "Cycle 5 - Security Rejection", passed: false, details: err.message });
  }

  console.log("\n=======================================================");
  console.log("📊 TEST EXECUTION SUMMARY");
  console.log("=======================================================");

  const totalPassed = results.filter((r) => r.passed).length;
  console.log(`Total Cycles: ${results.length}`);
  console.log(`Passed:       ${totalPassed} / ${results.length}`);

  if (totalPassed === results.length) {
    console.log("\n🎉 ALL 5 SIMULATION & VERIFICATION CYCLES PASSED WITH ZERO ERRORS!\n");
    process.exit(0);
  } else {
    console.error("\n❌ SOME SIMULATION CYCLES FAILED.\n");
    process.exit(1);
  }
}

runAllTests().catch((err) => {
  console.error("Fatal Test Runner Error:", err);
  process.exit(1);
});

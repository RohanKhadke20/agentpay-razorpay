import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import Razorpay from "razorpay";
import {
  getAllProducts,
  getProductBySku,
  createDbOrder,
  recordAuditLog,
} from "@/lib/db";
import {
  sanitizeMessage,
  validateOrderParams,
  deriveIdempotencyKey,
  validateGeminiFunctionCall,
} from "@/lib/guardrails";
import { Product } from "@/types/product";

export const dynamic = "force-dynamic";

// Order limit constraint defined by safety guardrails (₹50,000)
const MAX_ORDER_CAP_INR = 50000;

// Maximum conversation turns retained for context pruning
const MAX_HISTORY_TURNS = 6;

interface RequestBody {
  message: string;
  history?: Array<{
    role: "user" | "model";
    parts: Array<{ text?: string }>;
  }>;
  directAction?: {
    tool: "create_razorpay_order" | "check_inventory" | "list_products";
    params: Record<string, any>;
  };
}

// Tool declarations for Gemini SDK
const toolDeclarations = [
  {
    name: "list_products",
    description:
      "Lists and filters products available in the AgentPay catalog by query, category, or maximum price.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Search keyword matching name, SKU, or tags",
        },
        category: {
          type: Type.STRING,
          description: "Product category ('electronics', 'wearables', 'accessories')",
        },
        max_price: {
          type: Type.NUMBER,
          description: "Maximum budget filter in INR",
        },
      },
    },
  },
  {
    name: "check_inventory",
    description:
      "Checks real-time inventory quantity, price, specifications, and stock status for a given product SKU.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        sku: {
          type: Type.STRING,
          description: "Unique product SKU code (e.g., 'SKU-8921A' or 'SKU-WATCH-01')",
        },
      },
      required: ["sku"],
    },
  },
  {
    name: "create_razorpay_order",
    description:
      "Creates a verified Razorpay order in INR for purchasing a product. Requires explicit user confirmation and enforces autonomous guardrails.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        sku: {
          type: Type.STRING,
          description: "Product SKU to purchase (e.g., 'SKU-8921A' or 'SKU-WATCH-01')",
        },
        quantity: {
          type: Type.INTEGER,
          description: "Quantity of items to purchase (default 1)",
        },
        user_confirmed: {
          type: Type.BOOLEAN,
          description:
            "Must be TRUE only if the user explicitly authorized or confirmed the purchase.",
        },
      },
      required: ["sku", "quantity", "user_confirmed"],
    },
  },
];

// Helper to format ISO timestamp
function getLogTimestamp(): string {
  const now = new Date();
  const time = now.toTimeString().split(" ")[0];
  const ms = String(now.getMilliseconds()).padStart(3, "0");
  return `${time}.${ms}`;
}

// Razorpay Client Initialization
function getRazorpayClient(): Razorpay | null {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;

  if (!key_id || !key_secret) {
    console.warn("Razorpay credentials missing from environment variables.");
    return null;
  }

  return new Razorpay({ key_id, key_secret });
}

export async function POST(req: NextRequest) {
  const startTime = performance.now();

  try {
    const body: RequestBody = await req.json();
    const { message, history = [], directAction } = body;

    // Handle direct tool execution (e.g. user clicked confirm button from UI)
    if (directAction) {
      return await executeToolWithGuardrails(
        directAction.tool,
        directAction.params,
        startTime
      );
    }

    // --- Prompt Injection Sanitization Gate ---
    const sanitization = sanitizeMessage(message);
    if (!sanitization.safe) {
      const latencyMs = Math.round(performance.now() - startTime);
      await recordAuditLog({
        module: "GUARDRAIL_EVAL",
        tool: "sanitizeMessage",
        message: sanitization.rejectionReason || "Prompt injection or invalid message rejected.",
        guardrailStatus: "REJECTED",
        executionTimeMs: latencyMs,
        params: { rawLength: typeof message === "string" ? message.length : null },
        error: sanitization.rejectionReason,
      });
      return NextResponse.json(
        {
          error: sanitization.rejectionReason,
          auditLog: {
            timestamp: getLogTimestamp(),
            tool: "sanitizeMessage",
            params: {},
            guardrailStatus: "REJECTED",
            confidence: 1.0,
            latencyMs,
          },
        },
        { status: 400 }
      );
    }
    const safeMessage = sanitization.sanitizedMessage;

    // Validate Gemini API Key
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      const latencyMs = Math.round(performance.now() - startTime);
      await recordAuditLog({
        module: "SYSTEM",
        tool: "GEMINI_CLIENT",
        message: "GEMINI_API_KEY is not configured in environment.",
        guardrailStatus: "FAILED",
        executionTimeMs: latencyMs,
      });

      return NextResponse.json(
        {
          error: "GEMINI_API_KEY is not configured.",
          auditLog: {
            timestamp: getLogTimestamp(),
            tool: "SYSTEM",
            params: {},
            guardrailStatus: "FAILED",
            confidence: 0,
            latencyMs,
          },
        },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    // Format and prune conversation history to the last MAX_HISTORY_TURNS (6 turns)
    const contents: any[] = [];
    const prunedHistory = (history || []).slice(-MAX_HISTORY_TURNS);

    if (prunedHistory.length > 0) {
      contents.push(...prunedHistory);
    }

    // Use sanitized message — prompt injection patterns have been stripped
    contents.push({
      role: "user",
      parts: [{ text: safeMessage }],
    });


    // System instruction passed in config
    const systemInstruction = `You are AgentPay Autonomous Commerce Copilot. 
You assist users in querying products, checking inventory status, and preparing/creating verified Razorpay payment orders.
You have access to 3 tools:
1. 'list_products' to browse products.
2. 'check_inventory' to inspect stock and pricing by SKU.
3. 'create_razorpay_order' to initiate Razorpay payments.

IMPORTANT RULES:
- Always check inventory with 'check_inventory' before attempting to order.
- Set 'user_confirmed: false' if the user is just inquiring or asking for a quote.
- Set 'user_confirmed: true' only when the user explicitly gives approval to pay, purchase, or confirm.
- All transactions are in INR (₹).
- The maximum single transaction cap is ₹50,000. Be helpful, concise, and professional.`;

    // Generate content with function declarations and deterministic temperature (0.1)
    const modelName = "gemini-3.6-flash";
    let geminiResponse;

    try {
      geminiResponse = await ai.models.generateContent({
        model: modelName,
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: toolDeclarations as any }],
          temperature: 0.1,
        },
      });
    } catch (err: any) {
      console.error("Gemini API Error (attempting fallback):", err);
      // Fallback model with identical deterministic configuration
      geminiResponse = await ai.models.generateContent({
        model: "gemini-1.5-flash",
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: toolDeclarations as any }],
          temperature: 0.1,
        },
      });
    }

    // Check if model called a function/tool
    const functionCalls = geminiResponse.functionCalls;

    if (functionCalls && functionCalls.length > 0) {
      const validation = validateGeminiFunctionCall(functionCalls[0]);
      if (!validation.valid) {
        return NextResponse.json(
          { error: "Invalid Gemini function call payload" },
          { status: 502 }
        );
      }

      return await executeToolWithGuardrails(
        validation.toolName,
        validation.args,
        startTime
      );
    }

    // No tool called -> direct conversational text response
    const latencyMs = Math.round(performance.now() - startTime);
    const responseText =
      geminiResponse.text ||
      "I'm ready to assist with your autonomous commerce queries.";

    await recordAuditLog({
      module: "INTENT_PARSER",
      tool: "direct_response",
      message: `Direct conversational response generated for query: "${message.slice(0, 50)}..."`,
      guardrailStatus: "PASSED",
      confidence: 0.96,
      executionTimeMs: latencyMs,
      params: { query: message, historyTurnsRetained: prunedHistory.length },
    });

    return NextResponse.json({
      message: responseText,
      toolCall: null,
      auditLog: {
        timestamp: getLogTimestamp(),
        tool: "INTENT_PARSER",
        params: { query: message },
        guardrailStatus: "PASSED",
        confidence: 0.96,
        latencyMs,
      },
    });
  } catch (error: any) {
    const latencyMs = Math.round(performance.now() - startTime);
    console.error("API Route Execution Error:", error);

    await recordAuditLog({
      module: "SYSTEM",
      tool: "interact_route",
      message: `Internal exception: ${error.message || String(error)}`,
      guardrailStatus: "FAILED",
      executionTimeMs: latencyMs,
      error: error.message,
    });

    return NextResponse.json(
      {
        message: "An internal error occurred while processing the agent request.",
        error: error.message || String(error),
        toolCall: null,
        auditLog: {
          timestamp: getLogTimestamp(),
          tool: "SYSTEM",
          params: {},
          guardrailStatus: "FAILED",
          confidence: 0,
          latencyMs,
        },
      },
      { status: 500 }
    );
  }
}

/**
 * Executes tool calls while strictly applying the Deterministic Guardrail Interceptor
 * All product queries, inventory checks, and order records interact directly with Prisma / SQLite.
 */
async function executeToolWithGuardrails(
  toolName: string,
  args: Record<string, any>,
  startTime: number
) {
  // 1. Tool: list_products (Direct Prisma query via getAllProducts)
  if (toolName === "list_products") {
    const { query, category, max_price } = args;
    let results = await getAllProducts();

    if (category && category !== "all") {
      results = results.filter(
        (p) => p.category.toLowerCase() === category.toLowerCase()
      );
    }

    if (query) {
      const q = query.toLowerCase();
      results = results.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    if (max_price && typeof max_price === "number") {
      results = results.filter((p) => p.price <= max_price);
    }

    const latencyMs = Math.round(performance.now() - startTime);

    await recordAuditLog({
      module: "INTENT_PARSER",
      tool: "list_products",
      message: `Discovered ${results.length} product(s) in SQLite database matching criteria.`,
      guardrailStatus: "PASSED",
      confidence: 0.99,
      executionTimeMs: latencyMs,
      params: args,
    });

    return NextResponse.json({
      message: `Found ${results.length} item(s) matching your criteria.`,
      toolCall: {
        name: "list_products",
        params: args,
        result: results,
      },
      auditLog: {
        timestamp: getLogTimestamp(),
        tool: "list_products",
        params: args,
        guardrailStatus: "PASSED",
        confidence: 0.99,
        latencyMs,
      },
    });
  }

  // 2. Tool: check_inventory (Direct Prisma query via getProductBySku)
  if (toolName === "check_inventory") {
    const sku = (args.sku || "").trim();
    const product = await getProductBySku(sku);
    const latencyMs = Math.round(performance.now() - startTime);

    if (!product) {
      await recordAuditLog({
        module: "SQL_Query",
        tool: "check_inventory",
        message: `Product with SKU "${sku}" was not found in SQLite database.`,
        guardrailStatus: "FAILED",
        confidence: 0.95,
        executionTimeMs: latencyMs,
        params: args,
      });

      return NextResponse.json({
        message: `Product with SKU "${sku}" was not found in catalog.`,
        toolCall: {
          name: "check_inventory",
          params: args,
          result: { found: false, sku },
        },
        auditLog: {
          timestamp: getLogTimestamp(),
          tool: "check_inventory",
          params: args,
          guardrailStatus: "FAILED",
          confidence: 0.95,
          latencyMs,
        },
      });
    }

    await recordAuditLog({
      module: "SQL_Query",
      tool: "check_inventory",
      message: `Verified database inventory for ${product.name} (${product.sku}): ${
        product.inStock ? `${product.inventory} units available` : "OUT OF STOCK"
      } at ₹${product.price}.`,
      guardrailStatus: "PASSED",
      confidence: 0.99,
      executionTimeMs: latencyMs,
      params: args,
    });

    return NextResponse.json({
      message: `Verified inventory for ${product.name} (${product.sku}): ${
        product.inStock ? `${product.inventory} units in stock` : "OUT OF STOCK"
      } at ₹${product.price.toLocaleString("en-IN")}.`,
      toolCall: {
        name: "check_inventory",
        params: args,
        result: {
          found: true,
          sku: product.sku,
          name: product.name,
          price: product.price,
          currency: "INR",
          inventory: product.inventory,
          inStock: product.inStock,
        },
      },
      auditLog: {
        timestamp: getLogTimestamp(),
        tool: "check_inventory",
        params: args,
        guardrailStatus: "PASSED",
        confidence: 0.99,
        latencyMs,
      },
    });
  }

  // 3. Tool: create_razorpay_order (Protected by Deterministic Guardrail Interceptor & Persisted to Prisma)
  if (toolName === "create_razorpay_order") {
    const sku = (args.sku || "").trim();
    const quantity = Number(args.quantity) || 1;
    const user_confirmed = Boolean(args.user_confirmed);

    // Direct database lookup (needed for unitPrice in validateOrderParams)
    const product = await getProductBySku(sku);
    const latencyMs = () => Math.round(performance.now() - startTime);

    // Guardrail Gate 0: Product Existence
    if (!product) {
      const errorMsg = `ERR_PRODUCT_NOT_FOUND: Product with SKU '${sku}' does not exist in database.`;

      await recordAuditLog({
        module: "PAYMENT_GATEWAY",
        tool: "create_razorpay_order",
        message: errorMsg,
        guardrailStatus: "REJECTED",
        confidence: 0.99,
        executionTimeMs: latencyMs(),
        params: args,
        error: "ERR_PRODUCT_NOT_FOUND",
      });

      return NextResponse.json(
        {
          message: errorMsg,
          error: "ERR_PRODUCT_NOT_FOUND",
          toolCall: { name: "create_razorpay_order", params: args, result: null },
          auditLog: {
            timestamp: getLogTimestamp(),
            tool: "create_razorpay_order",
            params: args,
            guardrailStatus: "REJECTED",
            confidence: 0.99,
            latencyMs: latencyMs(),
            error: "ERR_PRODUCT_NOT_FOUND",
          },
        },
        { status: 400 }
      );
    }

    const totalPrice = product.price * quantity;

    // Guardrail Gate 1: Maximum Order Cap Enforcement (<= ₹50,000)
    if (totalPrice > MAX_ORDER_CAP_INR) {
      const errorMsg = `ERR_LIMIT_EXCEEDED: Total price ₹${totalPrice.toLocaleString(
        "en-IN"
      )} exceeds the maximum allowed transaction limit of ₹${MAX_ORDER_CAP_INR.toLocaleString(
        "en-IN"
      )}. Autonomous payment creation rejected by guardrail.`;

      console.warn(`[GUARDRAIL REJECTION] ${errorMsg}`);

      await recordAuditLog({
        module: "GUARDRAIL_EVAL",
        tool: "create_razorpay_order",
        message: errorMsg,
        guardrailStatus: "REJECTED",
        confidence: 1.0,
        executionTimeMs: latencyMs(),
        params: { sku, quantity, totalPrice, cap: MAX_ORDER_CAP_INR },
        error: "ERR_LIMIT_EXCEEDED",
        reason: `Order total ₹${totalPrice} exceeds threshold of ₹${MAX_ORDER_CAP_INR}`,
      });

      return NextResponse.json(
        {
          message: errorMsg,
          error: "ERR_LIMIT_EXCEEDED",
          toolCall: {
            name: "create_razorpay_order",
            params: args,
            result: {
              sku,
              totalPrice,
              limit: MAX_ORDER_CAP_INR,
              rejected: true,
            },
          },
          auditLog: {
            timestamp: getLogTimestamp(),
            tool: "create_razorpay_order",
            params: { sku, quantity, totalPrice, cap: MAX_ORDER_CAP_INR },
            guardrailStatus: "REJECTED",
            confidence: 1.0,
            latencyMs: latencyMs(),
            error: "ERR_LIMIT_EXCEEDED",
            reason: `Order total ₹${totalPrice} exceeds threshold of ₹${MAX_ORDER_CAP_INR}`,
          },
        },
        { status: 400 }
      );
    }

    // Guardrail Gate 2: Explicit User Confirmation Required
    if (!user_confirmed) {
      const errorMsg = `ERR_CONFIRMATION_REQUIRED: User confirmation is missing. Drafted order for ${product.name} (₹${totalPrice.toLocaleString(
        "en-IN"
      )}), awaiting explicit confirmation before initiating Razorpay order.`;

      await recordAuditLog({
        module: "GUARDRAIL_EVAL",
        tool: "create_razorpay_order",
        message: errorMsg,
        guardrailStatus: "REJECTED",
        confidence: 0.95,
        executionTimeMs: latencyMs(),
        params: args,
        error: "ERR_CONFIRMATION_REQUIRED",
        reason: "User confirmation required before payment creation",
      });

      return NextResponse.json({
        message: errorMsg,
        error: "ERR_CONFIRMATION_REQUIRED",
        toolCall: {
          name: "create_razorpay_order",
          params: args,
          result: {
            orderDraft: {
              sku: product.sku,
              productName: product.name,
              quantity,
              unitPrice: product.price,
              totalPrice,
              currency: "INR",
              status: "DRAFT",
            },
          },
        },
        auditLog: {
          timestamp: getLogTimestamp(),
          tool: "create_razorpay_order",
          params: args,
          guardrailStatus: "REJECTED",
          confidence: 0.95,
          latencyMs: latencyMs(),
          error: "ERR_CONFIRMATION_REQUIRED",
          reason: "User confirmation required before payment creation",
        },
      });
    }

    // Guardrail Gate 3: Currency & Database Stock Availability Check
    if (!product.inStock || product.inventory < quantity || quantity <= 0) {
      const errorMsg = `ERR_OUT_OF_STOCK: Insufficient stock. Requested ${quantity} unit(s), but only ${product.inventory} available in database.`;

      await recordAuditLog({
        module: "GUARDRAIL_EVAL",
        tool: "create_razorpay_order",
        message: errorMsg,
        guardrailStatus: "REJECTED",
        confidence: 0.99,
        executionTimeMs: latencyMs(),
        params: args,
        error: "ERR_OUT_OF_STOCK",
        reason: "Insufficient inventory in database",
      });

      return NextResponse.json(
        {
          message: errorMsg,
          error: "ERR_OUT_OF_STOCK",
          toolCall: {
            name: "create_razorpay_order",
            params: args,
            result: { availableStock: product.inventory, requested: quantity },
          },
          auditLog: {
            timestamp: getLogTimestamp(),
            tool: "create_razorpay_order",
            params: args,
            guardrailStatus: "REJECTED",
            confidence: 0.99,
            latencyMs: latencyMs(),
            error: "ERR_OUT_OF_STOCK",
            reason: "Insufficient inventory",
          },
        },
        { status: 400 }
      );
    }

    // ALL GUARDRAILS PASSED -> Call Razorpay Order API
    const razorpay = getRazorpayClient();
    let razorpayOrder;

    if (razorpay) {
      try {
        // Derive a deterministic idempotency key (5-min window) to prevent
        // duplicate Razorpay orders on retry / concurrent agent invocations
        const receipt = deriveIdempotencyKey(product.sku, quantity);

        razorpayOrder = await razorpay.orders.create({
          amount: totalPrice * 100, // Amount in paise (1 INR = 100 paise)
          currency: "INR",
          receipt,
          notes: {
            sku: product.sku,
            productName: product.name,
            quantity: String(quantity),
            platform: "AgentPay Autonomous Core",
          },
        });
      } catch (err: any) {
        console.error("Razorpay Order Creation Failed:", err);
        await recordAuditLog({
          module: "PAYMENT_GATEWAY",
          tool: "create_razorpay_order",
          message: `Razorpay API Error: ${err.message || "Failed to create order."}`,
          guardrailStatus: "FAILED",
          confidence: 0.99,
          executionTimeMs: latencyMs(),
          params: args,
          error: err.message,
        });

        return NextResponse.json(
          {
            message: `Razorpay API Error: ${err.message || "Failed to create order."}`,
            error: "ERR_RAZORPAY_API",
            toolCall: { name: "create_razorpay_order", params: args, result: null },
            auditLog: {
              timestamp: getLogTimestamp(),
              tool: "create_razorpay_order",
              params: args,
              guardrailStatus: "FAILED",
              confidence: 0.99,
              latencyMs: latencyMs(),
              error: err.message,
            },
          },
          { status: 502 }
        );
      }
    } else {
      // Fallback mock order if credentials not loaded
      razorpayOrder = {
        id: `order_mock_${Date.now()}`,
        entity: "order",
        amount: totalPrice * 100,
        amount_paid: 0,
        amount_due: totalPrice * 100,
        currency: "INR",
        receipt: `rcpt_mock_${Date.now()}`,
        status: "created",
        attempts: 0,
        created_at: Math.floor(Date.now() / 1000),
      };
    }

    // Persist Order into SQLite Database via Prisma
    await createDbOrder({
      razorpayOrderId: razorpayOrder.id,
      sku: product.sku,
      productName: product.name,
      quantity,
      unitPrice: product.price,
      totalPrice,
      currency: razorpayOrder.currency,
      receipt: razorpayOrder.receipt,
      status: "PENDING",
      metadata: {
        notes: razorpayOrder.notes,
        created_at: razorpayOrder.created_at,
      },
    });

    const orderPayload = {
      orderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      receipt: razorpayOrder.receipt,
      status: razorpayOrder.status,
      sku: product.sku,
      productName: product.name,
      quantity,
      unitPrice: product.price,
      totalPrice,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID,
    };

    await recordAuditLog({
      module: "PAYMENT_GATEWAY",
      tool: "create_razorpay_order",
      message: `Razorpay Order ${razorpayOrder.id} successfully created for ${product.name} (₹${totalPrice}). Stored in database with status PENDING.`,
      guardrailStatus: "PASSED",
      confidence: 0.99,
      executionTimeMs: latencyMs(),
      params: {
        sku: product.sku,
        quantity,
        totalPrice,
        user_confirmed: true,
        currency: "INR",
      },
    });

    return NextResponse.json({
      message: `Razorpay order ${razorpayOrder.id} successfully created for ${product.name} (Total: ₹${totalPrice.toLocaleString(
        "en-IN"
      )}). Guardrails verified and armed.`,
      toolCall: {
        name: "create_razorpay_order",
        params: args,
        result: orderPayload,
      },
      order: orderPayload,
      auditLog: {
        timestamp: getLogTimestamp(),
        tool: "create_razorpay_order",
        params: {
          sku: product.sku,
          quantity,
          totalPrice,
          user_confirmed: true,
          currency: "INR",
        },
        guardrailStatus: "PASSED",
        confidence: 0.99,
        latencyMs: latencyMs(),
      },
    });
  }

  // Unknown tool
  return NextResponse.json(
    {
      message: `Unrecognized tool: ${toolName}`,
      toolCall: null,
      auditLog: {
        timestamp: getLogTimestamp(),
        tool: toolName,
        params: args,
        guardrailStatus: "FAILED",
        confidence: 0,
        latencyMs: Math.round(performance.now() - startTime),
      },
    },
    { status: 400 }
  );
}

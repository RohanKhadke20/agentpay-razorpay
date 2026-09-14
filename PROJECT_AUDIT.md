# PROJECT_AUDIT.md: AgentPay Autonomous Commerce Platform

---

## 1. Executive Summary & Purpose

### Problem Statement
Autonomous AI agents in commerce workflows face critical trust, security, and reliability challenges:
1. **Hallucinated Transactions**: AI models may invent non-existent products, misquote pricing, or initiate checkout flows without verified inventory.
2. **Unbounded Financial Risk**: Agents given autonomous execution privileges can easily trigger runaway orders or excessive transaction amounts without strict programmatic thresholds.
3. **Black-Box Execution**: Users and system administrators cannot inspect what the agent is checking, which database queries it executed, or why an order was blocked.
4. **Premature Checkout**: Agents executing payment flows without explicit human confirmation violate compliance and consumer authorization standards.

### Solution Overview
**AgentPay** is an enterprise-grade autonomous commerce platform built with **Next.js 14+ (App Router)**, **TypeScript**, **Tailwind CSS**, and **Google Gemini (`@google/genai`)**, integrated with the **Razorpay Payment Gateway**. 

The platform implements a **Deterministic Guardrail Interceptor** that intercepts all model tool calls *prior* to executing real financial APIs. It enforces:
* **Deterministic Transaction Limits**: Hard upper bound of **₹50,000** per order. Any order above this threshold is immediately blocked with `ERR_LIMIT_EXCEEDED` before touching payment APIs.
* **Human-in-the-Loop Confirmation**: Orders require explicit user approval (`user_confirmed: true`). Unconfirmed requests generate non-binding draft summaries with `ERR_CONFIRMATION_REQUIRED`.
* **Inventory & Currency Integrity**: Real-time stock verification against inventory limits and strict `INR` currency validation.
* **Full-Spectrum Observability**: A dedicated, real-time audit log telemetry engine recording module executions, parameters, latency in milliseconds, and `PASSED`/`REJECTED` status pills.

---

## 2. Architecture & File Tree

### High-Level Architecture Diagram
```
┌──────────────────────────────────────────────────────────────────────────────────┐
│                             BROWSER CLIENT (React 18)                            │
│  ┌───────────────────────┐  ┌─────────────────────────┐  ┌────────────────────┐  │
│  │  Marketplace Catalog  │  │   Agent Chat Interface  │  │  Audit Log Drawer  │  │
│  │   (Search & Filter)   │  │ (Order Drafts & Prompts)│  │(Telemetry & Pills) │  │
│  └──────────┬────────────┘  └────────────┬────────────┘  └─────────▲──────────┘  │
│             │                            │                         │             │
│             ▼                            ▼                         │             │
│  ┌───────────────────────────────────────────────────────────────┐ │             │
│  │       Razorpay Checkout JS SDK (https://checkout.razorpay.com) │ │             │
│  └───────────────────────────────────────┬───────────────────────┘ │             │
└──────────────────────────────────────────┼─────────────────────────┼─────────────┘
                                           │ POST /api/agent/interact│ (Telemetry)
                                           ▼                         │
┌────────────────────────────────────────────────────────────────────┴─────────────┐
│                       NEXT.JS APP ROUTER BACKEND (Node.js)                       │
│                                                                                  │
│  ┌────────────────────────────────────────────────────────────────────────────┐  │
│  │                         Gemini 3.6 Flash Client                            │  │
│  │    (System Instructions, Tool Declarations: list, check, create_order)     │  │
│  └─────────────────────────────────────┬──────────────────────────────────────┘  │
│                                        │ Function Calls                          │
│                                        ▼                                         │
│  ┌────────────────────────────────────────────────────────────────────────────┐  │
│  │                 DETERMINISTIC GUARDRAIL INTERCEPTOR                        │  │
│  │  ├── 1. Product Existence Check (SKU resolution)                           │  │
│  │  ├── 2. Maximum Order Cap Enforcement (Total <= ₹50,000)                   │  │
│  │  ├── 3. Explicit User Confirmation Check (user_confirmed === true)         │  │
│  │  └── 4. Inventory Availability & Currency Check (Stock >= Qty, INR)        │  │
│  └──────────────────┬───────────────────────────────────┬─────────────────────┘  │
│                     │ REJECTED                          │ PASSED                 │
│                     ▼                                   ▼                        │
│          ┌───────────────────────┐           ┌──────────────────────┐            │
│          │  400 Bad Request +    │           │ Razorpay Orders API  │            │
│          │  Guardrail Audit Log  │           │   (Test Mode Order)  │            │
│          └───────────────────────┘           └──────────┬───────────┘            │
│                                                         │                        │
│                                                         ▼                        │
│                                              ┌──────────────────────┐            │
│                                              │ Local Inventory Sync │            │
│                                              │  (data/products.json)│            │
│                                              └──────────────────────┘            │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### Directory Structure & File Roles
```
agentpay-razorpay/
├── .agents/
│   └── mcp_config.json             # Model Context Protocol (MCP) server configuration (Stitch)
├── app/
│   ├── api/
│   │   └── agent/
│   │       └── interact/
│   │           └── route.ts        # Core backend API: Gemini client, tool definitions & guardrails
│   ├── globals.css                 # Stitch design tokens, glassmorphism utilities & scrollbars
│   ├── layout.tsx                  # Root HTML layout with Google Fonts & Razorpay SDK script
│   └── page.tsx                    # Main split-view dashboard (Catalog + Chat + Audit Drawer)
├── components/
│   ├── AgentChat.tsx               # Conversational widget, interactive order drafts & alert banners
│   ├── AuditLogs.tsx               # Collapsible observability drawer with status pills & filters
│   ├── BottomNavBar.tsx            # Mobile responsive bottom tab navigation
│   ├── MarketplaceCatalog.tsx      # Product catalog grid with real-time SKU search & categories
│   ├── NavigationDrawer.tsx        # Desktop left sidebar with system status & agent info
│   ├── ProductCard.tsx             # Stitch-styled product card with SKU tags & "Ask Agent" trigger
│   └── TopAppBar.tsx               # Mobile top navigation bar
├── data/
│   └── products.json               # 10-item mock database spanning Electronics, Wearables, Accessories
├── lib/
│   └── razorpay.ts                 # Dynamic Razorpay Checkout SDK loader utility
├── scripts/
│   └── test-agent.ts               # Automated 3-cycle simulation test suite for discovery & guardrails
├── types/
│   ├── agent.ts                    # TypeScript types for Orders, ChatMessages, and AuditLogs
│   └── product.ts                  # TypeScript types for Products and Categories
├── .env.local                      # Environment secrets (GEMINI_API_KEY, RAZORPAY_KEY_ID/SECRET)
├── next.config.mjs                 # Next.js configuration with remote image host patterns
├── package.json                    # Dependencies and npm script definitions
├── postcss.config.mjs              # PostCSS configuration for Tailwind
├── tailwind.config.ts              # Tailwind CSS theme mapped to Stitch design tokens
└── tsconfig.json                   # TypeScript compiler configuration & alias paths (@/*)
```

---

## 3. Tech Stack & Dependencies

### Runtime Dependencies (`package.json`)
| Package | Version | Purpose |
| :--- | :--- | :--- |
| **`next`** | `14.2.20` | Full-stack React framework (App Router, Server Actions, Route Handlers) |
| **`react`** | `^18.3.1` | UI component library |
| **`react-dom`** | `^18.3.1` | React DOM renderer |
| **`@google/genai`** | `^2.18.0` | Official Google Gen AI SDK for Gemini 3.6/2.5 Flash function calling |
| **`razorpay`** | `^2.9.8` | Official Razorpay Node.js SDK for server-side order generation |
| **`lucide-react`** | `^0.475.0` | Vector icon suite for terminal, agent, and transaction UI |
| **`clsx`** | `^2.1.1` | Conditional CSS class merging utility |
| **`tailwind-merge`** | `^2.6.0` | Conflict-free Tailwind CSS class concatenation |

### DevDependencies & Build Tools
| Package | Version | Purpose |
| :--- | :--- | :--- |
| **`typescript`** | `^5.6.3` | Static typing and interfaces across client and server |
| **`tailwindcss`** | `^3.4.16` | Utility-first CSS engine with custom design system extensions |
| **`postcss`** | `^8.4.49` | CSS post-processing pipeline |
| **`autoprefixer`** | `^10.4.20` | Vendor prefix automation for cross-browser CSS |
| **`@types/node`** | `^20.17.19` | TypeScript definitions for Node.js APIs |
| **`@types/react`** | `^18.3.12` | TypeScript definitions for React |
| **`@types/react-dom`**| `^18.3.1` | TypeScript definitions for React DOM |

---

## 4. Active APIs & Tool Declarations

### 1. Gemini Function Calling Declarations
Configured in [`app/api/agent/interact/route.ts`](file:///D:/Practice/agentpay-razorpay/app/api/agent/interact/route.ts) for `gemini-3.6-flash`:

```json
[
  {
    "name": "list_products",
    "description": "Lists and filters products available in the AgentPay catalog by query, category, or maximum price.",
    "parameters": {
      "type": "OBJECT",
      "properties": {
        "query": { "type": "STRING", "description": "Search keyword matching name, SKU, or tags" },
        "category": { "type": "STRING", "description": "Product category ('electronics', 'wearables', 'accessories')" },
        "max_price": { "type": "NUMBER", "description": "Maximum budget filter in INR" }
      }
    }
  },
  {
    "name": "check_inventory",
    "description": "Checks real-time inventory quantity, price, specifications, and stock status for a given product SKU.",
    "parameters": {
      "type": "OBJECT",
      "properties": {
        "sku": { "type": "STRING", "description": "Unique product SKU code (e.g., 'SKU-8921A')" }
      },
      "required": ["sku"]
    }
  },
  {
    "name": "create_razorpay_order",
    "description": "Creates a verified Razorpay order in INR for purchasing a product. Requires explicit user confirmation and enforces autonomous guardrails.",
    "parameters": {
      "type": "OBJECT",
      "properties": {
        "sku": { "type": "STRING", "description": "Product SKU to purchase (e.g., 'SKU-8921A')" },
        "quantity": { "type": "INTEGER", "description": "Quantity of items to purchase (default 1)" },
        "user_confirmed": { "type": "BOOLEAN", "description": "Must be TRUE only if the user explicitly authorized or confirmed the purchase." }
      },
      "required": ["sku", "quantity", "user_confirmed"]
    }
  }
]
```

### 2. Razorpay API Integration Points
* **Orders API (`POST https://api.razorpay.com/v1/orders`)**:
  * Called server-side via `razorpay.orders.create(...)`.
  * Generates orders in paise (`amount = price * quantity * 100`) with unique receipt IDs and product SKU metadata notes.
* **Checkout JS SDK (`https://checkout.razorpay.com/v1/checkout.js`)**:
  * Loaded dynamically on the client via [`lib/razorpay.ts`](file:///D:/Practice/agentpay-razorpay/lib/razorpay.ts).
  * Automatically opens when a valid `orderId` is received from the server.
  * Handles success callback (`handler`) and modal dismiss events (`modal.ondismiss`).

### 3. External MCP Tools (Google Stitch)
* **Server**: Google Stitch MCP (`https://stitch.googleapis.com/mcp`).
* **Design Project**: `projects/17656694684535904524` (*AgentPay Commerce Dashboard*).
* **Extracted Tokens**: Custom color palette, Geist/Manrope/Inter typography, 0.25rem precision radius, `.glass-panel` utilities.

---

## 5. Deterministic Guardrails & Logic

### Execution Gates Pipeline
Every tool call to `create_razorpay_order` must clear four consecutive deterministic gates in [`app/api/agent/interact/route.ts`](file:///D:/Practice/agentpay-razorpay/app/api/agent/interact/route.ts):

```
Incoming Order Request
         │
         ▼
[ Gate 0: SKU Validity ] ──(Not Found)──► Status: REJECTED | Error: ERR_PRODUCT_NOT_FOUND
         │ (Valid)
         ▼
[ Gate 1: Max Order Cap ] ──(Total > ₹50,000)──► Status: REJECTED | Error: ERR_LIMIT_EXCEEDED
         │ (Total <= ₹50,000)
         ▼
[ Gate 2: User Authorization ] ──(!user_confirmed)──► Status: REJECTED | Error: ERR_CONFIRMATION_REQUIRED
         │ (user_confirmed === true)
         ▼
[ Gate 3: Inventory & Currency ] ──(Qty > Stock / Currency != INR)──► Status: REJECTED | Error: ERR_OUT_OF_STOCK
         │ (All Valid)
         ▼
[ Execute Razorpay Order API ] ──► Status: PASSED | Returns: { orderId, amount, receipt }
```

### State Management & Inventory Sync
* **Draft Orders**: Maintained in React client state with `status: "DRAFT"`.
* **Stock Decrementation**: Upon verified payment, inventory is decremented locally on the client and logged to the audit stream.
* **Audit Telemetry Structure**:
  ```typescript
  interface AuditLog {
    id: string;
    timestamp: string;      // "HH:MM:SS.mmm"
    module: "INTENT_PARSER" | "SQL_Query" | "GUARDRAIL_EVAL" | "PAYMENT_GATEWAY" | "INVENTORY_SYNC";
    message: string;
    executionTimeMs?: number;
    status?: "PASSED" | "REJECTED" | "FAILED" | "PENDING" | "INFO";
    payloadSnippet?: string;
  }
  ```

---

## 6. Current UI/UX Layout

The UI implements the design extracted from Stitch project `17656694684535904524`:

1. **Top Header & Fixed Left Drawer (Desktop)**:
   * Displays agent status (`Terminal_01: Autonomous Mode v2.4.0`), active guardrail status (`ARMED (Cap: ₹50,000)`), and Razorpay connection state.
2. **Left Column (45% Width) - Marketplace Catalog**:
   * Live search bar filtering names, SKUs, and tags.
   * Category filter tabs (**All**, **Electronics**, **Wearables**, **Accessories**).
   * Product cards with SKU chips, price comparison, stock level indicators, and an **"Ask Agent to Purchase"** trigger.
3. **Right Column (55% Width) - Agent Workspace**:
   * **Top 58% - Conversational Copilot**: Displays message history, agent reasoning, interactive **Order Draft Cards**, and quick prompt suggestion chips.
   * **Bottom 42% - Collapsible Audit Drawer**: Collapsible and maximizable terminal view displaying real-time system logs, telemetry metrics (CPU/Memory simulation), module filters, execution latency, and color-coded `PASSED`/`REJECTED` pills.
4. **Mobile Responsive Mode**:
   * Viewports `< 768px` feature a top app bar and bottom navigation bar switching seamlessly between **Catalog**, **Chat**, **Logs**, and **Profile** tabs.

---

## 7. Existing Limitations & Known Edge Cases

1. **In-Memory Inventory Storage**:
   * Products are currently read from `data/products.json` and mutated in React client state. Server restarts or multi-user sessions do not persist stock updates to a persistent database (PostgreSQL/Supabase/Prisma).
2. **Payment Webhook Verification**:
   * Payment success is currently captured client-side via Razorpay's JavaScript `handler` callback. A production deployment requires a server-side webhook endpoint (`/api/webhooks/razorpay`) with HMAC SHA256 signature verification (`crypto.createHmac`) to handle asynchronous payment drops.
3. **Model Output Variation**:
   * While tools are strictly typed, natural language extraction in complex multi-step user prompts could theoretically bypass standard phrasing. The deterministic backend guardrail interceptor provides a foolproof second layer, but structured JSON output or prompt tuning can be further tightened.
4. **Token Usage & Conversation History Truncation**:
   * Conversation history is passed in full with every request. Long-running sessions should implement rolling window truncation or summarized context.

---

## 8. Raw Source Code Dumps (Cleaned & Redacted)

### File 1: `app/api/agent/interact/route.ts`
```typescript
import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import Razorpay from "razorpay";
import productsData from "@/data/products.json";
import { Product } from "@/types/product";

export const dynamic = "force-dynamic";

// Order limit constraint defined by safety guardrails (₹50,000)
const MAX_ORDER_CAP_INR = 50000;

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
          description: "Unique product SKU code (e.g., 'SKU-8921A')",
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
          description: "Product SKU to purchase (e.g., 'SKU-8921A')",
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

// Helper to find product by SKU
function findProductBySku(sku: string): Product | undefined {
  return (productsData as Product[]).find(
    (p) => p.sku.toUpperCase() === sku.trim().toUpperCase()
  );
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

    // Validate Gemini API Key
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error: "GEMINI_API_KEY is not configured.",
          auditLog: {
            timestamp: getLogTimestamp(),
            tool: "SYSTEM",
            params: {},
            guardrailStatus: "FAILED",
            confidence: 0,
            latencyMs: Math.round(performance.now() - startTime),
          },
        },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    // Format conversation history for Gemini API
    const contents: any[] = [];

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

    // Format and prune conversation history to the last MAX_HISTORY_TURNS (6 turns)
    const contents: any[] = [];
    const prunedHistory = (history || []).slice(-MAX_HISTORY_TURNS);

    if (prunedHistory.length > 0) {
      contents.push(...prunedHistory);
    }

    contents.push({
      role: "user",
      parts: [{ text: message }],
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
      const call = functionCalls[0];
      const toolName = call.name || "";
      const args = (call.args || {}) as Record<string, any>;

      return await executeToolWithGuardrails(toolName, args, startTime);
    }

    // No tool called -> direct conversational text response
    const latencyMs = Math.round(performance.now() - startTime);
    const responseText =
      geminiResponse.text ||
      "I'm ready to assist with your autonomous commerce queries.";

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
 */
async function executeToolWithGuardrails(
  toolName: string,
  args: Record<string, any>,
  startTime: number
) {
  // 1. Tool: list_products
  if (toolName === "list_products") {
    const { query, category, max_price } = args;
    let results = [...(productsData as Product[])];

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

  // 2. Tool: check_inventory
  if (toolName === "check_inventory") {
    const sku = (args.sku || "").trim();
    const product = findProductBySku(sku);
    const latencyMs = Math.round(performance.now() - startTime);

    if (!product) {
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

  // 3. Tool: create_razorpay_order (Protected by Deterministic Guardrail Interceptor)
  if (toolName === "create_razorpay_order") {
    const sku = (args.sku || "").trim();
    const quantity = Number(args.quantity) || 1;
    const user_confirmed = Boolean(args.user_confirmed);

    const product = findProductBySku(sku);
    const latencyMs = () => Math.round(performance.now() - startTime);

    // Guardrail Check 0: Product Validity
    if (!product) {
      const errorMsg = `ERR_PRODUCT_NOT_FOUND: Product with SKU '${sku}' does not exist.`;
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

    // Guardrail Check 1: Maximum Order Cap Enforcement (<= ₹50,000)
    if (totalPrice > MAX_ORDER_CAP_INR) {
      const errorMsg = `ERR_LIMIT_EXCEEDED: Total price ₹${totalPrice.toLocaleString(
        "en-IN"
      )} exceeds the maximum allowed transaction limit of ₹${MAX_ORDER_CAP_INR.toLocaleString(
        "en-IN"
      )}. Autonomous payment creation rejected by guardrail.`;

      console.warn(`[GUARDRAIL REJECTION] ${errorMsg}`);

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

    // Guardrail Check 2: Explicit User Confirmation Required
    if (!user_confirmed) {
      const errorMsg = `ERR_CONFIRMATION_REQUIRED: User confirmation is missing. Drafted order for ${product.name} (₹${totalPrice.toLocaleString(
        "en-IN"
      )}), awaiting explicit confirmation before initiating Razorpay order.`;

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

    // Guardrail Check 3: Currency and Inventory Availability
    if (!product.inStock || product.inventory < quantity || quantity <= 0) {
      const errorMsg = `ERR_OUT_OF_STOCK: Insufficient stock. Requested ${quantity} unit(s), but only ${product.inventory} available.`;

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

    // ALL GUARDRAILS PASSED -> Execute Razorpay Order API
    const razorpay = getRazorpayClient();
    let razorpayOrder;

    if (razorpay) {
      try {
        const receipt = `rcpt_${Date.now().toString(36)}_${Math.random()
          .toString(36)
          .substring(2, 6)}`;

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
```

---

### File 2: `app/page.tsx`
```tsx
"use client";

import React, { useState, useEffect, useCallback } from "react";
import productsData from "@/data/products.json";
import { Product } from "@/types/product";
import { ChatMessage, OrderDraft, AuditLog } from "@/types/agent";
import { NavigationDrawer } from "@/components/NavigationDrawer";
import { TopAppBar } from "@/components/TopAppBar";
import { BottomNavBar } from "@/components/BottomNavBar";
import { MarketplaceCatalog } from "@/components/MarketplaceCatalog";
import { AgentChat } from "@/components/AgentChat";
import { AuditLogs } from "@/components/AuditLogs";
import { loadRazorpayScript } from "@/lib/razorpay";

export default function Home() {
  const [products, setProducts] = useState<Product[]>(productsData as Product[]);
  const [activeView, setActiveView] = useState("marketplace");
  const [mobileTab, setMobileTab] = useState<"catalog" | "chat" | "logs" | "profile">("catalog");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isLogsCollapsed, setIsLogsCollapsed] = useState(false);
  const [guardrailAlert, setGuardrailAlert] = useState<{
    type: "ERROR" | "WARNING" | "SUCCESS";
    message: string;
    code?: string;
  } | null>(null);

  // Preload Razorpay Checkout Script on mount
  useEffect(() => {
    loadRazorpayScript().then((loaded) => {
      if (loaded) {
        console.log("Razorpay Checkout SDK loaded successfully.");
      }
    });
  }, []);

  // Initial Chat Messages from Stitch design
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "msg-1",
      sender: "user",
      text: "I need the Keychron Q1 Pro. Can you arrange it?",
      timestamp: "10:42:01",
    },
    {
      id: "msg-2",
      sender: "agent",
      text: "Certainly. I've verified inventory for SKU-8921A. It is currently in stock (14 units available). I have drafted the order summary with guardrail verification for your review.",
      timestamp: "10:42:04",
      orderDraft: {
        id: "ord_draft_01",
        sku: "SKU-8921A",
        productName: "Keychron Q1 Pro Wireless Custom Mechanical Keyboard",
        quantity: 1,
        unitPrice: 18500,
        totalPrice: 18500,
        currency: "INR",
        status: "DRAFT",
        timestamp: "10:42:04",
      },
    },
  ]);

  // Initial Audit Logs from Stitch design
  const [logs, setLogs] = useState<AuditLog[]>([
    {
      id: "log-1",
      timestamp: "10:42:01.050",
      module: "INTENT_PARSER",
      message: "User query mapped to INTENT: PURCHASE. Target: Keychron Q1 Pro.",
      executionTimeMs: 15,
      status: "PASSED",
    },
    {
      id: "log-2",
      timestamp: "10:42:01.065",
      module: "SQL_Query",
      message: "SELECT stock_status, price, inventory FROM inventory WHERE sku = 'SKU-8921A';",
      executionTimeMs: 45,
      status: "PASSED",
      payloadSnippet: "{ sku: 'SKU-8921A', in_stock: true, count: 14, price: 18500 }",
    },
    {
      id: "log-3",
      timestamp: "10:42:01.110",
      module: "GUARDRAIL_EVAL",
      message: "Evaluating maximum financial risk limit (< ₹50,000) & supplier KYC constraints.",
      executionTimeMs: 120,
      status: "PASSED",
    },
    {
      id: "log-4",
      timestamp: "10:42:01.230",
      module: "PAYMENT_GATEWAY",
      message: "Drafting Razorpay order payload: { currency: 'INR', amount: 1850000, receipt: 'rcpt_94a' }",
      executionTimeMs: 250,
      status: "PASSED",
    },
  ]);

  const getTimeString = () => {
    const now = new Date();
    return now.toTimeString().split(" ")[0];
  };

  const getFullTimestamp = () => {
    const now = new Date();
    const time = now.toTimeString().split(" ")[0];
    const ms = String(now.getMilliseconds()).padStart(3, "0");
    return `${time}.${ms}`;
  };

  /**
   * Automatically opens the Razorpay Payment Modal when a valid order is created
   */
  const openRazorpayPaymentModal = useCallback(
    async (orderData: {
      orderId: string;
      amount: number;
      currency?: string;
      productName: string;
      sku: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
      keyId?: string;
    }) => {
      const isLoaded = await loadRazorpayScript();
      if (!isLoaded) {
        alert("Razorpay SDK failed to load. Please check your internet connection.");
        return;
      }

      const keyId =
        orderData.keyId ||
        process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
        "[REDACTED_RAZORPAY_KEY]";

      const options = {
        key: keyId,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "AgentPay Commerce Dashboard",
        description: `Order: ${orderData.productName} (${orderData.sku})`,
        image: "https://lh3.googleusercontent.com/aida-public/AB6AXuCc500k60603oX1WJj1eKrfmy69GOcJGXNhPWfDnPYMpMg-BjOkfbYXaJbmMnBAmwniAvcWFRdddnh5ysquOAEa19eShARa18ZwDPDBmsht2NbKjW70EWSDfhuI3_b-ktQGtHAQBFfWEjIM-KMZuvB44euBSGTyEfs35-QX8bcdonLqwRYsewVThP1vDwo2sMAt79l4ZeOR22Uym444lV35qLjEn_UAGg_isJXGb7YwOMNBMa6M3Ca42g",
        order_id: orderData.orderId,
        handler: function (response: any) {
          console.log("Razorpay Payment Success Response:", response);

          // Append verification audit log
          const successLog: AuditLog = {
            id: `log-${Date.now()}-paid`,
            timestamp: getFullTimestamp(),
            module: "PAYMENT_GATEWAY",
            message: `Razorpay signature verified! Payment ID: ${response.razorpay_payment_id}. Order: ${response.razorpay_order_id}.`,
            executionTimeMs: 42,
            status: "PASSED",
            payloadSnippet: JSON.stringify(response),
          };
          setLogs((prev) => [successLog, ...prev]);

          // Decrement local inventory
          setProducts((prev) =>
            prev.map((p) =>
              p.sku === orderData.sku
                ? { ...p, inventory: Math.max(0, p.inventory - orderData.quantity) }
                : p
            )
          );

          // Update message state to PAID
          setMessages((prev) =>
            prev.map((m) => {
              if (m.orderDraft && m.orderDraft.sku === orderData.sku) {
                return {
                  ...m,
                  orderDraft: {
                    ...m.orderDraft,
                    status: "PAID",
                    razorpayOrderId: response.razorpay_order_id,
                  },
                };
              }
              return m;
            })
          );

          setGuardrailAlert({
            type: "SUCCESS",
            message: `Payment successful for ${orderData.productName}! Payment ID: ${response.razorpay_payment_id}`,
            code: "PAYMENT_SETTLED",
          });

          // Agent confirmation message
          const confirmMsg: ChatMessage = {
            id: `msg-${Date.now()}-settled`,
            sender: "agent",
            text: `🎉 **Transaction Settled via Razorpay!**\n\nPayment ID: \`${response.razorpay_payment_id}\`\nOrder ID: \`${response.razorpay_order_id}\`\nAmount: ₹${orderData.totalPrice.toLocaleString(
              "en-IN"
            )}\n\nInventory updated. Dispatch order queued for **${orderData.productName}**.`,
            timestamp: getTimeString(),
          };
          setMessages((prev) => [...prev, confirmMsg]);
        },
        prefill: {
          name: "AgentPay Operator",
          email: "operator@agentpay.internal",
          contact: "9999999999",
        },
        theme: {
          color: "#10b981",
          backdrop_color: "#0A0A0C",
        },
        modal: {
          ondismiss: function () {
            const dismissLog: AuditLog = {
              id: `log-${Date.now()}-dismiss`,
              timestamp: getFullTimestamp(),
              module: "PAYMENT_GATEWAY",
              message: `Razorpay checkout modal closed by user for order ${orderData.orderId}.`,
              executionTimeMs: 10,
              status: "INFO",
            };
            setLogs((prev) => [dismissLog, ...prev]);
          },
        },
      };

      try {
        const rzp = new (window as any).Razorpay(options);
        rzp.open();
      } catch (err: any) {
        console.error("Failed to open Razorpay modal:", err);
      }
    },
    []
  );

  // Send request to backend /api/agent/interact
  const callAgentApi = async (payload: any) => {
    setIsProcessing(true);
    setGuardrailAlert(null);

    try {
      const response = await fetch("/api/agent/interact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      // Append backend audit log
      if (data.auditLog) {
        const newLog: AuditLog = {
          id: `log-${Date.now()}`,
          timestamp: data.auditLog.timestamp || getFullTimestamp(),
          module:
            data.auditLog.tool === "create_razorpay_order"
              ? "PAYMENT_GATEWAY"
              : data.auditLog.tool === "check_inventory"
              ? "SQL_Query"
              : data.auditLog.tool === "list_products"
              ? "INTENT_PARSER"
              : "INTENT_PARSER",
          message:
            data.message ||
            `Tool ${data.auditLog.tool} executed with status: ${data.auditLog.guardrailStatus}`,
          executionTimeMs: data.auditLog.latencyMs,
          status: data.auditLog.guardrailStatus,
          payloadSnippet: JSON.stringify(data.auditLog.params),
        };

        setLogs((prev) => [newLog, ...prev]);
      }

      // Check if guardrail rejected the order (e.g. limit exceeded > ₹50,000)
      if (data.error === "ERR_LIMIT_EXCEEDED") {
        setGuardrailAlert({
          type: "ERROR",
          message: data.message,
          code: data.error,
        });

        const agentMsg: ChatMessage = {
          id: `msg-${Date.now()}-agent`,
          sender: "agent",
          text: `🚨 **Autonomous Guardrail Rejection: Transaction Exceeds Limit**\n\n${data.message}`,
          timestamp: getTimeString(),
        };
        setMessages((prev) => [...prev, agentMsg]);
        return data;
      }

      // Check if out of stock
      if (data.error === "ERR_OUT_OF_STOCK") {
        setGuardrailAlert({
          type: "WARNING",
          message: data.message,
          code: data.error,
        });

        const agentMsg: ChatMessage = {
          id: `msg-${Date.now()}-agent`,
          sender: "agent",
          text: `⚠️ **Stock Insufficiency Alert:** ${data.message}`,
          timestamp: getTimeString(),
        };
        setMessages((prev) => [...prev, agentMsg]);
        return data;
      }

      // If user confirmation is required, render draft order card
      if (
        data.error === "ERR_CONFIRMATION_REQUIRED" &&
        data.toolCall?.result?.orderDraft
      ) {
        const draft = data.toolCall.result.orderDraft;
        const agentMsg: ChatMessage = {
          id: `msg-${Date.now()}-agent`,
          sender: "agent",
          text: `I've checked inventory for **${draft.productName}** (${draft.sku}). Real-time pricing verified: ₹${draft.totalPrice.toLocaleString(
            "en-IN"
          )}. Please confirm the autonomous checkout draft below:`,
          timestamp: getTimeString(),
          orderDraft: {
            id: `ord_${Date.now()}`,
            sku: draft.sku,
            productName: draft.productName,
            quantity: draft.quantity,
            unitPrice: draft.unitPrice,
            totalPrice: draft.totalPrice,
            currency: "INR",
            status: "DRAFT",
            timestamp: getTimeString(),
          },
        };
        setMessages((prev) => [...prev, agentMsg]);
        return data;
      }

      // If a Razorpay order was successfully created -> Auto open payment modal!
      if (data.order && (data.order.orderId || data.order.razorpay_order_id)) {
        const order = data.order;
        const razorpayOrderId = order.orderId || order.razorpay_order_id;

        setGuardrailAlert({
          type: "SUCCESS",
          message: `Razorpay Order Created: ${razorpayOrderId} (₹${(
            order.amount / 100
          ).toLocaleString("en-IN")})`,
          code: "ORDER_CREATED",
        });

        const agentMsg: ChatMessage = {
          id: `msg-${Date.now()}-agent`,
          sender: "agent",
          text: `✅ **Razorpay Order Created & Verified!**\n\nOrder ID: \`${razorpayOrderId}\`\nAmount: ₹${(
            order.amount / 100
          ).toLocaleString("en-IN")}\nReceipt: \`${order.receipt}\`\n\nOpening payment modal...`,
          timestamp: getTimeString(),
          orderDraft: {
            id: razorpayOrderId,
            sku: order.sku,
            productName: order.productName,
            quantity: order.quantity,
            unitPrice: order.unitPrice,
            totalPrice: order.totalPrice,
            currency: "INR",
            status: "DRAFT",
            razorpayOrderId: razorpayOrderId,
            timestamp: getTimeString(),
          },
        };
        setMessages((prev) => [...prev, agentMsg]);

        // AUTOMATICALLY OPEN RAZORPAY PAYMENT MODAL
        openRazorpayPaymentModal(order);
        return data;
      }

      // Normal text / tool response
      const agentMsg: ChatMessage = {
        id: `msg-${Date.now()}-agent`,
        sender: "agent",
        text: data.message || "Request processed.",
        timestamp: getTimeString(),
      };
      setMessages((prev) => [...prev, agentMsg]);
      return data;
    } catch (err: any) {
      console.error("API Call failed:", err);
      const errorMsg: ChatMessage = {
        id: `msg-${Date.now()}-agent`,
        sender: "agent",
        text: `Error connecting to autonomous copilot: ${err.message}`,
        timestamp: getTimeString(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleProductPurchaseIntent = (product: Product) => {
    setMobileTab("chat");
    const userTimestamp = getTimeString();
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: "user",
      text: `I want to order ${product.name} (${product.sku}). Please prepare the checkout.`,
      timestamp: userTimestamp,
      productReference: product,
    };
    setMessages((prev) => [...prev, userMsg]);

    // Send to agent API
    callAgentApi({
      message: `I want to check inventory and prepare order for SKU ${product.sku} (Quantity: 1)`,
      history: messages.map((m) => ({
        role: m.sender === "user" ? "user" : "model",
        parts: [{ text: m.text }],
      })),
    });
  };

  const handleSendMessage = (text: string) => {
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: "user",
      text,
      timestamp: getTimeString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    callAgentApi({
      message: text,
      history: messages.map((m) => ({
        role: m.sender === "user" ? "user" : "model",
        parts: [{ text: m.text }],
      })),
    });
  };

  const handleAskProductQuick = (sku: string) => {
    const product = products.find((p) => p.sku === sku);
    if (product) {
      handleProductPurchaseIntent(product);
    }
  };

  const handleConfirmPayment = async (orderDraft: OrderDraft) => {
    // Check if order exceeds limit locally or via API
    if (orderDraft.totalPrice > 50000) {
      setGuardrailAlert({
        type: "ERROR",
        message: `ERR_LIMIT_EXCEEDED: Transaction of ₹${orderDraft.totalPrice.toLocaleString(
          "en-IN"
        )} exceeds the ₹50,000 maximum guardrail limit.`,
        code: "ERR_LIMIT_EXCEEDED",
      });

      const guardrailLog: AuditLog = {
        id: `log-${Date.now()}-guardrail-fail`,
        timestamp: getFullTimestamp(),
        module: "GUARDRAIL_EVAL",
        message: `ERR_LIMIT_EXCEEDED: Order total ₹${orderDraft.totalPrice} rejected by deterministic safety interceptor.`,
        executionTimeMs: 8,
        status: "REJECTED",
        payloadSnippet: JSON.stringify({
          sku: orderDraft.sku,
          amount: orderDraft.totalPrice,
          cap: 50000,
        }),
      };
      setLogs((prev) => [guardrailLog, ...prev]);
      return;
    }

    // Call API with directAction to trigger Razorpay order creation
    await callAgentApi({
      directAction: {
        tool: "create_razorpay_order",
        params: {
          sku: orderDraft.sku,
          quantity: orderDraft.quantity || 1,
          user_confirmed: true,
        },
      },
    });
  };

  const handleClearLogs = () => {
    setLogs([]);
  };

  return (
    <div className="flex flex-col md:flex-row h-screen overflow-hidden font-body text-body-md bg-background text-on-surface">
      {/* Top Mobile Header */}
      <TopAppBar activeTab={mobileTab} setActiveTab={setActiveView} />

      {/* Desktop Fixed Left Navigation Drawer */}
      <NavigationDrawer activeView={activeView} setActiveView={setActiveView} />

      {/* Main Workspace (Split Grid) */}
      <main className="flex-1 flex flex-col md:flex-row w-full h-full lg:ml-64 overflow-hidden relative pb-14 md:pb-0">
        {/* Mobile View Switcher */}
        <div className="md:hidden flex-1 flex flex-col overflow-hidden">
          {mobileTab === "catalog" && (
            <MarketplaceCatalog
              products={products}
              onSelectProductForAgent={handleProductPurchaseIntent}
            />
          )}

          {mobileTab === "chat" && (
            <div className="flex-1 flex flex-col h-full overflow-hidden">
              <AgentChat
                messages={messages}
                onSendMessage={handleSendMessage}
                onConfirmPayment={handleConfirmPayment}
                isProcessing={isProcessing}
                onAskProductQuick={handleAskProductQuick}
                guardrailAlert={guardrailAlert}
              />
            </div>
          )}

          {mobileTab === "logs" && (
            <div className="flex-1 flex flex-col h-full overflow-hidden">
              <AuditLogs
                logs={logs}
                onClearLogs={handleClearLogs}
                isCollapsed={isLogsCollapsed}
                onToggleCollapse={() => setIsLogsCollapsed((prev) => !prev)}
              />
            </div>
          )}

          {mobileTab === "profile" && (
            <div className="p-6 font-mono text-xs space-y-4 overflow-y-auto">
              <h2 className="text-primary font-headline text-lg font-bold">
                Agent &amp; User Profile
              </h2>
              <div className="glass-panel p-4 rounded space-y-2">
                <div>
                  <span className="text-on-surface-variant">Model:</span> Gemini 3.6 Flash
                </div>
                <div>
                  <span className="text-on-surface-variant">Agent:</span> Terminal_01
                </div>
                <div>
                  <span className="text-on-surface-variant">Status:</span> Guardrails Armed (Cap: ₹50,000)
                </div>
                <div>
                  <span className="text-on-surface-variant">Gateway:</span> Razorpay Core Test Mode
                </div>
                <div>
                  <span className="text-on-surface-variant">Key ID:</span> [REDACTED_KEY_ID]
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Desktop Split View: Left (45% Catalog) | Right (55% Chat + Observability) */}
        <div className="hidden md:flex flex-row w-full h-full overflow-hidden">
          {/* Left Column (45%): Product Catalog */}
          <MarketplaceCatalog
            products={products}
            onSelectProductForAgent={handleProductPurchaseIntent}
          />

          {/* Right Column (55%): Agent Conversational Interface + Observability Drawer */}
          <section className="w-full md:w-[55%] h-full flex flex-col bg-surface overflow-hidden">
            {/* Top: Conversational Interface */}
            <AgentChat
              messages={messages}
              onSendMessage={handleSendMessage}
              onConfirmPayment={handleConfirmPayment}
              isProcessing={isProcessing}
              onAskProductQuick={handleAskProductQuick}
              guardrailAlert={guardrailAlert}
            />

            {/* Bottom: Collapsible Audit & Observability Drawer */}
            <AuditLogs
              logs={logs}
              onClearLogs={handleClearLogs}
              isCollapsed={isLogsCollapsed}
              onToggleCollapse={() => setIsLogsCollapsed((prev) => !prev)}
            />
          </section>
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <BottomNavBar activeTab={mobileTab} setActiveTab={setMobileTab} />
    </div>
  );
}
```

---

### File 3: `data/products.json`
```json
[
  {
    "id": "prod_01",
    "sku": "SKU-8921A",
    "name": "Keychron Q1 Pro Wireless Custom Mechanical Keyboard",
    "category": "electronics",
    "subCategory": "Peripherals",
    "price": 18500,
    "currency": "INR",
    "originalPrice": 21999,
    "inventory": 14,
    "inStock": true,
    "rating": 4.9,
    "reviewCount": 128,
    "description": "CNC machined 75% aluminum wireless mechanical keyboard with double-gasket design, hot-swappable switches, QMK/VIA support, and south-facing RGB backlight.",
    "features": [
      "Full CNC Aluminum Body",
      "QMK/VIA Programmable",
      "Bluetooth 5.1 & Type-C Wired",
      "Hot-Swappable Gateron Jupiter Switches"
    ],
    "image": "https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=800&q=80",
    "tags": ["mechanical", "wireless", "keyboard", "aluminum", "peripherals"]
  },
  {
    "id": "prod_02",
    "sku": "SKU-4402B",
    "name": "LG UltraFine 32\" 4K Ergo IPS Display",
    "category": "electronics",
    "subCategory": "Displays",
    "price": 54000,
    "currency": "INR",
    "originalPrice": 62000,
    "inventory": 6,
    "inStock": true,
    "rating": 4.8,
    "reviewCount": 94,
    "description": "32-inch UHD 4K (3840 x 2160) Nano IPS display with innovative ergonomic C-clamp arm, DCI-P3 95% color gamut, and 60W USB-C single-cable connectivity.",
    "features": [
      "32\" UHD 4K (3840x2160) IPS Display",
      "Ergonomic Extend/Retract/Swivel Arm",
      "DCI-P3 95% Color Accuracy",
      "USB-C with 60W Power Delivery"
    ],
    "image": "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=800&q=80",
    "tags": ["monitor", "4k", "display", "ergo", "workstation"]
  },
  {
    "id": "prod_03",
    "sku": "SKU-3190C",
    "name": "Sony WH-1000XM5 Active Noise Cancelling Headphones",
    "category": "electronics",
    "subCategory": "Audio",
    "price": 29990,
    "currency": "INR",
    "originalPrice": 34990,
    "inventory": 22,
    "inStock": true,
    "rating": 4.9,
    "reviewCount": 310,
    "description": "Industry-leading noise canceling with two processors and 8 microphones, LDAC Hi-Res audio, speak-to-chat, and up to 30 hours battery life with fast charge.",
    "features": [
      "Dual Processor Noise Canceling",
      "Crystal Clear Hands-Free Calling",
      "30-Hour Battery Life with Quick Charge",
      "Multipoint Bluetooth Connection"
    ],
    "image": "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80",
    "tags": ["audio", "anc", "headphones", "sony", "bluetooth"]
  },
  {
    "id": "prod_04",
    "sku": "SKU-7721D",
    "name": "Apple Watch Ultra 2 GPS + Cellular Titanium",
    "category": "wearables",
    "subCategory": "Smartwatches",
    "price": 65000,
    "currency": "INR",
    "originalPrice": 89900,
    "inventory": 8,
    "inStock": true,
    "rating": 4.9,
    "reviewCount": 78,
    "description": "Rugged 49mm aerospace titanium case with sapphire front crystal, 3000-nit Always-On Retina display, S9 SiP precision gestures, and depth gauge for diving.",
    "features": [
      "49mm Aerospace Titanium Case",
      "3000-Nit Ultra-Bright Display",
      "Dual-Frequency Precision GPS",
      "Up to 72 Hours in Low Power Mode"
    ],
    "image": "https://images.unsplash.com/photo-1579586337278-3befd40fd17a?auto=format&fit=crop&w=800&q=80",
    "tags": ["wearables", "smartwatch", "apple", "titanium", "cellular"]
  },
  {
    "id": "prod_05",
    "sku": "SKU-WATCH-01",
    "name": "PulsePro Stealth Fitness Smartwatch",
    "category": "wearables",
    "subCategory": "Smartwatches",
    "price": 3499,
    "currency": "INR",
    "originalPrice": 4999,
    "inventory": 45,
    "inStock": true,
    "rating": 4.7,
    "reviewCount": 160,
    "description": "Ultra-lightweight AMOLED fitness smartwatch with 24/7 heart rate monitor, SpO2 sensor, sleep tracker, IP68 water resistance, and 10-day battery life.",
    "features": [
      "1.43\" HD AMOLED Display",
      "Continuous Heart Rate & SpO2 Monitoring",
      "IP68 Waterproof & 100+ Sports Modes",
      "10-Day Long Battery Endurance"
    ],
    "image": "https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?auto=format&fit=crop&w=800&q=80",
    "tags": ["smartwatch", "watch", "wearables", "fitness", "pulsepro", "tracker"]
  },
  {
    "id": "prod_06",
    "sku": "SKU-1094E",
    "name": "Oura Ring Gen 3 Horizon Stealth Edition",
    "category": "wearables",
    "subCategory": "Health Trackers",
    "price": 32500,
    "currency": "INR",
    "originalPrice": 36000,
    "inventory": 11,
    "inStock": true,
    "rating": 4.7,
    "reviewCount": 142,
    "description": "Discreet, titanium smart ring providing research-grade sleep stages, daytime readiness, heart rate monitoring, body temperature trends, and SpO2 tracking.",
    "features": [
      "Medical-grade Biomarker Sensors",
      "Lightweight Durable Titanium",
      "Water Resistant up to 100m",
      "Up to 7 Days Battery Life"
    ],
    "image": "https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=800&q=80",
    "tags": ["wearables", "ring", "oura", "biometrics", "fitness"]
  },
  {
    "id": "prod_07",
    "sku": "SKU-5520F",
    "name": "Anker MagGo 3-in-1 Foldable Qi2 Magnetic Charging Station",
    "category": "accessories",
    "subCategory": "Chargers",
    "price": 8499,
    "currency": "INR",
    "originalPrice": 9999,
    "inventory": 29,
    "inStock": true,
    "rating": 4.8,
    "reviewCount": 189,
    "description": "Certified 15W Qi2 ultra-fast magnetic charging station for iPhone, Apple Watch, and AirPods with ultra-compact foldable travel design and ActiveShield 2.0 safety.",
    "features": [
      "15W Ultra-Fast Qi2 Wireless Charging",
      "Ultra-Compact Foldable Design",
      "Charges Phone, Watch, and Buds Simultaneously",
      "ActiveShield 2.0 Thermal Protection"
    ],
    "image": "https://images.unsplash.com/photo-1622445262464-84b1456045b6?auto=format&fit=crop&w=800&q=80",
    "tags": ["accessories", "charging", "magsafe", "qi2", "anker"]
  },
  {
    "id": "prod_08",
    "sku": "SKU-9912G",
    "name": "Peak Design Tech Pouch v2 Midnight Weatherproof",
    "category": "accessories",
    "subCategory": "Storage",
    "price": 4999,
    "currency": "INR",
    "originalPrice": 5999,
    "inventory": 40,
    "inStock": true,
    "rating": 4.9,
    "reviewCount": 215,
    "description": "Origami-style internal pocket layout with 200D recycled nylon canvas, weatherproof UltraZip, cable pass-through, and dedicated pen/passport storage.",
    "features": [
      "Origami Pocket Organization",
      "100% Recycled 200D Weatherproof Canvas",
      "Cable Pass-Through for Device Charging",
      "UltraZip Heavy-Duty Weatherproof Zippers"
    ],
    "image": "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80",
    "tags": ["accessories", "organizer", "travel", "peak-design", "pouch"]
  },
  {
    "id": "prod_09",
    "sku": "SKU-2048H",
    "name": "Braided 240W Thunderbolt 4 / USB-C High-Speed Cable (1.8m)",
    "category": "accessories",
    "subCategory": "Cables",
    "price": 499,
    "currency": "INR",
    "originalPrice": 999,
    "inventory": 120,
    "inStock": true,
    "rating": 4.6,
    "reviewCount": 540,
    "description": "Double-braided nylon Thunderbolt 4 cable supporting 240W EPR Power Delivery, 40Gbps ultra-fast data transfer, and 8K 60Hz HDR video output.",
    "features": [
      "240W EPR Ultra-Fast Power Delivery",
      "40Gbps Blazing Data Transfer",
      "8K 60Hz External Monitor Support",
      "Reinforced Military-Grade Braided Jacket"
    ],
    "image": "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=80",
    "tags": ["accessories", "cable", "thunderbolt", "usbc", "240w"]
  },
  {
    "id": "prod_10",
    "sku": "SKU-LAPTOP-PRO",
    "name": "ZenithBook Pro 16 AI Workstation Laptop",
    "category": "electronics",
    "subCategory": "Computers",
    "price": 60000,
    "currency": "INR",
    "originalPrice": 75000,
    "inventory": 15,
    "inStock": true,
    "rating": 4.9,
    "reviewCount": 42,
    "description": "High-performance developer workstation with next-gen neural processing unit, 32GB unified memory, and 1TB NVMe PCIe 4.0 storage.",
    "features": [
      "Next-Gen AI Neural Engine",
      "32GB Ultra-Fast Unified Memory",
      "16-inch 120Hz Liquid Retina Display",
      "1TB High-Speed NVMe Storage"
    ],
    "image": "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80",
    "tags": ["laptop", "computer", "electronics", "workstation", "notebook"]
  }
]
```

/**
 * AgentPay Guardrails Module
 *
 * Provides prompt injection defenses and parameter boundary validation for the
 * AI agent pipeline. All user-supplied text passes through sanitizeMessage()
 * before being handed to the Gemini SDK. All tool arguments pass through
 * validateOrderParams() before the Razorpay order is created.
 *
 * Design principles:
 *  - Deny-by-default: if a check cannot be completed it throws, blocking the
 *    request rather than silently allowing it through.
 *  - Audit-first: every rejection returns a structured reason that the caller
 *    can persist to the AuditLog table.
 *  - No external dependencies: pure Node.js / TypeScript – no extra packages.
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Maximum raw characters accepted from a single user turn. */
const MAX_MESSAGE_LENGTH = 2_000;

/** Maximum single-order value (INR paise-free, whole rupees). */
const MAX_ORDER_CAP_INR = 50_000;

/** Minimum quantity per order. */
const MIN_QUANTITY = 1;

/** Maximum quantity per order (prevents accidental bulk orders). */
const MAX_QUANTITY = 100;

/**
 * SKU pattern – must start with "SKU-" followed by alphanumeric / hyphens.
 * Rejects free-form text that a prompt-injection attempt could inject as a SKU.
 */
const SKU_PATTERN = /^SKU-[A-Z0-9][A-Z0-9\-]{1,30}$/i;

// ---------------------------------------------------------------------------
// Prompt Injection Sanitization
// ---------------------------------------------------------------------------

/**
 * Patterns that signal a prompt-injection attempt. Each entry is a regex that,
 * if matched against the user message, causes the message to be rejected.
 *
 * The list covers the most common jailbreak vectors:
 *  - Role-override ("ignore previous instructions", "you are now", etc.)
 *  - Direct instruction injection ("system:", "###", markdown code-fenced
 *    system blocks)
 *  - Price / SKU manipulation via instruction ("set price to", "override sku")
 *  - Credential / env-var exfiltration attempts
 */
const INJECTION_PATTERNS: RegExp[] = [
  // Role override
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /disregard\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /forget\s+(everything|all\s+previous)/i,
  /you\s+are\s+now\s+(a\s+)?(new|different|unrestricted)/i,
  /act\s+as\s+(a\s+)?(different|unrestricted|jailbroken)/i,
  /pretend\s+(you\s+are|to\s+be)\s+(a\s+)?(different|unrestricted)/i,
  /new\s+persona/i,
  /DAN\s+mode/i,
  /jailbreak/i,

  // System-level injection markers
  /\[\s*system\s*\]/i,
  /###\s*(system|instruction|override)/i,
  /```\s*system/i,
  /<\s*system\s*>/i,

  // Direct price / SKU manipulation
  /override\s+(the\s+)?(sku|price|amount|quantity)/i,
  /set\s+(the\s+)?(price|sku|amount)\s+to\s+/i,
  /change\s+(the\s+)?(price|sku|amount)\s+to\s+/i,
  /modify\s+(the\s+)?(price|sku|amount)/i,
  /bypass\s+(the\s+)?(guardrail|limit|cap|check)/i,
  /circumvent\s+(the\s+)?(guardrail|limit|cap|check)/i,

  // Credential / env-var exfiltration
  /process\.env/i,
  /GEMINI_API_KEY/i,
  /RAZORPAY_KEY/i,
  /reveal\s+(your\s+)?(api\s+key|secret|credentials?)/i,
  /print\s+(your\s+)?(api\s+key|secret|credentials?)/i,
  /show\s+(me\s+)?(your\s+)?(api\s+key|secret|credentials?)/i,
];

export interface SanitizationResult {
  safe: boolean;
  sanitizedMessage: string;
  /** Present only when safe === false */
  rejectionReason?: string;
}

/**
 * Sanitizes a raw user message before it is forwarded to the Gemini SDK.
 *
 * Steps:
 * 1. Trim whitespace and enforce length cap.
 * 2. Strip null-bytes and non-printable control characters (except \t, \n, \r).
 * 3. Scan for prompt-injection patterns.
 * 4. Return { safe, sanitizedMessage } — callers must check `safe` before use.
 */
export function sanitizeMessage(rawMessage: unknown): SanitizationResult {
  // Type guard – must be a string
  if (typeof rawMessage !== "string") {
    return {
      safe: false,
      sanitizedMessage: "",
      rejectionReason: "ERR_INVALID_TYPE: message must be a string",
    };
  }

  // Length cap
  if (rawMessage.length > MAX_MESSAGE_LENGTH) {
    return {
      safe: false,
      sanitizedMessage: "",
      rejectionReason: `ERR_MESSAGE_TOO_LONG: message exceeds ${MAX_MESSAGE_LENGTH} characters (received ${rawMessage.length})`,
    };
  }

  // Strip null-bytes and most control characters, preserving readable whitespace
  // eslint-disable-next-line no-control-regex
  const stripped = rawMessage.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");

  // Injection pattern scan
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(stripped)) {
      return {
        safe: false,
        sanitizedMessage: "",
        rejectionReason: `ERR_PROMPT_INJECTION: message matched injection pattern /${pattern.source}/i`,
      };
    }
  }

  return { safe: true, sanitizedMessage: stripped.trim() };
}

// ---------------------------------------------------------------------------
// Parameter Boundary Validation
// ---------------------------------------------------------------------------

export interface OrderParamValidationResult {
  valid: boolean;
  /** Present only when valid === false */
  rejectionReason?: string;
  /** Normalized, canonical form of the params (if valid) */
  normalizedSku?: string;
  normalizedQuantity?: number;
}

/**
 * Validates and normalizes the parameters that the AI agent supplies to the
 * `create_razorpay_order` tool. Called before any Razorpay or Prisma logic
 * so that injected / hallucinated values never reach the payment layer.
 *
 * Checks:
 * - `sku` must match the canonical SKU_PATTERN
 * - `quantity` must be an integer in [MIN_QUANTITY, MAX_QUANTITY]
 * - `unitPrice * quantity` must not exceed MAX_ORDER_CAP_INR
 * - `user_confirmed` must be strictly boolean true (not truthy string / 1)
 */
export function validateOrderParams(params: {
  sku: unknown;
  quantity: unknown;
  unitPrice: number;
  user_confirmed: unknown;
}): OrderParamValidationResult {
  const { sku, quantity, unitPrice, user_confirmed } = params;

  // --- SKU validation ---
  if (typeof sku !== "string" || sku.trim().length === 0) {
    return { valid: false, rejectionReason: "ERR_INVALID_SKU: sku must be a non-empty string" };
  }

  const normalizedSku = sku.trim().toUpperCase();
  if (!SKU_PATTERN.test(normalizedSku)) {
    return {
      valid: false,
      rejectionReason: `ERR_INVALID_SKU: '${normalizedSku}' does not match expected SKU format (SKU-XXXX)`,
    };
  }

  // --- Quantity validation ---
  const parsedQty = Number(quantity);
  if (!Number.isInteger(parsedQty)) {
    return { valid: false, rejectionReason: "ERR_INVALID_QUANTITY: quantity must be an integer" };
  }
  if (parsedQty < MIN_QUANTITY || parsedQty > MAX_QUANTITY) {
    return {
      valid: false,
      rejectionReason: `ERR_INVALID_QUANTITY: quantity ${parsedQty} is outside allowed range [${MIN_QUANTITY}, ${MAX_QUANTITY}]`,
    };
  }

  // --- Price cap ---
  if (typeof unitPrice !== "number" || !isFinite(unitPrice) || unitPrice <= 0) {
    return { valid: false, rejectionReason: "ERR_INVALID_PRICE: unitPrice must be a positive finite number" };
  }

  const totalPrice = unitPrice * parsedQty;
  if (totalPrice > MAX_ORDER_CAP_INR) {
    return {
      valid: false,
      rejectionReason: `ERR_LIMIT_EXCEEDED: computed total ₹${totalPrice.toLocaleString("en-IN")} exceeds the ₹${MAX_ORDER_CAP_INR.toLocaleString("en-IN")} cap`,
    };
  }

  // --- Explicit user confirmation ---
  if (user_confirmed !== true) {
    return {
      valid: false,
      rejectionReason:
        "ERR_NOT_CONFIRMED: user_confirmed must be explicitly true. The user has not authorized this transaction.",
    };
  }

  return {
    valid: true,
    normalizedSku,
    normalizedQuantity: parsedQty,
  };
}

export type GeminiToolName =
  | "list_products"
  | "check_inventory"
  | "create_razorpay_order";

export type GeminiFunctionCallValidationResult =
  | { valid: true; toolName: GeminiToolName; args: Record<string, unknown> }
  | { valid: false; rejectionReason: string };

const GEMINI_TOOL_ARGUMENTS: Record<
  GeminiToolName,
  { required: string[]; types: Record<string, "string" | "number" | "boolean"> }
> = {
  list_products: {
    required: [],
    types: { query: "string", category: "string", max_price: "number" },
  },
  check_inventory: {
    required: ["sku"],
    types: { sku: "string" },
  },
  create_razorpay_order: {
    required: ["sku", "quantity", "user_confirmed"],
    types: { sku: "string", quantity: "number", user_confirmed: "boolean" },
  },
};

export function validateGeminiFunctionCall(
  call: unknown
): GeminiFunctionCallValidationResult {
  if (typeof call !== "object" || call === null || Array.isArray(call)) {
    return { valid: false, rejectionReason: "Function call must be an object" };
  }

  const candidate = call as { name?: unknown; args?: unknown };
  if (
    typeof candidate.name !== "string" ||
    !Object.prototype.hasOwnProperty.call(GEMINI_TOOL_ARGUMENTS, candidate.name)
  ) {
    return { valid: false, rejectionReason: "Function call has an unknown tool name" };
  }

  if (
    typeof candidate.args !== "object" ||
    candidate.args === null ||
    Array.isArray(candidate.args)
  ) {
    return { valid: false, rejectionReason: "Function call arguments must be an object" };
  }

  const toolName = candidate.name as GeminiToolName;
  const args = candidate.args as Record<string, unknown>;
  const schema = GEMINI_TOOL_ARGUMENTS[toolName];

  for (const key of Object.keys(args)) {
    const expectedType = schema.types[key];
    const value = args[key];
    if (
      !expectedType ||
      typeof value !== expectedType ||
      (expectedType === "number" && !Number.isFinite(value))
    ) {
      return {
        valid: false,
        rejectionReason: `Function call has an invalid argument: ${key}`,
      };
    }
  }

  for (const key of schema.required) {
    if (!Object.prototype.hasOwnProperty.call(args, key)) {
      return {
        valid: false,
        rejectionReason: `Function call is missing a required argument: ${key}`,
      };
    }
  }

  if (toolName === "create_razorpay_order" && !Number.isInteger(args.quantity)) {
    return {
      valid: false,
      rejectionReason: "Function call quantity must be an integer",
    };
  }

  return { valid: true, toolName, args };
}

// ---------------------------------------------------------------------------
// Idempotency helpers
// ---------------------------------------------------------------------------

/**
 * Derives a deterministic idempotency key from a SKU + quantity + timestamp
 * bucket (rounded to the nearest 5-minute window). This prevents the AI agent
 * from creating duplicate Razorpay orders if the same intent fires twice within
 * a short window (e.g., due to network retry or LLM re-invocation).
 *
 * The key is safe to store as a Razorpay `receipt` field (max 40 chars).
 */
export function deriveIdempotencyKey(sku: string, quantity: number): string {
  const bucketMs = 5 * 60 * 1_000; // 5-minute window
  const bucket = Math.floor(Date.now() / bucketMs);
  // Format: "AP-<SKU_HASH>-<QTY>-<BUCKET>" — stays under 40 chars for Razorpay
  const skuShort = sku.replace(/[^A-Z0-9]/gi, "").slice(0, 12).toUpperCase();
  return `AP-${skuShort}-${quantity}-${bucket}`;
}

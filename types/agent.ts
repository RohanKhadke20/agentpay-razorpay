import { Product } from "./product";

export interface OrderDraft {
  id: string;
  sku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  currency: string;
  status: "DRAFT" | "PENDING" | "PAID" | "FAILED";
  razorpayOrderId?: string;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  sender: "user" | "agent" | "system";
  text: string;
  timestamp: string;
  orderDraft?: OrderDraft;
  productReference?: Product;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  module: "INTENT_PARSER" | "SQL_Query" | "GUARDRAIL_EVAL" | "PAYMENT_GATEWAY" | "INVENTORY_SYNC" | "SYSTEM";
  message: string;
  executionTimeMs?: number;
  status?: "PASSED" | "REJECTED" | "FAILED" | "PENDING" | "INFO";
  payloadSnippet?: string;
}

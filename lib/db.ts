import { PrismaClient } from "@prisma/client";
import productsData from "@/data/products.json";
import { Product as ProductType } from "@/types/product";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/**
 * Seeds the SQLite database from data/products.json if the Product table is empty
 */
export async function seedDatabase() {
  const count = await prisma.product.count();
  if (count > 0) {
    return;
  }

  console.log("🌱 Seeding SQLite database with products from data/products.json...");

  for (const item of productsData) {
    await prisma.product.upsert({
      where: { sku: item.sku },
      update: {
        name: item.name,
        category: item.category,
        subCategory: item.subCategory,
        price: item.price,
        currency: item.currency || "INR",
        originalPrice: item.originalPrice ?? null,
        inventory: item.inventory,
        inStock: item.inStock,
        rating: item.rating,
        reviewCount: item.reviewCount,
        description: item.description,
        features: JSON.stringify(item.features || []),
        image: item.image,
        tags: JSON.stringify(item.tags || []),
      },
      create: {
        sku: item.sku,
        name: item.name,
        category: item.category,
        subCategory: item.subCategory,
        price: item.price,
        currency: item.currency || "INR",
        originalPrice: item.originalPrice ?? null,
        inventory: item.inventory,
        inStock: item.inStock,
        rating: item.rating,
        reviewCount: item.reviewCount,
        description: item.description,
        features: JSON.stringify(item.features || []),
        image: item.image,
        tags: JSON.stringify(item.tags || []),
      },
    });
  }

  console.log(`✅ Successfully seeded ${productsData.length} products into SQLite database.`);
}

/**
 * Retrieves all products from database, formatting features & tags as arrays
 */
export async function getAllProducts(): Promise<ProductType[]> {
  await seedDatabase();
  const dbProducts = await prisma.product.findMany({
    orderBy: { createdAt: "asc" },
  });

  return dbProducts.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    category: p.category as any,
    subCategory: p.subCategory,
    price: p.price,
    currency: p.currency,
    originalPrice: p.originalPrice ?? undefined,
    inventory: p.inventory,
    inStock: p.inStock,
    rating: p.rating,
    reviewCount: p.reviewCount,
    description: p.description,
    features: JSON.parse(p.features || "[]"),
    image: p.image,
    tags: JSON.parse(p.tags || "[]"),
  }));
}

/**
 * Resolves a product by its SKU
 */
export async function getProductBySku(sku: string): Promise<ProductType | null> {
  await seedDatabase();
  const p = await prisma.product.findUnique({
    where: { sku: sku.trim().toUpperCase() },
  });

  if (!p) return null;

  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    category: p.category as any,
    subCategory: p.subCategory,
    price: p.price,
    currency: p.currency,
    originalPrice: p.originalPrice ?? undefined,
    inventory: p.inventory,
    inStock: p.inStock,
    rating: p.rating,
    reviewCount: p.reviewCount,
    description: p.description,
    features: JSON.parse(p.features || "[]"),
    image: p.image,
    tags: JSON.parse(p.tags || "[]"),
  };
}

/**
 * Creates an order record in the database.
 * Idempotent: if an order with the same razorpayOrderId already exists
 * (e.g. due to agent retry within the same 5-minute idempotency window),
 * the existing row is returned unchanged — no duplicate is created.
 */
export async function createDbOrder(data: {
  razorpayOrderId: string;
  sku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  currency?: string;
  receipt?: string;
  status?: string;
  metadata?: any;
}) {
  await seedDatabase();
  return await prisma.order.upsert({
    where: { razorpayOrderId: data.razorpayOrderId },
    create: {
      razorpayOrderId: data.razorpayOrderId,
      sku: data.sku,
      productName: data.productName,
      quantity: data.quantity,
      unitPrice: data.unitPrice,
      totalPrice: data.totalPrice,
      currency: data.currency || "INR",
      receipt: data.receipt || null,
      status: data.status || "PENDING",
      metadata: data.metadata ? JSON.stringify(data.metadata) : null,
    },
    update: {}, // no-op — first write wins; idempotent on duplicate key
  });
}

/**
 * Atomically processes a verified server-side webhook payment:
 * 1. Checks and updates Order to PAID
 * 2. Atomically decrements Product inventory
 * 3. Records verified payment AuditLog
 */
export async function processVerifiedWebhookPayment(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  event: string;
  rawPayload?: any;
}) {
  const { razorpayOrderId, razorpayPaymentId, event, rawPayload } = params;

  return await prisma.$transaction(async (tx) => {
    // 1. Find existing order
    const order = await tx.order.findUnique({
      where: { razorpayOrderId },
    });

    if (!order) {
      console.warn(`[WEBHOOK] Order ${razorpayOrderId} not found in database. Creating placeholder...`);
      // If order wasn't saved yet, find product from SKU in payload if available
      const now = new Date();
      const timeString = now.toTimeString().split(" ")[0] + "." + String(now.getMilliseconds()).padStart(3, "0");

      await tx.auditLog.create({
        data: {
          timestamp: timeString,
          module: "PAYMENT_GATEWAY",
          tool: "razorpay_webhook",
          message: `Webhook ${event} received for unknown order ${razorpayOrderId}. Payment ID: ${razorpayPaymentId}.`,
          guardrailStatus: "INFO",
          params: JSON.stringify({ razorpayOrderId, razorpayPaymentId, event }),
        },
      });

      return { success: false, reason: "ORDER_NOT_FOUND" };
    }

    if (order.status === "PAID") {
      console.log(`[WEBHOOK] Order ${razorpayOrderId} was already settled.`);
      return { success: true, alreadyPaid: true, order };
    }

    // 2. Atomically decrement product stock
    const product = await tx.product.findUnique({
      where: { sku: order.sku },
    });

    if (product) {
      const newInventory = Math.max(0, product.inventory - order.quantity);
      await tx.product.update({
        where: { sku: order.sku },
        data: {
          inventory: newInventory,
          inStock: newInventory > 0,
        },
      });
    }

    // 3. Mark order as PAID
    const updatedOrder = await tx.order.update({
      where: { razorpayOrderId },
      data: {
        status: "PAID",
        razorpayPaymentId,
        signatureVerified: true,
        webhookReceivedAt: new Date(),
        metadata: rawPayload ? JSON.stringify(rawPayload) : order.metadata,
      },
    });

    // 4. Record Audit Log
    const now = new Date();
    const timeString = now.toTimeString().split(" ")[0] + "." + String(now.getMilliseconds()).padStart(3, "0");

    await tx.auditLog.create({
      data: {
        timestamp: timeString,
        module: "PAYMENT_GATEWAY",
        tool: "razorpay_webhook",
        message: `Webhook Verified: Payment ${razorpayPaymentId} captured for Order ${razorpayOrderId}. Stock decremented for ${order.sku}.`,
        guardrailStatus: "PASSED",
        params: JSON.stringify({
          razorpayOrderId,
          razorpayPaymentId,
          event,
          sku: order.sku,
          quantity: order.quantity,
          amount: order.totalPrice,
        }),
      },
    });

    return { success: true, order: updatedOrder };
  });
}

/**
 * Records an entry into the AuditLog table
 */
export async function recordAuditLog(log: {
  module: string;
  tool?: string;
  message: string;
  executionTimeMs?: number;
  guardrailStatus?: string;
  confidence?: number;
  params?: any;
  error?: string;
  reason?: string;
}) {
  const now = new Date();
  const timeString = now.toTimeString().split(" ")[0] + "." + String(now.getMilliseconds()).padStart(3, "0");

  return await prisma.auditLog.create({
    data: {
      timestamp: timeString,
      module: log.module,
      tool: log.tool,
      message: log.message,
      executionTimeMs: log.executionTimeMs,
      guardrailStatus: log.guardrailStatus,
      confidence: log.confidence,
      params: log.params ? JSON.stringify(log.params) : null,
      error: log.error,
      reason: log.reason,
    },
  });
}

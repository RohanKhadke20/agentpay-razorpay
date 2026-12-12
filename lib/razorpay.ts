import crypto from "crypto";

/**
 * Loads the Razorpay Checkout SDK dynamically on the client
 */
export const loadRazorpayScript = (): Promise<boolean> => {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }

    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      console.error("Failed to load Razorpay SDK script.");
      resolve(false);
    };

    document.body.appendChild(script);
  });
};

export interface RazorpayCheckoutParams {
  orderId: string;
  amount: number;
  currency?: string;
  productName: string;
  sku: string;
  quantity?: number;
  totalPrice?: number;
  keyId?: string;
  onSuccess?: (paymentResponse: {
    razorpay_payment_id: string;
    razorpay_order_id: string;
    razorpay_signature: string;
  }) => void;
  onDismiss?: () => void;
}

/**
 * Launches the Razorpay checkout modal and handles callback verification
 */
export const openRazorpayModal = async (
  params: RazorpayCheckoutParams
): Promise<boolean> => {
  const isLoaded = await loadRazorpayScript();
  if (!isLoaded) {
    console.error("Razorpay SDK script is not available.");
    return false;
  }

  const keyId =
    params.keyId ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
    "rzp_test_TT5StOCCfpqv7w";

  const options = {
    key: keyId,
    amount: params.amount,
    currency: params.currency || "INR",
    name: "AgentPay Commerce Dashboard",
    description: `Order: ${params.productName} (${params.sku})`,
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuCc500k60603oX1WJj1eKrfmy69GOcJGXNhPWfDnPYMpMg-BjOkfbYXaJbmMnBAmwniAvcWFRdddnh5ysquOAEa19eShARa18ZwDPDBmsht2NbKjW70EWSDfhuI3_b-ktQGtHAQBFfWEjIM-KMZuvB44euBSGTyEfs35-QX8bcdonLqwRYsewVThP1vDwo2sMAt79l4ZeOR22Uym444lV35qLjEn_UAGg_isJXGb7YwOMNBMa6M3Ca42g",
    order_id: params.orderId,
    prefill: {
      name: "AgentPay Operator",
      email: "operator@agentpay.internal",
      contact: "9999999999",
    },
    theme: {
      color: "#10b981",
      backdrop_color: "#0A0A0C",
    },
    handler: function (response: any) {
      if (params.onSuccess) {
        params.onSuccess(response);
      }
    },
    modal: {
      ondismiss: function () {
        if (params.onDismiss) {
          params.onDismiss();
        }
      },
    },
  };

  try {
    const rzp = new (window as any).Razorpay(options);
    rzp.open();
    return true;
  } catch (err) {
    console.error("Failed to open Razorpay modal:", err);
    return false;
  }
};

/**
 * Helper to compute an HMAC SHA256 signature for server webhook simulation
 */
export function generateWebhookSignature(
  rawBody: string,
  secret: string = process.env.RAZORPAY_WEBHOOK_SECRET || "agentpay_webhook_secret_test_2026"
): string {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function verifyWebhookSignature(
  rawBody: string,
  signature: string,
  secret: string = process.env.RAZORPAY_WEBHOOK_SECRET || "agentpay_webhook_secret_test_2026"
): boolean {
  if (!/^[\da-f]{64}$/i.test(signature)) {
    return false;
  }

  const signatureBuffer = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(generateWebhookSignature(rawBody, secret), "hex");
  return crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
}

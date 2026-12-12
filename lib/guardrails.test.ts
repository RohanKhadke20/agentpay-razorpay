import { describe, expect, it } from "vitest";
import { validateGeminiFunctionCall } from "./guardrails";

describe("validateGeminiFunctionCall", () => {
  it("accepts a valid order function call", () => {
    expect(
      validateGeminiFunctionCall({
        name: "create_razorpay_order",
        args: { sku: "SKU-WATCH-01", quantity: 1, user_confirmed: true },
      })
    ).toEqual({
      valid: true,
      toolName: "create_razorpay_order",
      args: { sku: "SKU-WATCH-01", quantity: 1, user_confirmed: true },
    });
  });

  it.each([
    null,
    [],
    { name: "unknown_tool", args: {} },
    { name: "check_inventory", args: [] },
    { name: "check_inventory", args: {} },
    { name: "list_products", args: { max_price: "100" } },
    { name: "list_products", args: { unexpected: true } },
    {
      name: "create_razorpay_order",
      args: { sku: "SKU-1", quantity: 1.5, user_confirmed: true },
    },
  ])("rejects an invalid payload: %o", (call) => {
    expect(validateGeminiFunctionCall(call).valid).toBe(false);
  });
});

"use client";

import React, { useState, useEffect, useCallback } from "react";
import productsData from "@/data/products.json";
import { Product } from "@/types/product";
import { ChatMessage, OrderDraft } from "@/types/agent";
import { NavigationDrawer } from "@/components/NavigationDrawer";
import { TopAppBar } from "@/components/TopAppBar";
import { BottomNavBar } from "@/components/BottomNavBar";
import { MarketplaceCatalog } from "@/components/MarketplaceCatalog";
import { AgentChat } from "@/components/AgentChat";
import { WelcomeSplash } from "@/components/WelcomeSplash";
import { loadRazorpayScript } from "@/lib/razorpay";

export default function Home() {
  const [products, setProducts] = useState<Product[]>(productsData as Product[]);
  const [activeView, setActiveView] = useState("marketplace");
  const [mobileTab, setMobileTab] = useState<"catalog" | "chat" | "profile">("catalog");
  const [isProcessing, setIsProcessing] = useState(false);
  const [guardrailAlert, setGuardrailAlert] = useState<{
    type: "ERROR" | "WARNING" | "SUCCESS";
    message: string;
    code?: string;
  } | null>(null);

  // Preload Razorpay Checkout SDK script on mount
  useEffect(() => {
    loadRazorpayScript().then((loaded) => {
      if (loaded) {
        console.log("Razorpay Checkout SDK preloaded.");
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

  const getTimeString = () => {
    const now = new Date();
    return now.toTimeString().split(" ")[0];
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
        "rzp_test_TT5StOCCfpqv7w";

      const options = {
        key: keyId,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "AgentPay Commerce Dashboard",
        description: `Order: ${orderData.productName} (${orderData.sku})`,
        image:
          "https://lh3.googleusercontent.com/aida-public/AB6AXuCc500k60603oX1WJj1eKrfmy69GOcJGXNhPWfDnPYMpMg-BjOkfbYXaJbmMnBAmwniAvcWFRdddnh5ysquOAEa19eShARa18ZwDPDBmsht2NbKjW70EWSDfhuI3_b-ktQGtHAQBFfWEjIM-KMZuvB44euBSGTyEfs35-QX8bcdonLqwRYsewVThP1vDwo2sMAt79l4ZeOR22Uym444lV35qLjEn_UAGg_isJXGb7YwOMNBMa6M3Ca42g",
        order_id: orderData.orderId,
        handler: async function (response: any) {
          console.log("Razorpay Payment Success Response:", response);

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
            console.log(`Razorpay checkout modal closed for order ${orderData.orderId}.`);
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

  // Send conversational prompt or direct action to backend /api/agent/interact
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

      // Guardrail Check: Transaction Cap Exceeded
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

      // Guardrail Check: Stock Insufficiency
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

      // User Confirmation Required: Render Checkout Draft Card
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
          )}. Please confirm the checkout draft below:`,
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

      // Razorpay Order Created -> Automatically Launch Payment Modal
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

        // Automatically launch Razorpay modal
        openRazorpayPaymentModal(order);
        return data;
      }

      // Conversational text or discovery tool response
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
    if (orderDraft.totalPrice > 50000) {
      setGuardrailAlert({
        type: "ERROR",
        message: `ERR_LIMIT_EXCEEDED: Transaction of ₹${orderDraft.totalPrice.toLocaleString(
          "en-IN"
        )} exceeds the ₹50,000 maximum guardrail limit.`,
        code: "ERR_LIMIT_EXCEEDED",
      });
      return;
    }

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

  return (
    <div className="flex flex-col md:flex-row h-screen overflow-hidden font-body text-body-md bg-background text-on-surface">
      {/* Animated Emerald Splash Screen on App Mount */}
      <WelcomeSplash />

      {/* Top Mobile Header */}
      <TopAppBar activeTab={mobileTab} setActiveTab={setActiveView} />

      {/* Desktop Fixed Left Navigation Drawer */}
      <NavigationDrawer activeView={activeView} setActiveView={setActiveView} />

      {/* Main Workspace: Clean 50/50 Desktop Split View */}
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

          {mobileTab === "profile" && (
            <div className="p-6 font-mono text-xs space-y-4 overflow-y-auto">
              <h2 className="text-primary font-headline text-lg font-bold">
                Agent &amp; Security Profile
              </h2>
              <div className="glass-panel p-5 rounded-xl space-y-2.5">
                <div>
                  <span className="text-on-surface-variant">Model:</span> Gemini 3.6 Flash
                </div>
                <div>
                  <span className="text-on-surface-variant">Agent:</span> Terminal_01 Autonomous Mode
                </div>
                <div>
                  <span className="text-on-surface-variant">Guardrail Cap:</span> ₹50,000 INR
                </div>
                <div>
                  <span className="text-on-surface-variant">Payment Gateway:</span> Razorpay Core Testnet
                </div>
                <div>
                  <span className="text-on-surface-variant">Database:</span> Prisma SQLite (dev.db)
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Desktop 50/50 Split View: Left (50% Catalog) | Right (50% Full-Height Agent Chat) */}
        <div className="hidden md:flex flex-row w-full h-full overflow-hidden">
          {/* Left Column (50%): Marketplace Catalog */}
          <div className="w-1/2 h-full flex flex-col overflow-hidden border-r border-outline-variant/30">
            <MarketplaceCatalog
              products={products}
              onSelectProductForAgent={handleProductPurchaseIntent}
            />
          </div>

          {/* Right Column (50%): Full-Height Conversational Agent Copilot */}
          <div className="w-1/2 h-full flex flex-col overflow-hidden bg-surface">
            <AgentChat
              messages={messages}
              onSendMessage={handleSendMessage}
              onConfirmPayment={handleConfirmPayment}
              isProcessing={isProcessing}
              onAskProductQuick={handleAskProductQuick}
              guardrailAlert={guardrailAlert}
            />
          </div>
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <BottomNavBar activeTab={mobileTab} setActiveTab={setMobileTab} />
    </div>
  );
}

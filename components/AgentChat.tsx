"use client";

import React, { useState, useRef, useEffect } from "react";
import { ChatMessage, OrderDraft } from "@/types/agent";
import {
  Bot,
  Send,
  CreditCard,
  CheckCircle2,
  Sparkles,
  ShieldAlert,
  AlertOctagon,
  ShieldCheck,
  Package,
} from "lucide-react";

interface AgentChatProps {
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onConfirmPayment: (orderDraft: OrderDraft) => void;
  isProcessing: boolean;
  onAskProductQuick: (sku: string) => void;
  guardrailAlert?: {
    type: "ERROR" | "WARNING" | "SUCCESS";
    message: string;
    code?: string;
  } | null;
}

export const AgentChat: React.FC<AgentChatProps> = ({
  messages,
  onSendMessage,
  onConfirmPayment,
  isProcessing,
  onAskProductQuick,
  guardrailAlert,
}) => {
  const [inputValue, setInputValue] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isProcessing, guardrailAlert]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isProcessing) return;
    onSendMessage(inputValue.trim());
    setInputValue("");
  };

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(price);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-surface relative overflow-hidden">
      {/* Top Copilot Header */}
      <header className="p-3.5 px-5 border-b border-outline-variant/30 flex justify-between items-center bg-surface-container-lowest shrink-0">
        <div className="flex items-center gap-3">
          <div className="relative w-8 h-8 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
            <Bot className="w-5 h-5 text-primary" />
            <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-primary ring-2 ring-background" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-headline text-sm font-bold text-on-surface">
                Autonomous Commerce Copilot
              </span>
              <span className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/30 px-1.5 py-0.5 rounded font-semibold">
                Gemini 3.6
              </span>
            </div>
            <p className="text-[11px] text-on-surface-variant font-mono">
              Direct checkout &amp; stock verification
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <div className="flex items-center gap-1.5 bg-surface-container-high px-2.5 py-1 rounded border border-primary/20 text-primary text-[11px]">
            <ShieldCheck className="w-3.5 h-3.5 text-primary" />
            <span>Cap: ₹50,000</span>
          </div>
        </div>
      </header>

      {/* Guardrail Alert Notification Banner */}
      {guardrailAlert && (
        <div
          className={`p-3 px-5 text-xs font-mono border-b flex items-center gap-2.5 transition-all shrink-0 ${
            guardrailAlert.type === "ERROR"
              ? "bg-rose-950/40 text-rose-300 border-rose-900/50"
              : guardrailAlert.type === "WARNING"
              ? "bg-amber-950/40 text-amber-300 border-amber-900/50"
              : "bg-emerald-950/40 text-emerald-300 border-emerald-900/50"
          }`}
        >
          {guardrailAlert.type === "ERROR" ? (
            <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <span className="flex-1 text-[11px] leading-relaxed">
            {guardrailAlert.code && (
              <strong className="mr-1">[{guardrailAlert.code}]</strong>
            )}
            {guardrailAlert.message}
          </span>
        </div>
      )}

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col gap-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${
              msg.sender === "user" ? "items-end" : "items-start"
            }`}
          >
            {msg.sender === "user" ? (
              <div className="max-w-[85%] bg-surface-container border border-primary/30 rounded-2xl rounded-tr-none p-3.5 shadow-sm">
                <p className="text-xs md:text-sm text-on-surface leading-relaxed">{msg.text}</p>
                <span className="text-[9px] text-on-surface-variant/70 font-mono mt-1.5 block text-right">
                  {msg.timestamp}
                </span>
              </div>
            ) : (
              <div className="max-w-[92%] glass-panel rounded-2xl rounded-tl-none p-4 flex gap-3 shadow-md border-l-2 border-l-primary">
                <div className="mt-0.5 shrink-0">
                  <div className="w-7 h-7 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center">
                    <Bot className="w-4 h-4 text-primary" />
                  </div>
                </div>

                <div className="flex-1 overflow-hidden">
                  <p className="text-xs md:text-sm text-on-surface leading-relaxed whitespace-pre-line">
                    {msg.text}
                  </p>

                  {/* Clean Order Draft & Payment Card */}
                  {msg.orderDraft && (
                    <div className="glass-panel-emerald rounded-xl p-4 mt-3 border border-primary/30 shadow-lg">
                      <div className="flex items-center justify-between border-b border-primary/20 pb-2.5 mb-3">
                        <div className="flex items-center gap-2 text-primary font-headline text-xs font-bold">
                          <Sparkles className="w-4 h-4" />
                          <span>Autonomous Checkout Draft</span>
                        </div>
                        <span className="text-[10px] font-mono text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/30 font-semibold">
                          {msg.orderDraft.sku}
                        </span>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between text-on-surface-variant">
                          <span className="flex items-center gap-1.5">
                            <Package className="w-3.5 h-3.5 text-outline" /> Item:
                          </span>
                          <span className="font-semibold text-on-surface text-right truncate max-w-[220px]">
                            {msg.orderDraft.productName}
                          </span>
                        </div>
                        <div className="flex justify-between text-on-surface-variant">
                          <span>Quantity:</span>
                          <span className="font-mono text-on-surface">
                            {msg.orderDraft.quantity} unit
                          </span>
                        </div>
                        <div className="flex justify-between text-on-surface-variant">
                          <span>Unit Price:</span>
                          <span className="font-mono text-on-surface">
                            {formatPrice(msg.orderDraft.unitPrice)}
                          </span>
                        </div>
                        <div className="flex justify-between pt-2.5 border-t border-outline-variant/30 font-bold text-sm">
                          <span className="text-on-surface">Total Payable:</span>
                          <span className="text-primary font-mono text-base">
                            {formatPrice(msg.orderDraft.totalPrice)}
                          </span>
                        </div>
                      </div>

                      {/* Payment Action / Settled State */}
                      {msg.orderDraft.status === "PAID" ? (
                        <div className="w-full mt-3.5 bg-primary/20 border border-primary text-primary font-mono font-bold py-2.5 px-3 rounded-lg text-xs flex items-center justify-center gap-2 shadow-sm">
                          <CheckCircle2 className="w-4 h-4 text-primary" />
                          <span>Payment Verified &amp; Settled</span>
                        </div>
                      ) : msg.orderDraft.totalPrice > 50000 ? (
                        <div className="w-full mt-3.5 bg-rose-500/10 border border-rose-500/30 text-rose-300 font-mono text-[11px] p-2.5 rounded-lg flex items-center gap-2">
                          <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0" />
                          <span>Guardrail Blocked: Exceeds ₹50,000 maximum single-transaction limit.</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => onConfirmPayment(msg.orderDraft!)}
                          disabled={isProcessing}
                          className="w-full mt-3.5 bg-primary-container text-on-primary-container font-mono font-bold py-3 px-4 rounded-lg text-xs flex items-center justify-center gap-2 hover:bg-primary transition-all duration-150 active:scale-[0.98] shadow-lg disabled:opacity-50"
                        >
                          <CreditCard className="w-4 h-4" />
                          <span>Confirm &amp; Pay via Razorpay</span>
                        </button>
                      )}
                    </div>
                  )}

                  <span className="text-[9px] text-on-surface-variant/60 font-mono mt-2 block">
                    {msg.timestamp}
                  </span>
                </div>
              </div>
            )}
          </div>
        ))}

        {isProcessing && (
          <div className="self-start glass-panel rounded-2xl rounded-tl-none p-3.5 flex items-center gap-2.5 text-xs font-mono text-primary animate-pulse border-l-2 border-l-primary">
            <Bot className="w-4 h-4 animate-spin" />
            <span>Gemini evaluating inventory &amp; armed guardrails...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Command Quick Chips */}
      <div className="px-4 py-2 bg-surface-container-lowest/90 border-t border-outline-variant/20 flex items-center gap-2 overflow-x-auto text-[11px] font-mono shrink-0">
        <span className="text-on-surface-variant/70 shrink-0">Prompts:</span>
        <button
          onClick={() => onAskProductQuick("SKU-8921A")}
          className="bg-surface-container hover:bg-surface-container-high px-2.5 py-1 rounded text-on-surface-variant hover:text-primary border border-outline-variant/30 shrink-0 transition-colors"
        >
          Check Keychron Q1 Pro (₹18.5k)
        </button>
        <button
          onClick={() => onAskProductQuick("SKU-WATCH-01")}
          className="bg-surface-container hover:bg-surface-container-high px-2.5 py-1 rounded text-on-surface-variant hover:text-primary border border-outline-variant/30 shrink-0 transition-colors"
        >
          Buy Fitness Smartwatch (₹3,499)
        </button>
        <button
          onClick={() => onAskProductQuick("SKU-7721D")}
          className="bg-surface-container hover:bg-surface-container-high px-2.5 py-1 rounded text-on-surface-variant hover:text-primary border border-outline-variant/30 shrink-0 transition-colors"
        >
          Test Over-Cap Watch (₹65k)
        </button>
      </div>

      {/* Bottom Chat Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="p-3.5 bg-surface-container-lowest border-t border-outline-variant/30 flex gap-2 shrink-0"
      >
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="Ask Copilot (e.g., 'Show me headphones', 'Buy SKU-WATCH-01')..."
          disabled={isProcessing}
          className="flex-1 bg-surface-dim border border-outline-variant/50 rounded-lg px-3.5 py-2.5 text-xs md:text-sm font-mono text-on-surface placeholder:text-on-surface-variant/40 focus:border-primary focus:ring-1 focus:ring-primary/20 focus:outline-none transition-colors"
        />
        <button
          type="submit"
          disabled={!inputValue.trim() || isProcessing}
          className="bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-40 p-2.5 px-4 rounded-lg flex items-center justify-center transition-all duration-150 active:scale-95 shadow-sm"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

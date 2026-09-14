"use client";

import React, { useState, useEffect } from "react";
import { Terminal, Shield, Sparkles, Bot } from "lucide-react";

export const WelcomeSplash: React.FC = () => {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    // Start fading out after 1.5 seconds
    const timer = setTimeout(() => {
      setFading(true);
    }, 1500);

    // Completely remove from DOM after fade animation completes
    const cleanupTimer = setTimeout(() => {
      setVisible(false);
    }, 2200);

    return () => {
      clearTimeout(timer);
      clearTimeout(cleanupTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0C] transition-opacity duration-700 pointer-events-none ${
        fading ? "opacity-0" : "opacity-100"
      }`}
    >
      {/* Background glow effects */}
      <div className="absolute w-96 h-96 bg-primary/10 rounded-full blur-3xl animate-pulse" />

      <div className="relative flex flex-col items-center gap-4 text-center px-6">
        {/* Animated Emerald Brand Badge */}
        <div className="relative flex items-center justify-center">
          <div className="absolute -inset-2 bg-gradient-to-r from-primary via-emerald-400 to-teal-500 rounded-2xl blur-lg opacity-40 animate-pulse" />
          <div className="relative w-20 h-20 rounded-2xl bg-surface-container border border-primary/40 flex items-center justify-center shadow-2xl">
            <Bot className="w-10 h-10 text-primary animate-bounce" />
          </div>
        </div>

        {/* Brand Title & Subtitle */}
        <div className="space-y-1">
          <div className="flex items-center justify-center gap-2">
            <h1 className="font-headline text-2xl md:text-3xl font-extrabold tracking-tight text-white">
              Agent<span className="text-primary">Pay</span>
            </h1>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/30">
              v2.4
            </span>
          </div>
          <p className="text-xs font-mono text-on-surface-variant tracking-wider uppercase">
            Autonomous Commerce &amp; Guardrail Core
          </p>
        </div>

        {/* Loading / Initializing Status Bar */}
        <div className="flex items-center gap-2 text-[11px] font-mono text-primary/80 mt-2 bg-surface-container-high/80 px-3 py-1.5 rounded-full border border-primary/20">
          <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
          <span>ARMING DETERMINISTIC GUARDRAILS...</span>
        </div>
      </div>
    </div>
  );
};

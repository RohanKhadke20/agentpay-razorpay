"use client";

import React from "react";
import { LayoutGrid, Bot, FileText, Settings, Shield, Activity } from "lucide-react";

interface NavigationDrawerProps {
  activeView: string;
  setActiveView: (view: string) => void;
}

export const NavigationDrawer: React.FC<NavigationDrawerProps> = ({
  activeView,
  setActiveView,
}) => {
  const navItems = [
    { id: "marketplace", label: "Marketplace", icon: LayoutGrid },
    { id: "agents", label: "Active Agents", icon: Bot, badge: "1 Active" },
    { id: "audit", label: "Audit Logs", icon: FileText },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <nav className="hidden lg:flex flex-col gap-2 p-4 bg-surface-container text-primary font-mono text-xs h-screen w-64 fixed left-0 top-0 border-r border-outline-variant/30 z-40">
      {/* Brand & Agent Header */}
      <div className="mb-6 pb-4 border-b border-outline-variant/40 flex items-center gap-3">
        <div className="relative w-11 h-11 rounded-full bg-surface-variant flex items-center justify-center overflow-hidden border border-primary/40 shrink-0">
          <div className="absolute inset-0 bg-primary/10 flex items-center justify-center">
            <Bot className="w-6 h-6 text-primary animate-pulse" />
          </div>
        </div>
        <div className="overflow-hidden">
          <div className="font-headline text-sm font-semibold text-primary truncate">
            Terminal_01
          </div>
          <div className="text-on-surface-variant text-[11px] flex items-center gap-1.5 mt-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
            <span className="text-[10px]">Autonomous Mode</span>
          </div>
          <div className="text-on-surface-variant/70 text-[9px] mt-0.5 font-mono">
            Razorpay Core v2.4.0
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <div className="flex flex-col gap-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={`rounded px-3 py-2.5 flex items-center justify-between text-left transition-all group ${
                isActive
                  ? "bg-primary-container text-on-primary-container font-semibold shadow-sm"
                  : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 ${isActive ? "text-on-primary-container" : "text-on-surface-variant group-hover:text-primary"}`} />
                <span className="text-xs font-mono">{item.label}</span>
              </div>
              {item.badge && (
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-primary/20 text-primary border border-primary/30">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* System Status Panel */}
      <div className="mt-auto pt-4 border-t border-outline-variant/30 space-y-2">
        <div className="glass-panel p-2.5 rounded text-[11px] font-mono space-y-1.5">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-primary" /> Guardrails
            </span>
            <span className="text-primary text-[10px] font-bold">ARMED</span>
          </div>
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-secondary" /> Razorpay Test
            </span>
            <span className="text-secondary-fixed text-[10px]">CONNECTED</span>
          </div>
        </div>
      </div>
    </nav>
  );
};

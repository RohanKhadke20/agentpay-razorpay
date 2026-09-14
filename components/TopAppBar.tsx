"use client";

import React from "react";
import { Terminal, User, ShieldCheck } from "lucide-react";

interface TopAppBarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const TopAppBar: React.FC<TopAppBarProps> = ({ activeTab, setActiveTab }) => {
  return (
    <header className="w-full top-0 sticky border-b border-outline-variant/40 md:hidden z-50 bg-surface text-primary">
      <div className="flex justify-between items-center px-4 py-3 w-full max-w-container-max mx-auto">
        <div className="flex items-center gap-2">
          <Terminal className="w-5 h-5 text-primary" />
          <span className="font-headline text-lg font-bold tracking-tight text-primary">
            AgentPay
          </span>
          <span className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/20 px-1.5 py-0.5 rounded">
            v2.4
          </span>
        </div>
        <div className="flex items-center gap-2 text-on-surface-variant">
          <div className="flex items-center gap-1 text-[11px] font-mono mr-2 bg-surface-container-high px-2 py-0.5 rounded">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span>Online</span>
          </div>
          <button className="p-1 rounded-full hover:bg-surface-container transition-colors">
            <User className="w-5 h-5 text-on-surface-variant" />
          </button>
        </div>
      </div>
    </header>
  );
};

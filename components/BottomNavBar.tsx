"use client";

import React from "react";
import { LayoutGrid, MessageSquare, User } from "lucide-react";

interface BottomNavBarProps {
  activeTab: "catalog" | "chat" | "profile";
  setActiveTab: (tab: "catalog" | "chat" | "profile") => void;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeTab,
  setActiveTab,
}) => {
  const items: {
    id: "catalog" | "chat" | "profile";
    label: string;
    icon: React.ElementType;
  }[] = [
    { id: "catalog", label: "Catalog", icon: LayoutGrid },
    { id: "chat", label: "Agent Copilot", icon: MessageSquare },
    { id: "profile", label: "Profile", icon: User },
  ];

  return (
    <nav className="bg-surface-container-low text-primary font-mono fixed bottom-0 w-full z-50 md:hidden border-t border-outline-variant/30 shadow-2xl flex justify-around items-center px-4 py-2 backdrop-blur-lg">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`flex flex-col items-center justify-center p-1.5 px-4 rounded-xl transition-all duration-150 active:scale-90 ${
              isActive
                ? "bg-primary/15 text-primary font-bold shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon className="w-4 h-4" />
            <span className="text-[10px] mt-0.5">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};

"use client";

import React, { useState } from "react";
import { AuditLog } from "@/types/agent";
import {
  Terminal,
  Cpu,
  HardDrive,
  Trash2,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  ShieldAlert,
  CheckCircle2,
  XCircle,
} from "lucide-react";

interface AuditLogsProps {
  logs: AuditLog[];
  onClearLogs: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const AuditLogs: React.FC<AuditLogsProps> = ({
  logs,
  onClearLogs,
  isCollapsed: externalIsCollapsed,
  onToggleCollapse: externalOnToggleCollapse,
}) => {
  const [internalIsCollapsed, setInternalIsCollapsed] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [selectedModule, setSelectedModule] = useState<string>("ALL");

  const isCollapsed =
    externalIsCollapsed !== undefined
      ? externalIsCollapsed
      : internalIsCollapsed;

  const toggleCollapse = () => {
    if (externalOnToggleCollapse) {
      externalOnToggleCollapse();
    } else {
      setInternalIsCollapsed((prev) => !prev);
    }
  };

  const getModuleBadgeColor = (module: string) => {
    switch (module) {
      case "INTENT_PARSER":
      case "list_products":
        return "bg-blue-500/10 text-blue-400 border-blue-500/30";
      case "SQL_Query":
      case "check_inventory":
        return "bg-purple-500/10 text-purple-400 border-purple-500/30";
      case "GUARDRAIL_EVAL":
        return "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
      case "PAYMENT_GATEWAY":
      case "create_razorpay_order":
        return "bg-amber-500/10 text-amber-400 border-amber-500/30";
      case "INVENTORY_SYNC":
        return "bg-cyan-500/10 text-cyan-400 border-cyan-500/30";
      default:
        return "bg-surface-variant text-on-surface-variant border-outline-variant/50";
    }
  };

  const filteredLogs = logs.filter(
    (log) =>
      selectedModule === "ALL" ||
      log.module === selectedModule ||
      (selectedModule === "create_razorpay_order" &&
        log.module === "PAYMENT_GATEWAY") ||
      (selectedModule === "check_inventory" && log.module === "SQL_Query")
  );

  return (
    <div
      className={`bg-[#0A0A0C] border-t border-outline-variant/40 flex flex-col font-mono text-xs transition-all duration-300 ${
        isMaximized
          ? "h-full absolute inset-0 z-50"
          : isCollapsed
          ? "h-11"
          : "h-[42%]"
      }`}
    >
      {/* Observability Header & Controls */}
      <header className="flex justify-between items-center p-2.5 px-4 bg-surface-container-lowest border-b border-outline-variant/30 text-[11px] text-on-surface-variant select-none">
        <div
          onClick={toggleCollapse}
          className="flex items-center gap-2 uppercase tracking-wider font-semibold text-primary cursor-pointer hover:opacity-90"
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>Audit &amp; Observability Engine</span>
          <span className="bg-surface-container px-2 py-0.5 rounded text-[10px] text-on-surface-variant border border-outline-variant/30 font-normal">
            {logs.length} logs
          </span>
          {isCollapsed ? (
            <ChevronUp className="w-3.5 h-3.5 text-primary ml-1" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-primary ml-1" />
          )}
        </div>

        <div className="flex items-center gap-3 text-[10px]">
          <div className="hidden sm:flex items-center gap-3">
            <div className="flex items-center gap-1">
              <Cpu className="w-3 h-3 text-outline" />
              <span className="text-on-surface">CPU: 14%</span>
            </div>
            <div className="flex items-center gap-1">
              <HardDrive className="w-3 h-3 text-outline" />
              <span className="text-on-surface">MEM: 52MB</span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1 border-l border-outline-variant/30 pl-2">
            {!isCollapsed && (
              <button
                onClick={() => setIsMaximized((prev) => !prev)}
                title={isMaximized ? "Restore" : "Maximize"}
                className="p-1 hover:text-primary transition-colors text-on-surface-variant"
              >
                {isMaximized ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            <button
              onClick={onClearLogs}
              title="Clear logs"
              className="p-1 hover:text-error transition-colors text-on-surface-variant"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Expanded Content View */}
      {!isCollapsed && (
        <>
          {/* Module Filter Toolbar */}
          <div className="px-3 py-1 bg-surface-dim/90 border-b border-outline-variant/20 flex items-center gap-1.5 overflow-x-auto text-[10px]">
            <span className="text-on-surface-variant/60 mr-1 shrink-0">
              Filter:
            </span>
            {[
              "ALL",
              "INTENT_PARSER",
              "SQL_Query",
              "GUARDRAIL_EVAL",
              "PAYMENT_GATEWAY",
              "create_razorpay_order",
            ].map((mod) => (
              <button
                key={mod}
                onClick={() => setSelectedModule(mod)}
                className={`px-1.5 py-0.5 rounded border transition-colors shrink-0 ${
                  selectedModule === mod
                    ? "bg-primary/20 text-primary border-primary/40 font-bold"
                    : "bg-surface-container text-on-surface-variant/70 border-outline-variant/20 hover:text-on-surface"
                }`}
              >
                {mod}
              </button>
            ))}
          </div>

          {/* Logs Scroll Area */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 text-[11px]">
            {filteredLogs.map((log) => {
              const isPassed = log.status === "PASSED";
              const isRejected =
                log.status === "REJECTED" || log.status === "FAILED";

              return (
                <div
                  key={log.id}
                  className={`flex flex-col sm:flex-row sm:items-start gap-2 p-2 rounded transition-colors group font-mono border ${
                    isRejected
                      ? "bg-rose-950/20 border-rose-900/40 hover:bg-rose-950/30"
                      : "bg-surface-container-lowest/70 border-outline-variant/20 hover:bg-surface-container/60"
                  }`}
                >
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-outline-variant text-[10px] group-hover:text-on-surface-variant">
                      [{log.timestamp}]
                    </span>

                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] border font-semibold ${getModuleBadgeColor(
                        log.module
                      )}`}
                    >
                      {log.module}
                    </span>
                  </div>

                  <div className="flex-1 overflow-hidden">
                    <span
                      className={`leading-relaxed ${
                        isRejected
                          ? "text-rose-300 font-medium"
                          : "text-on-surface group-hover:text-primary-fixed"
                      }`}
                    >
                      {log.message}
                    </span>

                    {log.payloadSnippet && (
                      <div className="mt-1 p-1.5 bg-surface-container-lowest rounded border border-outline-variant/20 text-[10px] text-secondary font-mono overflow-x-auto">
                        <code>{log.payloadSnippet}</code>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
                    {/* Status Pill */}
                    {log.status && (
                      <span
                        className={`text-[9px] px-2 py-0.5 rounded-full border font-bold flex items-center gap-1 ${
                          isPassed
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/40"
                            : isRejected
                            ? "bg-rose-500/15 text-rose-400 border-rose-500/40"
                            : "bg-surface-variant text-on-surface-variant border-outline-variant/30"
                        }`}
                      >
                        {isPassed && <CheckCircle2 className="w-2.5 h-2.5" />}
                        {isRejected && <XCircle className="w-2.5 h-2.5" />}
                        {log.status}
                      </span>
                    )}

                    {log.executionTimeMs !== undefined && (
                      <span className="text-[10px] text-outline-variant font-mono">
                        {log.executionTimeMs}ms
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {filteredLogs.length === 0 && (
              <div className="py-8 text-center text-outline-variant text-xs">
                No telemetry logs matching &quot;{selectedModule}&quot;.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

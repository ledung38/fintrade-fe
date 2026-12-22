"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Lock,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import type { BotAgentStatus, BotAgentSummary } from "@/types/trading";

interface BotMarketplacePanelProps {
  agents: BotAgentSummary[];
  currentUserId?: number;
  loading: boolean;
  onUploadClick: () => void;
  onSelectDetail: (agent: BotAgentSummary) => void;
  onCopyClick: (agent: BotAgentSummary) => void;
}

const STATUS_BADGE: Record<
  BotAgentStatus,
  { label: string; className: string }
> = {
  ACTIVE: {
    label: "ACTIVE",
    className: "bg-emerald-500/15 text-emerald-500",
  },
  SIMULATING: {
    label: "SIMULATING",
    className: "bg-amber-500/15 text-amber-500 animate-pulse",
  },
  REJECTED: {
    label: "REJECTED",
    className: "bg-rose-500/15 text-rose-500",
  },
  PAUSED: {
    label: "PAUSED",
    className: "bg-muted text-muted-foreground",
  },
  DRAFT: {
    label: "DRAFT",
    className: "bg-muted text-muted-foreground",
  },
  ARCHIVED: {
    label: "ARCHIVED",
    className: "bg-muted text-muted-foreground",
  },
};

export function BotMarketplacePanel({
  agents,
  currentUserId,
  loading,
  onUploadClick,
  onSelectDetail,
  onCopyClick,
}: BotMarketplacePanelProps) {
  const [scope, setScope] = useState<"ALL" | "MINE">("ALL");
  const [intervalFilter, setIntervalFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"liveRoiPct" | "activeCopiersCount">(
    "liveRoiPct",
  );

  const visibleAgents = useMemo(() => {
    let list = agents;
    if (scope === "MINE" && currentUserId) {
      list = list.filter((a) => a.creatorUserId === currentUserId);
    }
    if (intervalFilter !== "ALL") {
      list = list.filter((a) => a.candleInterval === intervalFilter);
    }
    return [...list].sort((a, b) => {
      if (sortBy === "activeCopiersCount") {
        return b.activeCopiersCount - a.activeCopiersCount;
      }
      return toBigNumber(b.liveRoiPct)
        .minus(toBigNumber(a.liveRoiPct))
        .toNumber();
    });
  }, [agents, scope, currentUserId, intervalFilter, sortBy]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-border bg-background p-0.5">
            <button
              type="button"
              onClick={() => setScope("ALL")}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
                scope === "ALL"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Chợ Bot ({agents.length})
            </button>
            <button
              type="button"
              onClick={() => setScope("MINE")}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
                scope === "MINE"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Bot tôi tạo
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {["ALL", "1d", "4h", "1h", "15m", "5m"].map((iv) => (
              <button
                key={iv}
                type="button"
                onClick={() => setIntervalFilter(iv)}
                className={cn(
                  "rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors",
                  intervalFilter === iv
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {iv}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Sort bot agents"
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as "liveRoiPct" | "activeCopiersCount",
              )
            }
            className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="liveRoiPct">Sắp xếp: Live ROI%</option>
            <option value="activeCopiersCount">Sắp xếp: Nhiều Copier nhất</option>
          </select>

          <Button type="button" size="sm" onClick={onUploadClick}>
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Bot (.py + .json)</span>
          </Button>
        </div>
      </div>

      {/* Marketplace Cards */}
      {visibleAgents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-primary/70" />
          <div className="mt-2 text-sm font-semibold text-foreground">
            {loading
              ? "Đang tải danh sách Bot Agents..."
              : "Chưa có Bot Agent nào khớp bộ lọc"}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Upload bộ file <code className="font-mono">.json + .py</code> để
            chạy Simulation Gate và đưa Bot lên chợ Copy Trade.
          </p>
          <Button
            type="button"
            size="sm"
            className="mt-4"
            onClick={onUploadClick}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Bot đầu tiên</span>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleAgents.map((agent) => {
            const badge = STATUS_BADGE[agent.status] || STATUS_BADGE.DRAFT;
            const livePositive = toBigNumber(
              agent.liveRoiPct,
            ).isGreaterThanOrEqualTo(0);
            const sim = agent.simulationSummary;

            return (
              <div
                key={agent.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40"
              >
                <div className="space-y-3">
                  {/* Top row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate text-sm font-bold text-foreground">
                          {agent.name}
                        </h3>
                        {agent.visibility === "PRIVATE" && (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                        <span>{agent.code}</span>
                        <span>•</span>
                        <span>v{agent.version}</span>
                        {agent.creatorUsername && (
                          <>
                            <span>•</span>
                            <span>by @{agent.creatorUsername}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold",
                        badge.className,
                      )}
                    >
                      {agent.status === "ACTIVE" ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : agent.status === "SIMULATING" ? (
                        <Clock className="h-3 w-3" />
                      ) : agent.status === "REJECTED" ? (
                        <XCircle className="h-3 w-3" />
                      ) : null}
                      <span>{badge.label}</span>
                    </span>
                  </div>

                  {/* Tags */}
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                    <span className="rounded bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                      {agent.universe} • {agent.candleInterval}
                    </span>
                    <span className="rounded bg-muted px-2 py-0.5 text-muted-foreground">
                      {agent.mode === "FUTURES_LONG_SHORT"
                        ? "FUTURES L/S"
                        : "SPOT LONG"}
                    </span>
                    {agent.requiresDerivatives && (
                      <span className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-400">
                        Perp Basis/FR
                      </span>
                    )}
                  </div>

                  {/* Metrics Grid: Tier 1 Bot Profit + Sim Gate */}
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-border/70 bg-background/60 p-2.5 font-mono">
                    <div>
                      <div className="text-[10px] text-muted-foreground">
                        Live ROI%
                      </div>
                      <div
                        className={cn(
                          "mt-0.5 text-xs font-bold",
                          livePositive ? "text-emerald-500" : "text-rose-500",
                        )}
                      >
                        {formatFinancial(agent.liveRoiPct, 2, {
                          showSign: true,
                        })}
                        %
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted-foreground">
                        Sim Sharpe
                      </div>
                      <div className="mt-0.5 text-xs font-bold text-foreground">
                        {sim ? sim.sharpe.toFixed(2) : "--"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted-foreground">
                        Live MaxDD
                      </div>
                      <div className="mt-0.5 text-xs font-bold text-amber-500">
                        -{formatFinancial(agent.liveMaxDrawdownPct, 2)}%
                      </div>
                    </div>
                  </div>

                  {agent.status === "REJECTED" && sim?.error && (
                    <div className="line-clamp-2 rounded-md bg-rose-500/10 px-2.5 py-1.5 font-mono text-[10px] text-rose-400">
                      {sim.error}
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                  <div className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                    <Users className="h-3.5 w-3.5" />
                    <span>{agent.activeCopiersCount} copiers</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onSelectDetail(agent)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Chi tiết</span>
                    </Button>

                    {agent.status === "ACTIVE" ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => onCopyClick(agent)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Trade</span>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>{agent.status}</span>
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

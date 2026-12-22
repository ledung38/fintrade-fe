"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import { botAgentApi } from "@/services/fintrade";
import useBoundStore from "@/stores";
import type {
  BotAgentDetail,
  BotAgentEquityHistoryResponse,
  BotAgentSummary,
  EquityPoint,
  EquityRange,
} from "@/types/trading";
import { BotProfitChart } from "./BotProfitChart";

const RANGES: EquityRange[] = ["24h", "7d", "30d", "all"];

interface BotAgentDetailDialogProps {
  agent: BotAgentSummary | null;
  onClose: () => void;
  onCopyClick: (agent: BotAgentSummary) => void;
  onAgentUpdated: (agent: BotAgentSummary) => void;
}

export function BotAgentDetailDialog({
  agent,
  onClose,
  onCopyClick,
  onAgentUpdated,
}: BotAgentDetailDialogProps) {
  const userDetail = useBoundStore((s) => s.userDetail);
  const displayTimezone = useBoundStore((s) => s.displayTimezone);

  const [detail, setDetail] = useState<BotAgentDetail | null>(null);
  const [history, setHistory] = useState<BotAgentEquityHistoryResponse | null>(
    null,
  );
  const [range, setRange] = useState<EquityRange>("30d");
  const [chartSource, setChartSource] = useState<"LIVE" | "SIM">("LIVE");
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const loadData = useCallback(async () => {
    if (!agent) return;
    setLoading(true);
    const [dRes, hRes] = await Promise.allSettled([
      botAgentApi.getAgentDetail(agent.id),
      botAgentApi.getAgentEquityHistory(agent.id, range),
    ]);
    if (dRes.status === "fulfilled") setDetail(dRes.value);
    if (hRes.status === "fulfilled") setHistory(hRes.value);
    setLoading(false);
  }, [agent, range]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const liveChartPoints = useMemo<EquityPoint[]>(() => {
    return (history?.points || []).map((p) => {
      const pnl = toBigNumber(p.nav).minus(100).toFixed(8);
      return {
        timestamp: p.timestamp,
        equityUsdt: p.nav,
        realizedPnl: "0.00000000",
        unrealizedPnl: pnl,
        totalPnl: pnl,
        roiPct: p.roiPct,
        triggerSource: p.triggerSource,
      };
    });
  }, [history]);

  const simChartPoints = useMemo<EquityPoint[]>(() => {
    const curve = detail?.simulationReport?.equityCurve || [];
    return curve.map((pt) => ({
      timestamp: pt.timestamp,
      equityUsdt: pt.nav.toFixed(6),
      realizedPnl: "0.00000000",
      unrealizedPnl: (pt.nav - 100).toFixed(6),
      totalPnl: (pt.nav - 100).toFixed(6),
      roiPct: pt.roiPct.toFixed(4),
      triggerSource: "SIM",
    }));
  }, [detail]);

  if (!agent) return null;

  const current = detail || agent;
  const isOwner = Boolean(
    userDetail?.id && current.creatorUserId === userDetail.id,
  );
  const report = detail?.simulationReport;

  const handleToggleVisibility = async () => {
    setActionBusy(true);
    try {
      const nextVis = current.visibility === "PUBLIC" ? "PRIVATE" : "PUBLIC";
      const updated = await botAgentApi.updateSettings(current.id, {
        visibility: nextVis,
      });
      toast.success(`Đã chuyển Bot sang chế độ ${nextVis}`);
      onAgentUpdated(updated);
      void loadData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Cập nhật hiển thị thất bại",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleTogglePause = async () => {
    setActionBusy(true);
    try {
      const nextStatus = current.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
      const updated = await botAgentApi.updateSettings(current.id, {
        status: nextStatus,
      });
      toast.success(`Bot Agent đã chuyển sang trạng thái ${nextStatus}`);
      onAgentUpdated(updated);
      void loadData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Đổi trạng thái thất bại",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleResimulate = async () => {
    setActionBusy(true);
    try {
      const updated = await botAgentApi.resimulate(current.id);
      toast.success("Đã đưa Bot Agent vào hàng đợi chạy lại Simulation Gate");
      onAgentUpdated(updated);
      void loadData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Chạy lại Simulation thất bại",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const livePositive = toBigNumber(current.liveRoiPct).isGreaterThanOrEqualTo(
    0,
  );

  return (
    <Dialog open={Boolean(agent)} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                <span>{current.name}</span>
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {current.code} • v{current.version}
                </span>
              </DialogTitle>
              <DialogDescription className="mt-1">
                {current.description ||
                  `${current.universe} • ${current.candleInterval} • ${current.mode}`}
              </DialogDescription>
            </div>

            {current.status === "ACTIVE" && (
              <Button
                type="button"
                size="sm"
                onClick={() => onCopyClick(current)}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Trade</span>
              </Button>
            )}
          </div>
        </DialogHeader>

        <div className="space-y-4">
          {/* Creator Controls */}
          {isOwner && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/30 p-2.5 text-xs">
              <span className="mr-auto font-semibold text-foreground">
                Quản trị của Creator:
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={actionBusy}
                onClick={() => void handleToggleVisibility()}
              >
                {current.visibility === "PUBLIC" ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>Đặt Private</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    <span>Công khai Public</span>
                  </>
                )}
              </Button>
              {(current.status === "ACTIVE" || current.status === "PAUSED") && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={actionBusy}
                  onClick={() => void handleTogglePause()}
                >
                  {current.status === "ACTIVE" ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>Tạm dừng</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>Kích hoạt lại</span>
                    </>
                  )}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={actionBusy}
                onClick={() => void handleResimulate()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Chạy lại Simulation</span>
              </Button>
            </div>
          )}

          {/* Live Model Portfolio KPIs (Tier 1 Bot Profit) */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="text-[10px] text-muted-foreground">
                Live Model NAV
              </div>
              <div className="mt-0.5 font-mono text-base font-bold text-foreground">
                {formatFinancial(current.modelNav, 2)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="text-[10px] text-muted-foreground">
                Live ROI% (Model)
              </div>
              <div
                className={cn(
                  "mt-0.5 font-mono text-base font-bold",
                  livePositive ? "text-emerald-500" : "text-rose-500",
                )}
              >
                {formatFinancial(current.liveRoiPct, 2, { showSign: true })}%
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="text-[10px] text-muted-foreground">
                Live Max Drawdown
              </div>
              <div className="mt-0.5 font-mono text-base font-bold text-amber-500">
                -{formatFinancial(current.liveMaxDrawdownPct, 2)}%
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="text-[10px] text-muted-foreground">
                Active Copiers
              </div>
              <div className="mt-0.5 font-mono text-base font-bold text-foreground">
                {current.activeCopiersCount}
              </div>
            </div>
          </div>

          {/* Chart Switcher: Live Model NAV vs Simulation Backtest */}
          <div className="rounded-xl border border-border bg-card p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => setChartSource("LIVE")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold",
                    chartSource === "LIVE"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Live Model ROI%
                </button>
                <button
                  type="button"
                  onClick={() => setChartSource("SIM")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold",
                    chartSource === "SIM"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Simulation Gate Curve
                </button>
              </div>

              {chartSource === "LIVE" && (
                <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
                  {RANGES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRange(r)}
                      className={cn(
                        "rounded px-2 py-0.5 font-mono text-[10px] uppercase",
                        range === r
                          ? "bg-primary/15 text-primary"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <BotProfitChart
              points={chartSource === "LIVE" ? liveChartPoints : simChartPoints}
              metricMode="roi"
              timezone={displayTimezone}
              height={220}
              loading={loading}
              emptyMessage={
                chartSource === "LIVE"
                  ? "Chưa có điểm dữ liệu Live Model NAV (tự cập nhật khi Bot rebalance hoặc mỗi 15 phút)."
                  : "Chưa có đường cong Simulation Gate."
              }
            />
          </div>

          {/* Simulation Gate Report */}
          <div className="space-y-2.5 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>Báo cáo Kiểm định (Simulation Gate Report)</span>
              </h3>
              {report ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold",
                    report.passed
                      ? "bg-emerald-500/15 text-emerald-500"
                      : "bg-rose-500/15 text-rose-500",
                  )}
                >
                  {report.passed ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <XCircle className="h-3 w-3" />
                  )}
                  <span>{report.passed ? "PASSED" : "REJECTED"}</span>
                </span>
              ) : (
                <span className="font-mono text-[10px] text-amber-500">
                  {current.status === "SIMULATING"
                    ? "Đang chạy kiểm định..."
                    : "Chưa có báo cáo"}
                </span>
              )}
            </div>

            {report && (
              <>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] sm:grid-cols-5">
                  <div className="rounded-md bg-muted/40 p-2">
                    <div className="text-[10px] text-muted-foreground">
                      Sharpe
                    </div>
                    <div className="font-semibold text-foreground">
                      {report.sharpe.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-md bg-muted/40 p-2">
                    <div className="text-[10px] text-muted-foreground">
                      Sim Return
                    </div>
                    <div className="font-semibold text-foreground">
                      {report.totalReturnPct >= 0 ? "+" : ""}
                      {report.totalReturnPct.toFixed(2)}%
                    </div>
                  </div>
                  <div className="rounded-md bg-muted/40 p-2">
                    <div className="text-[10px] text-muted-foreground">
                      MaxDD
                    </div>
                    <div className="font-semibold text-foreground">
                      {report.maxDrawdownPct.toFixed(2)}%
                    </div>
                  </div>
                  <div className="rounded-md bg-muted/40 p-2">
                    <div className="text-[10px] text-muted-foreground">
                      Active Ratio
                    </div>
                    <div className="font-semibold text-foreground">
                      {(report.activeRatio * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-md bg-muted/40 p-2">
                    <div className="text-[10px] text-muted-foreground">
                      Look-Ahead
                    </div>
                    <div
                      className={cn(
                        "font-semibold",
                        report.lookaheadPassed
                          ? "text-emerald-500"
                          : "text-rose-500",
                      )}
                    >
                      {report.lookaheadPassed ? "CLEAN" : "BIASED"}
                    </div>
                  </div>
                </div>

                {report.gateChecks && report.gateChecks.length > 0 && (
                  <div className="divide-y divide-border/50 rounded-lg border border-border">
                    {report.gateChecks.map((chk) => (
                      <div
                        key={chk.name}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          {chk.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-rose-500" />
                          )}
                          <span className="font-mono font-medium text-foreground">
                            {chk.name}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {chk.message ||
                            `actual=${String(chk.actual)} / limit=${String(chk.threshold)}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {report.error && !report.passed && (
                  <div className="rounded-md border border-rose-500/40 bg-rose-500/10 p-2.5 font-mono text-[11px] text-rose-400">
                    {report.error}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

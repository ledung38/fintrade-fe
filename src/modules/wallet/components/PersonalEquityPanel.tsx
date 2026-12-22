"use client";

import { useCallback, useEffect, useState } from "react";
import { LineChart, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import { BotProfitChart } from "@/modules/bots/components/BotProfitChart";
import { botApi } from "@/services/fintrade";
import useBoundStore from "@/stores";
import type {
  EquityRange,
  PersonalEquityHistoryResponse,
} from "@/types/trading";

const RANGES: EquityRange[] = ["24h", "7d", "30d", "all"];

interface PersonalEquityPanelProps {
  refreshSignal?: number;
}

export function PersonalEquityPanel({
  refreshSignal = 0,
}: PersonalEquityPanelProps) {
  const displayTimezone = useBoundStore((s) => s.displayTimezone);
  const [range, setRange] = useState<EquityRange>("7d");
  const [metricMode, setMetricMode] = useState<"pnl" | "roi">("pnl");
  const [showBenchmark, setShowBenchmark] = useState(true);
  const [data, setData] = useState<PersonalEquityHistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const loadPersonalEquity = useCallback(async () => {
    setLoading(true);
    try {
      const res = await botApi.getPersonalEquityHistory(
        range,
        "PAPER",
        showBenchmark && metricMode === "roi",
      );
      setData(res);
    } catch {
      // Non-fatal: keep wallet usable even if equity history fails
    } finally {
      setLoading(false);
    }
  }, [range, showBenchmark, metricMode]);

  useEffect(() => {
    void loadPersonalEquity();
  }, [loadPersonalEquity, refreshSignal]);

  const metrics = data?.metrics;
  const pnlPositive = metrics
    ? toBigNumber(metrics.latestTotalPnl).isGreaterThanOrEqualTo(0)
    : true;

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <LineChart className="h-4 w-4 text-primary" />
            <span>Personal Equity Curve (Paper Portfolio)</span>
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Biến động tài sản ròng (USDT + Coin Mark-to-Market so với tổng vốn
            Faucet/Deposit) — tách biệt hoàn toàn khỏi ví Binance tiền thật.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-border bg-background p-0.5">
            <button
              type="button"
              onClick={() => setMetricMode("pnl")}
              className={cn(
                "rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors",
                metricMode === "pnl"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              PnL (USDT)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode("roi")}
              className={cn(
                "rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors",
                metricMode === "roi"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              ROI (%)
            </button>
          </div>

          {metricMode === "roi" && (
            <button
              type="button"
              onClick={() => setShowBenchmark((v) => !v)}
              className={cn(
                "rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors",
                showBenchmark
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-500"
                  : "border-border bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              {showBenchmark ? "✓ BTCUSDT" : "+ BTCUSDT"}
            </button>
          )}

          <div className="flex items-center rounded-lg border border-border bg-background p-0.5">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={cn(
                  "rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold uppercase transition-colors",
                  range === r
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {r}
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadPersonalEquity()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {metrics && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-background p-3">
            <div className="text-[11px] uppercase text-muted-foreground">
              Net PnL (Paper)
            </div>
            <div
              className={cn(
                "mt-1 font-mono text-base font-bold",
                pnlPositive ? "text-emerald-500" : "text-rose-500",
              )}
            >
              {formatFinancial(metrics.latestTotalPnl, 2, { showSign: true })}{" "}
              USDT
            </div>
          </div>

          <div className="rounded-xl border border-border bg-background p-3">
            <div className="text-[11px] uppercase text-muted-foreground">
              Personal ROI %
            </div>
            <div
              className={cn(
                "mt-1 font-mono text-base font-bold",
                pnlPositive ? "text-emerald-500" : "text-rose-500",
              )}
            >
              {formatFinancial(metrics.latestRoiPct, 2, { showSign: true })}%
            </div>
            {metrics.twrRoiPct !== undefined && (
              <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                TWR:{" "}
                {formatFinancial(metrics.twrRoiPct, 2, { showSign: true })}%
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-background p-3">
            <div className="text-[11px] uppercase text-muted-foreground">
              Max Drawdown
            </div>
            <div className="mt-1 font-mono text-base font-bold text-amber-500">
              -{formatFinancial(metrics.maxDrawdownPct, 2)}%
            </div>
          </div>

          <div className="rounded-xl border border-border bg-background p-3">
            <div className="text-[11px] uppercase text-muted-foreground">
              Peak Equity
            </div>
            <div className="mt-1 font-mono text-base font-bold text-foreground">
              ${formatFinancial(metrics.peakEquityUsdt, 2)}
            </div>
          </div>
        </div>
      )}

      <BotProfitChart
        points={data?.points ?? []}
        benchmark={
          metricMode === "roi" && showBenchmark ? data?.benchmark ?? [] : []
        }
        metricMode={metricMode}
        timezone={displayTimezone}
        height={240}
        loading={loading}
        emptyMessage="Chưa có snapshot equity cá nhân. Hệ thống sẽ tự chụp mỗi 5 phút sau khi bạn nạp Sandbox Faucet."
      />
    </div>
  );
}

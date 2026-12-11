"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import { botApi } from "@/services/fintrade";
import useBoundStore from "@/stores";
import type {
  BotConfig,
  CompareBotSeriesItem,
  EquityRange,
} from "@/types/trading";
import { BotProfitChart, type MultiSeriesCurve } from "./BotProfitChart";

const SERIES_COLORS = [
  "#38bdf8",
  "#10b981",
  "#f59e0b",
  "#a855f7",
  "#f43f5e",
  "#14b8a6",
];

const RANGES: EquityRange[] = ["24h", "7d", "30d", "all"];

interface MultiBotComparePanelProps {
  bots: BotConfig[];
}

export function MultiBotComparePanel({ bots }: MultiBotComparePanelProps) {
  const displayTimezone = useBoundStore((s) => s.displayTimezone);
  const [selectedIds, setSelectedIds] = useState<number[]>(() =>
    bots.slice(0, 4).map((b) => b.id),
  );
  const [range, setRange] = useState<EquityRange>("7d");
  const [series, setSeries] = useState<CompareBotSeriesItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Sync initial selection when bots list finishes loading
  useEffect(() => {
    if (selectedIds.length === 0 && bots.length > 0) {
      setSelectedIds(bots.slice(0, 4).map((b) => b.id));
    }
  }, [bots, selectedIds.length]);

  const loadComparison = useCallback(async () => {
    if (selectedIds.length === 0) {
      setSeries([]);
      return;
    }
    setLoading(true);
    try {
      const res = await botApi.compareBotsEquity(selectedIds, range);
      setSeries(res.series ?? []);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không tải được dữ liệu so sánh hiệu suất bot",
      );
    } finally {
      setLoading(false);
    }
  }, [selectedIds, range]);

  useEffect(() => {
    void loadComparison();
  }, [loadComparison]);

  const toggleBot = (botId: number) => {
    setSelectedIds((prev) => {
      if (prev.includes(botId)) {
        return prev.filter((id) => id !== botId);
      }
      if (prev.length >= 6) {
        toast.error("Chỉ hỗ trợ so sánh tối đa 6 bot cùng lúc");
        return prev;
      }
      return [...prev, botId];
    });
  };

  const chartSeries: MultiSeriesCurve[] = useMemo(
    () =>
      series.map((item, idx) => ({
        id: item.botId,
        label: item.botName,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        points: item.points,
      })),
    [series],
  );

  if (bots.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
        Chưa có bot nào để so sánh. Hãy tạo và khởi chạy ít nhất 1 bot trước.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <BarChart3 className="h-4 w-4 text-primary" />
              <span>Multi-Bot ROI% Performance Comparison</span>
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Chọn tối đa 6 bot để đối chiếu đường cong ROI (%), Peak Equity và
              Max Drawdown trên cùng trục thời gian.
            </p>
          </div>

          <div className="flex items-center gap-2">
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
              onClick={() => void loadComparison()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Bot Selection Chips */}
        <div className="mt-4 flex flex-wrap gap-2">
          {bots.map((bot) => {
            const idx = selectedIds.indexOf(bot.id);
            const checked = idx !== -1;
            const color = checked
              ? SERIES_COLORS[idx % SERIES_COLORS.length]
              : undefined;
            return (
              <button
                key={bot.id}
                type="button"
                onClick={() => toggleBot(bot.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                  checked
                    ? "border-primary/60 bg-primary/10 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-border"
                  style={{
                    backgroundColor: checked ? color : "transparent",
                  }}
                />
                <span>{bot.name}</span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  #{bot.id}
                </span>
              </button>
            );
          })}
        </div>

        {/* Chart */}
        <div className="mt-4">
          <BotProfitChart
            multiSeries={chartSeries}
            metricMode="roi"
            timezone={displayTimezone}
            height={300}
            loading={loading}
            emptyMessage="Chọn ít nhất 1 bot để hiển thị đường cong so sánh ROI (%)."
          />
        </div>
      </div>

      {/* Summary Comparison Table */}
      {series.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Bot</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3 text-right">Initial Capital</th>
                  <th className="px-4 py-3 text-right">Latest Equity</th>
                  <th className="px-4 py-3 text-right">Net PnL</th>
                  <th className="px-4 py-3 text-right">ROI %</th>
                  <th className="px-4 py-3 text-right">Max Drawdown</th>
                  <th className="px-4 py-3 text-right">Peak Equity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {series.map((item, idx) => {
                  const isPos = toBigNumber(
                    item.metrics.latestTotalPnl,
                  ).isGreaterThanOrEqualTo(0);
                  return (
                    <tr
                      key={item.botId}
                      className="transition-colors hover:bg-accent/30"
                    >
                      <td className="px-4 py-3 font-sans font-semibold text-foreground">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{
                              backgroundColor:
                                SERIES_COLORS[idx % SERIES_COLORS.length],
                            }}
                          />
                          <span>{item.botName}</span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            #{item.botId}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-muted-foreground">
                        {item.executionMode}
                      </td>
                      <td className="px-4 py-3 text-right text-muted-foreground">
                        ${formatFinancial(item.metrics.initialCapitalUsdt, 2)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-foreground">
                        ${formatFinancial(item.metrics.latestEquityUsdt, 2)}
                      </td>
                      <td
                        className={cn(
                          "px-4 py-3 text-right font-semibold",
                          isPos ? "text-emerald-500" : "text-rose-500",
                        )}
                      >
                        {formatFinancial(item.metrics.latestTotalPnl, 2, {
                          showSign: true,
                        })}{" "}
                        USDT
                      </td>
                      <td
                        className={cn(
                          "px-4 py-3 text-right font-semibold",
                          isPos ? "text-emerald-500" : "text-rose-500",
                        )}
                      >
                        {formatFinancial(item.metrics.latestRoiPct, 2, {
                          showSign: true,
                        })}
                        %
                      </td>
                      <td className="px-4 py-3 text-right text-amber-500">
                        -{formatFinancial(item.metrics.maxDrawdownPct, 2)}%
                      </td>
                      <td className="px-4 py-3 text-right text-foreground">
                        ${formatFinancial(item.metrics.peakEquityUsdt, 2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

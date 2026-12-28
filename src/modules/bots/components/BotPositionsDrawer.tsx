"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import BigNumber from "bignumber.js";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Layers,
  LineChart,
  Radio,
  RefreshCw,
  ShieldCheck,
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
import { Routes } from "@/lib/enum/routes";
import { cn } from "@/lib/utils";
import { formatDisplayDateTime } from "@/lib/utils/datetime";
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import { botApi, marketApi } from "@/services/fintrade";
import {
  CENTRIFUGO_CHANNELS,
  centrifugoClient,
} from "@/services/realtime/centrifugo-client";
import useBoundStore from "@/stores";
import type {
  BotAuditResult,
  BotConfig,
  BotEquityHistoryResponse,
  BotEquityPointWsPayload,
  EnrichedBotPosition,
  EquityPoint,
  EquityRange,
  MarketTick,
  Trade,
} from "@/types/trading";
import {
  appendLiveEquityPoint,
  computeLiveBotMtmPoint,
} from "../utils/bot-live-mtm";
import { BotProfitChart } from "./BotProfitChart";

export type BotDrawerTab = "POSITIONS" | "CHART" | "AUDIT";

interface BotPositionsDrawerProps {
  bot: BotConfig | null;
  initialTab?: BotDrawerTab;
  livePositionVersion?: number;
  liveEquityEvent?: BotEquityPointWsPayload | null;
  onClose: () => void;
}

const RANGES: EquityRange[] = ["24h", "7d", "30d", "all"];

export function BotPositionsDrawer({
  bot,
  initialTab = "POSITIONS",
  livePositionVersion = 0,
  liveEquityEvent = null,
  onClose,
}: BotPositionsDrawerProps) {
  const displayTimezone = useBoundStore((s) => s.displayTimezone);
  const tickers = useBoundStore((s) => s.tickers);
  const upsertTick = useBoundStore((s) => s.upsertTick);
  const setTickers = useBoundStore((s) => s.setTickers);
  const userDetail = useBoundStore((s) => s.userDetail);

  const [activeTab, setActiveTab] = useState<BotDrawerTab>(initialTab);
  const [positions, setPositions] = useState<EnrichedBotPosition[]>([]);
  const [loadingPositions, setLoadingPositions] = useState(false);
  const [liveTickEpoch, setLiveTickEpoch] = useState<number>(0);

  // Profit Chart state
  const [range, setRange] = useState<EquityRange>("7d");
  const [metricMode, setMetricMode] = useState<"pnl" | "roi">("pnl");
  const [showBenchmark, setShowBenchmark] = useState(false);
  const [equityHistory, setEquityHistory] =
    useState<BotEquityHistoryResponse | null>(null);
  const [loadingEquity, setLoadingEquity] = useState(false);

  // Trades & Self-Audit state
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loadingTrades, setLoadingTrades] = useState(false);
  const [auditResult, setAuditResult] = useState<BotAuditResult | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);

  useEffect(() => {
    if (bot) {
      setActiveTab(initialTab);
      setAuditResult(null);
    } else {
      setPositions([]);
      setEquityHistory(null);
      setTrades([]);
      setAuditResult(null);
    }
  }, [bot, initialTab]);

  const loadPositions = useCallback(async () => {
    if (!bot) return;
    setLoadingPositions(true);
    try {
      const data = await botApi.getBotPositions(bot.id);
      setPositions(data);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Không tải được vị thế của bot";
      toast.error(msg);
    } finally {
      setLoadingPositions(false);
    }
  }, [bot]);

  const loadEquityHistory = useCallback(async () => {
    if (!bot) return;
    setLoadingEquity(true);
    try {
      const res = await botApi.getBotEquityHistory(
        bot.id,
        range,
        showBenchmark && metricMode === "roi",
      );
      setEquityHistory(res);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không tải được dữ liệu biểu đồ lợi nhuận của bot",
      );
    } finally {
      setLoadingEquity(false);
    }
  }, [bot, range, showBenchmark, metricMode]);

  const loadTrades = useCallback(async () => {
    if (!bot) return;
    setLoadingTrades(true);
    try {
      const data = await botApi.getBotTrades(bot.id, 100);
      setTrades(data);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không tải được lịch sử lệnh khớp của bot",
      );
    } finally {
      setLoadingTrades(false);
    }
  }, [bot]);

  const runSelfAudit = useCallback(async () => {
    if (!bot) return;
    setLoadingAudit(true);
    try {
      const res = await botApi.auditBot(bot.id);
      setAuditResult(res);
      if (res.isConsistent) {
        toast.success(
          `Bot Self-Audit khớp 100% (${res.totalTradesAudited} lệnh khớp)`,
        );
      } else {
        toast.error("Phát hiện chênh lệch giữa sổ trade gốc và trạng thái bot!");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể chạy Bot Self-Audit",
      );
    } finally {
      setLoadingAudit(false);
    }
  }, [bot]);

  useEffect(() => {
    if (!bot) return;
    if (activeTab === "POSITIONS") {
      void loadPositions();
    } else if (activeTab === "CHART") {
      void loadEquityHistory();
      if (positions.length === 0) {
        void loadPositions();
      }
    } else if (activeTab === "AUDIT") {
      void loadTrades();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bot, activeTab, loadPositions, loadEquityHistory, loadTrades]);

  // Auto-refresh positions when Centrifugo notifies BOT_POSITION_UPDATE
  useEffect(() => {
    if (!bot || livePositionVersion === 0) return;
    void loadPositions();
  }, [bot, livePositionVersion, loadPositions]);

  // Append real-time Centrifugo BOT_EQUITY_POINT directly into chart history
  useEffect(() => {
    if (!bot || !liveEquityEvent || liveEquityEvent.botId !== bot.id) return;
    const incoming: EquityPoint = {
      timestamp: liveEquityEvent.timestamp,
      equityUsdt: liveEquityEvent.equityUsdt,
      realizedPnl: liveEquityEvent.realizedPnl,
      unrealizedPnl: liveEquityEvent.unrealizedPnl,
      totalPnl: liveEquityEvent.totalPnl,
      roiPct: liveEquityEvent.roiPct,
      triggerSource: liveEquityEvent.triggerSource,
    };
    setEquityHistory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        points: appendLiveEquityPoint(prev.points, incoming),
        metrics: {
          ...prev.metrics,
          latestEquityUsdt: incoming.equityUsdt,
          latestTotalPnl: incoming.totalPnl,
          latestRoiPct: incoming.roiPct,
        },
      };
    });
  }, [bot, liveEquityEvent]);

  // Subscribe to public:ticks:<symbol> (up to 6 held symbols) + lightweight ticker sync for 1s Mark-to-Market
  const watchedSymbolsKey = useMemo(
    () =>
      positions
        .slice(0, 6)
        .map((p) => p.symbol.toUpperCase())
        .sort()
        .join(","),
    [positions],
  );

  useEffect(() => {
    if (
      !bot ||
      !watchedSymbolsKey ||
      (activeTab !== "CHART" && activeTab !== "POSITIONS") ||
      process.env.NODE_ENV === "test"
    ) {
      return;
    }

    const symbols = watchedSymbolsKey.split(",").filter(Boolean);
    const unsubs = symbols.map((sym) =>
      centrifugoClient.subscribe<{ type: string; data: MarketTick }>(
        CENTRIFUGO_CHANNELS.ticks(sym),
        (msg) => {
          if (msg?.type === "TICK" && msg.data?.price) {
            upsertTick(msg.data);
            setLiveTickEpoch(Date.now());
          }
        },
        { userId: userDetail?.id },
      ),
    );

    // Lightweight 3s fallback for non-featured altcoins served from BE !miniTicker@arr RAM
    const timer = setInterval(() => {
      void marketApi
        .getAllTickers()
        .then((all) => {
          setTickers(all);
          setLiveTickEpoch(Date.now());
        })
        .catch(() => {});
    }, 3000);

    return () => {
      for (const unsub of unsubs) unsub();
      clearInterval(timer);
    };
  }, [bot, watchedSymbolsKey, activeTab, upsertTick, setTickers, userDetail?.id]);

  // Client-side BigNumber Mark-to-Market calculation (zero extra backend load)
  const liveMtm = useMemo(() => {
    if (!bot || positions.length === 0) return null;
    const hasMatchingTicker = positions.some(
      (p) => tickers[p.symbol.toUpperCase()]?.price,
    );
    if (!hasMatchingTicker) return null;
    const initialCapital =
      equityHistory?.metrics.initialCapitalUsdt ||
      String(bot.parameters?.budgetUsdt ?? "1000");
    return computeLiveBotMtmPoint(
      positions,
      tickers,
      bot.realizedPnl,
      initialCapital,
      liveTickEpoch || Date.now(),
    );
  }, [bot, positions, tickers, equityHistory?.metrics.initialCapitalUsdt, liveTickEpoch]);

  const displayedPositions = liveMtm?.positions ?? positions;
  const displayedNetPnl =
    liveMtm?.point.totalPnl ?? equityHistory?.metrics.latestTotalPnl ?? "0";
  const displayedRoiPct =
    liveMtm?.point.roiPct ?? equityHistory?.metrics.latestRoiPct ?? "0";

  const { totalMarketValue, totalUnrealizedPnl, pnlPositive } = useMemo(() => {
    let mv = new BigNumber(0);
    let pnl = new BigNumber(0);
    for (const p of displayedPositions) {
      if (p.marketValueUsdt) {
        mv = mv.plus(toBigNumber(p.marketValueUsdt));
      }
      pnl = pnl.plus(toBigNumber(p.unrealizedPnl));
    }
    return {
      totalMarketValue: mv.toFixed(8),
      totalUnrealizedPnl: pnl.toFixed(8),
      pnlPositive: pnl.isGreaterThanOrEqualTo(0),
    };
  }, [displayedPositions]);

  const paramEntries = useMemo(() => {
    if (!bot?.parameters) return [];
    return Object.entries(bot.parameters).filter(
      ([, v]) => v !== undefined && v !== null && v !== "",
    );
  }, [bot]);

  const handleRefreshCurrentTab = () => {
    if (activeTab === "POSITIONS") void loadPositions();
    else if (activeTab === "CHART") void loadEquityHistory();
    else void loadTrades();
  };

  const isRefreshing = loadingPositions || loadingEquity || loadingTrades;

  return (
    <Dialog open={bot !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-border bg-card text-foreground sm:max-w-4xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
            <div>
              <DialogTitle className="flex items-center gap-2 text-foreground">
                <Layers className="h-5 w-5 text-primary" />
                <span>
                  Chi tiết & Hiệu suất Bot — {bot?.name ?? ""}
                </span>
              </DialogTitle>
              <DialogDescription className="mt-1">
                Bot #{bot?.id} ({bot?.botType} • {bot?.marketMode}{" "}
                {bot?.leverage ?? 1}x • {bot?.executionMode ?? "PAPER"}) — Theo
                dõi đường cong lợi nhuận, vị thế cô lập{" "}
                <code className="font-mono">bot_position</code> và tự kiểm toán
                từ bảng <code className="font-mono">trade</code> gốc.
              </DialogDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={isRefreshing}
              onClick={handleRefreshCurrentTab}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Làm mới</span>
            </Button>
          </div>
        </DialogHeader>

        {/* Parameters Strip */}
        {paramEntries.length > 0 && (
          <div className="flex flex-wrap gap-2 rounded-xl border border-border/70 bg-muted/30 p-3">
            {paramEntries.map(([key, val]) => (
              <span
                key={key}
                className="rounded-md border border-border bg-background px-2 py-1 font-mono text-[11px]"
              >
                <span className="text-muted-foreground">{key}: </span>
                <span className="font-semibold text-foreground">
                  {typeof val === "object" ? JSON.stringify(val) : String(val)}
                </span>
              </span>
            ))}
          </div>
        )}

        {/* Drawer Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2.5">
          <button
            type="button"
            onClick={() => setActiveTab("CHART")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "CHART"
                ? "bg-primary text-primary-foreground"
                : "bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            <LineChart className="h-3.5 w-3.5" />
            <span>Profit Chart & Metrics</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("POSITIONS")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "POSITIONS"
                ? "bg-primary text-primary-foreground"
                : "bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Positions ({positions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("AUDIT")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "AUDIT"
                ? "bg-primary text-primary-foreground"
                : "bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Trades & Self-Audit</span>
          </button>
        </div>

        {/* TAB 1: PROFIT CHART & METRICS */}
        {activeTab === "CHART" && (
          <div className="space-y-4">
            {/* Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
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
                    {showBenchmark ? "✓ BTCUSDT Benchmark" : "+ BTCUSDT Benchmark"}
                  </button>
                )}
              </div>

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
            </div>

            {/* Quant KPI Cards */}
            {equityHistory && (
              <div className="space-y-2">
                {liveMtm && (
                  <div className="flex items-center gap-1.5 font-mono text-[10px] text-emerald-500">
                    <Radio className="h-3 w-3 animate-pulse" />
                    <span>LIVE MARK-TO-MARKET STREAMING (BigNumber.js)</span>
                  </div>
                )}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-border bg-background p-3">
                  <div className="text-[11px] uppercase text-muted-foreground">
                    Net PnL
                  </div>
                  <div
                    className={cn(
                      "mt-1 font-mono text-base font-bold",
                      toBigNumber(displayedNetPnl).isGreaterThanOrEqualTo(0)
                        ? "text-emerald-500"
                        : "text-rose-500",
                    )}
                  >
                    {formatFinancial(displayedNetPnl, 2, {
                      showSign: true,
                    })}{" "}
                    USDT
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-background p-3">
                  <div className="text-[11px] uppercase text-muted-foreground">
                    ROI %
                  </div>
                  <div
                    className={cn(
                      "mt-1 font-mono text-base font-bold",
                      toBigNumber(displayedRoiPct).isGreaterThanOrEqualTo(0)
                        ? "text-emerald-500"
                        : "text-rose-500",
                    )}
                  >
                    {formatFinancial(displayedRoiPct, 2, {
                      showSign: true,
                    })}
                    %
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-background p-3">
                  <div className="text-[11px] uppercase text-muted-foreground">
                    Max Drawdown
                  </div>
                  <div className="mt-1 font-mono text-base font-bold text-amber-500">
                    -{formatFinancial(equityHistory.metrics.maxDrawdownPct, 2)}%
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-background p-3">
                  <div className="text-[11px] uppercase text-muted-foreground">
                    Peak Equity
                  </div>
                  <div className="mt-1 font-mono text-base font-bold text-foreground">
                    ${formatFinancial(equityHistory.metrics.peakEquityUsdt, 2)}
                  </div>
                </div>
              </div>
              </div>
            )}

            {/* Profit Curve */}
            <BotProfitChart
              points={equityHistory?.points ?? []}
              livePoint={liveMtm?.point ?? null}
              benchmark={
                metricMode === "roi" && showBenchmark
                  ? equityHistory?.benchmark ?? []
                  : []
              }
              metricMode={metricMode}
              timezone={displayTimezone}
              height={280}
              loading={loadingEquity}
            />
          </div>
        )}

        {/* TAB 2: ISOLATED POSITIONS */}
        {activeTab === "POSITIONS" && (
          <div className="space-y-4">
            {/* Mark-to-Market KPI Strip */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border bg-background p-3.5">
                <div className="text-[11px] uppercase text-muted-foreground">
                  Open Positions
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-foreground">
                  {positions.length}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-background p-3.5">
                <div className="text-[11px] uppercase text-muted-foreground">
                  Total Market Value (USDT)
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-foreground">
                  ${formatFinancial(totalMarketValue, 2)}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-background p-3.5">
                <div className="text-[11px] uppercase text-muted-foreground">
                  Unrealized PnL (Mark-to-Market)
                </div>
                <div
                  className={cn(
                    "mt-1 font-mono text-lg font-bold",
                    pnlPositive ? "text-emerald-500" : "text-rose-500",
                  )}
                >
                  {formatFinancial(totalUnrealizedPnl, 2, { showSign: true })}{" "}
                  USDT
                </div>
              </div>
            </div>

            {/* Positions Table */}
            <div className="overflow-hidden rounded-xl border border-border bg-background">
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3.5 py-2.5">Symbol</th>
                      <th className="px-3.5 py-2.5">Side</th>
                      <th className="px-3.5 py-2.5 text-right">Qty</th>
                      <th className="px-3.5 py-2.5 text-right">Avg Entry</th>
                      <th className="px-3.5 py-2.5 text-right">Mark Price</th>
                      <th className="px-3.5 py-2.5 text-right">Value (USDT)</th>
                      <th className="px-3.5 py-2.5 text-right">
                        Unrealized PnL
                      </th>
                      <th className="px-3.5 py-2.5 text-right">Trade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {displayedPositions.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-4 py-10 text-center font-sans text-sm text-muted-foreground"
                        >
                          {loadingPositions
                            ? "Đang tải vị thế bot..."
                            : "Bot hiện chưa nắm giữ vị thế coin nào (100% USDT)."}
                        </td>
                      </tr>
                    ) : (
                      displayedPositions.map((pos) => {
                        const isPosPnl = toBigNumber(
                          pos.unrealizedPnl,
                        ).isGreaterThanOrEqualTo(0);
                        return (
                          <tr
                            key={pos.id}
                            className="transition-colors hover:bg-accent/40"
                          >
                            <td className="px-3.5 py-2.5 font-semibold text-foreground">
                              <div>{pos.symbol}</div>
                              <div className="text-[10px] font-normal text-muted-foreground">
                                {pos.marketMode} • {pos.leverage}x (
                                {pos.marginMode})
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5">
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                                  pos.positionSide === "LONG"
                                    ? "bg-emerald-500/15 text-emerald-500"
                                    : "bg-rose-500/15 text-rose-500",
                                )}
                              >
                                {pos.positionSide}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-foreground">
                              {formatFinancial(pos.quantity, 5, {
                                trimTrailingZeros: true,
                              })}
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-muted-foreground">
                              {formatFinancial(pos.avgEntryPrice, 4, {
                                trimTrailingZeros: true,
                              })}
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-foreground">
                              <div>
                                {pos.markPrice
                                  ? formatFinancial(pos.markPrice, 4, {
                                      trimTrailingZeros: true,
                                    })
                                  : "--"}
                              </div>
                              {pos.marketMode === "FUTURES" &&
                                pos.liquidationPrice && (
                                  <div className="text-[10px] text-amber-500">
                                    Liq:{" "}
                                    {formatFinancial(pos.liquidationPrice, 4, {
                                      trimTrailingZeros: true,
                                    })}
                                  </div>
                                )}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-medium text-foreground">
                              <div>
                                {pos.marketValueUsdt
                                  ? `$${formatFinancial(pos.marketValueUsdt, 2)}`
                                  : "--"}
                              </div>
                              {pos.marketMode === "FUTURES" &&
                                toBigNumber(pos.isolatedMargin).isGreaterThan(
                                  0,
                                ) && (
                                  <div className="text-[10px] font-normal text-muted-foreground">
                                    Margin: $
                                    {formatFinancial(pos.isolatedMargin, 2)}
                                  </div>
                                )}
                            </td>
                            <td
                              className={cn(
                                "px-3.5 py-2.5 text-right font-semibold",
                                isPosPnl ? "text-emerald-500" : "text-rose-500",
                              )}
                            >
                              {formatFinancial(pos.unrealizedPnl, 2, {
                                showSign: true,
                              })}
                            </td>
                            <td className="px-3.5 py-2.5 text-right">
                              <Link
                                href={`${Routes.TRADE}?symbol=${encodeURIComponent(pos.symbol)}`}
                                className="inline-flex items-center gap-0.5 text-[11px] text-primary hover:underline"
                              >
                                <span>Chart</span>
                                <ArrowUpRight className="h-3 w-3" />
                              </Link>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TRADES & SELF-AUDIT */}
        {activeTab === "AUDIT" && (
          <div className="space-y-4">
            {/* Self-Audit Action Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-4">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  <span>Deterministic Bot Self-Audit (Source of Truth)</span>
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Replay toàn bộ bảng{" "}
                  <code className="font-mono text-foreground">trade</code> theo{" "}
                  <code className="font-mono text-foreground">
                    bot_id = {bot?.id}
                  </code>{" "}
                  bằng BigNumber.js để kiểm chứng 100% Realized PnL và vị thế{" "}
                  <code className="font-mono text-foreground">
                    bot_position
                  </code>
                  .
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                loading={loadingAudit}
                onClick={() => void runSelfAudit()}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Run Bot Self-Audit</span>
              </Button>
            </div>

            {/* Self-Audit Result Panel */}
            {auditResult && (
              <div
                className={cn(
                  "space-y-3 rounded-xl border p-4",
                  auditResult.isConsistent
                    ? "border-emerald-500/40 bg-emerald-500/5"
                    : "border-rose-500/40 bg-rose-500/5",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    {auditResult.isConsistent ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        <span className="text-sm text-emerald-500">
                          CONSISTENT — Profit & vị thế khớp 100% với bảng trade
                          gốc
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4 text-rose-500" />
                        <span className="text-sm text-rose-500">
                          DRIFT DETECTED — Phát hiện sai lệch giữa trade gốc và
                          trạng thái bot
                        </span>
                      </>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {auditResult.totalTradesAudited} trades replayed
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-border bg-background p-2.5">
                    <div className="text-[10px] uppercase text-muted-foreground">
                      Stored Realized PnL
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                      {formatFinancial(auditResult.storedRealizedPnl, 4, {
                        showSign: true,
                      })}{" "}
                      USDT
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-background p-2.5">
                    <div className="text-[10px] uppercase text-muted-foreground">
                      Replayed Realized PnL
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                      {formatFinancial(auditResult.replayedRealizedPnl, 4, {
                        showSign: true,
                      })}{" "}
                      USDT
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-background p-2.5">
                    <div className="text-[10px] uppercase text-muted-foreground">
                      PnL Diff
                    </div>
                    <div
                      className={cn(
                        "mt-0.5 font-mono text-xs font-semibold",
                        toBigNumber(auditResult.diffRealizedPnl).isZero()
                          ? "text-emerald-500"
                          : "text-rose-500",
                      )}
                    >
                      {formatFinancial(auditResult.diffRealizedPnl, 4, {
                        showSign: true,
                      })}{" "}
                      USDT
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-background p-2.5">
                    <div className="text-[10px] uppercase text-muted-foreground">
                      Total Fees Paid
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-amber-500">
                      {formatFinancial(auditResult.totalFeesPaid, 4)} USDT
                    </div>
                  </div>
                </div>

                {auditResult.positionsAudit.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-border bg-background">
                    <table className="w-full text-left font-mono text-[11px]">
                      <thead className="border-b border-border bg-muted/40 uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Symbol</th>
                          <th className="px-3 py-2 text-right">Replayed Qty</th>
                          <th className="px-3 py-2 text-right">Stored Qty</th>
                          <th className="px-3 py-2 text-right">Diff</th>
                          <th className="px-3 py-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {auditResult.positionsAudit.map((row) => (
                          <tr key={row.symbol}>
                            <td className="px-3 py-2 font-semibold text-foreground">
                              {row.symbol}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {formatFinancial(row.replayedQuantity, 6, {
                                trimTrailingZeros: true,
                              })}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {formatFinancial(row.storedQuantity, 6, {
                                trimTrailingZeros: true,
                              })}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {formatFinancial(row.diffQuantity, 6, {
                                showSign: true,
                                trimTrailingZeros: true,
                              })}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                                  row.isConsistent
                                    ? "bg-emerald-500/15 text-emerald-500"
                                    : "bg-rose-500/15 text-rose-500",
                                )}
                              >
                                {row.isConsistent ? "OK" : "DRIFT"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Attributed Trades Table */}
            <div className="overflow-hidden rounded-xl border border-border bg-background">
              <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                <span className="text-xs font-semibold text-foreground">
                  Lịch sử Trade gắn bot_id ({trades.length})
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  Immutable Audit Trail
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3.5 py-2.5">Time</th>
                      <th className="px-3.5 py-2.5">Symbol</th>
                      <th className="px-3.5 py-2.5">Side</th>
                      <th className="px-3.5 py-2.5 text-right">Price</th>
                      <th className="px-3.5 py-2.5 text-right">Qty</th>
                      <th className="px-3.5 py-2.5 text-right">Quote (USDT)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {trades.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center font-sans text-xs text-muted-foreground"
                        >
                          {loadingTrades
                            ? "Đang tải lịch sử khớp lệnh của bot..."
                            : "Chưa có lệnh khớp nào được ghi nhận cho bot này."}
                        </td>
                      </tr>
                    ) : (
                      trades.map((tr) => (
                        <tr
                          key={tr.id}
                          className="transition-colors hover:bg-accent/40"
                        >
                          <td className="px-3.5 py-2 text-[11px] text-muted-foreground">
                            {formatDisplayDateTime(
                              tr.createdAt,
                              displayTimezone,
                            )}
                          </td>
                          <td className="px-3.5 py-2 font-semibold text-foreground">
                            {tr.symbol}
                          </td>
                          <td className="px-3.5 py-2">
                            <span
                              className={cn(
                                "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                                tr.takerSide === "BUY"
                                  ? "bg-emerald-500/15 text-emerald-500"
                                  : "bg-rose-500/15 text-rose-500",
                              )}
                            >
                              {tr.takerSide}
                            </span>
                          </td>
                          <td className="px-3.5 py-2 text-right text-foreground">
                            {formatFinancial(tr.price, 4, {
                              trimTrailingZeros: true,
                            })}
                          </td>
                          <td className="px-3.5 py-2 text-right text-foreground">
                            {formatFinancial(tr.quantity, 6, {
                              trimTrailingZeros: true,
                            })}
                          </td>
                          <td className="px-3.5 py-2 text-right font-medium text-foreground">
                            ${formatFinancial(tr.quoteAmount, 2)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import BigNumber from "bignumber.js";
import {
  Activity,
  BarChart3,
  Bot,
  Layers,
  LineChart,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Square,
  Store,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import {
  botAgentApi,
  botApi,
  marketApi,
  orderApi,
  realtimeApi,
} from "@/services/fintrade";
import {
  CENTRIFUGO_CHANNELS,
  centrifugoClient,
} from "@/services/realtime/centrifugo-client";
import useBoundStore from "@/stores";
import type {
  BotAgentSummary,
  BotConfig,
  BotEquityPointWsPayload,
  BotExecutionWsPayload,
  BotType,
  PersonalChannelEvent,
  PipelineStatusResponse,
  RealtimeConnectionState,
  RealtimeGatewayStatus,
  SignalPipelineStatus,
} from "@/types/trading";
import { BotAgentDetailDialog } from "./components/BotAgentDetailDialog";
import { BotMarketplacePanel } from "./components/BotMarketplacePanel";
import {
  BotPositionsDrawer,
  type BotDrawerTab,
} from "./components/BotPositionsDrawer";
import { CopyBotAgentDialog } from "./components/CopyBotAgentDialog";
import { CreateBotDialog } from "./components/CreateBotDialog";
import { LiveExecutionFeed } from "./components/LiveExecutionFeed";
import { MultiBotComparePanel } from "./components/MultiBotComparePanel";
import { PipelineHealthPanel } from "./components/PipelineHealthPanel";
import { UploadBotAgentDialog } from "./components/UploadBotAgentDialog";
import { applyBotStatusWsEvent } from "./utils/bot-live-mtm";

type ActiveTab = "BOTS" | "MARKETPLACE" | "COMPARE" | "HEALTH";
type TypeFilter = "ALL" | BotType;

const BOT_TYPE_LABELS: Record<BotType, string> = {
  PORTFOLIO_REBALANCE: "Portfolio Rebalance",
  GRID_TRADING: "Grid Trading",
};

function summarizeParameters(bot: BotConfig): string {
  const p = bot.parameters || {};
  if (bot.botType === "PORTFOLIO_REBALANCE") {
    const code = String(p.strategyCode ?? "--");
    const univ = String(p.universe ?? bot.symbol);
    const iv = String(p.candleInterval ?? "--");
    const budget = p.budgetUsdt
      ? `$${formatFinancial(String(p.budgetUsdt), 0)}`
      : "--";
    return `${code} • ${univ} • ${iv} • Budget ${budget}`;
  }
  const lo = p.lowerPrice ? formatFinancial(String(p.lowerPrice), 2) : "--";
  const hi = p.upperPrice ? formatFinancial(String(p.upperPrice), 2) : "--";
  const lvls = String(p.gridLevels ?? "--");
  return `[${lo} – ${hi}] • ${lvls} levels • Qty ${String(p.quantityPerGrid ?? "--")}`;
}

export function BotsDashboard() {
  const isAuthenticated = useBoundStore((s) => s.isAuthenticated);
  const userDetail = useBoundStore((s) => s.userDetail);

  const [activeTab, setActiveTab] = useState<ActiveTab>("BOTS");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [bots, setBots] = useState<BotConfig[]>([]);
  const [agents, setAgents] = useState<BotAgentSummary[]>([]);
  const [signalStatus, setSignalStatus] = useState<SignalPipelineStatus | null>(
    null,
  );
  const [marketPipeline, setMarketPipeline] =
    useState<PipelineStatusResponse | null>(null);
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeGatewayStatus | null>(null);
  const [orderQueueStatus, setOrderQueueStatus] = useState<{
    rabbitmq: Record<string, unknown>;
    timestamp: string;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [busyBotId, setBusyBotId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [detailAgent, setDetailAgent] = useState<BotAgentSummary | null>(null);
  const [copyAgent, setCopyAgent] = useState<BotAgentSummary | null>(null);
  const [positionsBot, setPositionsBot] = useState<BotConfig | null>(null);
  const [drawerInitialTab, setDrawerInitialTab] =
    useState<BotDrawerTab>("POSITIONS");

  // Realtime Centrifugo Bot Stream state
  const [wsState, setWsState] = useState<RealtimeConnectionState>(
    centrifugoClient.getState(),
  );
  const [executionFeed, setExecutionFeed] = useState<BotExecutionWsPayload[]>(
    [],
  );
  const [livePositionVersion, setLivePositionVersion] = useState(0);
  const [liveEquityEvent, setLiveEquityEvent] =
    useState<BotEquityPointWsPayload | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [botsRes, agentsRes, sigRes, mktRes, rtRes, qRes] =
      await Promise.allSettled([
        botApi.getUserBots(),
        botAgentApi.listAgents(),
        botApi.getSignalPipelineStatus(),
        marketApi.getPipelineStatus(),
        realtimeApi.getStatus(),
        orderApi.getQueueStatus(),
      ]);

    if (botsRes.status === "fulfilled") setBots(botsRes.value);
    if (agentsRes.status === "fulfilled") setAgents(agentsRes.value);
    if (sigRes.status === "fulfilled") setSignalStatus(sigRes.value);
    if (mktRes.status === "fulfilled") setMarketPipeline(mktRes.value);
    if (rtRes.status === "fulfilled") setRealtimeStatus(rtRes.value);
    if (qRes.status === "fulfilled") setOrderQueueStatus(qRes.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  // Auto-refresh telemetry every 5s when viewing Pipeline Health
  useEffect(() => {
    if (activeTab !== "HEALTH") return;
    const timer = setInterval(() => {
      void fetchAll();
    }, 5000);
    return () => clearInterval(timer);
  }, [activeTab, fetchAll]);

  // Subscribe to Centrifugo personal:<userId> for real-time Bot Status, Position, Equity & Execution Feed
  useEffect(() => {
    const unsubState = centrifugoClient.onStateChange(setWsState);
    if (!isAuthenticated || !userDetail?.id) {
      return () => {
        unsubState();
      };
    }

    const unsubPersonal = centrifugoClient.subscribe<PersonalChannelEvent>(
      CENTRIFUGO_CHANNELS.personal(userDetail.id),
      (msg) => {
        if (!msg || typeof msg !== "object") return;
        if (msg.type === "BOT_STATUS") {
          setBots((prev) => applyBotStatusWsEvent(prev, msg.data));
          setPositionsBot((prev) => {
            if (!prev || prev.id !== msg.data.botId) return prev;
            return {
              ...prev,
              isActive: msg.data.isActive,
              lastSignal:
                msg.data.lastSignal !== undefined
                  ? msg.data.lastSignal
                  : prev.lastSignal,
              realizedPnl:
                msg.data.realizedPnl !== undefined
                  ? msg.data.realizedPnl
                  : prev.realizedPnl,
              totalTradesCount:
                msg.data.totalTradesCount !== undefined
                  ? msg.data.totalTradesCount
                  : prev.totalTradesCount,
            };
          });
        } else if (msg.type === "BOT_EXECUTION") {
          setExecutionFeed((prev) => [msg.data, ...prev].slice(0, 50));
          if (msg.data.action === "ERROR") {
            toast.error(`Bot #${msg.data.botId}: ${msg.data.summary}`);
          }
        } else if (msg.type === "BOT_POSITION_UPDATE") {
          setLivePositionVersion((v) => v + 1);
        } else if (msg.type === "BOT_EQUITY_POINT") {
          setLiveEquityEvent(msg.data);
        } else if (msg.type === "BOT_AGENT_UPDATE") {
          if (msg.data.passed) {
            toast.success(msg.data.summary);
          } else if (msg.data.status === "REJECTED") {
            toast.error(msg.data.summary);
          }
          void botAgentApi
            .listAgents()
            .then((list) => setAgents(list))
            .catch(() => {});
        }
      },
      { isPrivate: true, userId: userDetail.id },
    );

    return () => {
      unsubState();
      unsubPersonal();
    };
  }, [isAuthenticated, userDetail?.id]);

  const handleToggleBot = async (bot: BotConfig) => {
    setBusyBotId(bot.id);
    try {
      const updated = bot.isActive
        ? await botApi.stopBot(bot.id)
        : await botApi.startBot(bot.id);
      setBots((prev) => prev.map((b) => (b.id === bot.id ? updated : b)));
      toast.success(
        updated.isActive
          ? `Đã kích hoạt bot "${updated.name}"`
          : `Đã tạm dừng bot "${updated.name}"`,
      );
      void botApi
        .getSignalPipelineStatus()
        .then((s) => setSignalStatus(s))
        .catch(() => {});
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Thao tác trạng thái bot thất bại";
      toast.error(msg);
    } finally {
      setBusyBotId(null);
    }
  };

  const handleDeleteBot = async (bot: BotConfig) => {
    setBusyBotId(bot.id);
    try {
      await botApi.deleteBot(bot.id);
      setBots((prev) => prev.filter((b) => b.id !== bot.id));
      toast.success(`Đã xóa bot "${bot.name}"`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Xóa bot thất bại";
      toast.error(msg);
    } finally {
      setBusyBotId(null);
    }
  };

  const filteredBots = useMemo(() => {
    if (typeFilter === "ALL") return bots;
    return bots.filter((b) => b.botType === typeFilter);
  }, [bots, typeFilter]);

  const stats = useMemo(() => {
    let activeCount = 0;
    let totalTrades = 0;
    let realizedPnl = new BigNumber(0);

    for (const b of bots) {
      if (b.isActive) activeCount += 1;
      totalTrades += b.totalTradesCount || 0;
      realizedPnl = realizedPnl.plus(toBigNumber(b.realizedPnl));
    }

    return {
      total: bots.length,
      activeCount,
      totalTrades,
      realizedPnl: realizedPnl.toFixed(8),
      isPnlPositive: realizedPnl.isGreaterThanOrEqualTo(0),
    };
  }, [bots]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <Bot className="h-6 w-6 text-primary" />
            <span>Algorithmic & Portfolio Bots</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý chiến lược{" "}
            <code className="font-mono text-foreground">
              PORTFOLIO_REBALANCE
            </code>{" "}
            (BQSim / Python Quant Worker) và{" "}
            <code className="font-mono text-foreground">GRID_TRADING</code>, vị
            thế cô lập{" "}
            <code className="font-mono text-foreground">bot_position</code> và
            độ trễ pipeline.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold",
              wsState === "connected"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                : wsState === "connecting"
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-500"
                  : "border-border bg-card text-muted-foreground",
            )}
          >
            <Radio
              className={cn(
                "h-3 w-3",
                wsState === "connected" && "animate-pulse",
              )}
            />
            <span>
              {wsState === "connected"
                ? "WS LIVE"
                : wsState === "connecting"
                  ? "CONNECTING"
                  : "WS IDLE"}
            </span>
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void fetchAll()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setUploadOpen(true)}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Bot</span>
          </Button>
          <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>Tạo Bot mới</span>
          </Button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Total Bots</div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Active Running</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-500">
            {stats.activeCount}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Total Bot Trades</div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            {stats.totalTrades.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">
            Cumulative Realized PnL
          </div>
          <div
            className={cn(
              "mt-1 font-mono text-2xl font-bold",
              stats.isPnlPositive ? "text-emerald-500" : "text-rose-500",
            )}
          >
            {formatFinancial(stats.realizedPnl, 2, { showSign: true })} USDT
          </div>
        </div>
      </div>

      {/* Top-level Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("BOTS")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
              activeTab === "BOTS"
                ? "bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>My Bots ({bots.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("MARKETPLACE")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
              activeTab === "MARKETPLACE"
                ? "bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <Store className="h-3.5 w-3.5" />
            <span>Bot Marketplace ({agents.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("COMPARE")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
              activeTab === "COMPARE"
                ? "bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Performance Compare</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("HEALTH")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
              activeTab === "HEALTH"
                ? "bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Pipeline Health</span>
          </button>
        </div>

        {activeTab === "BOTS" && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", "PORTFOLIO_REBALANCE", "GRID_TRADING"] as const).map(
              (t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={cn(
                  "rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors",
                  typeFilter === t
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {t === "ALL" ? "ALL" : BOT_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === "BOTS" ? (
        <div className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 font-mono text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Bot / Strategy</th>
                  <th className="px-4 py-3">Target / Mode</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Trades</th>
                  <th className="px-4 py-3 text-right">Realized PnL</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredBots.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-sm text-muted-foreground"
                    >
                      {loading
                        ? "Đang tải danh sách bot từ fintrade-be..."
                        : "Chưa có bot nào. Bấm \"Tạo Bot mới\" để khởi tạo chiến lược Portfolio Rebalance hoặc Grid Trading."}
                    </td>
                  </tr>
                ) : (
                  filteredBots.map((bot) => {
                    const isBusy = busyBotId === bot.id;
                    const pnlPositive = toBigNumber(
                      bot.realizedPnl,
                    ).isGreaterThanOrEqualTo(0);

                    return (
                      <tr
                        key={bot.id}
                        className="transition-colors hover:bg-accent/30"
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-foreground">
                              {bot.name}
                            </span>
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                              #{bot.id}
                            </span>
                            {bot.botAgentId && (
                              <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-400">
                                COPY #{bot.botAgentId}
                              </span>
                            )}
                            <span
                              className={cn(
                                "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                                bot.executionMode === "BINANCE_LIVE"
                                  ? "bg-rose-500/15 text-rose-500"
                                  : bot.executionMode === "BINANCE_TESTNET"
                                    ? "bg-sky-500/15 text-sky-400"
                                    : "bg-primary/10 text-primary",
                              )}
                            >
                              {bot.executionMode === "BINANCE_LIVE"
                                ? "LIVE"
                                : bot.executionMode === "BINANCE_TESTNET"
                                  ? "TESTNET"
                                  : "PAPER"}
                            </span>
                          </div>
                          <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                            {summarizeParameters(bot)}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 font-mono">
                          <div className="font-semibold text-foreground">
                            {bot.symbol}
                          </div>
                          <div className="mt-0.5 text-[10px] text-muted-foreground">
                            {BOT_TYPE_LABELS[bot.botType]} • {bot.marketMode}{" "}
                            {bot.leverage}x
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold",
                              bot.isActive
                                ? "bg-emerald-500/15 text-emerald-500"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                bot.isActive
                                  ? "bg-emerald-500"
                                  : "bg-muted-foreground",
                              )}
                            />
                            {bot.isActive ? "RUNNING" : "STOPPED"}
                          </span>
                          {bot.lastSignal && (
                            <div className="mt-1 font-mono text-[10px] text-muted-foreground">
                              Last: {bot.lastSignal}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right font-mono text-foreground">
                          {bot.totalTradesCount}
                        </td>

                        <td
                          className={cn(
                            "px-4 py-3.5 text-right font-mono font-semibold",
                            pnlPositive ? "text-emerald-500" : "text-rose-500",
                          )}
                        >
                          {formatFinancial(bot.realizedPnl, 2, {
                            showSign: true,
                          })}{" "}
                          USDT
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleToggleBot(bot)}
                              className={cn(
                                bot.isActive
                                  ? "border-amber-500/40 text-amber-500 hover:bg-amber-500/10"
                                  : "border-emerald-500/40 text-emerald-500 hover:bg-emerald-500/10",
                              )}
                            >
                              {bot.isActive ? (
                                <>
                                  <Square className="h-3 w-3" />
                                  <span>Stop</span>
                                </>
                              ) : (
                                <>
                                  <Play className="h-3 w-3" />
                                  <span>Start</span>
                                </>
                              )}
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setDrawerInitialTab("CHART");
                                setPositionsBot(bot);
                              }}
                            >
                              <LineChart className="h-3.5 w-3.5 text-primary" />
                              <span>Profit</span>
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setDrawerInitialTab("POSITIONS");
                                setPositionsBot(bot);
                              }}
                            >
                              <Layers className="h-3.5 w-3.5" />
                              <span>Positions</span>
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isBusy}
                              aria-label={`Delete bot ${bot.name}`}
                              onClick={() => void handleDeleteBot(bot)}
                              className="border-rose-500/30 text-rose-500 hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <LiveExecutionFeed
          events={executionFeed}
          connectionState={wsState}
          onClear={() => setExecutionFeed([])}
        />
        </div>
      ) : activeTab === "MARKETPLACE" ? (
        <BotMarketplacePanel
          agents={agents}
          currentUserId={userDetail?.id}
          loading={loading}
          onUploadClick={() => setUploadOpen(true)}
          onSelectDetail={(agent) => setDetailAgent(agent)}
          onCopyClick={(agent) => setCopyAgent(agent)}
        />
      ) : activeTab === "COMPARE" ? (
        <MultiBotComparePanel bots={bots} />
      ) : (
        <PipelineHealthPanel
          signalStatus={signalStatus}
          marketPipeline={marketPipeline}
          realtimeStatus={realtimeStatus}
          orderQueueStatus={orderQueueStatus}
        />
      )}

      {/* Modals */}
      <CreateBotDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(created) => {
          setBots((prev) => [created, ...prev]);
          void botApi
            .getSignalPipelineStatus()
            .then((s) => setSignalStatus(s))
            .catch(() => {});
        }}
      />

      <UploadBotAgentDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onUploaded={(agent) => {
          setAgents((prev) => {
            const exists = prev.some((a) => a.id === agent.id);
            return exists
              ? prev.map((a) => (a.id === agent.id ? agent : a))
              : [agent, ...prev];
          });
          setActiveTab("MARKETPLACE");
        }}
      />

      <CopyBotAgentDialog
        agent={copyAgent}
        onClose={() => setCopyAgent(null)}
        onCopied={(created) => {
          setBots((prev) => [created, ...prev]);
          setActiveTab("BOTS");
          void botAgentApi
            .listAgents()
            .then((list) => setAgents(list))
            .catch(() => {});
        }}
      />

      <BotAgentDetailDialog
        agent={detailAgent}
        onClose={() => setDetailAgent(null)}
        onCopyClick={(agent) => {
          setDetailAgent(null);
          setCopyAgent(agent);
        }}
        onAgentUpdated={(updated) => {
          setAgents((prev) =>
            prev.map((a) => (a.id === updated.id ? updated : a)),
          );
          setDetailAgent(updated);
        }}
      />

      <BotPositionsDrawer
        bot={positionsBot}
        initialTab={drawerInitialTab}
        livePositionVersion={livePositionVersion}
        liveEquityEvent={liveEquityEvent}
        onClose={() => setPositionsBot(null)}
      />
    </div>
  );
}

"use client";

import { Activity, Cpu, Radio, Server } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDisplayTime } from "@/lib/utils/datetime";
import useBoundStore from "@/stores";
import type {
  PipelineStatusResponse,
  RealtimeGatewayStatus,
  SignalPipelineStatus,
} from "@/types/trading";

interface PipelineHealthPanelProps {
  signalStatus: SignalPipelineStatus | null;
  marketPipeline: PipelineStatusResponse | null;
  realtimeStatus: RealtimeGatewayStatus | null;
  orderQueueStatus: {
    rabbitmq: Record<string, unknown>;
    timestamp: string;
  } | null;
}

function MetricRow({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string | number;
  tone?: "default" | "good" | "warn" | "bad";
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn(
          "font-mono font-medium",
          tone === "good" && "text-emerald-500",
          tone === "warn" && "text-amber-500",
          tone === "bad" && "text-rose-500",
          tone === "default" && "text-foreground",
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function PipelineHealthPanel({
  signalStatus,
  marketPipeline,
  realtimeStatus,
  orderQueueStatus,
}: PipelineHealthPanelProps) {
  const displayTimezone = useBoundStore((s) => s.displayTimezone);
  const rebalance = signalStatus?.rebalance;
  const binance = marketPipeline?.binanceIngestion;
  const rabbitConnected = Boolean(
    orderQueueStatus?.rabbitmq &&
      (orderQueueStatus.rabbitmq.connected ??
        orderQueueStatus.rabbitmq.isConnected ??
        false),
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Portfolio Rebalance Pipeline (trading.rebalance) */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Cpu className="h-4 w-4 text-primary" />
            <span>Portfolio Rebalance Pipeline</span>
          </h3>
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
            trading.rebalance
          </span>
        </div>

        {!rebalance ? (
          <p className="text-xs text-muted-foreground">
            Chưa có dữ liệu telemetry từ PortfolioRebalancerService.
          </p>
        ) : (
          <div className="divide-y divide-border/50">
            <MetricRow
              label="Active Portfolio Bots"
              value={rebalance.activePortfolioBots}
              tone={rebalance.activePortfolioBots > 0 ? "good" : "default"}
            />
            <MetricRow
              label="Rebalances Received / Executed"
              value={`${rebalance.totalRebalancesReceived} / ${rebalance.totalRebalancesExecuted}`}
            />
            <MetricRow
              label="Sell-First / Buy-After Orders"
              value={`${rebalance.totalSellOrdersTriggered} SELL • ${rebalance.totalBuyOrdersTriggered} BUY`}
            />
            <MetricRow
              label="Skipped (Stale / Dup / Deadband / MinNotional)"
              value={`${rebalance.totalSkippedStale} / ${rebalance.totalSkippedDuplicate} / ${rebalance.totalSkippedDeadband} / ${rebalance.totalSkippedMinNotional}`}
            />
            <MetricRow
              label="Order Errors"
              value={rebalance.totalOrderErrors}
              tone={rebalance.totalOrderErrors > 0 ? "bad" : "good"}
            />
            <MetricRow
              label="Latency / Queue Lag"
              value={`${rebalance.lastRebalanceLatencyMs ?? "--"} ms / ${rebalance.lastQueueLagMs ?? "--"} ms`}
            />
            <MetricRow
              label="Last Rebalance ID"
              value={rebalance.lastRebalanceId ?? "--"}
            />
          </div>
        )}
      </div>

      {/* Single Alpha Signal Pipeline (trading.signals) */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Activity className="h-4 w-4 text-primary" />
            <span>Single Alpha Signal Pipeline</span>
          </h3>
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
            trading.signals
          </span>
        </div>

        {!signalStatus ? (
          <p className="text-xs text-muted-foreground">
            Chưa kết nối được endpoint /api/bots/signals/status.
          </p>
        ) : (
          <div className="divide-y divide-border/50">
            <MetricRow
              label="Active Alpha Bots"
              value={signalStatus.activeAlphaBots}
              tone={signalStatus.activeAlphaBots > 0 ? "good" : "default"}
            />
            <MetricRow
              label="Signals Received / Orders Triggered"
              value={`${signalStatus.totalSignalsReceived} / ${signalStatus.totalOrdersTriggered}`}
            />
            <MetricRow
              label="Skipped (Stale / Dup / NoMatch)"
              value={`${signalStatus.totalSkippedStale} / ${signalStatus.totalSkippedDuplicate} / ${signalStatus.totalSkippedNoMatch}`}
            />
            <MetricRow
              label="Order Errors"
              value={signalStatus.totalOrderErrors}
              tone={signalStatus.totalOrderErrors > 0 ? "bad" : "good"}
            />
            <MetricRow
              label="Latency / Queue Lag"
              value={`${signalStatus.lastSignalLatencyMs ?? "--"} ms / ${signalStatus.lastQueueLagMs ?? "--"} ms`}
            />
            <MetricRow
              label="Last Signal ID"
              value={signalStatus.lastSignalId ?? "--"}
            />
          </div>
        )}
      </div>

      {/* Market Data & Demand-Driven Kline Ingestion */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Server className="h-4 w-4 text-primary" />
            <span>Binance Ingestion & Universe</span>
          </h3>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold",
              binance?.status === "CONNECTED"
                ? "bg-emerald-500/15 text-emerald-500"
                : "bg-amber-500/15 text-amber-500",
            )}
          >
            {binance?.status ?? "OFFLINE"}
          </span>
        </div>

        <div className="divide-y divide-border/50">
          <MetricRow
            label="Total Ticks / Closed Klines"
            value={`${binance?.totalTicksReceived?.toLocaleString() ?? 0} / ${binance?.totalClosedKlinesReceived?.toLocaleString() ?? 0}`}
          />
          <MetricRow
            label="Demand-Driven Kline Targets"
            value={binance?.demandKlineTargetsCount ?? 0}
          />
          <MetricRow
            label="Total WS Streams"
            value={binance?.totalSubscribedStreams ?? 0}
          />
          <MetricRow
            label="Avg Kline Close Latency"
            value={
              binance?.avgKlineLatencyMs !== null &&
              binance?.avgKlineLatencyMs !== undefined
                ? `${binance.avgKlineLatencyMs} ms`
                : "--"
            }
          />
          <MetricRow
            label="Supported Spot Symbols"
            value={marketPipeline?.universe?.supportedSymbolsCount ?? "--"}
          />
          <MetricRow
            label="Binance REST Weight (1m)"
            value={marketPipeline?.klineBackfill?.binanceRestUsedWeight1m ?? 0}
          />
        </div>
      </div>

      {/* Realtime Gateway (Centrifugo) & Order Queue (RabbitMQ) */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Radio className="h-4 w-4 text-primary" />
            <span>Centrifugo & RabbitMQ Gateway</span>
          </h3>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold",
              realtimeStatus?.connected
                ? "bg-emerald-500/15 text-emerald-500"
                : "bg-amber-500/15 text-amber-500",
            )}
          >
            {realtimeStatus?.connected ? "WS READY" : "WS OFFLINE"}
          </span>
        </div>

        <div className="divide-y divide-border/50">
          <MetricRow
            label="Centrifugo Published / Errors"
            value={`${realtimeStatus?.totalPublished?.toLocaleString() ?? 0} / ${realtimeStatus?.totalErrors ?? 0}`}
            tone={(realtimeStatus?.totalErrors ?? 0) > 0 ? "warn" : "good"}
          />
          <MetricRow
            label="Centrifugo WS URL"
            value={realtimeStatus?.wsUrl ?? "--"}
          />
          <MetricRow
            label="RabbitMQ Order Queue"
            value={rabbitConnected ? "CONNECTED" : "CHECK BROKER"}
            tone={rabbitConnected ? "good" : "warn"}
          />
          <MetricRow
            label="Last Telemetry Update"
            value={
              orderQueueStatus?.timestamp
                ? formatDisplayTime(orderQueueStatus.timestamp, displayTimezone)
                : "--"
            }
          />
        </div>
      </div>
    </div>
  );
}

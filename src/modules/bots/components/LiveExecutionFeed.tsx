"use client";

import { Radio, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { formatDisplayTime } from "@/lib/utils/datetime";
import useBoundStore from "@/stores";
import type {
  BotExecutionAction,
  BotExecutionWsPayload,
  RealtimeConnectionState,
} from "@/types/trading";

interface LiveExecutionFeedProps {
  events: BotExecutionWsPayload[];
  connectionState: RealtimeConnectionState;
  onClear: () => void;
}

const ACTION_BADGE_STYLES: Record<BotExecutionAction, string> = {
  START: "bg-emerald-500/15 text-emerald-500",
  STOP: "bg-amber-500/15 text-amber-500",
  REBALANCE: "bg-sky-500/15 text-sky-400",
  SIGNAL: "bg-primary/15 text-primary",
  ORDER: "bg-emerald-500/15 text-emerald-400",
  ERROR: "bg-rose-500/15 text-rose-500",
};

export function LiveExecutionFeed({
  events,
  connectionState,
  onClear,
}: LiveExecutionFeedProps) {
  const displayTimezone = useBoundStore((s) => s.displayTimezone);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Radio
            className={cn(
              "h-4 w-4",
              connectionState === "connected"
                ? "animate-pulse text-emerald-500"
                : connectionState === "connecting"
                  ? "text-amber-500"
                  : "text-muted-foreground",
            )}
          />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
            Live Bot Execution Feed
          </h3>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold",
              connectionState === "connected"
                ? "bg-emerald-500/15 text-emerald-500"
                : connectionState === "connecting"
                  ? "bg-amber-500/15 text-amber-500"
                  : "bg-muted text-muted-foreground",
            )}
          >
            {connectionState === "connected"
              ? "WS LIVE"
              : connectionState === "connecting"
                ? "CONNECTING"
                : "OFFLINE"}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground">
            Centrifugo personal channel
          </span>
        </div>

        {events.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClear}
            className="h-7 px-2 text-[11px]"
          >
            <Trash2 className="h-3 w-3" />
            <span>Clear ({events.length})</span>
          </Button>
        )}
      </div>

      <div className="max-h-56 overflow-y-auto divide-y divide-border/40 font-mono text-xs">
        {events.length === 0 ? (
          <div className="px-4 py-6 text-center font-sans text-xs text-muted-foreground">
            Đang chờ sự kiện thời gian thực từ các Bot (Start / Stop / Signal /
            Rebalance / Order Fill)...
          </div>
        ) : (
          events.map((ev, idx) => (
            <div
              key={`${ev.botId}-${ev.timestamp}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 transition-colors hover:bg-accent/30"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-muted-foreground">
                  {formatDisplayTime(ev.timestamp, displayTimezone)}
                </span>
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                    ACTION_BADGE_STYLES[ev.action],
                  )}
                >
                  {ev.action}
                </span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  Bot #{ev.botId}
                </span>
                {ev.symbol && (
                  <span className="font-semibold text-foreground">
                    {ev.symbol}
                  </span>
                )}
                <span className="font-sans text-xs text-foreground">
                  {ev.summary}
                </span>
              </div>

              {ev.executionMode && (
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                    ev.executionMode === "BINANCE_LIVE"
                      ? "bg-rose-500/15 text-rose-500"
                      : ev.executionMode === "BINANCE_TESTNET"
                        ? "bg-sky-500/15 text-sky-400"
                        : "bg-primary/10 text-primary",
                  )}
                >
                  {ev.executionMode === "BINANCE_LIVE"
                    ? "LIVE"
                    : ev.executionMode === "BINANCE_TESTNET"
                      ? "TESTNET"
                      : "PAPER"}
                </span>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import BigNumber from "bignumber.js";
import { ArrowUpRight, Layers, RefreshCw } from "lucide-react";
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
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import { botApi } from "@/services/fintrade";
import type { BotConfig, EnrichedBotPosition } from "@/types/trading";

interface BotPositionsDrawerProps {
  bot: BotConfig | null;
  onClose: () => void;
}

export function BotPositionsDrawer({ bot, onClose }: BotPositionsDrawerProps) {
  const [positions, setPositions] = useState<EnrichedBotPosition[]>([]);
  const [loading, setLoading] = useState(false);

  const loadPositions = useCallback(async () => {
    if (!bot) return;
    setLoading(true);
    try {
      const data = await botApi.getBotPositions(bot.id);
      setPositions(data);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Không tải được vị thế của bot";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [bot]);

  useEffect(() => {
    if (bot) {
      void loadPositions();
    } else {
      setPositions([]);
    }
  }, [bot, loadPositions]);

  const { totalMarketValue, totalUnrealizedPnl, pnlPositive } = useMemo(() => {
    let mv = new BigNumber(0);
    let pnl = new BigNumber(0);
    for (const p of positions) {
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
  }, [positions]);

  const paramEntries = useMemo(() => {
    if (!bot?.parameters) return [];
    return Object.entries(bot.parameters).filter(
      ([, v]) => v !== undefined && v !== null && v !== "",
    );
  }, [bot]);

  return (
    <Dialog open={bot !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-border bg-card text-foreground sm:max-w-4xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
            <div>
              <DialogTitle className="flex items-center gap-2 text-foreground">
                <Layers className="h-5 w-5 text-primary" />
                <span>
                  Vị thế cô lập (bot_position) — {bot?.name ?? ""}
                </span>
              </DialogTitle>
              <DialogDescription className="mt-1">
                Sổ vị thế riêng của Bot #{bot?.id} ({bot?.botType} •{" "}
                {bot?.marketMode} {bot?.leverage ?? 1}x), tách biệt hoàn toàn
                khỏi lệnh thủ công trên cùng ví.
              </DialogDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={loading}
              onClick={() => void loadPositions()}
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
              {formatFinancial(totalUnrealizedPnl, 2, { showSign: true })} USDT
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
                  <th className="px-3.5 py-2.5 text-right">Unrealized PnL</th>
                  <th className="px-3.5 py-2.5 text-right">Trade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {positions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center font-sans text-sm text-muted-foreground"
                    >
                      {loading
                        ? "Đang tải vị thế bot..."
                        : "Bot hiện chưa nắm giữ vị thế coin nào (100% USDT)."}
                    </td>
                  </tr>
                ) : (
                  positions.map((pos) => {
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
                            {pos.marketMode} • {pos.leverage}x ({pos.marginMode})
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
                          {pos.markPrice
                            ? formatFinancial(pos.markPrice, 4, {
                                trimTrailingZeros: true,
                              })
                            : "--"}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-medium text-foreground">
                          {pos.marketValueUsdt
                            ? `$${formatFinancial(pos.marketValueUsdt, 2)}`
                            : "--"}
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
      </DialogContent>
    </Dialog>
  );
}

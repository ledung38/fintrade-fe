"use client";

import { cn } from "@/lib/utils";
import { formatFinancial } from "@/lib/utils/financial";
import type { Trade } from "@/types/trading";

interface RecentTradesPanelProps {
  trades: Trade[];
  priceDecimals: number;
  quantityDecimals: number;
  baseCurrency: string;
  quoteCurrency: string;
}

export function RecentTradesPanel({
  trades,
  priceDecimals,
  quantityDecimals,
  baseCurrency,
  quoteCurrency,
}: RecentTradesPanelProps) {
  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
          Recent Trades
        </h2>
        <span className="font-mono text-[10px] text-muted-foreground">
          Paper Tape
        </span>
      </div>

      <div className="grid grid-cols-3 px-3 py-1.5 font-mono text-[10px] text-muted-foreground">
        <span>Price ({quoteCurrency})</span>
        <span className="text-right">Size ({baseCurrency})</span>
        <span className="text-right">Time</span>
      </div>

      <div className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-2">
        {trades.length === 0 ? (
          <div className="py-8 text-center text-[11px] text-muted-foreground">
            Chưa có giao dịch khớp
          </div>
        ) : (
          trades.map((tr) => {
            const isBuy = tr.takerSide === "BUY";
            return (
              <div
                key={`${tr.id}-${tr.createdAt}`}
                className="grid grid-cols-3 items-center py-0.5 font-mono text-[11px]"
              >
                <span
                  className={cn(
                    "font-medium",
                    isBuy ? "text-emerald-500" : "text-rose-500",
                  )}
                >
                  {formatFinancial(tr.price, priceDecimals)}
                </span>
                <span className="text-right text-foreground">
                  {formatFinancial(tr.quantity, quantityDecimals)}
                </span>
                <span className="text-right text-muted-foreground">
                  {new Date(tr.createdAt).toLocaleTimeString([], {
                    hour12: false,
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

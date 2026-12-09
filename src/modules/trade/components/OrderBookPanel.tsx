"use client";

import { useMemo } from "react";
import BigNumber from "bignumber.js";
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import type { OrderBookDepth } from "@/types/trading";

interface OrderBookPanelProps {
  depth: OrderBookDepth | null;
  markPrice: string | null;
  priceDecimals: number;
  quantityDecimals: number;
  baseCurrency: string;
  quoteCurrency: string;
  onSelectPrice: (price: string) => void;
}

export function OrderBookPanel({
  depth,
  markPrice,
  priceDecimals,
  quantityDecimals,
  baseCurrency,
  quoteCurrency,
  onSelectPrice,
}: OrderBookPanelProps) {
  const { asks, bids, maxTotal } = useMemo(() => {
    const rawAsks = (depth?.asks ?? []).slice(0, 12);
    const rawBids = (depth?.bids ?? []).slice(0, 12);

    // Asks displayed top-down (highest price at top, lowest/best ask near spread)
    let askAcc = new BigNumber(0);
    const asksWithCum = rawAsks.map((lvl) => {
      askAcc = askAcc.plus(toBigNumber(lvl.quantity));
      return { ...lvl, cum: askAcc };
    });

    let bidAcc = new BigNumber(0);
    const bidsWithCum = rawBids.map((lvl) => {
      bidAcc = bidAcc.plus(toBigNumber(lvl.quantity));
      return { ...lvl, cum: bidAcc };
    });

    const max = BigNumber.max(askAcc, bidAcc, new BigNumber(1));
    return {
      asks: asksWithCum.reverse(),
      bids: bidsWithCum,
      maxTotal: max,
    };
  }, [depth]);

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
          Order Book
        </h2>
        <span className="font-mono text-[10px] text-muted-foreground">
          L2 Depth
        </span>
      </div>

      <div className="grid grid-cols-3 px-3 py-1.5 font-mono text-[10px] text-muted-foreground">
        <span>Price ({quoteCurrency})</span>
        <span className="text-right">Size ({baseCurrency})</span>
        <span className="text-right">Total</span>
      </div>

      {/* Asks (Sell orders) */}
      <div className="flex-1 space-y-0.5 overflow-y-auto px-1">
        {asks.length === 0 ? (
          <div className="py-5 text-center text-[11px] text-muted-foreground">
            Chưa có lệnh bán treo
          </div>
        ) : (
          asks.map((lvl) => {
            const widthPct = lvl.cum
              .dividedBy(maxTotal)
              .multipliedBy(100)
              .toNumber();
            return (
              <button
                key={`ask-${lvl.price}`}
                type="button"
                onClick={() => onSelectPrice(lvl.price)}
                className="relative grid w-full grid-cols-3 items-center rounded px-2 py-0.5 font-mono text-[11px] transition-colors hover:bg-accent/60"
              >
                <div
                  className="pointer-events-none absolute right-0 top-0 bottom-0 bg-rose-500/15"
                  style={{ width: `${Math.min(widthPct, 100)}%` }}
                />
                <span className="relative z-10 text-left font-medium text-rose-500">
                  {formatFinancial(lvl.price, priceDecimals)}
                </span>
                <span className="relative z-10 text-right text-foreground">
                  {formatFinancial(lvl.quantity, quantityDecimals)}
                </span>
                <span className="relative z-10 text-right text-muted-foreground">
                  {formatFinancial(lvl.cum.toFixed(8), quantityDecimals)}
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Spread / Mark Price Divider */}
      <div className="my-1 flex items-center justify-between border-y border-border/70 bg-muted/40 px-3 py-1.5">
        <span className="font-mono text-sm font-bold text-foreground">
          {markPrice ? formatFinancial(markPrice, priceDecimals) : "--"}
        </span>
        <span className="text-[10px] text-muted-foreground">Binance Live</span>
      </div>

      {/* Bids (Buy orders) */}
      <div className="flex-1 space-y-0.5 overflow-y-auto px-1 pb-2">
        {bids.length === 0 ? (
          <div className="py-5 text-center text-[11px] text-muted-foreground">
            Chưa có lệnh mua treo
          </div>
        ) : (
          bids.map((lvl) => {
            const widthPct = lvl.cum
              .dividedBy(maxTotal)
              .multipliedBy(100)
              .toNumber();
            return (
              <button
                key={`bid-${lvl.price}`}
                type="button"
                onClick={() => onSelectPrice(lvl.price)}
                className="relative grid w-full grid-cols-3 items-center rounded px-2 py-0.5 font-mono text-[11px] transition-colors hover:bg-accent/60"
              >
                <div
                  className="pointer-events-none absolute right-0 top-0 bottom-0 bg-emerald-500/15"
                  style={{ width: `${Math.min(widthPct, 100)}%` }}
                />
                <span className="relative z-10 text-left font-medium text-emerald-500">
                  {formatFinancial(lvl.price, priceDecimals)}
                </span>
                <span className="relative z-10 text-right text-foreground">
                  {formatFinancial(lvl.quantity, quantityDecimals)}
                </span>
                <span className="relative z-10 text-right text-muted-foreground">
                  {formatFinancial(lvl.cum.toFixed(8), quantityDecimals)}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

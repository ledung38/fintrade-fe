"use client";

import { useMemo } from "react";
import BigNumber from "bignumber.js";
import { cn } from "@/lib/utils";
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import type {
  OrderBookDepth,
  OrderBookLevel,
  OrderBookSource,
} from "@/types/trading";

interface OrderBookPanelProps {
  depth: OrderBookDepth | null;
  markPrice: string | null;
  priceDecimals: number;
  quantityDecimals: number;
  baseCurrency: string;
  quoteCurrency: string;
  source?: OrderBookSource;
  onChangeSource?: (source: OrderBookSource) => void;
  onSelectPrice: (price: string) => void;
}

interface RenderLevel {
  price: string;
  quantity: string;
  internalQty: BigNumber;
  externalQty: BigNumber;
  hasInternal: boolean;
  orderCount: number;
  cum: BigNumber;
}

function projectSide(
  levels: OrderBookLevel[],
  source: OrderBookSource,
): RenderLevel[] {
  const filtered: {
    price: string;
    quantity: string;
    internalQty: BigNumber;
    externalQty: BigNumber;
    hasInternal: boolean;
    orderCount: number;
  }[] = [];

  for (const lvl of levels) {
    const internalQty =
      lvl.internalQuantity !== undefined
        ? toBigNumber(lvl.internalQuantity)
        : lvl.orderCount > 0
          ? toBigNumber(lvl.quantity)
          : new BigNumber(0);
    const externalQty =
      lvl.externalQuantity !== undefined
        ? toBigNumber(lvl.externalQuantity)
        : new BigNumber(0);
    const hasInternal = internalQty.isGreaterThan(0) || lvl.orderCount > 0;

    if (source === "internal") {
      if (!internalQty.isGreaterThan(0)) continue;
      filtered.push({
        price: lvl.price,
        quantity: internalQty.toFixed(8),
        internalQty,
        externalQty: new BigNumber(0),
        hasInternal: true,
        orderCount: lvl.orderCount,
      });
    } else {
      filtered.push({
        price: lvl.price,
        quantity: lvl.quantity,
        internalQty,
        externalQty,
        hasInternal,
        orderCount: lvl.orderCount,
      });
    }
  }

  let acc = new BigNumber(0);
  return filtered.slice(0, 12).map((item) => {
    acc = acc.plus(toBigNumber(item.quantity));
    return { ...item, cum: acc };
  });
}

export function OrderBookPanel({
  depth,
  markPrice,
  priceDecimals,
  quantityDecimals,
  baseCurrency,
  quoteCurrency,
  source = "merged",
  onChangeSource,
  onSelectPrice,
}: OrderBookPanelProps) {
  const { asks, bids, maxTotal } = useMemo(() => {
    const asksWithCum = projectSide(depth?.asks ?? [], source);
    const bidsWithCum = projectSide(depth?.bids ?? [], source);

    const maxAsk =
      asksWithCum.length > 0
        ? asksWithCum[asksWithCum.length - 1].cum
        : new BigNumber(0);
    const maxBid =
      bidsWithCum.length > 0
        ? bidsWithCum[bidsWithCum.length - 1].cum
        : new BigNumber(0);

    return {
      asks: [...asksWithCum].reverse(),
      bids: bidsWithCum,
      maxTotal: BigNumber.max(maxAsk, maxBid, new BigNumber(1)),
    };
  }, [depth, source]);

  const buildTooltip = (lvl: RenderLevel): string | undefined => {
    if (source === "internal") {
      return `Internal orders: ${lvl.orderCount}`;
    }
    if (!lvl.hasInternal) return undefined;
    return `FinTrade Internal: ${formatFinancial(lvl.internalQty.toFixed(8), quantityDecimals)} ${baseCurrency} (${lvl.orderCount} lệnh) • Binance: ${formatFinancial(lvl.externalQty.toFixed(8), quantityDecimals)} ${baseCurrency}`;
  };

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
          Order Book
        </h2>

        {onChangeSource ? (
          <div className="flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5 font-mono text-[10px]">
            <button
              type="button"
              onClick={() => onChangeSource("merged")}
              className={cn(
                "rounded px-1.5 py-0.5 font-medium transition-colors",
                source === "merged"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
              title="Gộp sổ lệnh Binance L2 + lệnh treo nội bộ FinTrade"
            >
              Binance + Int
            </button>
            <button
              type="button"
              onClick={() => onChangeSource("internal")}
              className={cn(
                "rounded px-1.5 py-0.5 font-medium transition-colors",
                source === "internal"
                  ? "bg-secondary/20 text-secondary"
                  : "text-muted-foreground hover:text-foreground",
              )}
              title="Chỉ hiển thị lệnh treo nội bộ FinTrade (User & Bot)"
            >
              Internal
            </button>
          </div>
        ) : (
          <span className="font-mono text-[10px] text-muted-foreground">
            L2 Depth
          </span>
        )}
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
            {source === "internal"
              ? "Chưa có lệnh bán nội bộ"
              : "Chưa có lệnh bán treo"}
          </div>
        ) : (
          asks.map((lvl) => {
            const widthPct = lvl.cum
              .dividedBy(maxTotal)
              .multipliedBy(100)
              .toNumber();
            const showDot = source === "merged" && lvl.hasInternal;
            return (
              <button
                key={`ask-${lvl.price}`}
                type="button"
                title={buildTooltip(lvl)}
                onClick={() => onSelectPrice(lvl.price)}
                className={cn(
                  "relative grid w-full grid-cols-3 items-center rounded px-2 py-0.5 font-mono text-[11px] transition-colors hover:bg-accent/60",
                  showDot && "ring-1 ring-inset ring-secondary/40",
                )}
              >
                <div
                  className="pointer-events-none absolute right-0 top-0 bottom-0 bg-rose-500/15"
                  style={{ width: `${Math.min(widthPct, 100)}%` }}
                />
                <span className="relative z-10 flex items-center gap-1 text-left font-medium text-rose-500">
                  {showDot && (
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-secondary"
                      aria-label="Internal order level"
                    />
                  )}
                  <span>{formatFinancial(lvl.price, priceDecimals)}</span>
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
        <span className="text-[10px] text-muted-foreground">
          {source === "merged" ? "Binance + FinTrade" : "FinTrade Internal"}
        </span>
      </div>

      {/* Bids (Buy orders) */}
      <div className="flex-1 space-y-0.5 overflow-y-auto px-1 pb-2">
        {bids.length === 0 ? (
          <div className="py-5 text-center text-[11px] text-muted-foreground">
            {source === "internal"
              ? "Chưa có lệnh mua nội bộ"
              : "Chưa có lệnh mua treo"}
          </div>
        ) : (
          bids.map((lvl) => {
            const widthPct = lvl.cum
              .dividedBy(maxTotal)
              .multipliedBy(100)
              .toNumber();
            const showDot = source === "merged" && lvl.hasInternal;
            return (
              <button
                key={`bid-${lvl.price}`}
                type="button"
                title={buildTooltip(lvl)}
                onClick={() => onSelectPrice(lvl.price)}
                className={cn(
                  "relative grid w-full grid-cols-3 items-center rounded px-2 py-0.5 font-mono text-[11px] transition-colors hover:bg-accent/60",
                  showDot && "ring-1 ring-inset ring-secondary/40",
                )}
              >
                <div
                  className="pointer-events-none absolute right-0 top-0 bottom-0 bg-emerald-500/15"
                  style={{ width: `${Math.min(widthPct, 100)}%` }}
                />
                <span className="relative z-10 flex items-center gap-1 text-left font-medium text-emerald-500">
                  {showDot && (
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-secondary"
                      aria-label="Internal order level"
                    />
                  )}
                  <span>{formatFinancial(lvl.price, priceDecimals)}</span>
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

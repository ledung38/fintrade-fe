"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  Clock,
  Search,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  TIMEZONE_OPTIONS,
  formatDisplayTime,
  type DisplayTimezone,
} from "@/lib/utils/datetime";
import { formatFinancial } from "@/lib/utils/financial";
import {
  CANDLE_INTERVALS,
  UNIVERSE_TIERS,
  type CandleInterval,
  type MarketSymbolInfo,
  type MarketTick,
  type UniverseTierName,
  type UniverseTierSummary,
} from "@/types/trading";

interface SymbolSelectorBarProps {
  selectedSymbol: string;
  selectedInterval: CandleInterval;
  displayTimezone: DisplayTimezone;
  symbols: MarketSymbolInfo[];
  tickers: Record<string, MarketTick>;
  universes: Record<string, UniverseTierSummary>;
  priceDirection: "up" | "down" | "flat";
  onSelectSymbol: (symbol: string) => void;
  onSelectInterval: (interval: CandleInterval) => void;
  onSelectTimezone: (tz: DisplayTimezone) => void;
}

export function SymbolSelectorBar({
  selectedSymbol,
  selectedInterval,
  displayTimezone,
  symbols,
  tickers,
  universes,
  priceDirection,
  onSelectSymbol,
  onSelectInterval,
  onSelectTimezone,
}: SymbolSelectorBarProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeTier, setActiveTier] = useState<UniverseTierName | "ALL_EXCHANGE">(
    "ALL_EXCHANGE",
  );

  const currentInfo = useMemo(
    () => symbols.find((s) => s.symbol === selectedSymbol),
    [symbols, selectedSymbol],
  );
  const currentTick = tickers[selectedSymbol];
  const priceDecimals = currentInfo?.priceDecimals ?? 2;

  const filteredSymbols = useMemo(() => {
    const q = search.trim().toUpperCase();
    const tierSymbols =
      activeTier !== "ALL_EXCHANGE" && universes[activeTier]
        ? new Set(universes[activeTier].symbols)
        : null;

    return symbols
      .filter((s) => {
        if (tierSymbols && !tierSymbols.has(s.symbol)) return false;
        if (!q) return true;
        return (
          s.symbol.includes(q) ||
          s.baseCurrency.includes(q) ||
          s.quoteCurrency.includes(q)
        );
      })
      .slice(0, 120);
  }, [symbols, universes, activeTier, search]);

  return (
    <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-4">
        {/* Symbol Dropdown Trigger */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setDropdownOpen((v) => !v)}
            className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-left transition-colors hover:border-primary/60"
          >
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-sm font-bold text-foreground">
                  {currentInfo
                    ? `${currentInfo.baseCurrency}/${currentInfo.quoteCurrency}`
                    : selectedSymbol}
                </span>
                <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  SPOT
                </span>
              </div>
            </div>
            <ChevronDown
              className={cn(
                "h-4 w-4 text-muted-foreground transition-transform",
                dropdownOpen && "rotate-180",
              )}
            />
          </button>

          {dropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setDropdownOpen(false)}
              />
              <div className="absolute left-0 top-full z-40 mt-1.5 w-[340px] rounded-xl border border-border bg-popover p-3 shadow-xl sm:w-[390px]">
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm cặp coin (BTC, SOL, ZEC...)"
                    className="w-full rounded-lg border border-border bg-background py-1.5 pl-8 pr-3 text-xs text-foreground outline-none focus:border-primary"
                    autoFocus
                  />
                </div>

                {/* Universe Filter Pills */}
                <div className="mb-2 flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveTier("ALL_EXCHANGE")}
                    className={cn(
                      "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                      activeTier === "ALL_EXCHANGE"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground",
                    )}
                  >
                    All ({symbols.length})
                  </button>
                  {UNIVERSE_TIERS.map((tier) => {
                    const count = universes[tier]?.count;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setActiveTier(tier)}
                        className={cn(
                          "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                          activeTier === tier
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {tier}
                        {count !== undefined ? ` (${count})` : ""}
                      </button>
                    );
                  })}
                </div>

                <div className="max-h-72 divide-y divide-border/50 overflow-y-auto">
                  {filteredSymbols.length === 0 ? (
                    <div className="py-6 text-center text-xs text-muted-foreground">
                      Không tìm thấy cặp giao dịch phù hợp
                    </div>
                  ) : (
                    filteredSymbols.map((sym) => {
                      const tick = tickers[sym.symbol];
                      const isSelected = sym.symbol === selectedSymbol;
                      return (
                        <button
                          key={sym.symbol}
                          type="button"
                          onClick={() => {
                            onSelectSymbol(sym.symbol);
                            setDropdownOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between px-2 py-2 text-xs transition-colors hover:bg-accent",
                            isSelected && "bg-primary/10",
                          )}
                        >
                          <span className="font-mono font-semibold text-foreground">
                            {sym.baseCurrency}
                            <span className="text-muted-foreground">
                              /{sym.quoteCurrency}
                            </span>
                          </span>
                          <span className="font-mono text-foreground">
                            {tick
                              ? formatFinancial(tick.price, sym.priceDecimals)
                              : "--"}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Live Price Display */}
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "font-mono text-lg font-bold tracking-tight",
              priceDirection === "up" && "text-emerald-500",
              priceDirection === "down" && "text-rose-500",
              priceDirection === "flat" && "text-foreground",
            )}
          >
            {currentTick
              ? formatFinancial(currentTick.price, priceDecimals)
              : "--"}
          </span>
          {priceDirection === "up" && (
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          )}
          {priceDirection === "down" && (
            <TrendingDown className="h-4 w-4 text-rose-500" />
          )}
          {currentTick && (
            <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
              {formatDisplayTime(currentTick.timestamp, displayTimezone)}
            </span>
          )}
        </div>
      </div>

      {/* Candle Interval & Display Timezone Switchers */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
          {CANDLE_INTERVALS.map((iv) => (
            <button
              key={iv}
              type="button"
              onClick={() => onSelectInterval(iv)}
              className={cn(
                "rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors",
                selectedInterval === iv
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {iv}
            </button>
          ))}
        </div>

        <div
          className="flex items-center gap-0.5 rounded-lg border border-border bg-background p-0.5"
          title="Chuyển múi giờ hiển thị (Chart, Trades, Orders, Ledger)"
        >
          <Clock className="ml-1.5 mr-1 h-3 w-3 text-muted-foreground" />
          {TIMEZONE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelectTimezone(opt.value)}
              className={cn(
                "rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors",
                displayTimezone === opt.value
                  ? "bg-secondary/20 text-secondary"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {opt.shortLabel}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

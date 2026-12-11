"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Globe, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Routes } from "@/lib/enum/routes";
import { cn } from "@/lib/utils";
import { formatDisplayTime } from "@/lib/utils/datetime";
import { formatFinancial } from "@/lib/utils/financial";
import { marketApi } from "@/services/fintrade";
import useBoundStore from "@/stores";
import { UNIVERSE_TIERS, type UniverseTierName } from "@/types/trading";

export function MarketsExplorer() {
  const symbols = useBoundStore((s) => s.symbols);
  const tickers = useBoundStore((s) => s.tickers);
  const universes = useBoundStore((s) => s.universes);
  const displayTimezone = useBoundStore((s) => s.displayTimezone);
  const setSymbols = useBoundStore((s) => s.setSymbols);
  const setTickers = useBoundStore((s) => s.setTickers);
  const setUniverses = useBoundStore((s) => s.setUniverses);

  const [selectedTier, setSelectedTier] = useState<
    UniverseTierName | "ALL_EXCHANGE"
  >("TOP30");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  const fetchMarketData = useCallback(async () => {
    setLoading(true);
    const [symRes, tickRes, univRes] = await Promise.allSettled([
      marketApi.getSymbols(),
      marketApi.getAllTickers(),
      marketApi.getAllUniverses("SPOT"),
    ]);
    if (symRes.status === "fulfilled") setSymbols(symRes.value);
    if (tickRes.status === "fulfilled") setTickers(tickRes.value);
    if (univRes.status === "fulfilled") setUniverses(univRes.value);
    setLoading(false);
  }, [setSymbols, setTickers, setUniverses]);

  useEffect(() => {
    void fetchMarketData();
    const timer = setInterval(() => {
      void marketApi
        .getAllTickers()
        .then((t) => setTickers(t))
        .catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [fetchMarketData, setTickers]);

  const activeSnapshot =
    selectedTier !== "ALL_EXCHANGE" ? universes[selectedTier] : undefined;

  const rows = useMemo(() => {
    const q = search.trim().toUpperCase();
    const symMap = new Map(symbols.map((s) => [s.symbol, s]));

    // Preserve exact 20d ADV ranking order when viewing a Universe tier
    const baseList =
      selectedTier !== "ALL_EXCHANGE" && activeSnapshot
        ? activeSnapshot.symbols.map(
            (sym) =>
              symMap.get(sym) ?? {
                symbol: sym,
                baseCurrency: sym.replace(/USDT$/, ""),
                quoteCurrency: "USDT",
                priceDecimals: 4,
                quantityDecimals: 4,
              },
          )
        : symbols;

    return baseList.filter((item) => {
      if (!q) return true;
      return item.symbol.includes(q) || item.baseCurrency.includes(q);
    });
  }, [symbols, selectedTier, activeSnapshot, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <Globe className="h-6 w-6 text-primary" />
            <span>Markets & Universe Explorer</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Danh sách cặp Spot USDT chuẩn hóa từ Binance{" "}
            <code className="font-mono text-foreground">/exchangeInfo</code> +
            giá live{" "}
            <code className="font-mono text-foreground">!miniTicker@arr</code>{" "}
            và rổ thanh khoản 20d ADV đồng bộ 1:1 với BQSim.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={loading}
          onClick={() => void fetchMarketData()}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Universe Tier Selector + Search */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {UNIVERSE_TIERS.map((tier) => {
            const snap = universes[tier];
            const isActive = selectedTier === tier;
            return (
              <button
                key={tier}
                type="button"
                onClick={() => setSelectedTier(tier)}
                className={cn(
                  "rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition-colors",
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground",
                )}
              >
                {tier}
                {snap ? ` (${snap.count})` : ""}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSelectedTier("ALL_EXCHANGE")}
            className={cn(
              "rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition-colors",
              selectedTier === "ALL_EXCHANGE"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground",
            )}
          >
            Exchange Spot ({symbols.length})
          </button>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Lọc symbol (BTC, SOL, ZEC...)"
            className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground outline-none focus:border-primary"
          />
        </div>
      </div>

      {activeSnapshot && (
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border/70 bg-muted/30 px-4 py-2.5 font-mono text-xs text-muted-foreground">
          <span>
            Universe:{" "}
            <strong className="text-foreground">
              {activeSnapshot.universeName}
            </strong>
          </span>
          <span>
            Snapshot UTC:{" "}
            <strong className="text-foreground">
              {activeSnapshot.snapshotDate}
            </strong>
          </span>
          <span>
            Min ADV:{" "}
            <strong className="text-foreground">
              ${formatFinancial(activeSnapshot.minAdv, 0)} / day
            </strong>
          </span>
          <span>
            Mode:{" "}
            <strong className="text-foreground">
              {activeSnapshot.marketMode}
            </strong>
          </span>
        </div>
      )}

      {/* Markets Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Pair</th>
                <th className="px-4 py-3 text-right">Last Price (USDT)</th>
                <th className="px-4 py-3 text-right">Price / Qty Precision</th>
                <th className="px-4 py-3 text-right">Updated</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center font-sans text-sm text-muted-foreground"
                  >
                    {loading
                      ? "Đang tải dữ liệu thị trường từ fintrade-be..."
                      : "Chưa có dữ liệu cặp giao dịch cho bộ lọc này."}
                  </td>
                </tr>
              ) : (
                rows.map((sym, idx) => {
                  const tick = tickers[sym.symbol];
                  return (
                    <tr
                      key={sym.symbol}
                      className="transition-colors hover:bg-accent/40"
                    >
                      <td className="px-4 py-3 text-muted-foreground">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-foreground">
                          {sym.baseCurrency}
                        </span>
                        <span className="text-muted-foreground">
                          /{sym.quoteCurrency}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-foreground">
                        {tick
                          ? formatFinancial(tick.price, sym.priceDecimals)
                          : "--"}
                      </td>
                      <td className="px-4 py-3 text-right text-muted-foreground">
                        {sym.priceDecimals}d / {sym.quantityDecimals}d
                      </td>
                      <td className="px-4 py-3 text-right text-muted-foreground">
                        {tick
                          ? formatDisplayTime(tick.timestamp, displayTimezone)
                          : "--"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`${Routes.TRADE}?symbol=${encodeURIComponent(sym.symbol)}`}
                        >
                          <Button variant="outline" color="primary" size="sm">
                            <span>Trade</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Button>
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
  );
}

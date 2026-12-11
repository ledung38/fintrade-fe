"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import BigNumber from "bignumber.js";
import {
  AlertOctagon,
  ArrowUpRight,
  KeyRound,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Routes } from "@/lib/enum/routes";
import { cn } from "@/lib/utils";
import { formatDisplayTime } from "@/lib/utils/datetime";
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import { exchangeApi } from "@/services/fintrade";
import useBoundStore from "@/stores";
import type {
  BinanceLiveBalanceItem,
  ExchangeCredential,
} from "@/types/trading";
import { ExchangeCredentialsPanel } from "./ExchangeCredentialsPanel";

export function BinanceLiveWalletView() {
  const tickers = useBoundStore((s) => s.tickers);
  const displayTimezone = useBoundStore((s) => s.displayTimezone);

  const [credentials, setCredentials] = useState<ExchangeCredential[]>([]);
  const [selectedCredId, setSelectedCredId] = useState<number | null>(null);
  const [balances, setBalances] = useState<BinanceLiveBalanceItem[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [isCached, setIsCached] = useState(false);
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCredentialsChange = useCallback((list: ExchangeCredential[]) => {
    setCredentials(list);
    setSelectedCredId((prev) => {
      if (prev && list.some((c) => c.id === prev)) return prev;
      return list.length > 0 ? list[0].id : null;
    });
  }, []);

  const selectedCred = useMemo(
    () => credentials.find((c) => c.id === selectedCredId) ?? null,
    [credentials, selectedCredId],
  );

  const fetchLiveBalances = useCallback(
    async (credId: number, forceRefresh = false) => {
      setLoadingBalances(true);
      setErrorMsg(null);
      try {
        const res = await exchangeApi.getLiveBalances(credId, forceRefresh);
        setBalances(res.balances ?? []);
        setFetchedAt(res.fetchedAt ?? new Date().toISOString());
        setIsCached(Boolean(res.cached));
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Không thể tải số dư Spot thực tế từ Binance";
        setErrorMsg(msg);
        setBalances([]);
        if (forceRefresh) {
          toast.error(msg);
        }
      } finally {
        setLoadingBalances(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (selectedCredId) {
      void fetchLiveBalances(selectedCredId, false);
    } else {
      setBalances([]);
      setFetchedAt(null);
      setErrorMsg(null);
    }
  }, [selectedCredId, fetchLiveBalances]);

  const { enrichedBalances, summary } = useMemo(() => {
    let totalEquity = new BigNumber(0);
    let usdtFree = "0.00000000";
    let usdtLocked = "0.00000000";

    const valued = balances.map((b) => {
      const totalBn = toBigNumber(b.total);
      let estValueBn: BigNumber | null = null;
      if (b.asset === "USDT") {
        estValueBn = totalBn;
        usdtFree = b.free;
        usdtLocked = b.locked;
      } else {
        const tick = tickers[`${b.asset}USDT`];
        if (tick?.price) {
          estValueBn = totalBn.multipliedBy(toBigNumber(tick.price));
        }
      }
      if (estValueBn) {
        totalEquity = totalEquity.plus(estValueBn);
      }
      return { ...b, estValueBn };
    });

    // Sort descending by estimated USDT value (unknown valuation at bottom)
    valued.sort((a, b) => {
      const va = a.estValueBn ?? new BigNumber(-1);
      const vb = b.estValueBn ?? new BigNumber(-1);
      const cmp = vb.comparedTo(va);
      if (cmp !== null && cmp !== 0) return cmp;
      return a.asset.localeCompare(b.asset);
    });

    const rows = valued.map((item) => {
      const allocationPct =
        item.estValueBn && totalEquity.isGreaterThan(0)
          ? item.estValueBn
              .dividedBy(totalEquity)
              .multipliedBy(100)
              .toFixed(2)
          : null;
      return {
        ...item,
        estValueUsdt: item.estValueBn ? item.estValueBn.toFixed(8) : null,
        allocationPct,
      };
    });

    return {
      enrichedBalances: rows,
      summary: {
        totalEquityUsdt: totalEquity.toFixed(8),
        usdtFree,
        usdtLocked,
        assetCount: balances.length,
      },
    };
  }, [balances, tickers]);

  return (
    <div className="space-y-6">
      {/* Account Selector & Status Banner */}
      {credentials.length > 0 && selectedCred && (
        <>
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <KeyRound className="h-4 w-4 text-secondary" />
                <span>Tài khoản Binance:</span>
              </div>
              <select
                aria-label="Chọn tài khoản Binance"
                value={selectedCred.id}
                onChange={(e) => setSelectedCredId(Number(e.target.value))}
                className="h-9 rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground outline-none focus:border-primary"
              >
                {credentials.map((c) => (
                  <option key={c.id} value={c.id}>
                    #{c.id} • {c.label} [{c.environment}] ({c.apiKeyMasked})
                  </option>
                ))}
              </select>
              <span
                className={cn(
                  "rounded px-2 py-0.5 font-mono text-[10px] font-semibold",
                  selectedCred.environment === "LIVE"
                    ? "bg-rose-500/15 text-rose-500"
                    : "bg-sky-500/15 text-sky-400",
                )}
              >
                {selectedCred.environment === "LIVE"
                  ? "BINANCE LIVE (TIỀN THẬT)"
                  : "BINANCE TESTNET"}
              </span>
              {selectedCred.killSwitchEnabled && (
                <span className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                  <AlertOctagon className="h-3 w-3" />
                  <span>KILL SWITCH ON</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {fetchedAt && (
                <span className="font-mono text-[11px] text-muted-foreground">
                  Sync {formatDisplayTime(fetchedAt, displayTimezone)}
                  {isCached ? " (cached)" : ""}
                </span>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={loadingBalances}
                onClick={() => void fetchLiveBalances(selectedCred.id, true)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Sync Binance</span>
              </Button>
            </div>
          </div>

          {/* Live KPI Summary Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-xs text-muted-foreground">
                Est. Binance Spot Equity (USDT)
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-foreground">
                ${formatFinancial(summary.totalEquityUsdt, 2)}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-xs text-muted-foreground">USDT Free</div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-500">
                {formatFinancial(summary.usdtFree, 2)}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-xs text-muted-foreground">
                USDT Locked (On Binance)
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-amber-500">
                {formatFinancial(summary.usdtLocked, 2)}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-xs text-muted-foreground">
                Non-Zero Spot Assets
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-foreground">
                {summary.assetCount}
              </div>
            </div>
          </div>

          {/* Live Spot Balances Table */}
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                <span>Binance Spot Balances ({selectedCred.environment})</span>
              </h2>
              <span className="font-mono text-[11px] text-muted-foreground">
                Source of Truth: Binance /api/v3/account • 10s RAM Cache
              </span>
            </div>

            {errorMsg ? (
              <div className="p-6 text-center text-xs text-rose-400">
                {errorMsg}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Asset</th>
                      <th className="px-4 py-3 text-right">Free</th>
                      <th className="px-4 py-3 text-right">Locked</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right">Est. Value (USDT)</th>
                      <th className="px-4 py-3 text-right">Allocation</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {enrichedBalances.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-10 text-center font-sans text-sm text-muted-foreground"
                        >
                          {loadingBalances
                            ? "Đang đồng bộ số dư Spot từ Binance..."
                            : "Tài khoản Binance này hiện chưa có tài sản Spot (> 0)."}
                        </td>
                      </tr>
                    ) : (
                      enrichedBalances.map((item) => (
                        <tr
                          key={item.asset}
                          className="transition-colors hover:bg-accent/30"
                        >
                          <td className="px-4 py-3 font-semibold text-foreground">
                            {item.asset}
                          </td>
                          <td className="px-4 py-3 text-right text-emerald-500">
                            {formatFinancial(item.free, 8, {
                              trimTrailingZeros: true,
                            })}
                          </td>
                          <td className="px-4 py-3 text-right text-amber-500">
                            {formatFinancial(item.locked, 8, {
                              trimTrailingZeros: true,
                            })}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-foreground">
                            {formatFinancial(item.total, 8, {
                              trimTrailingZeros: true,
                            })}
                          </td>
                          <td className="px-4 py-3 text-right text-foreground">
                            {item.estValueUsdt
                              ? `$${formatFinancial(item.estValueUsdt, 2)}`
                              : "--"}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {item.allocationPct !== null ? (
                              <div className="inline-flex items-center gap-2">
                                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-muted">
                                  <div
                                    className="h-full bg-primary"
                                    style={{
                                      width: `${Math.min(Number(item.allocationPct), 100)}%`,
                                    }}
                                  />
                                </div>
                                <span className="w-11 text-muted-foreground">
                                  {item.allocationPct}%
                                </span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">--</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-sans">
                            {item.asset !== "USDT" && (
                              <Link
                                href={`${Routes.TRADE}?symbol=${encodeURIComponent(`${item.asset}USDT`)}`}
                              >
                                <Button
                                  variant="outline"
                                  color="primary"
                                  size="sm"
                                >
                                  <span>Trade</span>
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </Button>
                              </Link>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Manage API Keys, Verification & Emergency Kill Switch */}
      <ExchangeCredentialsPanel onCredentialsChange={handleCredentialsChange} />
    </div>
  );
}

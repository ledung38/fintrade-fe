"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import BigNumber from "bignumber.js";
import {
  ArrowUpRight,
  BookOpen,
  Droplets,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Routes } from "@/lib/enum/routes";
import { cn } from "@/lib/utils";
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import { accountApi, marketApi } from "@/services/fintrade";
import useBoundStore from "@/stores";
import type { AccountBalanceItem } from "@/types/trading";
import { AuditResultDialog } from "./components/AuditResultDialog";
import { BinanceLiveWalletView } from "./components/BinanceLiveWalletView";
import { FaucetDialog } from "./components/FaucetDialog";
import { LedgerHistoryPanel } from "./components/LedgerHistoryPanel";
import { PersonalEquityPanel } from "./components/PersonalEquityPanel";

type WalletTab = "PAPER" | "BINANCE";

export function WalletDashboard() {
  const isAuthenticated = useBoundStore((s) => s.isAuthenticated);
  const tickers = useBoundStore((s) => s.tickers);
  const setTickers = useBoundStore((s) => s.setTickers);

  const [activeTab, setActiveTab] = useState<WalletTab>("PAPER");
  const [balances, setBalances] = useState<AccountBalanceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [faucetOpen, setFaucetOpen] = useState(false);
  const [faucetCurrency, setFaucetCurrency] = useState("USDT");
  const [auditCurrency, setAuditCurrency] = useState<string | null>(null);
  const [ledgerCurrency, setLedgerCurrency] = useState<string>("ALL");
  const [ledgerRefreshSignal, setLedgerRefreshSignal] = useState(0);

  const fetchWalletData = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    const [balRes, tickRes] = await Promise.allSettled([
      accountApi.getBalances(),
      marketApi.getAllTickers(),
    ]);

    if (balRes.status === "fulfilled") {
      setBalances(balRes.value.balances ?? []);
    } else {
      const msg =
        balRes.reason instanceof Error
          ? balRes.reason.message
          : "Không tải được số dư tài khoản";
      toast.error(msg);
    }

    if (tickRes.status === "fulfilled") {
      setTickers(tickRes.value);
    }
    setLoading(false);
  }, [isAuthenticated, setTickers]);

  useEffect(() => {
    if (isAuthenticated) {
      void fetchWalletData();
    } else {
      setBalances([]);
    }
  }, [isAuthenticated, fetchWalletData]);

  const enrichedBalances = useMemo(() => {
    return balances.map((b) => {
      const totalBn = toBigNumber(b.totalBalance);
      let estValueUsdt: string | null = null;
      if (b.currency === "USDT") {
        estValueUsdt = totalBn.toFixed(8);
      } else {
        const tick = tickers[`${b.currency}USDT`];
        if (tick?.price) {
          estValueUsdt = totalBn.multipliedBy(toBigNumber(tick.price)).toFixed(8);
        }
      }
      return { ...b, estValueUsdt };
    });
  }, [balances, tickers]);

  const summary = useMemo(() => {
    let totalEquity = new BigNumber(0);
    let usdtAvail = "0.00000000";
    let usdtLocked = "0.00000000";

    for (const item of enrichedBalances) {
      if (item.estValueUsdt) {
        totalEquity = totalEquity.plus(toBigNumber(item.estValueUsdt));
      }
      if (item.currency === "USDT") {
        usdtAvail = item.availableBalance;
        usdtLocked = item.lockedBalance;
      }
    }

    return {
      totalEquityUsdt: totalEquity.toFixed(8),
      usdtAvail,
      usdtLocked,
      assetCount: balances.length,
    };
  }, [enrichedBalances, balances.length]);

  const currencyList = useMemo(
    () => balances.map((b) => b.currency),
    [balances],
  );

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-border bg-card p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-foreground">
          Đăng nhập để truy cập Ví & Sổ Cái Kép
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Các API tài khoản (<code className="font-mono">/api/accounts/*</code>
          ) yêu cầu xác thực JWT để bảo vệ số dư, nạp Sandbox Faucet và chạy
          Self-Audit sổ cái.
        </p>
        <div className="mt-6">
          <Link href={Routes.LOGIN}>
            <Button size="lg">
              <span>Đi tới trang Đăng nhập</span>
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <Wallet className="h-6 w-6 text-primary" />
            <span>Multi-Asset Wallet & Double-Entry Audit</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý số dư đa tài sản ({" "}
            <code className="font-mono text-foreground">numeric(28, 8)</code> ),
            nạp tiền Sandbox Faucet và đối soát toàn vẹn sổ cái 1-click.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === "PAPER" && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={loading}
                onClick={() => {
                  void fetchWalletData();
                  setLedgerRefreshSignal((n) => n + 1);
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setFaucetCurrency("USDT");
                  setFaucetOpen(true);
                }}
              >
                <Droplets className="h-4 w-4" />
                <span>Sandbox Faucet</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Wallet Mode Switcher: Strictly separate Paper Sandbox vs Real Binance Spot */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("PAPER")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
            activeTab === "PAPER"
              ? "bg-primary text-primary-foreground"
              : "bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          <Wallet className="h-3.5 w-3.5" />
          <span>Paper Wallet (Sandbox)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("BINANCE")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
            activeTab === "BINANCE"
              ? "bg-secondary/20 text-secondary"
              : "bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          <KeyRound className="h-3.5 w-3.5" />
          <span>Binance Wallet (Testnet / Live)</span>
        </button>
      </div>

      {activeTab === "BINANCE" ? (
        <BinanceLiveWalletView />
      ) : (
        <>
          {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">
            Est. Total Equity (USDT)
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            ${formatFinancial(summary.totalEquityUsdt, 2)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">USDT Available</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-500">
            {formatFinancial(summary.usdtAvail, 2)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">
            USDT Locked (In Orders)
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-500">
            {formatFinancial(summary.usdtLocked, 2)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Tracked Assets</div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            {summary.assetCount}
          </div>
        </div>
      </div>

      {/* Personal Equity Curve (Paper) */}
      <PersonalEquityPanel refreshSignal={ledgerRefreshSignal} />

      {/* Balances Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">
            Asset Balances
          </h2>
          <span className="font-mono text-[11px] text-muted-foreground">
            BigNumber • Pessimistic Row Lock
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3 text-right">Available</th>
                <th className="px-4 py-3 text-right">Locked</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Est. Value (USDT)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {enrichedBalances.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center font-sans text-sm text-muted-foreground"
                  >
                    {loading
                      ? "Đang tải số dư ví..."
                      : 'Ví chưa có tài sản nào. Bấm "Sandbox Faucet" để nạp USDT hoặc coin bất kỳ.'}
                  </td>
                </tr>
              ) : (
                enrichedBalances.map((bal) => (
                  <tr
                    key={bal.id}
                    className="transition-colors hover:bg-accent/30"
                  >
                    <td className="px-4 py-3 font-semibold text-foreground">
                      {bal.currency}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-500">
                      {formatFinancial(bal.availableBalance, 8, {
                        trimTrailingZeros: true,
                      })}
                    </td>
                    <td className="px-4 py-3 text-right text-amber-500">
                      {formatFinancial(bal.lockedBalance, 8, {
                        trimTrailingZeros: true,
                      })}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-foreground">
                      {formatFinancial(bal.totalBalance, 8, {
                        trimTrailingZeros: true,
                      })}
                    </td>
                    <td className="px-4 py-3 text-right text-muted-foreground">
                      {bal.estValueUsdt
                        ? `$${formatFinancial(bal.estValueUsdt, 2)}`
                        : "--"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5 font-sans">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setFaucetCurrency(bal.currency);
                            setFaucetOpen(true);
                          }}
                        >
                          <Droplets className="h-3.5 w-3.5" />
                          <span>Faucet</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setAuditCurrency(bal.currency)}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                          <span>Self-Audit</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setLedgerCurrency(bal.currency)}
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>Ledger</span>
                        </Button>
                        {bal.currency !== "USDT" && (
                          <Link
                            href={`${Routes.TRADE}?symbol=${encodeURIComponent(`${bal.currency}USDT`)}`}
                          >
                            <Button variant="outline" color="primary" size="sm">
                              <span>Trade</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Paginated & Filterable Ledger History */}
      <LedgerHistoryPanel
        currencies={currencyList}
        selectedCurrency={ledgerCurrency}
        refreshSignal={ledgerRefreshSignal}
        onChangeCurrency={setLedgerCurrency}
      />
        </>
      )}

      {/* Modals */}
      <FaucetDialog
        open={faucetOpen}
        defaultCurrency={faucetCurrency}
        onOpenChange={setFaucetOpen}
        onDeposited={() => {
          void fetchWalletData();
          setLedgerRefreshSignal((n) => n + 1);
        }}
      />

      <AuditResultDialog
        currency={auditCurrency}
        onClose={() => setAuditCurrency(null)}
      />
    </div>
  );
}

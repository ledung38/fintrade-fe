"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { formatDisplayDateTime } from "@/lib/utils/datetime";
import { formatFinancial } from "@/lib/utils/financial";
import { accountApi, type GetLedgerParams } from "@/services/fintrade";
import useBoundStore from "@/stores";
import type {
  BalanceType,
  LedgerDirection,
  LedgerEntry,
  LedgerReferenceType,
  PageMeta,
} from "@/types/trading";

const REFERENCE_TYPES: LedgerReferenceType[] = [
  "FAUCET",
  "DEPOSIT",
  "WITHDRAW",
  "ORDER_LOCK",
  "ORDER_UNLOCK",
  "TRADE_SETTLEMENT",
  "TRADING_FEE",
];

interface LedgerHistoryPanelProps {
  currencies: string[];
  selectedCurrency: string;
  refreshSignal: number;
  onChangeCurrency: (currency: string) => void;
}

export function LedgerHistoryPanel({
  currencies,
  selectedCurrency,
  refreshSignal,
  onChangeCurrency,
}: LedgerHistoryPanelProps) {
  const displayTimezone = useBoundStore((s) => s.displayTimezone);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [page, setPage] = useState(1);
  const [balanceType, setBalanceType] = useState<BalanceType | "ALL">("ALL");
  const [direction, setDirection] = useState<LedgerDirection | "ALL">("ALL");
  const [referenceType, setReferenceType] = useState<
    LedgerReferenceType | "ALL"
  >("ALL");
  const [loading, setLoading] = useState(false);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const params: GetLedgerParams = {
        page,
        take: 15,
        sortBy: "DESC",
        ...(selectedCurrency !== "ALL" ? { currency: selectedCurrency } : {}),
        ...(balanceType !== "ALL" ? { balanceType } : {}),
        ...(direction !== "ALL" ? { direction } : {}),
        ...(referenceType !== "ALL" ? { referenceType } : {}),
      };
      const res = await accountApi.getLedgerHistory(params);
      setEntries(res.data ?? []);
      setMeta(res.meta ?? null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Không tải được lịch sử sổ cái";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, selectedCurrency, balanceType, direction, referenceType]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [selectedCurrency, balanceType, direction, referenceType]);

  useEffect(() => {
    void loadLedger();
  }, [loadLedger, refreshSignal]);

  const selectClass =
    "h-8 rounded-lg border border-border bg-background px-2.5 font-mono text-xs text-foreground outline-none focus:border-primary";

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <BookOpen className="h-4 w-4 text-primary" />
            <span>Double-Entry Ledger History</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Mọi biến động số dư (Faucet, Order Lock/Unlock, Trade Settlement)
            đều lưu dấu vết bất biến kèm snapshot{" "}
            <code className="font-mono text-foreground">balanceAfter</code>.
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter currency"
            value={selectedCurrency}
            onChange={(e) => onChangeCurrency(e.target.value)}
            className={selectClass}
          >
            <option value="ALL">All Assets</option>
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter balance type"
            value={balanceType}
            onChange={(e) =>
              setBalanceType(e.target.value as BalanceType | "ALL")
            }
            className={selectClass}
          >
            <option value="ALL">All Buckets</option>
            <option value="AVAILABLE">AVAILABLE</option>
            <option value="LOCKED">LOCKED</option>
          </select>

          <select
            aria-label="Filter direction"
            value={direction}
            onChange={(e) =>
              setDirection(e.target.value as LedgerDirection | "ALL")
            }
            className={selectClass}
          >
            <option value="ALL">All Directions</option>
            <option value="CREDIT">CREDIT (+)</option>
            <option value="DEBIT">DEBIT (−)</option>
          </select>

          <select
            aria-label="Filter reference type"
            value={referenceType}
            onChange={(e) =>
              setReferenceType(e.target.value as LedgerReferenceType | "ALL")
            }
            className={selectClass}
          >
            <option value="ALL">All Ref Types</option>
            {REFERENCE_TYPES.map((rt) => (
              <option key={rt} value={rt}>
                {rt}
              </option>
            ))}
          </select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadLedger()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="overflow-hidden rounded-lg border border-border bg-background">
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5">Time</th>
                <th className="px-3.5 py-2.5">Asset</th>
                <th className="px-3.5 py-2.5">Type / Bucket</th>
                <th className="px-3.5 py-2.5 text-right">Amount</th>
                <th className="px-3.5 py-2.5 text-right">Balance After</th>
                <th className="px-3.5 py-2.5">Ref / Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {entries.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center font-sans text-sm text-muted-foreground"
                  >
                    {loading
                      ? "Đang tải bút toán sổ cái..."
                      : "Chưa có bút toán nào khớp bộ lọc hiện tại."}
                  </td>
                </tr>
              ) : (
                entries.map((entry) => {
                  const isCredit = entry.direction === "CREDIT";
                  return (
                    <tr
                      key={entry.id}
                      className="transition-colors hover:bg-accent/40"
                    >
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-muted-foreground">
                        {formatDisplayDateTime(entry.createdAt, displayTimezone)}
                      </td>
                      <td className="px-3.5 py-2.5 font-semibold text-foreground">
                        {entry.currency ?? `#${entry.accountId}`}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                            {entry.referenceType}
                          </span>
                          <span
                            className={cn(
                              "rounded px-1.5 py-0.5 text-[10px]",
                              entry.balanceType === "AVAILABLE"
                                ? "bg-sky-500/15 text-sky-400"
                                : "bg-amber-500/15 text-amber-500",
                            )}
                          >
                            {entry.balanceType}
                          </span>
                        </div>
                      </td>
                      <td
                        className={cn(
                          "whitespace-nowrap px-3.5 py-2.5 text-right font-semibold",
                          isCredit ? "text-emerald-500" : "text-rose-500",
                        )}
                      >
                        {isCredit ? "+" : "−"}
                        {formatFinancial(entry.amount, 8, {
                          trimTrailingZeros: true,
                        })}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right text-foreground">
                        {formatFinancial(entry.balanceAfter, 8, {
                          trimTrailingZeros: true,
                        })}
                      </td>
                      <td className="max-w-[240px] truncate px-3.5 py-2.5 font-sans text-[11px] text-muted-foreground">
                        <span className="font-mono text-foreground">
                          {entry.referenceId}
                        </span>
                        {entry.note ? ` — ${entry.note}` : ""}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {meta && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-mono">
            Page {meta.page} / {Math.max(meta.pageCount, 1)} •{" "}
            {meta.itemCount.toLocaleString()} entries
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!meta.hasPreviousPage || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!meta.hasNextPage || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

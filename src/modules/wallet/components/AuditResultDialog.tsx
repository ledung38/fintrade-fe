"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { formatDisplayTime } from "@/lib/utils/datetime";
import { formatFinancial, toBigNumber } from "@/lib/utils/financial";
import { accountApi } from "@/services/fintrade";
import useBoundStore from "@/stores";
import type { AuditAccountResponse } from "@/types/trading";

interface AuditResultDialogProps {
  currency: string | null;
  onClose: () => void;
}

export function AuditResultDialog({
  currency,
  onClose,
}: AuditResultDialogProps) {
  const displayTimezone = useBoundStore((s) => s.displayTimezone);
  const [result, setResult] = useState<AuditAccountResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const runAudit = useCallback(async () => {
    if (!currency) return;
    setLoading(true);
    try {
      const data = await accountApi.auditAccount(currency);
      setResult(data);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Không thể chạy Self-Audit sổ cái";
      toast.error(msg);
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [currency]);

  useEffect(() => {
    if (currency) {
      void runAudit();
    } else {
      setResult(null);
    }
  }, [currency, runAudit]);

  const availZeroDiff = result
    ? toBigNumber(result.diffAvailable).isZero()
    : true;
  const lockedZeroDiff = result
    ? toBigNumber(result.diffLocked).isZero()
    : true;

  return (
    <Dialog open={currency !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="border-border bg-card text-foreground sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-8">
            <div>
              <DialogTitle className="flex items-center gap-2 text-foreground">
                <ShieldCheck className="h-5 w-5 text-primary" />
                <span>Self-Audit Sổ Cái Kép — {currency ?? ""}</span>
              </DialogTitle>
              <DialogDescription className="mt-1">
                Đối soát toàn bộ bút toán CREDIT − DEBIT trong{" "}
                <code className="font-mono">ledger_entries</code> so với số dư
                hiện tại trong bảng <code className="font-mono">accounts</code>.
              </DialogDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={loading}
              onClick={() => void runAudit()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Kiểm toán lại</span>
            </Button>
          </div>
        </DialogHeader>

        {loading && !result ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            Đang tổng hợp và đối soát sổ cái {currency}...
          </div>
        ) : !result ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            Chưa có kết quả kiểm toán cho {currency}.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Consistency Status Banner */}
            <div
              className={cn(
                "flex items-center gap-3 rounded-xl border p-4",
                result.isConsistent
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-500",
              )}
            >
              {result.isConsistent ? (
                <CheckCircle2 className="h-6 w-6 shrink-0" />
              ) : (
                <AlertTriangle className="h-6 w-6 shrink-0" />
              )}
              <div>
                <div className="text-sm font-bold">
                  {result.isConsistent
                    ? "CONSISTENT — Sổ cái khớp 100% (Zero Drift)"
                    : "INCONSISTENT — Phát hiện chênh lệch sổ cái!"}
                </div>
                <div className="mt-0.5 font-mono text-xs opacity-90">
                  Account #{result.accountId} •{" "}
                  {result.totalLedgerEntriesCount.toLocaleString()} bút toán đã
                  đối soát lúc{" "}
                  {formatDisplayTime(result.auditedAt, displayTimezone)}
                </div>
              </div>
            </div>

            {/* Balance Comparison Table */}
            <div className="overflow-hidden rounded-xl border border-border bg-background">
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Bucket</th>
                    <th className="px-4 py-2.5 text-right">
                      Account Balance (DB)
                    </th>
                    <th className="px-4 py-2.5 text-right">
                      Ledger Sum (Σ C − D)
                    </th>
                    <th className="px-4 py-2.5 text-right">Diff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  <tr>
                    <td className="px-4 py-3 font-semibold text-foreground">
                      AVAILABLE
                    </td>
                    <td className="px-4 py-3 text-right text-foreground">
                      {formatFinancial(result.storedAvailableBalance, 8)}
                    </td>
                    <td className="px-4 py-3 text-right text-foreground">
                      {formatFinancial(result.calculatedAvailableFromLedger, 8)}
                    </td>
                    <td
                      className={cn(
                        "px-4 py-3 text-right font-semibold",
                        availZeroDiff ? "text-emerald-500" : "text-rose-500",
                      )}
                    >
                      {formatFinancial(result.diffAvailable, 8)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-semibold text-foreground">
                      LOCKED
                    </td>
                    <td className="px-4 py-3 text-right text-foreground">
                      {formatFinancial(result.storedLockedBalance, 8)}
                    </td>
                    <td className="px-4 py-3 text-right text-foreground">
                      {formatFinancial(result.calculatedLockedFromLedger, 8)}
                    </td>
                    <td
                      className={cn(
                        "px-4 py-3 text-right font-semibold",
                        lockedZeroDiff ? "text-emerald-500" : "text-rose-500",
                      )}
                    >
                      {formatFinancial(result.diffLocked, 8)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

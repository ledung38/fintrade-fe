"use client";

import { useEffect, useState } from "react";
import { Copy, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import {
  formatFinancial,
  isPositiveFinancial,
  toBigNumber,
} from "@/lib/utils/financial";
import { botAgentApi, exchangeApi } from "@/services/fintrade";
import type {
  BotAgentSummary,
  BotConfig,
  ExchangeCredential,
  ExecutionMode,
} from "@/types/trading";

interface CopyBotAgentDialogProps {
  agent: BotAgentSummary | null;
  onClose: () => void;
  onCopied: (subscription: BotConfig) => void;
}

export function CopyBotAgentDialog({
  agent,
  onClose,
  onCopied,
}: CopyBotAgentDialogProps) {
  const [name, setName] = useState("");
  const [budgetUsdt, setBudgetUsdt] = useState("1000");
  const [executionMode, setExecutionMode] = useState<ExecutionMode>("PAPER");
  const [credentialId, setCredentialId] = useState<number | undefined>(
    undefined,
  );
  const [credentials, setCredentials] = useState<ExchangeCredential[]>([]);
  const [minNotionalUsdt, setMinNotionalUsdt] = useState("10");
  const [turnoverDeadbandPct, setTurnoverDeadbandPct] = useState("0.02");
  const [autoStart, setAutoStart] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!agent) return;
    setName(`Copy: ${agent.name}`);
    setBudgetUsdt("1000");
    setExecutionMode("PAPER");
    setCredentialId(undefined);
    setMinNotionalUsdt("10");
    setTurnoverDeadbandPct("0.02");
    setAutoStart(true);

    void exchangeApi
      .listCredentials()
      .then((list) => setCredentials(list))
      .catch(() => setCredentials([]));
  }, [agent]);

  if (!agent) return null;

  const matchingCreds = credentials.filter((c) => {
    if (executionMode === "BINANCE_LIVE") return c.environment === "LIVE";
    if (executionMode === "BINANCE_TESTNET") return c.environment === "TESTNET";
    return false;
  });

  const liveRoiPositive = toBigNumber(agent.liveRoiPct).isGreaterThanOrEqualTo(
    0,
  );

  const handleSubmit = async () => {
    if (!isPositiveFinancial(budgetUsdt)) {
      toast.error("Vốn phân bổ (USDT) phải lớn hơn 0");
      return;
    }
    if (executionMode !== "PAPER" && !credentialId) {
      toast.error(`Vui lòng chọn Binance API Key cho chế độ ${executionMode}`);
      return;
    }

    setSubmitting(true);
    try {
      const created = await botAgentApi.copyBotAgent(agent.id, {
        name: name.trim() || `Copy: ${agent.name}`,
        budgetUsdt: toBigNumber(budgetUsdt).toFixed(8),
        executionMode,
        ...(executionMode !== "PAPER" && credentialId ? { credentialId } : {}),
        minNotionalUsdt: toBigNumber(minNotionalUsdt || "10").toFixed(8),
        turnoverDeadbandPct: turnoverDeadbandPct || "0.02",
        autoStart,
      });
      toast.success(`Đã bật Copy Trade "${created.name}" thành công!`);
      onCopied(created);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Copy Trade thất bại";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(agent)} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Copy className="h-5 w-5 text-primary" />
            <span>Copy Trade: {agent.name}</span>
          </DialogTitle>
          <DialogDescription>
            Tạo phiên chạy riêng với vốn &amp; ví tách biệt (cô lập sổ vị thế{" "}
            <code className="font-mono text-foreground">bot_position</code> và
            lợi nhuận riêng của bạn).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Agent Snapshot */}
          <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
            <div>
              <div className="text-[10px] text-muted-foreground">
                Universe / TF
              </div>
              <div className="mt-0.5 font-mono font-semibold text-foreground">
                {agent.universe} • {agent.candleInterval}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">
                Live Model ROI
              </div>
              <div
                className={cn(
                  "mt-0.5 font-mono font-semibold",
                  liveRoiPositive ? "text-emerald-500" : "text-rose-500",
                )}
              >
                {formatFinancial(agent.liveRoiPct, 2, { showSign: true })}%
              </div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">
                Active Copiers
              </div>
              <div className="mt-0.5 font-mono font-semibold text-foreground">
                {agent.activeCopiersCount}
              </div>
            </div>
          </div>

          {/* Subscription Name */}
          <div className="space-y-1">
            <label
              htmlFor="copy-bot-name"
              className="text-xs font-medium text-foreground"
            >
              Tên phiên Copy Trade
            </label>
            <input
              id="copy-bot-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </div>

          {/* Execution Mode */}
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-foreground">
              Chế độ thực thi (Execution Mode)
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "PAPER", label: "Paper (Ảo)" },
                  { id: "BINANCE_TESTNET", label: "Testnet" },
                  { id: "BINANCE_LIVE", label: "Binance Live" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setExecutionMode(m.id);
                    setCredentialId(undefined);
                  }}
                  className={cn(
                    "rounded-lg border px-2.5 py-2 font-mono text-[11px] font-semibold transition-colors",
                    executionMode === m.id
                      ? m.id === "BINANCE_LIVE"
                        ? "border-rose-500 bg-rose-500/15 text-rose-500"
                        : "border-primary bg-primary/15 text-primary"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {executionMode !== "PAPER" && (
            <div className="space-y-1.5">
              {executionMode === "BINANCE_LIVE" && (
                <div className="flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 p-2 text-[11px] text-rose-400">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>
                    Chế độ tiền thật trên Binance Spot. Hãy đảm bảo đã kiểm tra
                    giới hạn lệnh &amp; Kill Switch trong mục Wallet.
                  </span>
                </div>
              )}
              <label
                htmlFor="copy-credential-select"
                className="text-xs font-medium text-foreground"
              >
                Chọn Exchange API Key ({executionMode})
              </label>
              <select
                id="copy-credential-select"
                value={credentialId ?? ""}
                onChange={(e) =>
                  setCredentialId(
                    e.target.value ? Number(e.target.value) : undefined,
                  )
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">-- Chọn API Key --</option>
                {matchingCreds.map((c) => (
                  <option key={c.id} value={c.id}>
                    #{c.id} {c.label} ({c.apiKeyMasked})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Budget & Deadband */}
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <label
                htmlFor="copy-budget"
                className="text-xs font-medium text-foreground"
              >
                Vốn USDT
              </label>
              <input
                id="copy-budget"
                type="text"
                value={budgetUsdt}
                onChange={(e) => setBudgetUsdt(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="copy-min-notional"
                className="text-xs font-medium text-foreground"
              >
                Min Notional
              </label>
              <input
                id="copy-min-notional"
                type="text"
                value={minNotionalUsdt}
                onChange={(e) => setMinNotionalUsdt(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="copy-deadband"
                className="text-xs font-medium text-foreground"
              >
                Deadband
              </label>
              <input
                id="copy-deadband"
                type="text"
                value={turnoverDeadbandPct}
                onChange={(e) => setTurnoverDeadbandPct(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={autoStart}
              onChange={(e) => setAutoStart(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            <span>Tự động kích hoạt chạy ngay sau khi tạo phiên Copy</span>
          </label>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="button"
            loading={submitting}
            onClick={() => void handleSubmit()}
          >
            <Copy className="h-4 w-4" />
            <span>Xác nhận Copy Trade</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

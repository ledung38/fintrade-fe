"use client";

import { useCallback, useEffect, useState } from "react";
import BigNumber from "bignumber.js";
import {
  AlertOctagon,
  CheckCircle2,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { formatDisplayDateTime } from "@/lib/utils/datetime";
import { formatFinancial, isPositiveFinancial, toBigNumber } from "@/lib/utils/financial";
import { exchangeApi } from "@/services/fintrade";
import useBoundStore from "@/stores";
import type {
  ExchangeCredential,
  ExchangeEnvironment,
  VerifyCredentialResult,
} from "@/types/trading";

interface ExchangeCredentialsPanelProps {
  onCredentialsChange?: (list: ExchangeCredential[]) => void;
}

export function ExchangeCredentialsPanel({
  onCredentialsChange,
}: ExchangeCredentialsPanelProps = {}) {
  const displayTimezone = useBoundStore((s) => s.displayTimezone);

  const [credentials, setCredentials] = useState<ExchangeCredential[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [verifyMap, setVerifyMap] = useState<
    Record<number, VerifyCredentialResult>
  >({});

  // Add form state
  const [label, setLabel] = useState("Binance Spot Testnet");
  const [environment, setEnvironment] =
    useState<ExchangeEnvironment>("TESTNET");
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [maxOrderNotionalUsdt, setMaxOrderNotionalUsdt] = useState("1000");
  const [submitting, setSubmitting] = useState(false);

  const loadCredentials = useCallback(async () => {
    setLoading(true);
    try {
      const data = await exchangeApi.listCredentials();
      setCredentials(data);
      onCredentialsChange?.(data);
    } catch {
      // Non-blocking when offline
    } finally {
      setLoading(false);
    }
  }, [onCredentialsChange]);

  useEffect(() => {
    void loadCredentials();
  }, [loadCredentials]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !apiKey.trim() || !apiSecret.trim()) {
      toast.error("Vui lòng nhập đầy đủ Tên, API Key và API Secret");
      return;
    }
    if (!isPositiveFinancial(maxOrderNotionalUsdt)) {
      toast.error("Hạn mức tối đa mỗi lệnh (USDT) phải lớn hơn 0");
      return;
    }

    setSubmitting(true);
    try {
      const created = await exchangeApi.createCredential({
        label: label.trim(),
        environment,
        apiKey: apiKey.trim(),
        apiSecret: apiSecret.trim(),
        maxOrderNotionalUsdt: toBigNumber(maxOrderNotionalUsdt).toFixed(
          8,
          BigNumber.ROUND_DOWN,
        ),
      });
      setCredentials((prev) => {
        const next = [created, ...prev];
        onCredentialsChange?.(next);
        return next;
      });
      setApiKey("");
      setApiSecret("");
      setShowAddForm(false);
      toast.success(
        `Đã lưu API Key "${created.label}" (${created.environment}) — Secret đã mã hóa AES-256-GCM`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Lưu Exchange API Key thất bại",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (cred: ExchangeCredential) => {
    setBusyId(cred.id);
    try {
      const res = await exchangeApi.verifyCredential(cred.id);
      setVerifyMap((prev) => ({ ...prev, [cred.id]: res }));
      setCredentials((prev) =>
        prev.map((c) =>
          c.id === cred.id ? { ...c, lastVerifiedAt: res.verifiedAt } : c,
        ),
      );
      toast.success(
        `Xác minh thành công (${res.environment}): canTrade=${res.canTrade ? "YES" : "NO"} • ${res.balances.length} tài sản`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Xác minh API Key thất bại",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleKillSwitch = async (cred: ExchangeCredential) => {
    setBusyId(cred.id);
    try {
      const updated = await exchangeApi.updateRiskControls(cred.id, {
        killSwitchEnabled: !cred.killSwitchEnabled,
      });
      setCredentials((prev) => {
        const next = prev.map((c) => (c.id === cred.id ? updated : c));
        onCredentialsChange?.(next);
        return next;
      });
      toast.success(
        updated.killSwitchEnabled
          ? `Đã BẬT Emergency Kill Switch trên "${updated.label}" (chặn 100% lệnh mới)`
          : `Đã TẮT Kill Switch trên "${updated.label}"`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Cập nhật Kill Switch thất bại",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (cred: ExchangeCredential) => {
    setBusyId(cred.id);
    try {
      await exchangeApi.deleteCredential(cred.id);
      setCredentials((prev) => {
        const next = prev.filter((c) => c.id !== cred.id);
        onCredentialsChange?.(next);
        return next;
      });
      toast.success(`Đã xóa API Key "${cred.label}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Xóa API Key thất bại");
    } finally {
      setBusyId(null);
    }
  };

  const inputClass =
    "h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground outline-none focus:border-primary";

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <KeyRound className="h-4 w-4 text-secondary" />
            <span>Exchange API Keys (Binance Testnet & Live Execution)</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Kết nối Bot / lệnh trực tiếp tới Binance (bỏ qua Matching Engine nội
            bộ). Secret mã hóa AES-256-GCM, có Pre-Trade Risk Guard & Emergency
            Kill Switch.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadCredentials()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setShowAddForm((v) => !v)}
          >
            <Plus className="h-4 w-4" />
            <span>Thêm API Key</span>
          </Button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-xl border border-border bg-background p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="cred-label"
                className="mb-1 block text-xs text-muted-foreground"
              >
                Tên gợi nhớ
              </label>
              <input
                id="cred-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className={cn(inputClass, "font-sans")}
                placeholder="Binance Spot Testnet #1"
              />
            </div>

            <div>
              <label
                htmlFor="cred-env"
                className="mb-1 block text-xs text-muted-foreground"
              >
                Môi trường Binance
              </label>
              <select
                id="cred-env"
                value={environment}
                onChange={(e) =>
                  setEnvironment(e.target.value as ExchangeEnvironment)
                }
                className={inputClass}
              >
                <option value="TESTNET">TESTNET (testnet.binance.vision)</option>
                <option value="LIVE">LIVE (api.binance.com — Tiền thật)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="cred-max-notional"
                className="mb-1 block text-xs text-muted-foreground"
              >
                Max Order Notional (USDT)
              </label>
              <input
                id="cred-max-notional"
                type="text"
                inputMode="decimal"
                value={maxOrderNotionalUsdt}
                onChange={(e) => setMaxOrderNotionalUsdt(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cred-apikey"
                className="mb-1 block text-xs text-muted-foreground"
              >
                Binance API Key
              </label>
              <input
                id="cred-apikey"
                type="text"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Dán API Key (chỉ bật quyền Spot Trading, TẮT Withdraw)"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="cred-apisecret"
                className="mb-1 block text-xs text-muted-foreground"
              >
                Binance API Secret
              </label>
              <input
                id="cred-apisecret"
                type="password"
                value={apiSecret}
                onChange={(e) => setApiSecret(e.target.value)}
                placeholder="Dán API Secret (được mã hóa AES-256-GCM)"
                className={inputClass}
              />
            </div>
          </div>

          {environment === "LIVE" && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-400">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Chế độ <strong>LIVE</strong> sẽ gửi lệnh trực tiếp bằng tiền
                thật trên Binance. Bắt buộc TẮT quyền Withdraw và luôn kiểm thử
                trước bằng <strong>TESTNET</strong>.
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowAddForm(false)}
            >
              Hủy
            </Button>
            <Button type="submit" size="sm" loading={submitting}>
              Lưu API Key
            </Button>
          </div>
        </form>
      )}

      {/* Credentials List */}
      {credentials.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-background/50 px-4 py-6 text-center text-xs text-muted-foreground">
          Chưa có Binance API Key nào. Hệ thống đang chạy ở chế độ{" "}
          <strong className="text-foreground">PAPER</strong> (tiền ảo nội bộ).
          Thêm API Key <strong>TESTNET</strong> hoặc <strong>LIVE</strong> để
          bắn lệnh thật trực tiếp sang Binance.
        </div>
      ) : (
        <div className="space-y-3">
          {credentials.map((cred) => {
            const verifyInfo = verifyMap[cred.id];
            const isBusy = busyId === cred.id;
            const isLive = cred.environment === "LIVE";

            return (
              <div
                key={cred.id}
                className="rounded-xl border border-border bg-background p-3.5"
              >
                <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {cred.label}
                      </span>
                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        #{cred.id}
                      </span>
                      <span
                        className={cn(
                          "rounded px-2 py-0.5 font-mono text-[10px] font-semibold",
                          isLive
                            ? "bg-rose-500/15 text-rose-500"
                            : "bg-sky-500/15 text-sky-400",
                        )}
                      >
                        {cred.environment}
                      </span>
                      {cred.killSwitchEnabled && (
                        <span className="rounded bg-rose-600 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                          KILL SWITCH ON
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-muted-foreground">
                      <span>Key: {cred.apiKeyMasked}</span>
                      <span>
                        Max Order: $
                        {formatFinancial(cred.maxOrderNotionalUsdt, 2)} USDT
                      </span>
                      <span>
                        Verified:{" "}
                        {cred.lastVerifiedAt
                          ? formatDisplayDateTime(
                              cred.lastVerifiedAt,
                              displayTimezone,
                            )
                          : "Chưa xác minh"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleVerify(cred)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      <span>Verify & Balances</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleToggleKillSwitch(cred)}
                      className={cn(
                        cred.killSwitchEnabled
                          ? "border-emerald-500/40 text-emerald-500"
                          : "border-rose-500/40 text-rose-500",
                      )}
                    >
                      <AlertOctagon className="h-3.5 w-3.5" />
                      <span>
                        {cred.killSwitchEnabled
                          ? "Tắt Kill Switch"
                          : "Kill Switch"}
                      </span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      aria-label={`Delete credential ${cred.label}`}
                      onClick={() => void handleDelete(cred)}
                      className="border-rose-500/30 text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Live Spot Balances fetched from Binance */}
                {verifyInfo && (
                  <div className="mt-3 rounded-lg border border-border/70 bg-muted/30 p-2.5">
                    <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
                      <span className="text-emerald-500">
                        Binance {verifyInfo.environment} Connected • canTrade:{" "}
                        {verifyInfo.canTrade ? "TRUE" : "FALSE"}
                      </span>
                      <span className="text-muted-foreground">
                        {verifyInfo.balances.length} tài sản &gt; 0
                      </span>
                    </div>
                    {verifyInfo.balances.length === 0 ? (
                      <div className="text-xs text-muted-foreground">
                        Ví Spot trên Binance chưa có số dư.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {verifyInfo.balances.slice(0, 12).map((b) => (
                          <span
                            key={b.asset}
                            className="rounded border border-border bg-card px-2 py-1 font-mono text-[11px]"
                          >
                            <strong className="text-foreground">
                              {b.asset}
                            </strong>{" "}
                            <span className="text-emerald-500">
                              {formatFinancial(b.free, 6, {
                                trimTrailingZeros: true,
                              })}
                            </span>
                            {toBigNumber(b.locked).isGreaterThan(0) && (
                              <span className="text-amber-500">
                                {" "}
                                (lock{" "}
                                {formatFinancial(b.locked, 4, {
                                  trimTrailingZeros: true,
                                })}
                                )
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

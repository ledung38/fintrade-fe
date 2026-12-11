"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import BigNumber from "bignumber.js";
import { Lock, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Routes } from "@/lib/enum/routes";
import { cn } from "@/lib/utils";
import {
  formatFinancial,
  isPositiveFinancial,
  multiplyFinancial,
  toBigNumber,
} from "@/lib/utils/financial";
import {
  exchangeApi,
  generateOrderIdempotencyKey,
  orderApi,
} from "@/services/fintrade";
import type {
  AccountBalanceItem,
  ExchangeCredential,
  ExecutionMode,
  OrderSide,
  OrderType,
} from "@/types/trading";

interface OrderFormPanelProps {
  symbol: string;
  baseCurrency: string;
  quoteCurrency: string;
  priceDecimals: number;
  quantityDecimals: number;
  markPrice: string | null;
  externalPrice: string | null;
  balances: AccountBalanceItem[];
  isAuthenticated: boolean;
  onOrderCreated: () => void;
}

const PCT_PRESETS = [25, 50, 75, 100] as const;

export function OrderFormPanel({
  symbol,
  baseCurrency,
  quoteCurrency,
  priceDecimals,
  quantityDecimals,
  markPrice,
  externalPrice,
  balances,
  isAuthenticated,
  onOrderCreated,
}: OrderFormPanelProps) {
  const [side, setSide] = useState<OrderSide>("BUY");
  const [orderType, setOrderType] = useState<OrderType>("LIMIT");
  const [executionMode, setExecutionMode] = useState<ExecutionMode>("PAPER");
  const [credentials, setCredentials] = useState<ExchangeCredential[]>([]);
  const [credentialId, setCredentialId] = useState<number | undefined>(
    undefined,
  );
  const [price, setPrice] = useState<string>("");
  const [quantity, setQuantity] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || executionMode === "PAPER") return;
    void exchangeApi
      .listCredentials()
      .then((list) => setCredentials(list))
      .catch(() => {});
  }, [isAuthenticated, executionMode]);

  const matchingCredentials = useMemo(
    () =>
      credentials.filter((c) => {
        if (executionMode === "BINANCE_LIVE") return c.environment === "LIVE";
        if (executionMode === "BINANCE_TESTNET")
          return c.environment === "TESTNET";
        return false;
      }),
    [credentials, executionMode],
  );

  useEffect(() => {
    if (executionMode === "PAPER") {
      setCredentialId(undefined);
    } else if (matchingCredentials.length > 0) {
      setCredentialId((prev) =>
        matchingCredentials.some((c) => c.id === prev)
          ? prev
          : matchingCredentials[0].id,
      );
    } else {
      setCredentialId(undefined);
    }
  }, [executionMode, matchingCredentials]);

  // Sync price when user clicks a level in OrderBook
  useEffect(() => {
    if (externalPrice) {
      setOrderType("LIMIT");
      setPrice(externalPrice);
    }
  }, [externalPrice]);

  // Pre-fill price on symbol change when live price arrives
  useEffect(() => {
    setPrice(markPrice ?? "");
    setQuantity("");
  }, [symbol]); // eslint-disable-line react-hooks/exhaustive-deps

  const availableQuote = useMemo(() => {
    const found = balances.find((b) => b.currency === quoteCurrency);
    return found?.availableBalance ?? "0.00000000";
  }, [balances, quoteCurrency]);

  const availableBase = useMemo(() => {
    const found = balances.find((b) => b.currency === baseCurrency);
    return found?.availableBalance ?? "0.00000000";
  }, [balances, baseCurrency]);

  const effectivePrice = orderType === "MARKET" ? (markPrice ?? "0") : price;

  const estimatedTotalUsdt = useMemo(() => {
    if (!isPositiveFinancial(effectivePrice) || !isPositiveFinancial(quantity)) {
      return "0.00";
    }
    return multiplyFinancial(effectivePrice, quantity, 2);
  }, [effectivePrice, quantity]);

  const handlePercentClick = (pct: number) => {
    const ratio = new BigNumber(pct).dividedBy(100);
    if (side === "BUY") {
      const effPx = toBigNumber(effectivePrice);
      if (!effPx.isGreaterThan(0)) {
        toast.error("Cần có giá tham chiếu trước khi tính khối lượng mua");
        return;
      }
      const spend = toBigNumber(availableQuote).multipliedBy(ratio);
      const qty = spend
        .dividedBy(effPx)
        .toFixed(quantityDecimals, BigNumber.ROUND_DOWN);
      setQuantity(qty);
    } else {
      const qty = toBigNumber(availableBase)
        .multipliedBy(ratio)
        .toFixed(quantityDecimals, BigNumber.ROUND_DOWN);
      setQuantity(qty);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error("Vui lòng đăng nhập để đặt lệnh");
      return;
    }

    if (!isPositiveFinancial(quantity)) {
      toast.error("Khối lượng đặt lệnh phải lớn hơn 0");
      return;
    }
    if (orderType === "LIMIT" && !isPositiveFinancial(price)) {
      toast.error("Giá đặt lệnh LIMIT phải lớn hơn 0");
      return;
    }
    if (executionMode !== "PAPER" && !credentialId) {
      toast.error(
        `Chưa có API Key cho chế độ ${executionMode}. Vui lòng thêm API Key tại /wallet`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = generateOrderIdempotencyKey();
      const res = await orderApi.createOrder(
        {
          symbol,
          side,
          type: orderType,
          quantity: toBigNumber(quantity).toFixed(8, BigNumber.ROUND_DOWN),
          ...(orderType === "LIMIT"
            ? { price: toBigNumber(price).toFixed(8, BigNumber.ROUND_DOWN) }
            : {}),
          ...(executionMode !== "PAPER"
            ? { executionMode, credentialId }
            : {}),
        },
        idempotencyKey,
      );

      toast.success(
        `Đã gửi lệnh ${side} ${orderType} ${quantity} ${baseCurrency} (#${res.order.id})`,
      );
      setQuantity("");
      onOrderCreated();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Đặt lệnh thất bại";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-card p-3.5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
          Place Order
        </h2>
        <div className="flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5 font-mono text-[10px]">
          {(
            [
              { value: "PAPER", label: "Paper" },
              { value: "BINANCE_TESTNET", label: "Testnet" },
              { value: "BINANCE_LIVE", label: "Live" },
            ] as const
          ).map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => setExecutionMode(m.value)}
              className={cn(
                "rounded px-1.5 py-0.5 font-medium transition-colors",
                executionMode === m.value
                  ? m.value === "BINANCE_LIVE"
                    ? "bg-rose-600 text-white"
                    : m.value === "BINANCE_TESTNET"
                      ? "bg-sky-600 text-white"
                      : "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {executionMode !== "PAPER" && (
        <div className="mb-3 space-y-1.5 rounded-lg border border-border bg-muted/30 p-2">
          {matchingCredentials.length === 0 ? (
            <div className="text-[11px] text-amber-400">
              Chưa có API Key {executionMode === "BINANCE_LIVE" ? "LIVE" : "TESTNET"} —{" "}
              <Link href={Routes.WALLET} className="underline">
                thêm tại /wallet
              </Link>
            </div>
          ) : (
            <select
              aria-label="Select exchange API key"
              value={credentialId ?? ""}
              onChange={(e) => setCredentialId(Number(e.target.value))}
              className="h-7 w-full rounded border border-border bg-background px-2 font-mono text-[11px] text-foreground outline-none focus:border-primary"
            >
              {matchingCredentials.map((c) => (
                <option key={c.id} value={c.id}>
                  #{c.id} {c.label} ({c.apiKeyMasked})
                </option>
              ))}
            </select>
          )}
          {executionMode === "BINANCE_LIVE" && (
            <div className="text-[10px] font-medium text-rose-400">
              Lệnh gửi thẳng lên Binance bằng tiền thật (không qua Matching nội bộ).
            </div>
          )}
        </div>
      )}

      {/* BUY / SELL Toggle */}
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        <button
          type="button"
          onClick={() => setSide("BUY")}
          className={cn(
            "rounded-md py-1.5 text-xs font-semibold transition-colors",
            side === "BUY"
              ? "bg-emerald-600 text-white shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Buy {baseCurrency}
        </button>
        <button
          type="button"
          onClick={() => setSide("SELL")}
          className={cn(
            "rounded-md py-1.5 text-xs font-semibold transition-colors",
            side === "SELL"
              ? "bg-rose-600 text-white shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Sell {baseCurrency}
        </button>
      </div>

      {/* LIMIT / MARKET Tabs */}
      <div className="mb-3 flex items-center gap-3 border-b border-border pb-2 text-xs">
        {(["LIMIT", "MARKET"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setOrderType(t)}
            className={cn(
              "font-medium transition-colors",
              orderType === t
                ? "text-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Available Balance */}
      <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Wallet className="h-3.5 w-3.5" />
          <span>Avail</span>
        </span>
        <span className="font-mono font-medium text-foreground">
          {side === "BUY"
            ? `${formatFinancial(availableQuote, 2)} ${quoteCurrency}`
            : `${formatFinancial(availableBase, quantityDecimals)} ${baseCurrency}`}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col space-y-3">
        {/* Price Field */}
        <div>
          <label className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Price</span>
            <span className="font-mono">{quoteCurrency}</span>
          </label>
          {orderType === "MARKET" ? (
            <div className="flex h-9 items-center justify-between rounded-lg border border-border bg-muted/50 px-3 font-mono text-xs text-muted-foreground">
              <span>Market Price</span>
              <span>
                {markPrice
                  ? `≈ ${formatFinancial(markPrice, priceDecimals)}`
                  : "--"}
              </span>
            </div>
          ) : (
            <input
              type="text"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder={markPrice ?? "0.00"}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground outline-none focus:border-primary"
            />
          )}
        </div>

        {/* Quantity Field */}
        <div>
          <label className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Amount</span>
            <span className="font-mono">{baseCurrency}</span>
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="0.00000"
            className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground outline-none focus:border-primary"
          />
        </div>

        {/* Quick % Presets */}
        <div className="grid grid-cols-4 gap-1.5">
          {PCT_PRESETS.map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => handlePercentClick(pct)}
              className="rounded border border-border bg-background py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
            >
              {pct}%
            </button>
          ))}
        </div>

        {/* Estimated Total */}
        <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs">
          <span className="text-muted-foreground">Est. Total</span>
          <span className="font-mono font-semibold text-foreground">
            {formatFinancial(estimatedTotalUsdt, 2)} {quoteCurrency}
          </span>
        </div>

        <div className="mt-auto pt-2">
          {isAuthenticated ? (
            <Button
              type="submit"
              size="lg"
              loading={submitting}
              className={cn(
                "w-full font-semibold text-white",
                side === "BUY"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-rose-600 hover:bg-rose-700",
              )}
            >
              {side === "BUY" ? `Buy ${baseCurrency}` : `Sell ${baseCurrency}`}
            </Button>
          ) : (
            <Link href={Routes.LOGIN} className="block">
              <Button variant="outline" color="primary" size="lg" className="w-full">
                <Lock className="h-3.5 w-3.5" />
                <span>Đăng nhập để giao dịch</span>
              </Button>
            </Link>
          )}
        </div>
      </form>
    </div>
  );
}

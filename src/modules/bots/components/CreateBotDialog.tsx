"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import BigNumber from "bignumber.js";
import { Bot } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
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
import { isPositiveFinancial, toBigNumber } from "@/lib/utils/financial";
import { botApi, exchangeApi } from "@/services/fintrade";
import {
  type BotConfig,
  type BotType,
  type CandleInterval,
  type CreateBotRequest,
  type ExchangeCredential,
  type ExecutionMode,
  type MarketMode,
  UNIVERSE_TIERS,
} from "@/types/trading";

const BOT_TYPES: { value: BotType; label: string; desc: string }[] = [
  {
    value: "PORTFOLIO_REBALANCE",
    label: "Portfolio Rebalance",
    desc: "Đa coin theo Target Weights (BQSim / Python Quant Worker)",
  },
  {
    value: "GRID_TRADING",
    label: "Grid Trading",
    desc: "Lưới giá tự động mua thấp bán cao trên 1 cặp Spot",
  },
  {
    value: "ALPHA_SIGNAL",
    label: "Alpha Signal",
    desc: "Nhận tín hiệu BUY/SELL đơn coin từ queue trading.signals",
  },
];

const STRATEGY_INTERVALS: CandleInterval[] = [
  "1m",
  "5m",
  "15m",
  "1h",
  "4h",
  "1d",
];

const createBotSchema = z
  .object({
    name: z.string().trim().min(2, "Tên bot tối thiểu 2 ký tự").max(80),
    botType: z.enum(["PORTFOLIO_REBALANCE", "GRID_TRADING", "ALPHA_SIGNAL"]),
    symbol: z.string().trim().optional(),
    marketMode: z.enum(["SPOT", "FUTURES"]),
    executionMode: z.enum(["PAPER", "BINANCE_TESTNET", "BINANCE_LIVE"]),
    credentialId: z.number().int().optional(),
    leverage: z.number().int().min(1).max(125),
    autoStart: z.boolean(),

    // PORTFOLIO_REBALANCE & ALPHA_SIGNAL shared
    strategyCode: z.string().trim().optional(),
    candleInterval: z.enum(["1s", "1m", "5m", "15m", "1h", "4h", "1d"]),

    // PORTFOLIO_REBALANCE specific
    universe: z.string().trim().optional(),
    budgetUsdt: z.string().trim().optional(),
    minNotionalUsdt: z.string().trim().optional(),
    turnoverDeadbandPct: z.string().trim().optional(),

    // GRID_TRADING specific
    lowerPrice: z.string().trim().optional(),
    upperPrice: z.string().trim().optional(),
    gridLevels: z.number().int().optional(),
    quantityPerGrid: z.string().trim().optional(),

    // ALPHA_SIGNAL specific
    orderQuantity: z.string().trim().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.botType === "PORTFOLIO_REBALANCE") {
      if (!val.strategyCode) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["strategyCode"],
          message: "Strategy Code là bắt buộc",
        });
      }
      if (!val.universe) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["universe"],
          message: "Universe là bắt buộc",
        });
      }
      if (!val.budgetUsdt || !isPositiveFinancial(val.budgetUsdt)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["budgetUsdt"],
          message: "Vốn phân bổ (USDT) phải > 0",
        });
      }
      if (val.minNotionalUsdt && !isPositiveFinancial(val.minNotionalUsdt)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["minNotionalUsdt"],
          message: "Min Notional phải > 0",
        });
      }
      if (val.turnoverDeadbandPct) {
        const db = toBigNumber(val.turnoverDeadbandPct);
        if (!db.isFinite() || db.isLessThan(0) || db.isGreaterThanOrEqualTo(1)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["turnoverDeadbandPct"],
            message: "Deadband phải trong khoảng [0, 1) (VD: 0.02 = 2%)",
          });
        }
      }
    }

    if (val.botType === "GRID_TRADING") {
      if (!val.symbol) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["symbol"],
          message: "Cặp coin (VD: BTCUSDT) là bắt buộc",
        });
      }
      if (!val.lowerPrice || !isPositiveFinancial(val.lowerPrice)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["lowerPrice"],
          message: "Giá sàn phải > 0",
        });
      }
      if (!val.upperPrice || !isPositiveFinancial(val.upperPrice)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["upperPrice"],
          message: "Giá trần phải > 0",
        });
      }
      if (
        val.lowerPrice &&
        val.upperPrice &&
        isPositiveFinancial(val.lowerPrice) &&
        isPositiveFinancial(val.upperPrice) &&
        !toBigNumber(val.upperPrice).isGreaterThan(toBigNumber(val.lowerPrice))
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["upperPrice"],
          message: "Giá trần phải lớn hơn giá sàn",
        });
      }
      if (!val.gridLevels || val.gridLevels < 2 || val.gridLevels > 100) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["gridLevels"],
          message: "Số mức lưới phải từ 2 đến 100",
        });
      }
      if (!val.quantityPerGrid || !isPositiveFinancial(val.quantityPerGrid)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["quantityPerGrid"],
          message: "Khối lượng mỗi tầng phải > 0",
        });
      }
    }

    if (val.botType === "ALPHA_SIGNAL") {
      if (!val.symbol) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["symbol"],
          message: "Cặp coin (VD: BTCUSDT) là bắt buộc",
        });
      }
      if (!val.strategyCode) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["strategyCode"],
          message: "Strategy Code là bắt buộc",
        });
      }
      if (!val.orderQuantity || !isPositiveFinancial(val.orderQuantity)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["orderQuantity"],
          message: "Khối lượng mỗi lệnh phải > 0",
        });
      }
    }
  });

type CreateBotFormValues = z.infer<typeof createBotSchema>;

interface CreateBotDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (bot: BotConfig) => void;
}

export function CreateBotDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateBotDialogProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateBotFormValues>({
    resolver: zodResolver(createBotSchema),
    defaultValues: {
      name: "Combo Spot TOP30 1h",
      botType: "PORTFOLIO_REBALANCE",
      symbol: "BTCUSDT",
      marketMode: "SPOT",
      executionMode: "PAPER",
      credentialId: undefined,
      leverage: 1,
      autoStart: false,
      strategyCode: "combo_spot_v1",
      candleInterval: "1h",
      universe: "TOP30",
      budgetUsdt: "10000",
      minNotionalUsdt: "10",
      turnoverDeadbandPct: "0.02",
      lowerPrice: "85000",
      upperPrice: "105000",
      gridLevels: 5,
      quantityPerGrid: "0.01",
      orderQuantity: "0.01",
    },
  });

  const botType = watch("botType");
  const marketMode = watch("marketMode");
  const executionMode = watch("executionMode");

  const [credentials, setCredentials] = useState<ExchangeCredential[]>([]);

  useEffect(() => {
    if (!open) return;
    void exchangeApi
      .listCredentials()
      .then((list) => setCredentials(list))
      .catch(() => {});
  }, [open]);

  const matchingCredentials = credentials.filter((c) => {
    if (executionMode === "BINANCE_LIVE") return c.environment === "LIVE";
    if (executionMode === "BINANCE_TESTNET") return c.environment === "TESTNET";
    return false;
  });

  useEffect(() => {
    if (executionMode === "PAPER") {
      setValue("credentialId", undefined);
    } else if (matchingCredentials.length > 0) {
      setValue("credentialId", matchingCredentials[0].id);
    } else {
      setValue("credentialId", undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [executionMode, credentials.length]);

  useEffect(() => {
    if (marketMode === "SPOT") {
      setValue("leverage", 1);
    }
  }, [marketMode, setValue]);

  const onSubmit = async (values: CreateBotFormValues) => {
    try {
      const isLiveMode = values.executionMode !== "PAPER";
      if (isLiveMode && !values.credentialId) {
        toast.error(
          `Vui lòng chọn API Key cho chế độ ${values.executionMode} (tạo tại trang /wallet)`,
        );
        return;
      }

      const executionExtra = isLiveMode
        ? {
            executionMode: values.executionMode as ExecutionMode,
            credentialId: values.credentialId,
          }
        : {};

      let payload: CreateBotRequest;
      const leverage = values.marketMode === "SPOT" ? 1 : values.leverage;

      if (values.botType === "PORTFOLIO_REBALANCE") {
        const universe = (values.universe || "TOP30").toUpperCase();
        payload = {
          name: values.name,
          botType: "PORTFOLIO_REBALANCE",
          symbol: universe,
          marketMode: values.marketMode as MarketMode,
          leverage,
          autoStart: values.autoStart,
          ...executionExtra,
          parameters: {
            strategyCode: values.strategyCode,
            universe,
            candleInterval: values.candleInterval,
            budgetUsdt: toBigNumber(values.budgetUsdt || "0").toFixed(
              8,
              BigNumber.ROUND_DOWN,
            ),
            ...(values.minNotionalUsdt
              ? {
                  minNotionalUsdt: toBigNumber(values.minNotionalUsdt).toFixed(
                    8,
                    BigNumber.ROUND_DOWN,
                  ),
                }
              : {}),
            ...(values.turnoverDeadbandPct
              ? { turnoverDeadbandPct: values.turnoverDeadbandPct }
              : {}),
          },
        };
      } else if (values.botType === "GRID_TRADING") {
        payload = {
          name: values.name,
          botType: "GRID_TRADING",
          symbol: (values.symbol || "BTCUSDT").toUpperCase(),
          marketMode: values.marketMode as MarketMode,
          leverage,
          autoStart: values.autoStart,
          ...executionExtra,
          parameters: {
            lowerPrice: toBigNumber(values.lowerPrice || "0").toFixed(
              8,
              BigNumber.ROUND_DOWN,
            ),
            upperPrice: toBigNumber(values.upperPrice || "0").toFixed(
              8,
              BigNumber.ROUND_DOWN,
            ),
            gridLevels: values.gridLevels ?? 5,
            quantityPerGrid: toBigNumber(values.quantityPerGrid || "0").toFixed(
              8,
              BigNumber.ROUND_DOWN,
            ),
          },
        };
      } else {
        payload = {
          name: values.name,
          botType: "ALPHA_SIGNAL",
          symbol: (values.symbol || "BTCUSDT").toUpperCase(),
          marketMode: values.marketMode as MarketMode,
          leverage,
          autoStart: values.autoStart,
          ...executionExtra,
          parameters: {
            strategyCode: values.strategyCode,
            candleInterval: values.candleInterval,
            orderQuantity: toBigNumber(values.orderQuantity || "0").toFixed(
              8,
              BigNumber.ROUND_DOWN,
            ),
          },
        };
      }

      const created = await botApi.createBot(payload);
      toast.success(`Đã tạo bot "${created.name}" (#${created.id})`);
      reset();
      onCreated(created);
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Tạo bot thất bại";
      toast.error(msg);
    }
  };

  const inputClass =
    "h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground outline-none focus:border-primary";
  const labelClass = "mb-1 block text-xs font-medium text-muted-foreground";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-border bg-card text-foreground sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <Bot className="h-5 w-5 text-primary" />
            <span>Tạo Trading Bot mới</span>
          </DialogTitle>
          <DialogDescription>
            Hỗ trợ danh mục đa coin (Portfolio Rebalance), lưới giá (Grid) và
            tín hiệu đơn coin (Alpha Signal).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Strategy Selector */}
          <div>
            <label className={labelClass}>Loại chiến lược</label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {BOT_TYPES.map((t) => {
                const active = botType === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setValue("botType", t.value)}
                    className={cn(
                      "rounded-lg border p-2.5 text-left transition-colors",
                      active
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:border-primary/40",
                    )}
                  >
                    <div className="text-xs font-semibold text-foreground">
                      {t.label}
                    </div>
                    <div className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
                      {t.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bot Name + Market Mode */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="bot-name" className={labelClass}>
                Tên Bot
              </label>
              <input
                id="bot-name"
                type="text"
                {...register("name")}
                className={cn(inputClass, "font-sans")}
                placeholder="VD: Combo Spot TOP30 1h"
              />
              {errors.name && (
                <p className="mt-1 text-[11px] text-rose-500">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="bot-market-mode" className={labelClass}>
                Market Mode
              </label>
              <select
                id="bot-market-mode"
                {...register("marketMode")}
                className={inputClass}
              >
                <option value="SPOT">SPOT (1x)</option>
                <option value="FUTURES">FUTURES (Schema Ready)</option>
              </select>
            </div>
          </div>

          {/* Execution Mode & API Key Routing (Paper vs Binance Testnet/Live) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bot-execution-mode" className={labelClass}>
                Execution Mode (Đường ray khớp lệnh)
              </label>
              <select
                id="bot-execution-mode"
                {...register("executionMode")}
                className={inputClass}
              >
                <option value="PAPER">PAPER (Tiền ảo nội bộ)</option>
                <option value="BINANCE_TESTNET">
                  BINANCE_TESTNET (API Key Testnet)
                </option>
                <option value="BINANCE_LIVE">
                  BINANCE_LIVE (Tiền thật Binance)
                </option>
              </select>
            </div>

            {executionMode !== "PAPER" && (
              <div>
                <label htmlFor="bot-credential" className={labelClass}>
                  Exchange API Key ({executionMode === "BINANCE_LIVE" ? "LIVE" : "TESTNET"})
                </label>
                {matchingCredentials.length === 0 ? (
                  <div className="flex h-9 items-center rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-[11px] text-amber-400">
                    Chưa có key {executionMode === "BINANCE_LIVE" ? "LIVE" : "TESTNET"} — thêm tại /wallet
                  </div>
                ) : (
                  <select
                    id="bot-credential"
                    {...register("credentialId", { valueAsNumber: true })}
                    className={inputClass}
                  >
                    {matchingCredentials.map((c) => (
                      <option key={c.id} value={c.id}>
                        #{c.id} • {c.label} ({c.apiKeyMasked})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {marketMode === "FUTURES" && (
            <div>
              <label htmlFor="bot-leverage" className={labelClass}>
                Leverage (1x – 125x)
              </label>
              <input
                id="bot-leverage"
                type="number"
                min={1}
                max={125}
                {...register("leverage", { valueAsNumber: true })}
                className={inputClass}
              />
              {errors.leverage && (
                <p className="mt-1 text-[11px] text-rose-500">
                  {errors.leverage.message}
                </p>
              )}
            </div>
          )}

          {/* PORTFOLIO_REBALANCE Fields */}
          {botType === "PORTFOLIO_REBALANCE" && (
            <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="bot-strategy-code" className={labelClass}>
                    Strategy Code
                  </label>
                  <input
                    id="bot-strategy-code"
                    type="text"
                    {...register("strategyCode")}
                    className={inputClass}
                    placeholder="combo_spot_v1"
                  />
                  {errors.strategyCode && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.strategyCode.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="bot-universe" className={labelClass}>
                    Universe Tier
                  </label>
                  <select
                    id="bot-universe"
                    {...register("universe")}
                    className={inputClass}
                  >
                    {UNIVERSE_TIERS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bot-interval" className={labelClass}>
                    Timeframe
                  </label>
                  <select
                    id="bot-interval"
                    {...register("candleInterval")}
                    className={inputClass}
                  >
                    {STRATEGY_INTERVALS.map((iv) => (
                      <option key={iv} value={iv}>
                        {iv}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="bot-budget" className={labelClass}>
                    Budget (USDT)
                  </label>
                  <input
                    id="bot-budget"
                    type="text"
                    inputMode="decimal"
                    {...register("budgetUsdt")}
                    className={inputClass}
                    placeholder="10000"
                  />
                  {errors.budgetUsdt && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.budgetUsdt.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="bot-min-notional" className={labelClass}>
                    Min Notional (USDT)
                  </label>
                  <input
                    id="bot-min-notional"
                    type="text"
                    inputMode="decimal"
                    {...register("minNotionalUsdt")}
                    className={inputClass}
                    placeholder="10"
                  />
                  {errors.minNotionalUsdt && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.minNotionalUsdt.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="bot-deadband" className={labelClass}>
                    Deadband (0.02 = 2%)
                  </label>
                  <input
                    id="bot-deadband"
                    type="text"
                    inputMode="decimal"
                    {...register("turnoverDeadbandPct")}
                    className={inputClass}
                    placeholder="0.02"
                  />
                  {errors.turnoverDeadbandPct && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.turnoverDeadbandPct.message}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* GRID_TRADING Fields */}
          {botType === "GRID_TRADING" && (
            <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="bot-grid-symbol" className={labelClass}>
                    Symbol
                  </label>
                  <input
                    id="bot-grid-symbol"
                    type="text"
                    {...register("symbol")}
                    className={inputClass}
                    placeholder="BTCUSDT"
                  />
                  {errors.symbol && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.symbol.message}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="bot-grid-levels" className={labelClass}>
                    Grid Levels (2–100)
                  </label>
                  <input
                    id="bot-grid-levels"
                    type="number"
                    min={2}
                    max={100}
                    {...register("gridLevels", { valueAsNumber: true })}
                    className={inputClass}
                  />
                  {errors.gridLevels && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.gridLevels.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="bot-lower" className={labelClass}>
                    Lower Price
                  </label>
                  <input
                    id="bot-lower"
                    type="text"
                    inputMode="decimal"
                    {...register("lowerPrice")}
                    className={inputClass}
                  />
                  {errors.lowerPrice && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.lowerPrice.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="bot-upper" className={labelClass}>
                    Upper Price
                  </label>
                  <input
                    id="bot-upper"
                    type="text"
                    inputMode="decimal"
                    {...register("upperPrice")}
                    className={inputClass}
                  />
                  {errors.upperPrice && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.upperPrice.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="bot-qty-grid" className={labelClass}>
                    Qty / Grid
                  </label>
                  <input
                    id="bot-qty-grid"
                    type="text"
                    inputMode="decimal"
                    {...register("quantityPerGrid")}
                    className={inputClass}
                  />
                  {errors.quantityPerGrid && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.quantityPerGrid.message}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ALPHA_SIGNAL Fields */}
          {botType === "ALPHA_SIGNAL" && (
            <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="bot-alpha-symbol" className={labelClass}>
                    Symbol
                  </label>
                  <input
                    id="bot-alpha-symbol"
                    type="text"
                    {...register("symbol")}
                    className={inputClass}
                    placeholder="BTCUSDT"
                  />
                  {errors.symbol && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.symbol.message}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="bot-alpha-strategy" className={labelClass}>
                    Strategy Code
                  </label>
                  <input
                    id="bot-alpha-strategy"
                    type="text"
                    {...register("strategyCode")}
                    className={inputClass}
                    placeholder="ALPHA_CONFLUENCE_01"
                  />
                  {errors.strategyCode && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.strategyCode.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="bot-alpha-interval" className={labelClass}>
                    Timeframe
                  </label>
                  <select
                    id="bot-alpha-interval"
                    {...register("candleInterval")}
                    className={inputClass}
                  >
                    {STRATEGY_INTERVALS.map((iv) => (
                      <option key={iv} value={iv}>
                        {iv}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="bot-alpha-qty" className={labelClass}>
                    Order Quantity
                  </label>
                  <input
                    id="bot-alpha-qty"
                    type="text"
                    inputMode="decimal"
                    {...register("orderQuantity")}
                    className={inputClass}
                    placeholder="0.01"
                  />
                  {errors.orderQuantity && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {errors.orderQuantity.message}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Auto-start toggle */}
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              {...register("autoStart")}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            <span>Tự động kích hoạt (Start) ngay sau khi tạo</span>
          </label>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Tạo Bot
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

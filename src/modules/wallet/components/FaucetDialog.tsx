"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import BigNumber from "bignumber.js";
import { Droplets } from "lucide-react";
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
import { accountApi } from "@/services/fintrade";

const QUICK_CURRENCIES = ["USDT", "BTC", "ETH", "SOL", "BNB", "ZEC"] as const;
const QUICK_AMOUNTS_USDT = ["1000", "10000", "50000", "100000"] as const;
const QUICK_AMOUNTS_COIN = ["0.5", "1", "5", "20"] as const;

const faucetSchema = z.object({
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Za-z0-9]{2,20}$/, "Mã tài sản phải gồm 2–20 ký tự chữ hoặc số"),
  amount: z
    .string()
    .trim()
    .refine(
      (val) => isPositiveFinancial(val),
      "Số tiền nạp phải là số thập phân dương (> 0)",
    ),
});

type FaucetFormValues = z.infer<typeof faucetSchema>;

interface FaucetDialogProps {
  open: boolean;
  defaultCurrency?: string;
  onOpenChange: (open: boolean) => void;
  onDeposited: () => void;
}

export function FaucetDialog({
  open,
  defaultCurrency = "USDT",
  onOpenChange,
  onDeposited,
}: FaucetDialogProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FaucetFormValues>({
    resolver: zodResolver(faucetSchema),
    defaultValues: {
      currency: defaultCurrency.toUpperCase(),
      amount: defaultCurrency.toUpperCase() === "USDT" ? "10000" : "1",
    },
  });

  useEffect(() => {
    if (open) {
      const upper = defaultCurrency.toUpperCase();
      reset({
        currency: upper,
        amount: upper === "USDT" ? "10000" : "1",
      });
    }
  }, [open, defaultCurrency, reset]);

  const currentCurrency = (watch("currency") || "USDT").toUpperCase();
  const amountPresets =
    currentCurrency === "USDT" ? QUICK_AMOUNTS_USDT : QUICK_AMOUNTS_COIN;

  const onSubmit = async (values: FaucetFormValues) => {
    try {
      const normalizedAmount = toBigNumber(values.amount).toFixed(
        8,
        BigNumber.ROUND_DOWN,
      );
      const currency = values.currency.trim().toUpperCase();
      await accountApi.faucet({
        currency,
        amount: normalizedAmount,
      });
      toast.success(`Đã nạp thành công ${values.amount} ${currency} vào ví`);
      onDeposited();
      onOpenChange(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Nạp tiền Sandbox thất bại";
      toast.error(msg);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card text-foreground sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <Droplets className="h-5 w-5 text-primary" />
            <span>Sandbox Faucet (Nạp tiền thử nghiệm)</span>
          </DialogTitle>
          <DialogDescription>
            Hỗ trợ nạp bất kỳ mã tài sản nào (2–20 ký tự) qua Transaction +
            Pessimistic Write Lock và tự động ghi Sổ Cái Kép (Double-Entry
            Ledger).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Quick Currency Pills */}
          <div>
            <label
              htmlFor="faucet-currency"
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              Mã tài sản (Currency)
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {QUICK_CURRENCIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setValue("currency", c, { shouldValidate: true });
                    setValue("amount", c === "USDT" ? "10000" : "1", {
                      shouldValidate: true,
                    });
                  }}
                  className={cn(
                    "rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors",
                    currentCurrency === c
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
            <input
              id="faucet-currency"
              type="text"
              {...register("currency")}
              placeholder="VD: USDT, BTC, ETH, SOL, ZEC..."
              className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs uppercase text-foreground outline-none focus:border-primary"
            />
            {errors.currency && (
              <p className="mt-1 text-[11px] text-rose-500">
                {errors.currency.message}
              </p>
            )}
          </div>

          {/* Amount */}
          <div>
            <label
              htmlFor="faucet-amount"
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              Số lượng nạp ({currentCurrency})
            </label>
            <input
              id="faucet-amount"
              type="text"
              inputMode="decimal"
              {...register("amount")}
              placeholder="10000.00000000"
              className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground outline-none focus:border-primary"
            />
            {errors.amount && (
              <p className="mt-1 text-[11px] text-rose-500">
                {errors.amount.message}
              </p>
            )}
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {amountPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setValue("amount", preset, { shouldValidate: true })
                  }
                  className="rounded border border-border bg-background py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
                >
                  +{preset}
                </button>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Nạp {currentCurrency}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

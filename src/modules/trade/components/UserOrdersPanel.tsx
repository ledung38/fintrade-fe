"use client";

import { useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { cn } from "@/lib/utils";
import {
  formatDisplayDateTime,
  formatDisplayTime,
  type DisplayTimezone,
} from "@/lib/utils/datetime";
import { formatFinancial } from "@/lib/utils/financial";
import { orderApi } from "@/services/fintrade";
import useBoundStore from "@/stores";
import type { Order, OrderStatus, Trade } from "@/types/trading";

interface UserOrdersPanelProps {
  orders: Order[];
  myTrades: Trade[];
  isAuthenticated: boolean;
  onRefresh: () => void;
}

const STATUS_BADGE: Record<OrderStatus, string> = {
  QUEUED: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  PENDING: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  PARTIALLY_FILLED: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
  FILLED: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  CANCELLED: "bg-muted text-muted-foreground border-border",
  REJECTED: "bg-rose-500/15 text-rose-400 border-rose-500/30",
};

export function UserOrdersPanel({
  orders,
  myTrades,
  isAuthenticated,
  onRefresh,
}: UserOrdersPanelProps) {
  const displayTimezone = useBoundStore((s) => s.displayTimezone);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const openOrders = orders.filter(
    (o) =>
      o.status === "QUEUED" ||
      o.status === "PENDING" ||
      o.status === "PARTIALLY_FILLED",
  );

  const handleCancel = async (orderId: number) => {
    setCancellingId(orderId);
    try {
      await orderApi.cancelOrder(orderId);
      toast.success(`Đã hủy lệnh #${orderId} và hoàn tiền ký quỹ`);
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hủy lệnh thất bại");
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="border-t border-border bg-card">
      <Tabs defaultValue="open" className="w-full gap-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-1">
          <TabsList className="h-8">
            <TabsTrigger value="open" className="text-xs">
              Open Orders ({openOrders.length})
            </TabsTrigger>
            <TabsTrigger value="history" className="text-xs">
              Order History ({orders.length})
            </TabsTrigger>
            <TabsTrigger value="trades" className="text-xs">
              My Trades ({myTrades.length})
            </TabsTrigger>
          </TabsList>

          {isAuthenticated && (
            <Button
              type="button"
              variant="text"
              size="sm"
              onClick={onRefresh}
              className="h-7 px-2 text-xs text-muted-foreground"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </Button>
          )}
        </div>

        {!isAuthenticated ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            Đăng nhập để xem lệnh đang mở và lịch sử khớp lệnh cá nhân.
          </div>
        ) : (
          <>
            <TabsContent value="open" className="m-0 overflow-x-auto">
              <OrdersTable
                rows={openOrders}
                showCancel
                cancellingId={cancellingId}
                timezone={displayTimezone}
                onCancel={handleCancel}
                emptyMessage="Không có lệnh nào đang mở"
              />
            </TabsContent>

            <TabsContent value="history" className="m-0 overflow-x-auto">
              <OrdersTable
                rows={orders}
                showCancel={false}
                cancellingId={null}
                timezone={displayTimezone}
                onCancel={handleCancel}
                emptyMessage="Chưa có lịch sử đặt lệnh"
              />
            </TabsContent>

            <TabsContent value="trades" className="m-0 overflow-x-auto">
              {myTrades.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  Chưa có giao dịch khớp lệnh nào
                </div>
              ) : (
                <table className="w-full text-left font-mono text-xs">
                  <thead className="border-b border-border/70 text-[10px] uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Time</th>
                      <th className="px-3 py-2">Pair</th>
                      <th className="px-3 py-2">Side</th>
                      <th className="px-3 py-2 text-right">Price</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Quote (USDT)</th>
                      <th className="px-3 py-2 text-right">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {myTrades.map((t) => (
                      <tr key={t.id} className="hover:bg-accent/40">
                        <td className="px-3 py-2 text-muted-foreground">
                          {formatDisplayDateTime(t.createdAt, displayTimezone)}
                        </td>
                        <td className="px-3 py-2 font-semibold">{t.symbol}</td>
                        <td
                          className={cn(
                            "px-3 py-2 font-semibold",
                            t.takerSide === "BUY"
                              ? "text-emerald-500"
                              : "text-rose-500",
                          )}
                        >
                          {t.takerSide}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatFinancial(t.price, 4, {
                            trimTrailingZeros: true,
                          })}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatFinancial(t.quantity, 6, {
                            trimTrailingZeros: true,
                          })}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatFinancial(t.quoteAmount, 2)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px]">
                            {t.isSimulatedLiquidity ? "SIM" : "P2P"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}

function OrdersTable({
  rows,
  showCancel,
  cancellingId,
  timezone,
  onCancel,
  emptyMessage,
}: {
  rows: Order[];
  showCancel: boolean;
  cancellingId: number | null;
  timezone: DisplayTimezone;
  onCancel: (id: number) => void;
  emptyMessage: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-muted-foreground">
        {emptyMessage}
      </div>
    );
  }

  return (
    <table className="w-full text-left font-mono text-xs">
      <thead className="border-b border-border/70 text-[10px] uppercase text-muted-foreground">
        <tr>
          <th className="px-3 py-2">ID</th>
          <th className="px-3 py-2">Pair</th>
          <th className="px-3 py-2">Type / Side</th>
          <th className="px-3 py-2 text-right">Price</th>
          <th className="px-3 py-2 text-right">Filled / Qty</th>
          <th className="px-3 py-2">Status</th>
          <th className="px-3 py-2">Time</th>
          {showCancel && <th className="px-3 py-2 text-right">Action</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-border/50">
        {rows.map((ord) => (
          <tr key={ord.id} className="hover:bg-accent/40">
            <td className="px-3 py-2 text-muted-foreground">#{ord.id}</td>
            <td className="px-3 py-2 font-semibold">{ord.symbol}</td>
            <td className="px-3 py-2">
              <span className="mr-1.5 text-muted-foreground">{ord.type}</span>
              <span
                className={cn(
                  "font-semibold",
                  ord.side === "BUY" ? "text-emerald-500" : "text-rose-500",
                )}
              >
                {ord.side}
              </span>
            </td>
            <td className="px-3 py-2 text-right">
              {formatFinancial(ord.price, 4, { trimTrailingZeros: true })}
            </td>
            <td className="px-3 py-2 text-right">
              {formatFinancial(ord.filledQuantity, 6, {
                trimTrailingZeros: true,
              })}{" "}
              / {formatFinancial(ord.quantity, 6, { trimTrailingZeros: true })}
            </td>
            <td className="px-3 py-2">
              <span
                className={cn(
                  "inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium",
                  STATUS_BADGE[ord.status],
                )}
                title={ord.rejectReason ?? undefined}
              >
                {ord.status}
              </span>
            </td>
            <td className="px-3 py-2 text-muted-foreground">
              {formatDisplayTime(ord.createdAt, timezone)}
            </td>
            {showCancel && (
              <td className="px-3 py-2 text-right">
                {(ord.status === "PENDING" ||
                  ord.status === "PARTIALLY_FILLED") && (
                  <Button
                    type="button"
                    variant="outline"
                    color="error"
                    size="sm"
                    loading={cancellingId === ord.id}
                    onClick={() => onCancel(ord.id)}
                    className="h-6 px-2 text-[11px]"
                  >
                    <X className="h-3 w-3" />
                    <span>Cancel</span>
                  </Button>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

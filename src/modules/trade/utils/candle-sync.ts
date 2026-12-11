import BigNumber from "bignumber.js";
import { toBigNumber } from "@/lib/utils/financial";
import type { Candlestick, MarketTick } from "@/types/trading";

/**
 * Optimistic Tick Patch (Hybrid Tick + Kline Sync):
 * - Đồng bộ ngay giá `close` và râu nến `high`/`low` theo luồng `@trade` (~50ms)
 *   trong lúc chờ gói `@kline` chính chủ (~1–2s) ghi đè chuẩn hóa lại toàn bộ OHLCV.
 * - Tuyệt đối không mở nến mới bằng đồng hồ client và không tự cộng dồn `volume`.
 */
export function applyOptimisticTickToCandle(
  activeCandle: Candlestick | null,
  tick: MarketTick | null | undefined,
): Candlestick | null {
  if (!activeCandle || !tick) return null;
  if (activeCandle.isClosed) return null;
  if (activeCandle.symbol.toUpperCase() !== tick.symbol.toUpperCase()) {
    return null;
  }
  if (
    tick.timestamp < activeCandle.openTime ||
    tick.timestamp > activeCandle.closeTime
  ) {
    return null;
  }

  const tickPx = toBigNumber(tick.price);
  if (!tickPx.isFinite() || tickPx.isLessThanOrEqualTo(0)) {
    return null;
  }

  const nextHigh = BigNumber.max(toBigNumber(activeCandle.high), tickPx);
  const nextLow = BigNumber.min(toBigNumber(activeCandle.low), tickPx);

  return {
    ...activeCandle,
    high: nextHigh.toFixed(),
    low: nextLow.toFixed(),
    close: tick.price,
  };
}

/**
 * Gộp 2 mảng nến (ví dụ prepend lịch sử cũ vào đầu mảng hiện tại):
 * - Dedupe theo `openTime` (ưu tiên phần tử trong `preferred` khi trùng).
 * - Sắp xếp tăng dần theo `openTime`.
 * - Trả về cả mảng đã gộp lẫn số lượng cây nến MỚI được chèn thêm bên trái để giữ nguyên viewport.
 */
export function mergeHistoricalCandles(
  older: Candlestick[],
  current: Candlestick[],
): { merged: Candlestick[]; addedCount: number } {
  const byOpenTime = new Map<number, Candlestick>();
  for (const c of older) {
    byOpenTime.set(c.openTime, c);
  }
  for (const c of current) {
    byOpenTime.set(c.openTime, c);
  }

  const merged = Array.from(byOpenTime.values()).sort(
    (a, b) => a.openTime - b.openTime,
  );
  return {
    merged,
    addedCount: Math.max(0, merged.length - current.length),
  };
}


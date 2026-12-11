import {
  formatChartCrosshairTime,
  formatChartTickMark,
  formatDisplayDateTime,
  formatDisplayTime,
} from "@/lib/utils/datetime";
import {
  divideFinancial,
  formatFinancial,
  isPositiveFinancial,
  multiplyFinancial,
} from "@/lib/utils/financial";
import { generateOrderIdempotencyKey } from "@/services/fintrade/order.api";
import useBoundStore from "@/stores";

describe("FinTrade FE Core (Financial Math, Idempotency & Store)", () => {
  afterEach(() => {
    useBoundStore.getState().resetUserSlice();
  });

  it("computes financial math without IEEE 754 float drift", () => {
    expect(multiplyFinancial("0.1", "0.2", 8)).toBe("0.02000000");
    expect(multiplyFinancial("94250.55", "0.12345", 8)).toBe("11635.23039750");
    expect(divideFinancial("1000", "3", 6)).toBe("333.333333");
    expect(divideFinancial("1000", "0", 4)).toBe("0.0000");
    expect(formatFinancial("12345.6789", 2)).toBe("12,345.67");
    expect(formatFinancial("150.50000000", 4, { trimTrailingZeros: true, showSign: true })).toBe("+150.5");
    expect(isPositiveFinancial("0.00000001")).toBe(true);
    expect(isPositiveFinancial("0")).toBe(false);
  });

  it("generates unique idempotency keys <= 64 chars", () => {
    const k1 = generateOrderIdempotencyKey();
    const k2 = generateOrderIdempotencyKey();
    expect(k1).not.toBe(k2);
    expect(k1.length).toBeLessThanOrEqual(64);
    expect(k1.startsWith("ord-")).toBe(true);
  });

  it("enforces monotonic timestamp guard in market store upsertTick", () => {
    const { upsertTick } = useBoundStore.getState();
    upsertTick({
      symbol: "BTCUSDT",
      price: "95200.00",
      quantity: "0.1",
      timestamp: 2000,
      tradeId: "t1",
      isBuyerMaker: false,
    });
    // Older tick must NOT overwrite newer tick
    upsertTick({
      symbol: "BTCUSDT",
      price: "94900.00",
      quantity: "0.2",
      timestamp: 1500,
      tradeId: "t0",
      isBuyerMaker: true,
    });
    expect(useBoundStore.getState().tickers.BTCUSDT.price).toBe("95200.00");

    // Newer tick updates cleanly
    upsertTick({
      symbol: "BTCUSDT",
      price: "95300.00",
      quantity: "0.3",
      timestamp: 2500,
      tradeId: "t2",
      isBuyerMaker: false,
    });
    expect(useBoundStore.getState().tickers.BTCUSDT.price).toBe("95300.00");
  });

  it("manages user session cleanly in Zustand store", () => {
    useBoundStore.getState().setSession("jwt-token-123", {
      id: 1,
      username: "admin",
    });
    expect(useBoundStore.getState().isAuthenticated).toBe(true);
    expect(useBoundStore.getState().userDetail?.username).toBe("admin");

    useBoundStore.getState().logout();
    expect(useBoundStore.getState().isAuthenticated).toBe(false);
    expect(useBoundStore.getState().userDetail).toBeNull();
  });

  it("formats chart & UI timestamps consistently between Asia/Ho_Chi_Minh (UTC+7) and UTC", () => {
    const iso = "2026-12-11T07:05:30.000Z";
    const unixSec = Math.floor(Date.parse(iso) / 1000);

    expect(formatDisplayTime(iso, "Asia/Ho_Chi_Minh")).toBe("14:05:30");
    expect(formatDisplayTime(iso, "UTC")).toBe("07:05:30");
    expect(formatDisplayDateTime(iso, "Asia/Ho_Chi_Minh")).toBe(
      "2026-12-11 14:05:30",
    );
    expect(formatDisplayDateTime(iso, "UTC")).toBe("2026-12-11 07:05:30");

    // Chart crosshair time formatting
    expect(formatChartCrosshairTime(unixSec, "Asia/Ho_Chi_Minh", "5m")).toBe(
      "2026-12-11 14:05",
    );
    expect(formatChartCrosshairTime(unixSec, "UTC", "5m")).toBe(
      "2026-12-11 07:05",
    );
    expect(formatChartCrosshairTime(unixSec, "Asia/Ho_Chi_Minh", "1s")).toBe(
      "2026-12-11 14:05:30",
    );

    // Daily candle at 00:00 UTC -> 07:00 VN
    const dailySec = Math.floor(Date.parse("2026-12-11T00:00:00.000Z") / 1000);
    expect(formatChartCrosshairTime(dailySec, "UTC", "1d")).toBe("2026-12-11");
    expect(formatChartCrosshairTime(dailySec, "Asia/Ho_Chi_Minh", "1d")).toBe(
      "2026-12-11 07:00",
    );

    // TickMarkType formatting (Year=0, Month=1, Day=2, Time=3, TimeWithSeconds=4)
    expect(formatChartTickMark(unixSec, 0, "Asia/Ho_Chi_Minh")).toBe("2026");
    expect(formatChartTickMark(unixSec, 1, "Asia/Ho_Chi_Minh")).toBe("12/2026");
    expect(formatChartTickMark(unixSec, 2, "Asia/Ho_Chi_Minh")).toBe("11/12");
    expect(formatChartTickMark(unixSec, 3, "Asia/Ho_Chi_Minh")).toBe("14:05");
    expect(formatChartTickMark(unixSec, 3, "UTC")).toBe("07:05");
    expect(formatChartTickMark(unixSec, 4, "Asia/Ho_Chi_Minh")).toBe("14:05:30");
  });
});

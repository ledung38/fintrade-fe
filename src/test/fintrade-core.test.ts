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
});

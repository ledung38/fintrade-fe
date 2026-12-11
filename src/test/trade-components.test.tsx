import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MarketsExplorer } from "@/modules/markets/MarketsExplorer";
import {
  applyOptimisticTickToCandle,
  mergeHistoricalCandles,
} from "@/modules/trade/utils/candle-sync";
import { OrderBookPanel } from "@/modules/trade/components/OrderBookPanel";
import { OrderFormPanel } from "@/modules/trade/components/OrderFormPanel";
import { marketApi, orderApi } from "@/services/fintrade";
import useBoundStore from "@/stores";

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

describe("FinTrade FE-2 Trade & Markets Components", () => {
  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
    useBoundStore.setState({
      symbols: [],
      tickers: {},
      universes: {},
    });
  });

  describe("OrderBookPanel", () => {
    it("renders asks, bids, cumulative totals and triggers onSelectPrice on click", () => {
      const onSelectPrice = jest.fn();
      render(
        <OrderBookPanel
          depth={{
            symbol: "BTCUSDT",
            asks: [
              { price: "95100.00", quantity: "0.50000", orderCount: 1 },
              { price: "95200.00", quantity: "1.25000", orderCount: 2 },
            ],
            bids: [
              { price: "95000.00", quantity: "0.80000", orderCount: 1 },
              { price: "94900.00", quantity: "1.20000", orderCount: 3 },
            ],
            timestamp: 1700000000000,
          }}
          markPrice="95050.00"
          priceDecimals={2}
          quantityDecimals={5}
          baseCurrency="BTC"
          quoteCurrency="USDT"
          onSelectPrice={onSelectPrice}
        />,
      );

      expect(screen.getByText("95,050.00")).toBeInTheDocument();
      // Cumulative total for 2nd ask level: 0.5 + 1.25 = 1.75000
      expect(screen.getByText("1.75000")).toBeInTheDocument();
      // Cumulative total for 2nd bid level: 0.8 + 1.2 = 2.00000
      expect(screen.getByText("2.00000")).toBeInTheDocument();

      fireEvent.click(screen.getByText("95,100.00"));
      expect(onSelectPrice).toHaveBeenCalledWith("95100.00");

      fireEvent.click(screen.getByText("95,000.00"));
      expect(onSelectPrice).toHaveBeenCalledWith("95000.00");
    });

    it("highlights internal levels in Binance + Int mode and filters cleanly in Internal mode", () => {
      const onChangeSource = jest.fn();
      const mergedDepth = {
        symbol: "BTCUSDT",
        source: "merged" as const,
        asks: [
          {
            price: "95100.00",
            quantity: "2.50000",
            orderCount: 1,
            internalQuantity: "0.50000",
            externalQuantity: "2.00000",
          },
          {
            price: "95200.00",
            quantity: "4.00000",
            orderCount: 0,
            internalQuantity: "0.00000",
            externalQuantity: "4.00000",
          },
        ],
        bids: [
          {
            price: "95000.00",
            quantity: "3.00000",
            orderCount: 0,
            internalQuantity: "0.00000",
            externalQuantity: "3.00000",
          },
        ],
        timestamp: 1700000000000,
      };

      const { rerender } = render(
        <OrderBookPanel
          depth={mergedDepth}
          markPrice="95050.00"
          priceDecimals={2}
          quantityDecimals={5}
          baseCurrency="BTC"
          quoteCurrency="USDT"
          source="merged"
          onChangeSource={onChangeSource}
          onSelectPrice={jest.fn()}
        />,
      );

      // Merged shows both Binance + Internal levels and marks internal row with dot
      expect(screen.getByText("95,200.00")).toBeInTheDocument();
      expect(screen.getByLabelText("Internal order level")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Internal" }));
      expect(onChangeSource).toHaveBeenCalledWith("internal");

      // Re-render in internal mode: only 95,100.00 (qty 0.50000) remains
      rerender(
        <OrderBookPanel
          depth={mergedDepth}
          markPrice="95050.00"
          priceDecimals={2}
          quantityDecimals={5}
          baseCurrency="BTC"
          quoteCurrency="USDT"
          source="internal"
          onChangeSource={onChangeSource}
          onSelectPrice={jest.fn()}
        />,
      );

      expect(screen.queryByText("95,200.00")).not.toBeInTheDocument();
      expect(screen.getByText("95,100.00")).toBeInTheDocument();
      expect(screen.getAllByText("0.50000")).toHaveLength(2); // size + cumulative total
      expect(screen.getByText("Chưa có lệnh mua nội bộ")).toBeInTheDocument();
    });
  });

  describe("OrderFormPanel", () => {
    it("computes % preset quantity with BigNumber.js and submits order with Idempotency-Key", async () => {
      const createOrderSpy = jest.spyOn(orderApi, "createOrder").mockResolvedValue({
        order: {
          id: 42,
          userId: 1,
          symbol: "BTCUSDT",
          side: "BUY",
          type: "LIMIT",
          status: "PENDING",
          price: "50000.00000000",
          quantity: "0.10000000",
          filledQuantity: "0.00000000",
          lockedCurrency: "USDT",
          lockedAmount: "5000.00000000",
          rejectReason: null,
          idempotencyKey: "ord-test",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        idempotentReplay: false,
      });
      const onOrderCreated = jest.fn();

      render(
        <OrderFormPanel
          symbol="BTCUSDT"
          baseCurrency="BTC"
          quoteCurrency="USDT"
          priceDecimals={2}
          quantityDecimals={5}
          markPrice="50000.00"
          externalPrice={null}
          balances={[
            {
              id: 1,
              currency: "USDT",
              availableBalance: "10000.00000000",
              lockedBalance: "0.00000000",
              totalBalance: "10000.00000000",
              updatedAt: new Date().toISOString(),
            },
            {
              id: 2,
              currency: "BTC",
              availableBalance: "1.50000000",
              lockedBalance: "0.00000000",
              totalBalance: "1.50000000",
              updatedAt: new Date().toISOString(),
            },
          ]}
          isAuthenticated={true}
          onOrderCreated={onOrderCreated}
        />,
      );

      // Click 50% preset: 10,000 * 50% / 50,000 = 0.10000 BTC
      fireEvent.click(screen.getByRole("button", { name: "50%" }));
      const inputs = screen.getAllByRole("textbox");
      expect(inputs[0]).toHaveValue("50000.00");
      expect(inputs[1]).toHaveValue("0.10000");

      // Estimated total should be 5,000.00 USDT
      expect(screen.getByText("5,000.00 USDT")).toBeInTheDocument();

      // Submit order (the submit button has type="submit" & text "Buy BTC")
      const submitBtn = screen
        .getAllByRole("button", { name: "Buy BTC" })
        .find((el) => el.getAttribute("type") === "submit");
      expect(submitBtn).toBeDefined();
      fireEvent.click(submitBtn!);

      await waitFor(() => {
        expect(createOrderSpy).toHaveBeenCalledTimes(1);
      });

      const [payload, idempotencyKey] = createOrderSpy.mock.calls[0];
      expect(payload).toEqual({
        symbol: "BTCUSDT",
        side: "BUY",
        type: "LIMIT",
        price: "50000.00000000",
        quantity: "0.10000000",
      });
      expect(idempotencyKey).toMatch(/^ord-/);
      expect(onOrderCreated).toHaveBeenCalledTimes(1);
    });

    it("renders login CTA when unauthenticated", () => {
      render(
        <OrderFormPanel
          symbol="BTCUSDT"
          baseCurrency="BTC"
          quoteCurrency="USDT"
          priceDecimals={2}
          quantityDecimals={5}
          markPrice="95000.00"
          externalPrice={null}
          balances={[]}
          isAuthenticated={false}
          onOrderCreated={jest.fn()}
        />,
      );

      expect(screen.getByText("Đăng nhập để giao dịch")).toBeInTheDocument();
    });
  });

  describe("MarketsExplorer", () => {
    it("loads universe snapshots, preserves tier order, and filters by search", async () => {
      jest.spyOn(marketApi, "getSymbols").mockResolvedValue([
        {
          symbol: "BTCUSDT",
          baseCurrency: "BTC",
          quoteCurrency: "USDT",
          priceDecimals: 2,
          quantityDecimals: 5,
        },
        {
          symbol: "SOLUSDT",
          baseCurrency: "SOL",
          quoteCurrency: "USDT",
          priceDecimals: 2,
          quantityDecimals: 2,
        },
        {
          symbol: "ZECUSDT",
          baseCurrency: "ZEC",
          quoteCurrency: "USDT",
          priceDecimals: 2,
          quantityDecimals: 3,
        },
      ]);
      jest.spyOn(marketApi, "getAllTickers").mockResolvedValue({
        BTCUSDT: {
          symbol: "BTCUSDT",
          price: "95200.50",
          quantity: "1",
          timestamp: Date.now(),
          tradeId: "1",
          isBuyerMaker: false,
        },
        SOLUSDT: {
          symbol: "SOLUSDT",
          price: "198.25",
          quantity: "5",
          timestamp: Date.now(),
          tradeId: "2",
          isBuyerMaker: false,
        },
      });
      jest.spyOn(marketApi, "getAllUniverses").mockResolvedValue({
        TOP30: {
          universeName: "TOP30",
          marketMode: "SPOT",
          snapshotDate: "2026-12-09",
          count: 2,
          minAdv: "5000000",
          symbols: ["SOLUSDT", "BTCUSDT"],
        },
      });

      render(<MarketsExplorer />);

      await waitFor(() => {
        expect(screen.getByText("95,200.50")).toBeInTheDocument();
      });

      // ZECUSDT is not in TOP30 snapshot so should not be shown initially
      expect(screen.queryByText("ZEC")).not.toBeInTheDocument();
      expect(screen.getByText("SOL")).toBeInTheDocument();
      expect(screen.getByText("BTC")).toBeInTheDocument();

      // Search filter
      fireEvent.change(
        screen.getByPlaceholderText("Lọc symbol (BTC, SOL, ZEC...)"),
        { target: { value: "SOL" } },
      );
      expect(screen.getByText("SOL")).toBeInTheDocument();
      expect(screen.queryByText("BTC")).not.toBeInTheDocument();

      // Switch to Exchange Spot & clear search -> ZEC appears
      fireEvent.change(
        screen.getByPlaceholderText("Lọc symbol (BTC, SOL, ZEC...)"),
        { target: { value: "" } },
      );
      fireEvent.click(screen.getByRole("button", { name: /Exchange Spot/i }));
      expect(screen.getByText("ZEC")).toBeInTheDocument();
    });
  });

  describe("applyOptimisticTickToCandle (Hybrid Tick + Kline Sync)", () => {
    const baseOpenCandle = {
      symbol: "BTCUSDT",
      interval: "1m" as const,
      openTime: 1700000040000,
      closeTime: 1700000099999,
      open: "95000.00",
      high: "95100.00",
      low: "94950.00",
      close: "95050.00",
      volume: "12.50000",
      tradesCount: 40,
      isClosed: false,
    };

    it("updates close and expands high/low using BigNumber without mutating open or volume", () => {
      const higher = applyOptimisticTickToCandle(baseOpenCandle, {
        symbol: "BTCUSDT",
        price: "95220.55",
        quantity: "0.25",
        timestamp: 1700000065000,
        tradeId: "t1",
        isBuyerMaker: false,
      });

      expect(higher).not.toBeNull();
      expect(higher?.close).toBe("95220.55");
      expect(higher?.high).toBe("95220.55");
      expect(higher?.low).toBe("94950");
      expect(higher?.open).toBe("95000.00");
      expect(higher?.volume).toBe("12.50000");

      const lower = applyOptimisticTickToCandle(higher, {
        symbol: "BTCUSDT",
        price: "94880.10",
        quantity: "0.10",
        timestamp: 1700000070000,
        tradeId: "t2",
        isBuyerMaker: true,
      });

      expect(lower?.close).toBe("94880.10");
      expect(lower?.high).toBe("95220.55");
      expect(lower?.low).toBe("94880.1");
    });

    it("rejects ticks on closed candles, out-of-window timestamps, or mismatched symbols", () => {
      expect(
        applyOptimisticTickToCandle(
          { ...baseOpenCandle, isClosed: true },
          {
            symbol: "BTCUSDT",
            price: "95300.00",
            quantity: "0.1",
            timestamp: 1700000065000,
            tradeId: "t3",
            isBuyerMaker: false,
          },
        ),
      ).toBeNull();

      // Past closeTime -> must wait for authoritative @kline to open next bar
      expect(
        applyOptimisticTickToCandle(baseOpenCandle, {
          symbol: "BTCUSDT",
          price: "95300.00",
          quantity: "0.1",
          timestamp: 1700000100000,
          tradeId: "t4",
          isBuyerMaker: false,
        }),
      ).toBeNull();

      // Symbol mismatch
      expect(
        applyOptimisticTickToCandle(baseOpenCandle, {
          symbol: "ETHUSDT",
          price: "3500.00",
          quantity: "1",
          timestamp: 1700000065000,
          tradeId: "t5",
          isBuyerMaker: false,
        }),
      ).toBeNull();
    });
  });

  describe("mergeHistoricalCandles (Infinite Scroll Prepend)", () => {
    const makeBar = (openTime: number, close: string) => ({
      symbol: "ZECUSDT",
      interval: "1h" as const,
      openTime,
      closeTime: openTime + 3600000 - 1,
      open: close,
      high: close,
      low: close,
      close,
      volume: "10",
      tradesCount: 5,
      isClosed: true,
    });

    it("prepends older bars sorted ascending, dedupes overlapping openTime, and reports exact addedCount", () => {
      const current = [makeBar(3000, "45.00"), makeBar(4000, "46.00")];
      const older = [
        makeBar(1000, "42.00"),
        makeBar(2000, "43.00"),
        makeBar(3000, "44.99"), // overlap: current must win
      ];

      const { merged, addedCount } = mergeHistoricalCandles(older, current);
      expect(addedCount).toBe(2);
      expect(merged.map((c) => c.openTime)).toEqual([1000, 2000, 3000, 4000]);
      expect(merged[2].close).toBe("45.00");
    });
  });
});

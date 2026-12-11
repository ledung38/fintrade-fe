import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { BotsDashboard } from "@/modules/bots/BotsDashboard";
import { BotPositionsDrawer } from "@/modules/bots/components/BotPositionsDrawer";
import { CreateBotDialog } from "@/modules/bots/components/CreateBotDialog";
import {
  botApi,
  exchangeApi,
  marketApi,
  orderApi,
  realtimeApi,
} from "@/services/fintrade";
import type { BotConfig } from "@/types/trading";

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

const MOCK_PORTFOLIO_BOT: BotConfig = {
  id: 10,
  userId: 1,
  botType: "PORTFOLIO_REBALANCE",
  symbol: "TOP30",
  name: "Combo Spot TOP30 1h",
  marketMode: "SPOT",
  leverage: 1,
  parameters: {
    strategyCode: "combo_spot_v1",
    universe: "TOP30",
    candleInterval: "1h",
    budgetUsdt: "10000.00000000",
    turnoverDeadbandPct: "0.02",
  },
  isActive: true,
  realizedPnl: "125.45000000",
  totalTradesCount: 18,
  lastSignal: "REBALANCE_OK",
  lastRunAt: "2026-12-10T03:00:00.000Z",
  createdAt: "2026-12-10T01:00:00.000Z",
  updatedAt: "2026-12-10T03:00:00.000Z",
};

const MOCK_GRID_BOT: BotConfig = {
  id: 11,
  userId: 1,
  botType: "GRID_TRADING",
  symbol: "BTCUSDT",
  name: "BTC Spot Grid",
  marketMode: "SPOT",
  leverage: 1,
  parameters: {
    lowerPrice: "90000.00000000",
    upperPrice: "100000.00000000",
    gridLevels: 5,
    quantityPerGrid: "0.01000000",
  },
  isActive: false,
  realizedPnl: "-25.15000000",
  totalTradesCount: 4,
  lastSignal: null,
  lastRunAt: null,
  createdAt: "2026-12-10T02:00:00.000Z",
  updatedAt: "2026-12-10T02:00:00.000Z",
};

describe("FinTrade FE-3 Bots, Isolated Positions & Pipeline Health", () => {
  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  describe("BotsDashboard", () => {
    it("loads bots, aggregates BigNumber PnL, toggles lifecycle, and shows Pipeline Health", async () => {
      jest
        .spyOn(botApi, "getUserBots")
        .mockResolvedValue([MOCK_PORTFOLIO_BOT, MOCK_GRID_BOT]);
      jest.spyOn(botApi, "getSignalPipelineStatus").mockResolvedValue({
        activeAlphaBots: 1,
        totalSignalsReceived: 40,
        totalOrdersTriggered: 12,
        totalSkippedStale: 0,
        totalSkippedDuplicate: 1,
        totalSkippedNoMatch: 2,
        totalOrderErrors: 0,
        lastSignalId: "ALPHA_01:BTCUSDT:5m:1700",
        lastSignalLatencyMs: 14,
        lastQueueLagMs: 5,
        rebalance: {
          activePortfolioBots: 1,
          totalRebalancesReceived: 8,
          totalRebalancesExecuted: 7,
          totalSellOrdersTriggered: 11,
          totalBuyOrdersTriggered: 14,
          totalSkippedStale: 0,
          totalSkippedDuplicate: 1,
          totalSkippedDeadband: 5,
          totalSkippedMinNotional: 2,
          totalSkippedNoMatch: 0,
          totalOrderErrors: 0,
          lastRebalanceId: "combo_spot_v1:TOP30:1h:1700",
          lastRebalanceLatencyMs: 28,
          lastQueueLagMs: 7,
        },
      });
      jest.spyOn(marketApi, "getPipelineStatus").mockRejectedValue(new Error("offline"));
      jest.spyOn(realtimeApi, "getStatus").mockRejectedValue(new Error("offline"));
      jest.spyOn(orderApi, "getQueueStatus").mockRejectedValue(new Error("offline"));

      const stopSpy = jest.spyOn(botApi, "stopBot").mockResolvedValue({
        ...MOCK_PORTFOLIO_BOT,
        isActive: false,
      });

      render(<BotsDashboard />);

      await waitFor(() => {
        expect(screen.getByText("Combo Spot TOP30 1h")).toBeInTheDocument();
      });

      // Cumulative Realized PnL: 125.45 + (-25.15) = +100.30 USDT
      expect(screen.getByText("+100.30 USDT")).toBeInTheDocument();
      expect(screen.getByText("BTC Spot Grid")).toBeInTheDocument();

      // Stop running portfolio bot
      fireEvent.click(screen.getByRole("button", { name: "Stop" }));
      await waitFor(() => {
        expect(stopSpy).toHaveBeenCalledWith(10);
      });

      // Switch to Pipeline Health tab
      fireEvent.click(screen.getByRole("button", { name: /Pipeline Health/i }));
      expect(screen.getByText("trading.rebalance")).toBeInTheDocument();
      expect(screen.getByText("11 SELL • 14 BUY")).toBeInTheDocument();
      expect(
        screen.getByText("combo_spot_v1:TOP30:1h:1700"),
      ).toBeInTheDocument();
    });
  });

  describe("BotPositionsDrawer", () => {
    it("renders isolated bot_position rows and sums Market Value & Unrealized PnL via BigNumber.js", async () => {
      jest.spyOn(botApi, "getBotPositions").mockResolvedValue([
        {
          id: 1,
          botId: 10,
          symbol: "BTCUSDT",
          marketMode: "SPOT",
          positionSide: "LONG",
          quantity: "0.05000000",
          avgEntryPrice: "94000.00000000",
          markPrice: "96000.00000000",
          marketValueUsdt: "4800.00000000",
          unrealizedPnl: "100.10000000",
          leverage: 1,
          marginMode: "ISOLATED",
          isolatedMargin: "0.00000000",
          liquidationPrice: null,
          updatedAt: "2026-12-10T03:00:00.000Z",
        },
        {
          id: 2,
          botId: 10,
          symbol: "SOLUSDT",
          marketMode: "SPOT",
          positionSide: "LONG",
          quantity: "10.00000000",
          avgEntryPrice: "200.00000000",
          markPrice: "198.00000000",
          marketValueUsdt: "1980.00000000",
          unrealizedPnl: "-20.00000000",
          leverage: 1,
          marginMode: "ISOLATED",
          isolatedMargin: "0.00000000",
          liquidationPrice: null,
          updatedAt: "2026-12-10T03:00:00.000Z",
        },
      ]);

      render(
        <BotPositionsDrawer bot={MOCK_PORTFOLIO_BOT} onClose={jest.fn()} />,
      );

      await waitFor(() => {
        expect(screen.getByText("BTCUSDT")).toBeInTheDocument();
      });

      expect(screen.getByText("SOLUSDT")).toBeInTheDocument();
      // Total Market Value: 4800 + 1980 = $6,780.00
      expect(screen.getByText("$6,780.00")).toBeInTheDocument();
      // Total Unrealized PnL: 100.10 + (-20.00) = +80.10 USDT
      expect(screen.getByText("+80.10 USDT")).toBeInTheDocument();
    });
  });

  describe("CreateBotDialog", () => {
    it("submits PORTFOLIO_REBALANCE config with BigNumber 8-decimal parameters", async () => {
      jest.spyOn(exchangeApi, "listCredentials").mockResolvedValue([]);
      const createSpy = jest
        .spyOn(botApi, "createBot")
        .mockResolvedValue(MOCK_PORTFOLIO_BOT);
      const onCreated = jest.fn();
      const onOpenChange = jest.fn();

      render(
        <CreateBotDialog
          open={true}
          onOpenChange={onOpenChange}
          onCreated={onCreated}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Tạo Bot" }));

      await waitFor(() => {
        expect(createSpy).toHaveBeenCalledTimes(1);
      });

      expect(createSpy).toHaveBeenCalledWith({
        name: "Combo Spot TOP30 1h",
        botType: "PORTFOLIO_REBALANCE",
        symbol: "TOP30",
        marketMode: "SPOT",
        leverage: 1,
        autoStart: false,
        parameters: {
          strategyCode: "combo_spot_v1",
          universe: "TOP30",
          candleInterval: "1h",
          budgetUsdt: "10000.00000000",
          minNotionalUsdt: "10.00000000",
          turnoverDeadbandPct: "0.02",
        },
      });
      expect(onCreated).toHaveBeenCalledWith(MOCK_PORTFOLIO_BOT);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });
});

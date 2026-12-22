import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { BotsDashboard } from "@/modules/bots/BotsDashboard";
import { BotMarketplacePanel } from "@/modules/bots/components/BotMarketplacePanel";
import { BotPositionsDrawer } from "@/modules/bots/components/BotPositionsDrawer";
import { normalizeLineData } from "@/modules/bots/components/BotProfitChart";
import { CopyBotAgentDialog } from "@/modules/bots/components/CopyBotAgentDialog";
import { CreateBotDialog } from "@/modules/bots/components/CreateBotDialog";
import { MultiBotComparePanel } from "@/modules/bots/components/MultiBotComparePanel";
import {
  appendLiveEquityPoint,
  applyBotStatusWsEvent,
  computeLiveBotMtmPoint,
} from "@/modules/bots/utils/bot-live-mtm";
import {
  botAgentApi,
  botApi,
  exchangeApi,
  marketApi,
  orderApi,
  realtimeApi,
} from "@/services/fintrade";
import { centrifugoClient } from "@/services/realtime/centrifugo-client";
import useBoundStore from "@/stores";
import type {
  BotAgentSummary,
  BotConfig,
  PersonalChannelEvent,
} from "@/types/trading";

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
    useBoundStore.getState().resetUserSlice();
    useBoundStore.setState({ tickers: {} });
  });

  describe("BotsDashboard", () => {
    it("loads bots, aggregates BigNumber PnL, toggles lifecycle, and shows Pipeline Health", async () => {
      jest
        .spyOn(botApi, "getUserBots")
        .mockResolvedValue([MOCK_PORTFOLIO_BOT, MOCK_GRID_BOT]);
      jest.spyOn(botAgentApi, "listAgents").mockResolvedValue([]);
      jest.spyOn(botApi, "getSignalPipelineStatus").mockResolvedValue({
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

    it("switches to Trades & Self-Audit tab and verifies deterministic trade replay", async () => {
      jest.spyOn(botApi, "getBotPositions").mockResolvedValue([]);
      jest.spyOn(botApi, "getBotTrades").mockResolvedValue([
        {
          id: 501,
          symbol: "BTCUSDT",
          buyOrderId: 10,
          sellOrderId: null,
          buyerId: 1,
          sellerId: null,
          botId: 10,
          price: "95000.00000000",
          quantity: "0.10000000",
          quoteAmount: "9500.00000000",
          takerSide: "BUY",
          isSimulatedLiquidity: true,
          createdAt: "2026-12-10T03:00:00.000Z",
        },
      ]);
      const auditSpy = jest.spyOn(botApi, "auditBot").mockResolvedValue({
        botId: 10,
        botName: "Combo Spot TOP30 1h",
        executionMode: "PAPER",
        isConsistent: true,
        storedRealizedPnl: "125.45000000",
        replayedRealizedPnl: "125.45000000",
        diffRealizedPnl: "0.00000000",
        totalFeesPaid: "9.50000000",
        totalTradesAudited: 1,
        positionsAudit: [
          {
            symbol: "BTCUSDT",
            replayedQuantity: "0.10000000",
            storedQuantity: "0.10000000",
            diffQuantity: "0.00000000",
            replayedAvgEntryPrice: "95000.00000000",
            storedAvgEntryPrice: "95000.00000000",
            isConsistent: true,
          },
        ],
        auditedAt: "2026-12-10T03:05:00.000Z",
      });

      render(
        <BotPositionsDrawer
          bot={MOCK_PORTFOLIO_BOT}
          initialTab="AUDIT"
          onClose={jest.fn()}
        />,
      );

      await waitFor(() => {
        expect(screen.getByText("$9,500.00")).toBeInTheDocument();
      });

      fireEvent.click(
        screen.getByRole("button", { name: /Run Bot Self-Audit/i }),
      );

      await waitFor(() => {
        expect(auditSpy).toHaveBeenCalledWith(10);
      });
      expect(
        screen.getByText(/CONSISTENT — Profit & vị thế khớp 100%/i),
      ).toBeInTheDocument();
      expect(screen.getByText("1 trades replayed")).toBeInTheDocument();
    });

    it("renders Profit Chart & Quant Metrics when opened on CHART tab", async () => {
      jest.spyOn(botApi, "getBotEquityHistory").mockResolvedValue({
        botId: 10,
        botName: "Combo Spot TOP30 1h",
        botType: "PORTFOLIO_REBALANCE",
        executionMode: "PAPER",
        range: "7d",
        points: [
          {
            timestamp: 1_700_000_000_000,
            equityUsdt: "10000.00000000",
            realizedPnl: "0.00000000",
            unrealizedPnl: "0.00000000",
            totalPnl: "0.00000000",
            roiPct: "0.000000",
          },
          {
            timestamp: 1_700_003_600_000,
            equityUsdt: "11250.00000000",
            realizedPnl: "1250.00000000",
            unrealizedPnl: "0.00000000",
            totalPnl: "1250.00000000",
            roiPct: "12.500000",
          },
        ],
        benchmark: [],
        metrics: {
          initialCapitalUsdt: "10000.00000000",
          latestEquityUsdt: "11250.00000000",
          latestTotalPnl: "1250.00000000",
          latestRoiPct: "12.500000",
          peakEquityUsdt: "11500.00000000",
          maxDrawdownPct: "4.200000",
          snapshotCount: 2,
        },
      });

      render(
        <BotPositionsDrawer
          bot={MOCK_PORTFOLIO_BOT}
          initialTab="CHART"
          onClose={jest.fn()}
        />,
      );

      await waitFor(() => {
        expect(screen.getByText("+1,250.00 USDT")).toBeInTheDocument();
      });
      expect(screen.getByText("+12.50%")).toBeInTheDocument();
      expect(screen.getByText("-4.20%")).toBeInTheDocument();
      expect(screen.getByText("$11,500.00")).toBeInTheDocument();
    });
  });

  describe("MultiBotComparePanel & normalizeLineData", () => {
    it("compares multiple bots ROI% and metrics in table", async () => {
      jest.spyOn(botApi, "compareBotsEquity").mockResolvedValue({
        range: "7d",
        series: [
          {
            botId: 10,
            botName: "Combo Spot TOP30 1h",
            executionMode: "PAPER",
            metrics: {
              initialCapitalUsdt: "10000.00000000",
              latestEquityUsdt: "11000.00000000",
              latestTotalPnl: "1000.00000000",
              latestRoiPct: "10.000000",
              peakEquityUsdt: "11200.00000000",
              maxDrawdownPct: "3.500000",
              snapshotCount: 10,
            },
            points: [
              {
                timestamp: 1_700_000_000_000,
                equityUsdt: "11000.00000000",
                realizedPnl: "1000.00000000",
                unrealizedPnl: "0.00000000",
                totalPnl: "1000.00000000",
                roiPct: "10.000000",
              },
            ],
          },
        ],
      });

      render(<MultiBotComparePanel bots={[MOCK_PORTFOLIO_BOT, MOCK_GRID_BOT]} />);

      await waitFor(() => {
        expect(screen.getByText("+10.00%")).toBeInTheDocument();
      });
      expect(screen.getByText("-3.50%")).toBeInTheDocument();
      expect(screen.getByText("$11,200.00")).toBeInTheDocument();
    });

    it("deduplicates same-second timestamps and sorts ascending for lightweight-charts", () => {
      const normalized = normalizeLineData([
        { timestamp: 20_000, value: "5.5" },
        { timestamp: 10_000, value: "1.0" },
        { timestamp: 10_500, value: "2.5" },
      ]);
      expect(normalized).toEqual([
        { time: 10, value: 2.5 },
        { time: 20, value: 5.5 },
      ]);
    });
  });

  describe("Step 3: Bot Realtime WebSocket & Client-Side Mark-to-Market", () => {
    it("computes exact BigNumber client-side Mark-to-Market Equity & ROI% from live ticks", () => {
      const res = computeLiveBotMtmPoint(
        [
          {
            id: 1,
            botId: 10,
            symbol: "BTCUSDT",
            marketMode: "SPOT",
            positionSide: "LONG",
            quantity: "0.10000000",
            avgEntryPrice: "90000.00000000",
            markPrice: "90000.00000000",
            marketValueUsdt: "9000.00000000",
            unrealizedPnl: "0.00000000",
            leverage: 1,
            marginMode: "ISOLATED",
            isolatedMargin: "0.00000000",
            liquidationPrice: null,
            updatedAt: "2026-12-10T03:00:00.000Z",
          },
        ],
        {
          BTCUSDT: {
            symbol: "BTCUSDT",
            price: "95000.00",
            quantity: "1",
            timestamp: 1_700_000_010_000,
            tradeId: "99",
            isBuyerMaker: false,
          },
        },
        "200.00000000",
        "10000.00000000",
        1_700_000_010_000,
      );

      // Unrealized = (95000 - 90000) * 0.1 = +500; Realized = +200 -> Total PnL = +700 (+7.00%)
      expect(res.point.unrealizedPnl).toBe("500.00000000");
      expect(res.point.totalPnl).toBe("700.00000000");
      expect(res.point.equityUsdt).toBe("10700.00000000");
      expect(res.point.roiPct).toBe("7.000000");
      expect(res.totalMarketValueUsdt).toBe("9500.00000000");
    });

    it("merges BOT_STATUS and appends ascending BOT_EQUITY_POINT cleanly", () => {
      const updated = applyBotStatusWsEvent([MOCK_PORTFOLIO_BOT], {
        event: "bot.status",
        botId: 10,
        userId: 1,
        isActive: false,
        lastSignal: "REB:1S/1B",
        realizedPnl: "300.00000000",
        totalTradesCount: 20,
        timestamp: 1_700_000_000_000,
      });
      expect(updated[0].isActive).toBe(false);
      expect(updated[0].lastSignal).toBe("REB:1S/1B");
      expect(updated[0].realizedPnl).toBe("300.00000000");
      expect(updated[0].totalTradesCount).toBe(20);

      const base = [
        {
          timestamp: 10_000,
          equityUsdt: "10000",
          realizedPnl: "0",
          unrealizedPnl: "0",
          totalPnl: "0",
          roiPct: "0",
        },
      ];
      const replacedSameSec = appendLiveEquityPoint(base, {
        ...base[0],
        timestamp: 10_500,
        totalPnl: "50",
      });
      expect(replacedSameSec).toHaveLength(1);
      expect(replacedSameSec[0].totalPnl).toBe("50");

      const appended = appendLiveEquityPoint(replacedSameSec, {
        ...base[0],
        timestamp: 15_000,
        totalPnl: "120",
      });
      expect(appended).toHaveLength(2);
      expect(appended[1].totalPnl).toBe("120");
    });

    it("streams BOT_STATUS and BOT_EXECUTION live via Centrifugo personal channel on BotsDashboard", async () => {
      useBoundStore.getState().setSession("jwt-live", {
        id: 1,
        username: "admin",
      });

      jest
        .spyOn(botApi, "getUserBots")
        .mockResolvedValue([MOCK_PORTFOLIO_BOT]);
      jest.spyOn(botApi, "getSignalPipelineStatus").mockRejectedValue(new Error("offline"));
      jest.spyOn(marketApi, "getPipelineStatus").mockRejectedValue(new Error("offline"));
      jest.spyOn(realtimeApi, "getStatus").mockRejectedValue(new Error("offline"));
      jest.spyOn(orderApi, "getQueueStatus").mockRejectedValue(new Error("offline"));

      let capturedHandler: ((msg: PersonalChannelEvent) => void) | null = null;
      jest
        .spyOn(centrifugoClient, "onStateChange")
        .mockImplementation((cb) => {
          cb("connected");
          return jest.fn();
        });
      jest
        .spyOn(centrifugoClient, "subscribe")
        .mockImplementation((_channel, handler) => {
          capturedHandler = handler as (msg: PersonalChannelEvent) => void;
          return jest.fn();
        });

      jest.spyOn(botAgentApi, "listAgents").mockResolvedValue([]);
      render(<BotsDashboard />);

      await waitFor(() => {
        expect(screen.getByText("Combo Spot TOP30 1h")).toBeInTheDocument();
      });

      expect(capturedHandler).not.toBeNull();
      act(() => {
        capturedHandler!({
          type: "BOT_STATUS",
          event: "bot.status",
          data: {
            event: "bot.status",
            botId: 10,
            userId: 1,
            isActive: true,
            lastSignal: "REB:2S/3B",
            realizedPnl: "450.00000000",
            totalTradesCount: 25,
            timestamp: Date.now(),
          },
        });
        capturedHandler!({
          type: "BOT_EXECUTION",
          event: "bot.execution",
          data: {
            event: "bot.execution",
            botId: 10,
            userId: 1,
            action: "REBALANCE",
            symbol: "TOP30",
            executionMode: "PAPER",
            summary: "Rebalance combo_spot_v1 (1h): 2 SELL -> 3 BUY",
            timestamp: Date.now(),
          },
        });
      });

      await waitFor(() => {
        expect(
          screen.getByText("Rebalance combo_spot_v1 (1h): 2 SELL -> 3 BUY"),
        ).toBeInTheDocument();
      });
      expect(screen.getByText("Last: REB:2S/3B")).toBeInTheDocument();
      expect(screen.getAllByText("+450.00 USDT").length).toBeGreaterThanOrEqual(
        1,
      );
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

  describe("BotMarketplacePanel & CopyBotAgentDialog", () => {
    const MOCK_AGENT: BotAgentSummary = {
      id: 77,
      code: "pool_1h_combo_invvol",
      name: "Pool 1H Combo InvVol",
      description: "2-alpha 1h combo",
      creatorUserId: 1,
      creatorUsername: "admin",
      creatorName: "Admin",
      status: "ACTIVE",
      visibility: "PUBLIC",
      mode: "SPOT_LONG_ONLY",
      universe: "TOP20",
      candleInterval: "1h",
      maxWeight: "0.400000",
      minBarsRequired: 200,
      requiresDerivatives: true,
      version: 1,
      artifactSha256: "abc123",
      modelNav: "112.45000000",
      liveRoiPct: "12.450000",
      liveMaxDrawdownPct: "3.200000",
      livePeakNav: "115.00000000",
      activeCopiersCount: 5,
      simulatedAt: "2026-12-22T01:00:00.000Z",
      simulationSummary: {
        passed: true,
        sharpe: 1.44,
        totalReturnPct: 50.15,
        maxDrawdownPct: 14.18,
        activeRatio: 0.75,
        lookaheadPassed: true,
        barsEvaluated: 500,
      },
      createdAt: "2026-12-22T01:00:00.000Z",
      updatedAt: "2026-12-22T01:00:00.000Z",
    };

    it("renders marketplace BotAgent card with Live Model ROI, Sharpe, Copiers and triggers Copy Trade", async () => {
      const onCopyClick = jest.fn();
      const onSelectDetail = jest.fn();
      render(
        <BotMarketplacePanel
          agents={[MOCK_AGENT]}
          currentUserId={2}
          loading={false}
          onUploadClick={jest.fn()}
          onSelectDetail={onSelectDetail}
          onCopyClick={onCopyClick}
        />,
      );

      expect(screen.getByText("Pool 1H Combo InvVol")).toBeInTheDocument();
      expect(screen.getByText("+12.45%")).toBeInTheDocument();
      expect(screen.getByText("1.44")).toBeInTheDocument();
      expect(screen.getByText("5 copiers")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Copy Trade/i }));
      expect(onCopyClick).toHaveBeenCalledWith(MOCK_AGENT);
    });

    it("submits 1-click CopyBotAgentDialog payload with BigNumber budgetUsdt", async () => {
      jest.spyOn(exchangeApi, "listCredentials").mockResolvedValue([]);
      const copySpy = jest
        .spyOn(botAgentApi, "copyBotAgent")
        .mockResolvedValue({ ...MOCK_PORTFOLIO_BOT, botAgentId: 77 });
      const onCopied = jest.fn();
      const onClose = jest.fn();

      render(
        <CopyBotAgentDialog
          agent={MOCK_AGENT}
          onClose={onClose}
          onCopied={onCopied}
        />,
      );

      fireEvent.click(
        screen.getByRole("button", { name: /Xác nhận Copy Trade/i }),
      );

      await waitFor(() => {
        expect(copySpy).toHaveBeenCalledWith(77, {
          name: "Copy: Pool 1H Combo InvVol",
          budgetUsdt: "1000.00000000",
          executionMode: "PAPER",
          minNotionalUsdt: "10.00000000",
          turnoverDeadbandPct: "0.02",
          autoStart: true,
        });
      });
      expect(onCopied).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { WalletDashboard } from "@/modules/wallet/WalletDashboard";
import { AuditResultDialog } from "@/modules/wallet/components/AuditResultDialog";
import { BinanceLiveWalletView } from "@/modules/wallet/components/BinanceLiveWalletView";
import { ExchangeCredentialsPanel } from "@/modules/wallet/components/ExchangeCredentialsPanel";
import { FaucetDialog } from "@/modules/wallet/components/FaucetDialog";
import { accountApi, botApi, exchangeApi, marketApi } from "@/services/fintrade";
import useBoundStore from "@/stores";

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

describe("FinTrade FE-4 Wallet, Sandbox Faucet & Double-Entry Audit", () => {
  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
    useBoundStore.getState().resetUserSlice();
    useBoundStore.setState({ tickers: {} });
  });

  describe("WalletDashboard", () => {
    it("renders login guard when unauthenticated without calling account APIs", () => {
      const balSpy = jest.spyOn(accountApi, "getBalances");
      render(<WalletDashboard />);
      expect(
        screen.getByText("Đăng nhập để truy cập Ví & Sổ Cái Kép"),
      ).toBeInTheDocument();
      expect(balSpy).not.toHaveBeenCalled();
    });

    it("loads multi-asset balances, computes BigNumber total equity, and renders ledger entries", async () => {
      useBoundStore.getState().setSession("jwt-token-test", {
        id: 1,
        username: "admin",
      });

      jest.spyOn(exchangeApi, "listCredentials").mockResolvedValue([]);
      jest.spyOn(botApi, "getPersonalEquityHistory").mockResolvedValue({
        userId: 1,
        executionMode: "PAPER",
        range: "7d",
        points: [
          {
            timestamp: 1_700_000_000_000,
            equityUsdt: "55000.00000000",
            realizedPnl: "2500.00000000",
            unrealizedPnl: "0.00000000",
            totalPnl: "2500.00000000",
            roiPct: "25.000000",
          },
        ],
        benchmark: [],
        metrics: {
          initialCapitalUsdt: "52500.00000000",
          latestEquityUsdt: "55000.00000000",
          latestTotalPnl: "2500.00000000",
          latestRoiPct: "25.000000",
          peakEquityUsdt: "56000.00000000",
          maxDrawdownPct: "5.000000",
          snapshotCount: 1,
        },
      });
      jest.spyOn(accountApi, "getBalances").mockResolvedValue({
        balances: [
          {
            id: 1,
            currency: "USDT",
            availableBalance: "8000.00000000",
            lockedBalance: "2000.00000000",
            totalBalance: "10000.00000000",
            updatedAt: "2026-12-10T06:00:00.000Z",
          },
          {
            id: 2,
            currency: "BTC",
            availableBalance: "0.50000000",
            lockedBalance: "0.00000000",
            totalBalance: "0.50000000",
            updatedAt: "2026-12-10T06:00:00.000Z",
          },
        ],
      });

      jest.spyOn(marketApi, "getAllTickers").mockResolvedValue({
        BTCUSDT: {
          symbol: "BTCUSDT",
          price: "90000.00",
          quantity: "1",
          timestamp: Date.now(),
          tradeId: "1",
          isBuyerMaker: false,
        },
      });

      jest.spyOn(accountApi, "getLedgerHistory").mockResolvedValue({
        data: [
          {
            id: 99,
            accountId: 1,
            currency: "USDT",
            transactionId: "tx-faucet-1",
            referenceId: "faucet-1",
            referenceType: "FAUCET",
            balanceType: "AVAILABLE",
            direction: "CREDIT",
            amount: "10000.00000000",
            balanceAfter: "10000.00000000",
            note: "Initial sandbox funding",
            createdAt: "2026-12-10T06:00:00.000Z",
          },
        ],
        meta: {
          page: 1,
          take: 15,
          itemCount: 1,
          pageCount: 1,
          hasPreviousPage: false,
          hasNextPage: false,
        },
      });

      render(<WalletDashboard />);

      // Est. Total Equity = 10,000 + (0.5 * 90,000) = $55,000.00
      await waitFor(() => {
        expect(screen.getByText("$55,000.00")).toBeInTheDocument();
      });

      expect(screen.getByText("$45,000.00")).toBeInTheDocument();
      expect(screen.getByText("+2,500.00 USDT")).toBeInTheDocument();
      expect(screen.getByText("+25.00%")).toBeInTheDocument();
      expect(screen.getByText("faucet-1")).toBeInTheDocument();
      expect(screen.getByText("+10,000")).toBeInTheDocument();
    });
  });

  describe("FaucetDialog", () => {
    it("normalizes arbitrary multi-asset currency & 8-decimal BigNumber amount", async () => {
      const faucetSpy = jest.spyOn(accountApi, "faucet").mockResolvedValue({
        account: { id: 3, currency: "ZEC" },
        ledgerEntry: {
          id: 101,
          accountId: 3,
          currency: "ZEC",
          transactionId: "tx-zec-1",
          referenceId: "faucet-zec",
          referenceType: "FAUCET",
          balanceType: "AVAILABLE",
          direction: "CREDIT",
          amount: "25.50000000",
          balanceAfter: "25.50000000",
          createdAt: "2026-12-10T06:05:00.000Z",
        },
      });
      const onDeposited = jest.fn();
      const onOpenChange = jest.fn();

      render(
        <FaucetDialog
          open={true}
          defaultCurrency="USDT"
          onOpenChange={onOpenChange}
          onDeposited={onDeposited}
        />,
      );

      fireEvent.change(screen.getByLabelText(/Mã tài sản/i), {
        target: { value: "zec" },
      });
      fireEvent.change(screen.getByLabelText(/Số lượng nạp/i), {
        target: { value: "25.5" },
      });

      fireEvent.click(screen.getByRole("button", { name: /Nạp ZEC/i }));

      await waitFor(() => {
        expect(faucetSpy).toHaveBeenCalledTimes(1);
      });

      expect(faucetSpy).toHaveBeenCalledWith({
        currency: "ZEC",
        amount: "25.50000000",
      });
      expect(onDeposited).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  describe("AuditResultDialog", () => {
    it("displays consistent double-entry audit result with zero diff", async () => {
      jest.spyOn(accountApi, "auditAccount").mockResolvedValue({
        accountId: 1,
        userId: 1,
        currency: "USDT",
        isConsistent: true,
        storedAvailableBalance: "8000.00000000",
        calculatedAvailableFromLedger: "8000.00000000",
        diffAvailable: "0.00000000",
        storedLockedBalance: "2000.00000000",
        calculatedLockedFromLedger: "2000.00000000",
        diffLocked: "0.00000000",
        totalLedgerEntriesCount: 14,
        auditedAt: "2026-12-10T06:10:00.000Z",
      });

      render(<AuditResultDialog currency="USDT" onClose={jest.fn()} />);

      await waitFor(() => {
        expect(
          screen.getByText(/CONSISTENT — Sổ cái khớp 100%/i),
        ).toBeInTheDocument();
      });

      expect(screen.getAllByText("8,000.00000000")).toHaveLength(2);
      expect(screen.getAllByText("0.00000000")).toHaveLength(2);
    });

    it("highlights inconsistency warning when ledger drift exists", async () => {
      jest.spyOn(accountApi, "auditAccount").mockResolvedValue({
        accountId: 1,
        userId: 1,
        currency: "USDT",
        isConsistent: false,
        storedAvailableBalance: "8000.00000000",
        calculatedAvailableFromLedger: "7999.50000000",
        diffAvailable: "0.50000000",
        storedLockedBalance: "0.00000000",
        calculatedLockedFromLedger: "0.00000000",
        diffLocked: "0.00000000",
        totalLedgerEntriesCount: 15,
        auditedAt: "2026-12-10T06:11:00.000Z",
      });

      render(<AuditResultDialog currency="USDT" onClose={jest.fn()} />);

      await waitFor(() => {
        expect(
          screen.getByText(/INCONSISTENT — Phát hiện chênh lệch sổ cái/i),
        ).toBeInTheDocument();
      });
      expect(screen.getByText("0.50000000")).toBeInTheDocument();
    });
  });

  describe("ExchangeCredentialsPanel (Binance Testnet/Live API Keys & Kill Switch)", () => {
    it("verifies API key balances and toggles Emergency Kill Switch", async () => {
      jest.spyOn(exchangeApi, "listCredentials").mockResolvedValue([
        {
          id: 5,
          userId: 1,
          label: "Binance Testnet Bot",
          exchange: "BINANCE",
          environment: "TESTNET",
          apiKeyMasked: "TEST••••9999",
          isActive: true,
          maxOrderNotionalUsdt: "1000.00000000",
          killSwitchEnabled: false,
          lastVerifiedAt: null,
          createdAt: "2026-12-11T08:00:00.000Z",
          updatedAt: "2026-12-11T08:00:00.000Z",
        },
      ]);

      const verifySpy = jest
        .spyOn(exchangeApi, "verifyCredential")
        .mockResolvedValue({
          credentialId: 5,
          environment: "TESTNET",
          canTrade: true,
          accountType: "SPOT",
          balances: [
            {
              asset: "USDT",
              free: "5000.00000000",
              locked: "0.00000000",
              total: "5000.00000000",
            },
          ],
          verifiedAt: "2026-12-11T08:05:00.000Z",
        });

      const riskSpy = jest
        .spyOn(exchangeApi, "updateRiskControls")
        .mockResolvedValue({
          id: 5,
          userId: 1,
          label: "Binance Testnet Bot",
          exchange: "BINANCE",
          environment: "TESTNET",
          apiKeyMasked: "TEST••••9999",
          isActive: true,
          maxOrderNotionalUsdt: "1000.00000000",
          killSwitchEnabled: true,
          lastVerifiedAt: "2026-12-11T08:05:00.000Z",
          createdAt: "2026-12-11T08:00:00.000Z",
          updatedAt: "2026-12-11T08:06:00.000Z",
        });

      render(<ExchangeCredentialsPanel />);

      await waitFor(() => {
        expect(screen.getByText("Binance Testnet Bot")).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /Verify & Balances/i }));
      await waitFor(() => {
        expect(verifySpy).toHaveBeenCalledWith(5);
      });
      expect(screen.getByText("5,000")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /^Kill Switch$/i }));
      await waitFor(() => {
        expect(riskSpy).toHaveBeenCalledWith(5, { killSwitchEnabled: true });
      });
      expect(screen.getByText("KILL SWITCH ON")).toBeInTheDocument();
    });
  });

  describe("BinanceLiveWalletView (Real Binance Spot Equity & Allocation %)", () => {
    it("computes Binance Spot Total Equity and Allocation % using BigNumber.js", async () => {
      useBoundStore.setState({
        tickers: {
          BTCUSDT: {
            symbol: "BTCUSDT",
            price: "100000.00",
            quantity: "1",
            timestamp: Date.now(),
            tradeId: "1",
            isBuyerMaker: false,
          },
        },
      });

      jest.spyOn(exchangeApi, "listCredentials").mockResolvedValue([
        {
          id: 9,
          userId: 1,
          label: "Binance Live Main",
          exchange: "BINANCE",
          environment: "LIVE",
          apiKeyMasked: "LIVE••••1111",
          isActive: true,
          maxOrderNotionalUsdt: "5000.00000000",
          killSwitchEnabled: false,
          lastVerifiedAt: "2026-12-11T08:00:00.000Z",
          createdAt: "2026-12-11T08:00:00.000Z",
          updatedAt: "2026-12-11T08:00:00.000Z",
        },
      ]);

      jest.spyOn(exchangeApi, "getLiveBalances").mockResolvedValue({
        credentialId: 9,
        environment: "LIVE",
        balances: [
          {
            asset: "USDT",
            free: "10000.00000000",
            locked: "0.00000000",
            total: "10000.00000000",
          },
          {
            asset: "BTC",
            free: "0.30000000",
            locked: "0.00000000",
            total: "0.30000000",
          },
        ],
        fetchedAt: "2026-12-11T09:00:00.000Z",
        cached: false,
      });

      render(<BinanceLiveWalletView />);

      // Total Equity = 10,000 + (0.3 * 100,000) = $40,000.00
      await waitFor(() => {
        expect(screen.getByText("$40,000.00")).toBeInTheDocument();
      });

      // BTC = 30,000 / 40,000 = 75.00%; USDT = 10,000 / 40,000 = 25.00%
      expect(screen.getByText("75.00%")).toBeInTheDocument();
      expect(screen.getByText("25.00%")).toBeInTheDocument();
      expect(screen.getByText("BINANCE LIVE (TIỀN THẬT)")).toBeInTheDocument();
    });
  });
});

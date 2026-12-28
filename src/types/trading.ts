// ============================================================
// FinTrade Domain Types — 1:1 Contract with fintrade-be
// ============================================================

export type OrderSide = "BUY" | "SELL";
export type OrderType = "MARKET" | "LIMIT";
export type OrderStatus =
  | "QUEUED"
  | "PENDING"
  | "PARTIALLY_FILLED"
  | "FILLED"
  | "CANCELLED"
  | "REJECTED";

export type MarketMode = "SPOT" | "FUTURES";
export type ExecutionMode = "PAPER" | "BINANCE_TESTNET" | "BINANCE_LIVE";
export type ExchangeEnvironment = "TESTNET" | "LIVE";
export type PositionSide = "LONG" | "SHORT";
export type MarginMode = "ISOLATED" | "CROSS";
export type BalanceType = "AVAILABLE" | "LOCKED";
export type LedgerDirection = "CREDIT" | "DEBIT";
export type LedgerReferenceType =
  | "FAUCET"
  | "DEPOSIT"
  | "WITHDRAW"
  | "ORDER_LOCK"
  | "ORDER_UNLOCK"
  | "TRADE_SETTLEMENT"
  | "TRADING_FEE"
  | "MARGIN_LOCK"
  | "MARGIN_UNLOCK"
  | "FUTURES_PNL_SETTLEMENT"
  | "FUNDING_FEE"
  | "LIQUIDATION";

export type BotType = "GRID_TRADING" | "PORTFOLIO_REBALANCE";

export type KlineInterval = "1m" | "5m" | "15m" | "1h" | "4h" | "1d";
export type CandleInterval = "1s" | KlineInterval;

export const CANDLE_INTERVALS: CandleInterval[] = [
  "1s",
  "1m",
  "5m",
  "15m",
  "1h",
  "4h",
  "1d",
];

export const KLINE_INTERVALS: KlineInterval[] = [
  "1m",
  "5m",
  "15m",
  "1h",
  "4h",
  "1d",
];

export type UniverseTierName =
  | "ALL"
  | "TOP10"
  | "TOP20"
  | "TOP30"
  | "TOP50"
  | "TOP100";

export const UNIVERSE_TIERS: UniverseTierName[] = [
  "TOP10",
  "TOP20",
  "TOP30",
  "TOP50",
  "TOP100",
  "ALL",
];

// ---- Auth ----
export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  password: string;
  fullName: string;
  email?: string;
  phoneNumber?: string;
}

export interface LoginResponse {
  payload: {
    sub: number;
    username: string;
  };
  token: string;
  expiresIn: number;
}

// ---- Pagination ----
export interface PageMeta {
  page: number;
  take: number;
  itemCount: number;
  pageCount: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PageMeta;
}

// ---- Market Data ----
export interface MarketSymbolInfo {
  symbol: string;
  baseCurrency: string;
  quoteCurrency: string;
  priceDecimals: number;
  quantityDecimals: number;
}

export interface MarketTick {
  symbol: string;
  price: string;
  quantity: string;
  timestamp: number;
  tradeId: string;
  isBuyerMaker: boolean;
}

export interface Candlestick {
  symbol: string;
  interval: CandleInterval;
  openTime: number;
  closeTime: number;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  quoteVolume?: string;
  tradesCount: number;
  isClosed: boolean;
}

export interface UniverseTierSummary {
  universeName: UniverseTierName;
  snapshotDate: string;
  marketMode: MarketMode;
  minAdv: string;
  count: number;
  symbols: string[];
}

export interface PipelineStatusResponse {
  binanceIngestion: {
    status: "CONNECTED" | "CONNECTING" | "RECONNECTING" | "DISCONNECTED";
    reconnectAttempts: number;
    totalTicksReceived: number;
    totalMiniTickerBatchesReceived?: number;
    totalKlinesReceived: number;
    totalClosedKlinesReceived: number;
    lastKlineLatencyMs: number | null;
    avgKlineLatencyMs: number | null;
    lastTickTimestamp: number | null;
    lastTickTime: string | null;
    subscribedSymbols: string[];
    subscribedIntervals: string[];
    demandKlineTargetsCount?: number;
    totalSubscribedStreams?: number;
  };
  klineBackfill: {
    isRunning: boolean;
    lastWarmupAt: string | null;
    lastGapBackfillAt: string | null;
    totalBackfilledCandles: number;
    configuredIntervals: string[];
    warmupBars: number;
    binanceRestUsedWeight1m: number;
  };
  candleStore: Record<string, unknown>;
  kafkaPipeline: Record<string, unknown>;
  universe?: {
    isRefreshing: boolean;
    supportedSymbolsCount: number;
    lastExchangeSyncAt: string | null;
    lastUniverseSyncAt: string | null;
    tiers: Record<string, { snapshotDate: string; count: number }>;
  };
  timestamp: string;
}

// ---- Accounts & Double-Entry Ledger ----
export interface AccountBalanceItem {
  id: number;
  currency: string;
  availableBalance: string;
  lockedBalance: string;
  totalBalance: string;
  updatedAt: string;
}

export interface GetBalancesResponse {
  balances: AccountBalanceItem[];
}

export interface DepositFaucetRequest {
  currency: string;
  amount: string;
}

export interface AuditAccountResponse {
  accountId: number;
  userId: number;
  currency: string;
  isConsistent: boolean;
  storedAvailableBalance: string;
  calculatedAvailableFromLedger: string;
  diffAvailable: string;
  storedLockedBalance: string;
  calculatedLockedFromLedger: string;
  diffLocked: string;
  totalLedgerEntriesCount: number;
  auditedAt: string;
}

export interface LedgerEntry {
  id: number;
  accountId: number;
  currency?: string;
  transactionId: string;
  referenceId: string;
  referenceType: LedgerReferenceType;
  balanceType: BalanceType;
  direction: LedgerDirection;
  amount: string;
  balanceAfter: string;
  note?: string | null;
  createdAt: string;
}

// ---- Orders & Matching ----
export interface CreateOrderRequest {
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: string;
  price?: string;
  executionMode?: ExecutionMode;
  credentialId?: number;
}

export interface Order {
  id: number;
  userId: number;
  idempotencyKey: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  price: string;
  quantity: string;
  filledQuantity: string;
  lockedCurrency: string;
  lockedAmount: string;
  marketMode?: MarketMode;
  executionMode?: ExecutionMode;
  credentialId?: number | null;
  exchangeOrderId?: string | null;
  exchangeClientOrderId?: string | null;
  averageFillPrice?: string | null;
  positionSide?: PositionSide | null;
  leverage?: number;
  reduceOnly?: boolean;
  status: OrderStatus;
  rejectReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrderResponse {
  order: Order;
  idempotentReplay: boolean;
}

export type OrderBookSource = "merged" | "internal";

export interface OrderBookLevel {
  price: string;
  quantity: string;
  orderCount: number;
  internalQuantity?: string;
  externalQuantity?: string;
}

export interface OrderBookDepth {
  symbol: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  timestamp: number;
  source?: OrderBookSource;
}

export interface Trade {
  id: number;
  symbol: string;
  buyOrderId: number | null;
  sellOrderId: number | null;
  buyerId: number | null;
  sellerId: number | null;
  botId?: number | null;
  price: string;
  quantity: string;
  quoteAmount: string;
  buyerFee?: string;
  sellerFee?: string;
  takerSide: OrderSide;
  isSimulatedLiquidity: boolean;
  createdAt: string;
}

// ---- Bots & Portfolio Positions ----
export type BotAgentStatus =
  | "DRAFT"
  | "SIMULATING"
  | "ACTIVE"
  | "REJECTED"
  | "PAUSED"
  | "ARCHIVED";

export type BotAgentVisibility = "PUBLIC" | "PRIVATE";

export interface SimulationGateCheck {
  name: string;
  passed: boolean;
  actual: string | number | boolean | null;
  threshold: string | number | boolean;
  message?: string;
}

export interface BotAgentSimulationReport {
  passed: boolean;
  barsEvaluated: number;
  sharpe: number;
  totalReturnPct: number;
  maxDrawdownPct: number;
  activeRatio: number;
  avgTurnover: number;
  evalMsPerBar: number;
  astPassed: boolean;
  lookaheadPassed: boolean;
  maxLookaheadDiff?: number;
  gateChecks: SimulationGateCheck[];
  equityCurve: Array<{ timestamp: number; nav: number; roiPct: number }>;
  error?: string | null;
  simulatedAt: string;
}

export interface BotAgentSimulationSummary {
  passed: boolean;
  sharpe: number;
  totalReturnPct: number;
  maxDrawdownPct: number;
  activeRatio: number;
  lookaheadPassed: boolean;
  barsEvaluated: number;
  error?: string | null;
}

export interface BotAgentSummary {
  id: number;
  code: string;
  name: string;
  description: string | null;
  creatorUserId: number;
  creatorUsername: string | null;
  creatorName: string | null;
  status: BotAgentStatus;
  visibility: BotAgentVisibility;
  mode: "SPOT_LONG_ONLY" | "FUTURES_LONG_SHORT";
  universe: string;
  candleInterval: KlineInterval;
  maxWeight: string;
  minBarsRequired: number;
  requiresDerivatives: boolean;
  version: number;
  artifactSha256: string;
  modelNav: string;
  liveRoiPct: string;
  liveMaxDrawdownPct: string;
  livePeakNav: string;
  activeCopiersCount: number;
  simulatedAt: string | null;
  simulationSummary: BotAgentSimulationSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface BotAgentDetail extends BotAgentSummary {
  configJson: Record<string, unknown>;
  simulationReport: BotAgentSimulationReport | null;
  modelPositions?: {
    cashUsdt: string;
    holdings: Record<string, { quantity: string; avgPrice: string }>;
    totalFeesUsdt?: string;
    lastRebalanceId?: string | null;
    updatedAt?: string;
  };
  sourceFiles?: Array<{ filename: string; content: string; sha256: string }>;
}

export interface BotAgentEquityHistoryResponse {
  botAgentId: number;
  code: string;
  name: string;
  range: EquityRange;
  metrics: EquityMetrics;
  points: Array<{
    timestamp: number;
    nav: string;
    roiPct: string;
    drawdownPct: string;
    triggerSource: string;
  }>;
}

export interface CopyBotAgentRequest {
  name?: string;
  budgetUsdt: string;
  executionMode?: ExecutionMode;
  credentialId?: number;
  minNotionalUsdt?: string;
  turnoverDeadbandPct?: string;
  autoStart?: boolean;
}

export interface UpdateBotAgentSettingsRequest {
  visibility?: BotAgentVisibility;
  status?: "ACTIVE" | "PAUSED" | "ARCHIVED";
}

export interface ListBotAgentsParams {
  mine?: boolean;
  interval?: string;
  universe?: string;
  sortBy?: "liveRoiPct" | "activeCopiersCount" | "createdAt";
}

export interface BotConfig {
  id: number;
  userId: number;
  botAgentId?: number | null;
  botType: BotType;
  symbol: string;
  name: string;
  marketMode: MarketMode;
  leverage: number;
  executionMode?: ExecutionMode;
  credentialId?: number | null;
  netCapitalUsdt?: string | null;
  parameters: Record<string, unknown>;
  isActive: boolean;
  realizedPnl: string;
  totalTradesCount: number;
  lastSignal: string | null;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBotRequest {
  name: string;
  botType: BotType;
  botAgentId?: number;
  symbol?: string;
  marketMode?: MarketMode;
  leverage?: number;
  executionMode?: ExecutionMode;
  credentialId?: number;
  parameters: Record<string, unknown>;
  autoStart?: boolean;
}

// ---- Exchange API Credentials & Live Execution ----
export interface ExchangeCredential {
  id: number;
  userId: number;
  label: string;
  exchange: string;
  environment: ExchangeEnvironment;
  apiKeyMasked: string;
  isActive: boolean;
  maxOrderNotionalUsdt: string;
  killSwitchEnabled: boolean;
  lastVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateExchangeCredentialRequest {
  label: string;
  environment: ExchangeEnvironment;
  apiKey: string;
  apiSecret: string;
  maxOrderNotionalUsdt?: string;
}

export interface UpdateCredentialRiskRequest {
  label?: string;
  maxOrderNotionalUsdt?: string;
  killSwitchEnabled?: boolean;
  isActive?: boolean;
}

export interface BinanceLiveBalanceItem {
  asset: string;
  free: string;
  locked: string;
  total: string;
}

export interface VerifyCredentialResult {
  credentialId: number;
  environment: ExchangeEnvironment;
  canTrade: boolean;
  accountType: string;
  balances: BinanceLiveBalanceItem[];
  verifiedAt: string;
}

export interface EnrichedBotPosition {
  id: number;
  botId: number;
  symbol: string;
  marketMode: MarketMode;
  positionSide: PositionSide;
  quantity: string;
  avgEntryPrice: string;
  markPrice: string | null;
  marketValueUsdt: string | null;
  unrealizedPnl: string;
  leverage: number;
  marginMode: MarginMode;
  isolatedMargin: string;
  liquidationPrice: string | null;
  updatedAt: string;
}

export interface RebalancePipelineStatus {
  activePortfolioBots: number;
  totalRebalancesReceived: number;
  totalRebalancesExecuted: number;
  totalSellOrdersTriggered: number;
  totalBuyOrdersTriggered: number;
  totalSkippedStale: number;
  totalSkippedDuplicate: number;
  totalSkippedDeadband: number;
  totalSkippedMinNotional: number;
  totalSkippedNoMatch: number;
  totalOrderErrors: number;
  lastRebalanceId: string | null;
  lastRebalanceLatencyMs: number | null;
  lastQueueLagMs: number | null;
}

export interface SignalPipelineStatus {
  rebalance?: RebalancePipelineStatus;
}

// ---- Realtime (Centrifugo) ----
export type RealtimeConnectionState =
  | "disconnected"
  | "connecting"
  | "connected";

export interface CentrifugoTokenResponse {
  token: string;
  wsUrl: string;
  userId: number;
  expiresIn: number;
}

export interface CentrifugoSubscriptionTokenResponse {
  token: string;
  channel: string;
  userId: number;
  expiresIn: number;
}

export interface RealtimeGatewayStatus {
  connected: boolean;
  apiUrl: string;
  wsUrl: string;
  totalPublished: number;
  totalErrors: number;
  lastPublishTimestamp: number | null;
  channels: {
    publicNamespaces: string[];
    personalNamespace: string;
  };
}

// ---- Bot & Personal Profit Analytics + Self-Audit ----
export type EquityRange = "24h" | "7d" | "30d" | "all";

export interface EquityPoint {
  timestamp: number;
  equityUsdt: string;
  realizedPnl: string;
  unrealizedPnl: string;
  totalPnl: string;
  roiPct: string;
  triggerSource?: string;
}

export interface BenchmarkPoint {
  timestamp: number;
  roiPct: string;
  price: string;
}

export interface EquityMetrics {
  initialCapitalUsdt: string;
  latestEquityUsdt: string;
  latestTotalPnl: string;
  latestRoiPct: string;
  twrRoiPct?: string;
  peakEquityUsdt: string;
  maxDrawdownPct: string;
  snapshotCount: number;
}

export interface BotPositionAuditItem {
  symbol: string;
  replayedQuantity: string;
  storedQuantity: string;
  diffQuantity: string;
  replayedAvgEntryPrice: string;
  storedAvgEntryPrice: string;
  isConsistent: boolean;
}

export interface BotAuditResult {
  botId: number;
  botName: string;
  executionMode: ExecutionMode;
  isConsistent: boolean;
  storedRealizedPnl: string;
  replayedRealizedPnl: string;
  diffRealizedPnl: string;
  totalFeesPaid: string;
  totalTradesAudited: number;
  positionsAudit: BotPositionAuditItem[];
  auditedAt: string;
}

export interface BotEquityHistoryResponse {
  botId: number;
  botName: string;
  botType: BotType;
  executionMode: ExecutionMode;
  range: EquityRange;
  points: EquityPoint[];
  benchmark: BenchmarkPoint[];
  metrics: EquityMetrics;
}

export interface CompareBotSeriesItem {
  botId: number;
  botName: string;
  executionMode: ExecutionMode;
  metrics: EquityMetrics;
  points: EquityPoint[];
}

export interface CompareBotsEquityResponse {
  range: EquityRange;
  series: CompareBotSeriesItem[];
}

export interface PersonalEquityHistoryResponse {
  userId: number;
  executionMode: ExecutionMode;
  range: EquityRange;
  points: EquityPoint[];
  benchmark: BenchmarkPoint[];
  metrics: EquityMetrics;
}

// ---- Bot Realtime WebSocket Payloads (Centrifugo personal:<userId>) ----
export interface BotStatusWsPayload {
  event: "bot.status";
  botId: number;
  userId: number;
  name?: string;
  botType?: BotType;
  executionMode?: ExecutionMode;
  isActive: boolean;
  lastSignal?: string | null;
  lastRunAt?: string | null;
  totalTradesCount?: number;
  realizedPnl?: string;
  timestamp: number;
}

export interface BotPositionUpdateWsPayload {
  event: "bot.position.updated";
  botId: number;
  userId: number;
  symbol: string;
  marketMode: MarketMode;
  positionSide: PositionSide;
  quantity: string;
  avgEntryPrice: string;
  executionMode: ExecutionMode;
  timestamp: number;
}

export interface BotEquityPointWsPayload {
  event: "bot.equity.snapshot";
  botId: number;
  userId: number;
  executionMode: ExecutionMode;
  initialCapitalUsdt: string;
  equityUsdt: string;
  realizedPnl: string;
  unrealizedPnl: string;
  totalPnl: string;
  roiPct: string;
  triggerSource: "START" | "TRADE" | "REBALANCE" | "CRON" | "STOP";
  timestamp: number;
}

export type BotExecutionAction =
  | "START"
  | "STOP"
  | "REBALANCE"
  | "SIGNAL"
  | "ORDER"
  | "ERROR";

export interface BotExecutionWsPayload {
  event: "bot.execution";
  botId: number;
  userId: number;
  botName?: string;
  action: BotExecutionAction;
  symbol?: string;
  side?: OrderSide;
  quantity?: string;
  price?: string;
  executionMode?: ExecutionMode;
  summary: string;
  timestamp: number;
}

export interface BotAgentUpdatedWsPayload {
  event: "bot.agent.updated";
  botAgentId: number;
  userId: number;
  code: string;
  name: string;
  status: BotAgentStatus;
  version: number;
  passed?: boolean;
  summary: string;
  timestamp: number;
}

export type PersonalChannelEvent =
  | { type: "ORDER_UPDATE"; event: string; data: unknown }
  | { type: "TRADE_EXECUTED"; role?: string; data: unknown }
  | { type: "BALANCE_UPDATE"; data: unknown }
  | { type: "BOT_STATUS"; event: string; data: BotStatusWsPayload }
  | {
      type: "BOT_POSITION_UPDATE";
      event: string;
      data: BotPositionUpdateWsPayload;
    }
  | { type: "BOT_EQUITY_POINT"; event: string; data: BotEquityPointWsPayload }
  | { type: "BOT_EXECUTION"; event: string; data: BotExecutionWsPayload }
  | {
      type: "BOT_AGENT_UPDATE";
      event: string;
      data: BotAgentUpdatedWsPayload;
    };

import { apiClient } from "@/services/api";
import type {
  CandleInterval,
  Candlestick,
  KlineInterval,
  MarketMode,
  MarketSymbolInfo,
  MarketTick,
  PipelineStatusResponse,
  UniverseTierName,
  UniverseTierSummary,
} from "@/types/trading";

export const marketApi = {
  getSymbols: () => apiClient.get<MarketSymbolInfo[]>("/market/symbols"),

  getTicker: (symbol: string) =>
    apiClient.get<MarketTick | null>(
      `/market/ticker/${encodeURIComponent(symbol.toUpperCase())}`,
    ),

  getAllTickers: () =>
    apiClient.get<Record<string, MarketTick>>("/market/tickers"),

  getCandles: (params: {
    symbol: string;
    interval?: CandleInterval;
    limit?: number;
    endTime?: number;
  }) =>
    apiClient.get<Candlestick[]>("/market/candles", {
      params: {
        symbol: params.symbol.toUpperCase(),
        interval: params.interval ?? "5m",
        limit: params.limit ?? 200,
        ...(params.endTime !== undefined ? { endTime: params.endTime } : {}),
      },
    }),

  getClosedKlines: (params: {
    symbol: string;
    interval?: KlineInterval;
    limit?: number;
    endTime?: number;
  }) =>
    apiClient.get<Candlestick[]>("/market/klines", {
      params: {
        symbol: params.symbol.toUpperCase(),
        interval: params.interval ?? "1h",
        limit: params.limit ?? 500,
        ...(params.endTime ? { endTime: params.endTime } : {}),
      },
    }),

  getUniverse: (params?: {
    name?: UniverseTierName;
    marketMode?: MarketMode;
    date?: string;
  }) =>
    apiClient.get<UniverseTierSummary>("/market/universe", {
      params: {
        name: params?.name ?? "TOP30",
        marketMode: params?.marketMode ?? "SPOT",
        ...(params?.date ? { date: params.date } : {}),
      },
    }),

  getAllUniverses: (marketMode: MarketMode = "SPOT") =>
    apiClient.get<Record<string, UniverseTierSummary>>("/market/universes", {
      params: { marketMode },
    }),

  getPipelineStatus: () =>
    apiClient.get<PipelineStatusResponse>("/market/pipeline-status"),
};

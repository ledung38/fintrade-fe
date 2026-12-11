import { apiClient } from "@/services/api";
import type {
  OrderBookDepth,
  OrderBookSource,
  Trade,
} from "@/types/trading";

export const matchingApi = {
  getOrderBookDepth: (
    symbol: string,
    limit = 20,
    source: OrderBookSource = "merged",
  ) =>
    apiClient.get<OrderBookDepth>(
      `/matching/orderbook/${encodeURIComponent(symbol.toUpperCase())}`,
      { params: { limit, source } },
    ),

  getRecentTrades: (symbol: string, limit = 50) =>
    apiClient.get<Trade[]>(
      `/matching/trades/${encodeURIComponent(symbol.toUpperCase())}`,
      { params: { limit } },
    ),

  getMyTrades: (limit = 50) =>
    apiClient.get<Trade[]>("/matching/my-trades", { params: { limit } }),
};

import { apiClient } from "@/services/api";
import type { OrderBookDepth, Trade } from "@/types/trading";

export const matchingApi = {
  getOrderBookDepth: (symbol: string, limit = 20) =>
    apiClient.get<OrderBookDepth>(
      `/matching/orderbook/${encodeURIComponent(symbol.toUpperCase())}`,
      { params: { limit } },
    ),

  getRecentTrades: (symbol: string, limit = 50) =>
    apiClient.get<Trade[]>(
      `/matching/trades/${encodeURIComponent(symbol.toUpperCase())}`,
      { params: { limit } },
    ),

  getMyTrades: (limit = 50) =>
    apiClient.get<Trade[]>("/matching/my-trades", { params: { limit } }),
};

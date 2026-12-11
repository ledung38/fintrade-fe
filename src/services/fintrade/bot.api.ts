import { apiClient } from "@/services/api";
import type {
  BotAuditResult,
  BotConfig,
  BotEquityHistoryResponse,
  CompareBotsEquityResponse,
  CreateBotRequest,
  EnrichedBotPosition,
  EquityRange,
  ExecutionMode,
  PersonalEquityHistoryResponse,
  SignalPipelineStatus,
  Trade,
} from "@/types/trading";

export const botApi = {
  createBot: (payload: CreateBotRequest) =>
    apiClient.post<BotConfig>("/bots", payload),

  getUserBots: () => apiClient.get<BotConfig[]>("/bots"),

  getBotById: (id: number) => apiClient.get<BotConfig>(`/bots/${id}`),

  getBotPositions: (id: number) =>
    apiClient.get<EnrichedBotPosition[]>(`/bots/${id}/positions`),

  getBotTrades: (id: number, limit = 100) =>
    apiClient.get<Trade[]>(`/bots/${id}/trades`, { params: { limit } }),

  auditBot: (id: number) => apiClient.get<BotAuditResult>(`/bots/${id}/audit`),

  getBotEquityHistory: (
    id: number,
    range: EquityRange = "7d",
    benchmark = false,
  ) =>
    apiClient.get<BotEquityHistoryResponse>(`/bots/${id}/equity-history`, {
      params: { range, benchmark: benchmark ? "true" : "false" },
    }),

  compareBotsEquity: (botIds: number[], range: EquityRange = "7d") =>
    apiClient.get<CompareBotsEquityResponse>("/bots/analytics/compare", {
      params: { botIds: botIds.join(","), range },
    }),

  getPersonalEquityHistory: (
    range: EquityRange = "7d",
    executionMode: ExecutionMode = "PAPER",
    benchmark = true,
  ) =>
    apiClient.get<PersonalEquityHistoryResponse>(
      "/bots/analytics/personal-equity",
      {
        params: {
          range,
          executionMode,
          benchmark: benchmark ? "true" : "false",
        },
      },
    ),

  startBot: (id: number) => apiClient.patch<BotConfig>(`/bots/${id}/start`),

  stopBot: (id: number) => apiClient.patch<BotConfig>(`/bots/${id}/stop`),

  deleteBot: (id: number) =>
    apiClient.delete<{ success: boolean }>(`/bots/${id}`),

  getSignalPipelineStatus: () =>
    apiClient.get<SignalPipelineStatus>("/bots/signals/status"),
};

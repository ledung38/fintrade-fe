import { apiClient } from "@/services/api";
import type {
  BotConfig,
  CreateBotRequest,
  EnrichedBotPosition,
  SignalPipelineStatus,
} from "@/types/trading";

export const botApi = {
  createBot: (payload: CreateBotRequest) =>
    apiClient.post<BotConfig>("/bots", payload),

  getUserBots: () => apiClient.get<BotConfig[]>("/bots"),

  getBotById: (id: number) => apiClient.get<BotConfig>(`/bots/${id}`),

  getBotPositions: (id: number) =>
    apiClient.get<EnrichedBotPosition[]>(`/bots/${id}/positions`),

  startBot: (id: number) => apiClient.patch<BotConfig>(`/bots/${id}/start`),

  stopBot: (id: number) => apiClient.patch<BotConfig>(`/bots/${id}/stop`),

  deleteBot: (id: number) =>
    apiClient.delete<{ success: boolean }>(`/bots/${id}`),

  getSignalPipelineStatus: () =>
    apiClient.get<SignalPipelineStatus>("/bots/signals/status"),
};

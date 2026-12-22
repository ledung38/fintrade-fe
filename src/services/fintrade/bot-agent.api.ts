import { apiClient } from "@/services/api";
import type {
  BotAgentDetail,
  BotAgentEquityHistoryResponse,
  BotAgentSummary,
  BotConfig,
  CopyBotAgentRequest,
  EquityRange,
  ListBotAgentsParams,
  UpdateBotAgentSettingsRequest,
} from "@/types/trading";

export const botAgentApi = {
  uploadBotAgent: (configFile: File, pyFiles: File[]) => {
    const formData = new FormData();
    formData.append("config", configFile);
    for (const file of pyFiles) {
      formData.append("files", file);
    }
    return apiClient.post<BotAgentSummary>("/bot-agents/upload", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      timeout: 30_000,
    });
  },

  resimulate: (id: number) =>
    apiClient.post<BotAgentSummary>(`/bot-agents/${id}/resimulate`),

  listAgents: (params?: ListBotAgentsParams) =>
    apiClient.get<BotAgentSummary[]>("/bot-agents", {
      params: {
        ...(params?.mine ? { mine: "true" } : {}),
        ...(params?.interval ? { interval: params.interval } : {}),
        ...(params?.universe ? { universe: params.universe } : {}),
        ...(params?.sortBy ? { sortBy: params.sortBy } : {}),
      },
    }),

  getAgentDetail: (id: number) =>
    apiClient.get<BotAgentDetail>(`/bot-agents/${id}`),

  getAgentEquityHistory: (id: number, range: EquityRange = "30d") =>
    apiClient.get<BotAgentEquityHistoryResponse>(
      `/bot-agents/${id}/equity-history`,
      { params: { range } },
    ),

  updateSettings: (id: number, payload: UpdateBotAgentSettingsRequest) =>
    apiClient.patch<BotAgentSummary>(`/bot-agents/${id}/settings`, payload),

  copyBotAgent: (id: number, payload: CopyBotAgentRequest) =>
    apiClient.post<BotConfig>(`/bot-agents/${id}/copy`, payload),
};

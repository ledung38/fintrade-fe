import { apiClient } from "@/services/api";
import type {
  CentrifugoSubscriptionTokenResponse,
  CentrifugoTokenResponse,
  RealtimeGatewayStatus,
} from "@/types/trading";

export const realtimeApi = {
  getConnectionToken: (userId?: number) =>
    apiClient.post<CentrifugoTokenResponse>("/realtime/token", {
      ...(userId ? { userId } : {}),
    }),

  getSubscriptionToken: (channel: string, userId?: number) =>
    apiClient.post<CentrifugoSubscriptionTokenResponse>(
      "/realtime/subscribe-token",
      {
        channel,
        ...(userId ? { userId } : {}),
      },
    ),

  getStatus: () => apiClient.get<RealtimeGatewayStatus>("/realtime/status"),
};

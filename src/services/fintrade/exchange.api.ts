import { apiClient } from "@/services/api";
import type {
  BinanceLiveBalanceItem,
  CreateExchangeCredentialRequest,
  ExchangeCredential,
  ExchangeEnvironment,
  UpdateCredentialRiskRequest,
  VerifyCredentialResult,
} from "@/types/trading";

export const exchangeApi = {
  createCredential: (payload: CreateExchangeCredentialRequest) =>
    apiClient.post<ExchangeCredential>("/exchange/credentials", payload),

  listCredentials: () =>
    apiClient.get<ExchangeCredential[]>("/exchange/credentials"),

  verifyCredential: (id: number) =>
    apiClient.post<VerifyCredentialResult>(
      `/exchange/credentials/${id}/verify`,
    ),

  getLiveBalances: (id: number) =>
    apiClient.get<{
      credentialId: number;
      environment: ExchangeEnvironment;
      balances: BinanceLiveBalanceItem[];
    }>(`/exchange/credentials/${id}/balances`),

  updateRiskControls: (id: number, payload: UpdateCredentialRiskRequest) =>
    apiClient.patch<ExchangeCredential>(
      `/exchange/credentials/${id}/risk`,
      payload,
    ),

  deleteCredential: (id: number) =>
    apiClient.delete<{ success: boolean }>(`/exchange/credentials/${id}`),
};

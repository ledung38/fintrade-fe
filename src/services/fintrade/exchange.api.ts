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

  getLiveBalances: (id: number, refresh = false) =>
    apiClient.get<{
      credentialId: number;
      environment: ExchangeEnvironment;
      balances: BinanceLiveBalanceItem[];
      fetchedAt?: string;
      cached?: boolean;
    }>(`/exchange/credentials/${id}/balances`, {
      params: refresh ? { refresh: "true" } : undefined,
    }),

  getLiveFuturesAccount: (id: number) =>
    apiClient.get<{
      credentialId: number;
      environment: ExchangeEnvironment;
      balances: BinanceLiveBalanceItem[];
      positions: {
        symbol: string;
        positionAmt: string;
        entryPrice: string;
        markPrice: string;
        unRealizedProfit: string;
        liquidationPrice: string;
        leverage: string;
        marginType: string;
        isolatedMargin: string;
      }[];
      fetchedAt: string;
    }>(`/exchange/credentials/${id}/futures`),

  updateRiskControls: (id: number, payload: UpdateCredentialRiskRequest) =>
    apiClient.patch<ExchangeCredential>(
      `/exchange/credentials/${id}/risk`,
      payload,
    ),

  deleteCredential: (id: number) =>
    apiClient.delete<{ success: boolean }>(`/exchange/credentials/${id}`),
};

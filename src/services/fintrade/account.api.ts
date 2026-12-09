import { apiClient } from "@/services/api";
import type {
  AuditAccountResponse,
  BalanceType,
  DepositFaucetRequest,
  GetBalancesResponse,
  LedgerDirection,
  LedgerEntry,
  LedgerReferenceType,
  PaginatedResponse,
} from "@/types/trading";

export interface GetLedgerParams {
  page?: number;
  take?: number;
  sortBy?: "ASC" | "DESC";
  currency?: string;
  balanceType?: BalanceType;
  direction?: LedgerDirection;
  referenceType?: LedgerReferenceType;
}

export const accountApi = {
  getBalances: () => apiClient.get<GetBalancesResponse>("/accounts/balances"),

  faucet: (payload: DepositFaucetRequest) =>
    apiClient.post<{ account: unknown; ledgerEntry: LedgerEntry }>(
      "/accounts/faucet",
      {
        currency: payload.currency.trim().toUpperCase(),
        amount: payload.amount,
      },
    ),

  getLedgerHistory: (params?: GetLedgerParams) =>
    apiClient.get<PaginatedResponse<LedgerEntry>>("/accounts/ledger", {
      params,
    }),

  auditAccount: (currency: string) =>
    apiClient.get<AuditAccountResponse>(
      `/accounts/audit/${encodeURIComponent(currency.trim().toUpperCase())}`,
    ),
};

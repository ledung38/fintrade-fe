import { env } from "@/config/env";
import { ROUTES } from "@/lib/constants";
import { tokenStore } from "@/services/auth/token-store";
import { CustomAxiosInstance } from "@/services/http/client-api";
import useBoundStore from "@/stores";

function handleUnauthorized(): void {
  tokenStore.clearAccessToken();
  useBoundStore.getState().resetUserSlice();

  if (
    typeof window !== "undefined" &&
    window.location.pathname !== ROUTES.LOGIN
  ) {
    window.location.assign(ROUTES.LOGIN);
  }
}

/**
 * Shared client-side HTTP instance for FinTrade Backend (`http://localhost:8000/api`):
 * - Uses Bearer JWT authentication (no cookies -> avoids CORS wildcard conflict with fintrade-be).
 * - Automatically clears session and redirects to `/login` on 401.
 */
export const apiClient = new CustomAxiosInstance({
  baseURL: env.NEXT_PUBLIC_BASE_URL,
  withCredentials: false,
  getAccessToken: () => tokenStore.getAccessToken(),
  onUnauthorized: handleUnauthorized,
});

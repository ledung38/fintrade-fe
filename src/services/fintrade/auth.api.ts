import { apiClient } from "@/services/api";
import type { LoginRequest, LoginResponse } from "@/types/trading";

export const authApi = {
  login: (payload: LoginRequest) =>
    apiClient.post<LoginResponse>("/admin/login", payload),
};

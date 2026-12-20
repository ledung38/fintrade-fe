import { apiClient } from "@/services/api";
import type {
  LoginRequest,
  LoginResponse,
  RegisterRequest,
} from "@/types/trading";

export const authApi = {
  login: (payload: LoginRequest) =>
    apiClient.post<LoginResponse>("/admin/login", payload),
  register: (payload: RegisterRequest) =>
    apiClient.post<LoginResponse>("/admin/register", payload),
};

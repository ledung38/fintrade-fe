import Axios, {
  type AxiosInstance,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";

export type ApiErrorResponse = {
  message: string;
  code?: string;
  status?: number;
  data?: unknown;
};

export class ClientApiError extends Error {
  readonly code?: string;
  readonly status?: number;
  readonly data?: unknown;

  constructor(payload: ApiErrorResponse) {
    super(payload.message);
    this.name = "ClientApiError";
    this.code = payload.code;
    this.status = payload.status;
    this.data = payload.data;
  }
}

export type RefreshTokenResult = string | boolean | null;

export interface ClientApiOptions {
  baseURL?: string;
  timeout?: number;
  withCredentials?: boolean;
  /** Return the current access token to inject into `Authorization: Bearer <token>`. */
  getAccessToken?: () => string | null | Promise<string | null>;
  /**
   * Called once (single-flight) when a 401 response occurs.
   * - Return a non-empty `string` to retry queued requests with the new Bearer token.
   * - Return `true` to retry queued requests without changing headers (e.g. HttpOnly cookie auth).
   * - Return `null` / `false` or throw to signal refresh failure and trigger `onUnauthorized`.
   */
  refreshAccessToken?: () => Promise<RefreshTokenResult>;
  /** Called when authentication cannot be recovered (e.g. redirect to login / clear session). */
  onUnauthorized?: () => void | Promise<void>;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const DEFAULT_TIMEOUT_MS = 15_000;

export class CustomAxiosInstance {
  readonly instance: AxiosInstance;
  private refreshPromise: Promise<RefreshTokenResult> | null = null;

  constructor(optionsOrBaseUrl?: string | ClientApiOptions) {
    const options: ClientApiOptions =
      typeof optionsOrBaseUrl === "string"
        ? { baseURL: optionsOrBaseUrl }
        : (optionsOrBaseUrl ?? {});

    this.instance = Axios.create({
      baseURL: options.baseURL,
      timeout: options.timeout ?? DEFAULT_TIMEOUT_MS,
      withCredentials: options.withCredentials,
      headers: {
        "Content-Type": "application/json",
      },
    });

    this.instance.interceptors.request.use(
      async (config) => {
        if (options.getAccessToken && !config.headers.Authorization) {
          const token = await options.getAccessToken();
          if (token) {
            config.headers.Authorization = `Bearer ${token}`;
          }
        }
        return config;
      },
      (error) => Promise.reject(error),
    );

    this.instance.interceptors.response.use(
      (response: AxiosResponse) => response,
      async (error: unknown) => {
        if (!Axios.isAxiosError(error) || error.response?.status !== 401) {
          return Promise.reject(error);
        }

        const originalRequest = error.config as
          | RetryableRequestConfig
          | undefined;

        // No refresh handler or this request already retried -> unauthorized
        if (
          !originalRequest ||
          originalRequest._retry ||
          !options.refreshAccessToken
        ) {
          await options.onUnauthorized?.();
          return Promise.reject(error);
        }

        originalRequest._retry = true;

        try {
          const refreshed = await this.runSingleFlightRefresh(
            options.refreshAccessToken,
            options.onUnauthorized,
          );

          if (!refreshed) {
            return Promise.reject(error);
          }

          if (typeof refreshed === "string") {
            originalRequest.headers.Authorization = `Bearer ${refreshed}`;
          }

          return this.instance.request(originalRequest);
        } catch {
          return Promise.reject(error);
        }
      },
    );
  }

  /**
   * Ensures concurrent 401 responses share a single refresh call,
   * avoiding refresh-token race conditions and duplicate `onUnauthorized` calls.
   */
  private runSingleFlightRefresh(
    refreshAccessToken: () => Promise<RefreshTokenResult>,
    onUnauthorized?: () => void | Promise<void>,
  ): Promise<RefreshTokenResult> {
    if (!this.refreshPromise) {
      this.refreshPromise = (async () => {
        try {
          const result = await refreshAccessToken();
          if (!result) {
            await onUnauthorized?.();
            return null;
          }
          return result;
        } catch (refreshError) {
          await onUnauthorized?.();
          throw refreshError;
        } finally {
          this.refreshPromise = null;
        }
      })();
    }

    return this.refreshPromise;
  }

  private async request<T>(config: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.instance.request<T>(config);
      return response.data;
    } catch (error: unknown) {
      if (Axios.isAxiosError(error)) {
        const responseData = error.response?.data as
          | Partial<ApiErrorResponse>
          | undefined;

        throw new ClientApiError({
          message: responseData?.message || "Lỗi kết nối, vui lòng thử lại sau",
          code: responseData?.code ?? error.code,
          status: error.response?.status,
          data: responseData?.data ?? error.response?.data,
        });
      }
      throw error;
    }
  }

  get<T = unknown>(path: string, config?: AxiosRequestConfig): Promise<T> {
    return this.request<T>({ ...config, method: "GET", url: path });
  }

  post<T = unknown, D = unknown>(
    path: string,
    data?: D,
    config?: AxiosRequestConfig,
  ): Promise<T> {
    return this.request<T>({ ...config, method: "POST", url: path, data });
  }

  put<T = unknown, D = unknown>(
    path: string,
    data?: D,
    config?: AxiosRequestConfig,
  ): Promise<T> {
    return this.request<T>({ ...config, method: "PUT", url: path, data });
  }

  patch<T = unknown, D = unknown>(
    path: string,
    data?: D,
    config?: AxiosRequestConfig,
  ): Promise<T> {
    return this.request<T>({ ...config, method: "PATCH", url: path, data });
  }

  delete<T = unknown>(path: string, config?: AxiosRequestConfig): Promise<T> {
    return this.request<T>({ ...config, method: "DELETE", url: path });
  }
}

export default CustomAxiosInstance;

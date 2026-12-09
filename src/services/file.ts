import { apiClient } from "@/services/http/api-client";
import type CustomAxiosInstance from "@/services/http/client-api";

export class FileApi {
  readonly apiInstance: CustomAxiosInstance;

  constructor(apiInstance: CustomAxiosInstance) {
    this.apiInstance = apiInstance;
  }
}

export const fileApi = new FileApi(apiClient);

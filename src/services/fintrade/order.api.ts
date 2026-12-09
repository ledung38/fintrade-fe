import { apiClient } from "@/services/api";
import type {
  CreateOrderRequest,
  CreateOrderResponse,
  Order,
  OrderSide,
  OrderStatus,
  OrderType,
  PaginatedResponse,
} from "@/types/trading";

export interface GetOrdersParams {
  page?: number;
  take?: number;
  symbol?: string;
  side?: OrderSide;
  type?: OrderType;
  status?: OrderStatus;
}

export function generateOrderIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `ord-${crypto.randomUUID()}`;
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export const orderApi = {
  createOrder: (payload: CreateOrderRequest, idempotencyKey?: string) =>
    apiClient.post<CreateOrderResponse>(
      "/orders",
      {
        ...payload,
        symbol: payload.symbol.trim().toUpperCase(),
      },
      {
        headers: {
          "Idempotency-Key": idempotencyKey ?? generateOrderIdempotencyKey(),
        },
      },
    ),

  getOrders: (params?: GetOrdersParams) =>
    apiClient.get<PaginatedResponse<Order>>("/orders", { params }),

  getOrderById: (id: number) => apiClient.get<Order>(`/orders/${id}`),

  cancelOrder: (id: number) => apiClient.delete<Order>(`/orders/${id}`),

  getQueueStatus: () =>
    apiClient.get<{ rabbitmq: Record<string, unknown>; timestamp: string }>(
      "/orders/queue-status",
    ),
};

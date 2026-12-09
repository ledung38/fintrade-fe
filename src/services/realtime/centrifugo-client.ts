import { Centrifuge, type Subscription } from "centrifuge";
import { env } from "@/config/env";
import { realtimeApi } from "@/services/fintrade";
import type { RealtimeConnectionState } from "@/types/trading";

export const CENTRIFUGO_CHANNELS = {
  ticks: (symbol: string) => `public:ticks:${symbol.toUpperCase()}`,
  orderbook: (symbol: string) => `public:orderbook:${symbol.toUpperCase()}`,
  trades: (symbol: string) => `public:trades:${symbol.toUpperCase()}`,
  candles: (symbol: string, interval: string) =>
    `public:candles:${symbol.toUpperCase()}:${interval}`,
  personal: (userId: number | string) => `personal:${userId}`,
} as const;

type MessageHandler<T = unknown> = (data: T) => void;
type StateListener = (state: RealtimeConnectionState) => void;

interface ManagedSub {
  subscription: Subscription;
  handlers: Set<MessageHandler>;
}

/**
 * Reference-counted Centrifugo v5 WebSocket client singleton.
 * - Lazily fetches connection JWT from `POST /api/realtime/token`.
 * - Fetches private subscription JWT from `POST /api/realtime/subscribe-token` for `personal:*`.
 * - Multiplexes multiple React component listeners onto 1 Centrifugo Subscription per channel.
 */
class CentrifugoClientManager {
  private client: Centrifuge | null = null;
  private currentUserId: number | undefined = undefined;
  private state: RealtimeConnectionState = "disconnected";
  private readonly subs = new Map<string, ManagedSub>();
  private readonly stateListeners = new Set<StateListener>();

  getState(): RealtimeConnectionState {
    return this.state;
  }

  onStateChange(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private setState(next: RealtimeConnectionState): void {
    if (this.state === next) return;
    this.state = next;
    for (const listener of this.stateListeners) {
      listener(next);
    }
  }

  connect(userId?: number): Centrifuge {
    if (this.client && this.currentUserId === userId) {
      return this.client;
    }

    if (this.client) {
      this.disconnect();
    }

    this.currentUserId = userId;
    const wsUrl = env.NEXT_PUBLIC_CENTRIFUGO_WS_URL;

    const client = new Centrifuge(wsUrl, {
      getToken: async () => {
        const res = await realtimeApi.getConnectionToken(userId);
        return res.token;
      },
      minReconnectDelay: 1000,
      maxReconnectDelay: 15000,
    });

    client.on("connecting", () => this.setState("connecting"));
    client.on("connected", () => this.setState("connected"));
    client.on("disconnected", () => this.setState("disconnected"));

    this.client = client;
    client.connect();
    return client;
  }

  disconnect(): void {
    for (const { subscription } of this.subs.values()) {
      subscription.unsubscribe();
      this.client?.removeSubscription(subscription);
    }
    this.subs.clear();

    if (this.client) {
      this.client.disconnect();
      this.client = null;
    }
    this.currentUserId = undefined;
    this.setState("disconnected");
  }

  subscribe<T = unknown>(
    channel: string,
    handler: MessageHandler<T>,
    options?: { isPrivate?: boolean; userId?: number },
  ): () => void {
    const client = this.connect(options?.userId ?? this.currentUserId);
    let managed = this.subs.get(channel);

    if (!managed) {
      const existingSub = client.getSubscription(channel);
      const sub =
        existingSub ??
        client.newSubscription(
          channel,
          options?.isPrivate
            ? {
                getToken: async () => {
                  const res = await realtimeApi.getSubscriptionToken(
                    channel,
                    options.userId ?? this.currentUserId,
                  );
                  return res.token;
                },
              }
            : undefined,
        );

      const handlers = new Set<MessageHandler>();
      sub.on("publication", (ctx) => {
        for (const fn of handlers) {
          try {
            fn(ctx.data);
          } catch {
            // Isolate consumer callback errors from the WS loop
          }
        }
      });

      sub.subscribe();
      managed = { subscription: sub, handlers };
      this.subs.set(channel, managed);
    }

    const typedHandler = handler as MessageHandler;
    managed.handlers.add(typedHandler);

    return () => {
      const entry = this.subs.get(channel);
      if (!entry) return;
      entry.handlers.delete(typedHandler);
      if (entry.handlers.size === 0) {
        entry.subscription.unsubscribe();
        this.client?.removeSubscription(entry.subscription);
        this.subs.delete(channel);
      }
    };
  }
}

export const centrifugoClient = new CentrifugoClientManager();

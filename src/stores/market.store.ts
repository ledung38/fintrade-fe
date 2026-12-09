import { StateCreator } from "zustand";
import type {
  CandleInterval,
  MarketSymbolInfo,
  MarketTick,
  RealtimeConnectionState,
  UniverseTierSummary,
} from "@/types/trading";

export type TMarketSlice = {
  symbols: MarketSymbolInfo[];
  selectedSymbol: string;
  selectedInterval: CandleInterval;
  tickers: Record<string, MarketTick>;
  universes: Record<string, UniverseTierSummary>;
  realtimeState: RealtimeConnectionState;
  setSymbols: (symbols: MarketSymbolInfo[]) => void;
  setSelectedSymbol: (symbol: string) => void;
  setSelectedInterval: (interval: CandleInterval) => void;
  setTickers: (tickers: Record<string, MarketTick>) => void;
  upsertTick: (tick: MarketTick) => void;
  setUniverses: (universes: Record<string, UniverseTierSummary>) => void;
  setRealtimeState: (state: RealtimeConnectionState) => void;
};

const createMarketSlice: StateCreator<TMarketSlice, [], [], TMarketSlice> = (
  set,
) => ({
  symbols: [],
  selectedSymbol: "BTCUSDT",
  selectedInterval: "5m",
  tickers: {},
  universes: {},
  realtimeState: "disconnected",

  setSymbols: (symbols) => set(() => ({ symbols })),

  setSelectedSymbol: (symbol) =>
    set(() => ({ selectedSymbol: symbol.trim().toUpperCase() })),

  setSelectedInterval: (selectedInterval) => set(() => ({ selectedInterval })),

  setTickers: (tickers) => set(() => ({ tickers })),

  upsertTick: (tick) =>
    set((state) => {
      const sym = tick.symbol.toUpperCase();
      const existing = state.tickers[sym];
      if (existing && existing.timestamp > tick.timestamp) {
        return state;
      }
      return {
        tickers: {
          ...state.tickers,
          [sym]: { ...tick, symbol: sym },
        },
      };
    }),

  setUniverses: (universes) => set(() => ({ universes })),

  setRealtimeState: (realtimeState) => set(() => ({ realtimeState })),
});

export { createMarketSlice };

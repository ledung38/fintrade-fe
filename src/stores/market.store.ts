import { StateCreator } from "zustand";
import {
  DEFAULT_DISPLAY_TIMEZONE,
  saveStoredTimezone,
  type DisplayTimezone,
} from "@/lib/utils/datetime";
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
  displayTimezone: DisplayTimezone;
  tickers: Record<string, MarketTick>;
  universes: Record<string, UniverseTierSummary>;
  realtimeState: RealtimeConnectionState;
  setSymbols: (symbols: MarketSymbolInfo[]) => void;
  setSelectedSymbol: (symbol: string) => void;
  setSelectedInterval: (interval: CandleInterval) => void;
  setDisplayTimezone: (tz: DisplayTimezone) => void;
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
  displayTimezone: DEFAULT_DISPLAY_TIMEZONE,
  tickers: {},
  universes: {},
  realtimeState: "disconnected",

  setSymbols: (symbols) => set(() => ({ symbols })),

  setSelectedSymbol: (symbol) =>
    set(() => ({ selectedSymbol: symbol.trim().toUpperCase() })),

  setSelectedInterval: (selectedInterval) => set(() => ({ selectedInterval })),

  setDisplayTimezone: (displayTimezone) => {
    saveStoredTimezone(displayTimezone);
    set(() => ({ displayTimezone }));
  },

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

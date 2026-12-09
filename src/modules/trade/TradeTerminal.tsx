"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Routes } from "@/lib/enum/routes";
import { toBigNumber } from "@/lib/utils/financial";
import {
  accountApi,
  marketApi,
  matchingApi,
  orderApi,
} from "@/services/fintrade";
import {
  CENTRIFUGO_CHANNELS,
  centrifugoClient,
} from "@/services/realtime/centrifugo-client";
import useBoundStore from "@/stores";
import type {
  AccountBalanceItem,
  CandleInterval,
  Candlestick,
  MarketTick,
  Order,
  OrderBookDepth,
  Trade,
} from "@/types/trading";
import { CandlestickChart } from "./components/CandlestickChart";
import { OrderBookPanel } from "./components/OrderBookPanel";
import { OrderFormPanel } from "./components/OrderFormPanel";
import { RecentTradesPanel } from "./components/RecentTradesPanel";
import { SymbolSelectorBar } from "./components/SymbolSelectorBar";
import { UserOrdersPanel } from "./components/UserOrdersPanel";

interface TickWsMessage {
  type: "TICK";
  data: MarketTick;
}

interface CandleWsMessage {
  type: "CANDLE";
  isClosed: boolean;
  data: Candlestick;
}

interface DepthWsMessage {
  type: "DEPTH";
  data: OrderBookDepth;
}

interface TradeWsMessage {
  type: "TRADE_EXECUTED";
  data: {
    tradeId: number;
    symbol: string;
    buyOrderId: number | null;
    sellOrderId: number | null;
    buyerId: number | null;
    sellerId: number | null;
    price: string;
    quantity: string;
    quoteAmount: string;
    takerSide: "BUY" | "SELL";
    isSimulatedLiquidity: boolean;
    timestamp: number;
  };
}

export function TradeTerminal() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const symbols = useBoundStore((s) => s.symbols);
  const selectedSymbol = useBoundStore((s) => s.selectedSymbol);
  const selectedInterval = useBoundStore((s) => s.selectedInterval);
  const tickers = useBoundStore((s) => s.tickers);
  const universes = useBoundStore((s) => s.universes);
  const userDetail = useBoundStore((s) => s.userDetail);
  const isAuthenticated = useBoundStore((s) => s.isAuthenticated);

  const setSymbols = useBoundStore((s) => s.setSymbols);
  const setSelectedSymbol = useBoundStore((s) => s.setSelectedSymbol);
  const setSelectedInterval = useBoundStore((s) => s.setSelectedInterval);
  const setTickers = useBoundStore((s) => s.setTickers);
  const upsertTick = useBoundStore((s) => s.upsertTick);
  const setUniverses = useBoundStore((s) => s.setUniverses);

  const [candles, setCandles] = useState<Candlestick[]>([]);
  const [liveCandle, setLiveCandle] = useState<Candlestick | null>(null);
  const [loadingCandles, setLoadingCandles] = useState(false);
  const [depth, setDepth] = useState<OrderBookDepth | null>(null);
  const [recentTrades, setRecentTrades] = useState<Trade[]>([]);
  const [balances, setBalances] = useState<AccountBalanceItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [myTrades, setMyTrades] = useState<Trade[]>([]);
  const [clickedPrice, setClickedPrice] = useState<string | null>(null);
  const [priceDirection, setPriceDirection] = useState<"up" | "down" | "flat">(
    "flat",
  );
  const prevPriceRef = useRef<string | null>(null);

  // Sync ?symbol= query param on mount / URL change
  useEffect(() => {
    const querySym = searchParams.get("symbol");
    if (querySym && querySym.trim().toUpperCase() !== selectedSymbol) {
      setSelectedSymbol(querySym.trim().toUpperCase());
    }
  }, [searchParams, selectedSymbol, setSelectedSymbol]);

  // Initial market metadata hydration (symbols, tickers, universes)
  useEffect(() => {
    let active = true;
    const loadMetadata = async () => {
      const [symRes, tickRes, univRes] = await Promise.allSettled([
        marketApi.getSymbols(),
        marketApi.getAllTickers(),
        marketApi.getAllUniverses("SPOT"),
      ]);
      if (!active) return;
      if (symRes.status === "fulfilled" && symRes.value.length > 0) {
        setSymbols(symRes.value);
      }
      if (tickRes.status === "fulfilled") {
        setTickers(tickRes.value);
      }
      if (univRes.status === "fulfilled") {
        setUniverses(univRes.value);
      }
    };

    void loadMetadata();

    // Gentle 4s ticker poll keeps altcoin prices fresh even if WS only streams featured @trade
    const poll = setInterval(() => {
      void marketApi
        .getAllTickers()
        .then((all) => {
          if (active) setTickers(all);
        })
        .catch(() => {
          // Ignore transient poll errors
        });
    }, 4000);

    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [setSymbols, setTickers, setUniverses]);

  // Load user balances, orders, and trades when authenticated
  const refreshUserTradingState = useCallback(async () => {
    if (!isAuthenticated) {
      setBalances([]);
      setOrders([]);
      setMyTrades([]);
      return;
    }

    const [balRes, ordRes, trdRes] = await Promise.allSettled([
      accountApi.getBalances(),
      orderApi.getOrders({ page: 1, take: 50 }),
      matchingApi.getMyTrades(50),
    ]);

    if (balRes.status === "fulfilled") {
      setBalances(balRes.value.balances);
    }
    if (ordRes.status === "fulfilled") {
      setOrders(ordRes.value.data);
    }
    if (trdRes.status === "fulfilled") {
      setMyTrades(trdRes.value);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void refreshUserTradingState();
  }, [refreshUserTradingState]);

  // Load symbol-specific candles, orderbook depth, and recent trades
  useEffect(() => {
    let active = true;
    setLoadingCandles(true);
    setLiveCandle(null);
    prevPriceRef.current = null;
    setPriceDirection("flat");

    Promise.allSettled([
      marketApi.getCandles({
        symbol: selectedSymbol,
        interval: selectedInterval,
        limit: 200,
      }),
      matchingApi.getOrderBookDepth(selectedSymbol, 20),
      matchingApi.getRecentTrades(selectedSymbol, 40),
    ]).then(([candleRes, depthRes, tradesRes]) => {
      if (!active) return;
      setCandles(candleRes.status === "fulfilled" ? candleRes.value : []);
      setDepth(depthRes.status === "fulfilled" ? depthRes.value : null);
      setRecentTrades(tradesRes.status === "fulfilled" ? tradesRes.value : []);
      setLoadingCandles(false);
    });

    return () => {
      active = false;
    };
  }, [selectedSymbol, selectedInterval]);

  // Subscribe to Centrifugo live public streams for active symbol + interval
  useEffect(() => {
    const unsubTick = centrifugoClient.subscribe<TickWsMessage>(
      CENTRIFUGO_CHANNELS.ticks(selectedSymbol),
      (msg) => {
        if (msg?.type !== "TICK" || !msg.data) return;
        upsertTick(msg.data);
      },
      { userId: userDetail?.id },
    );

    const unsubCandle = centrifugoClient.subscribe<CandleWsMessage>(
      CENTRIFUGO_CHANNELS.candles(selectedSymbol, selectedInterval),
      (msg) => {
        if (msg?.type !== "CANDLE" || !msg.data) return;
        setLiveCandle(msg.data);
      },
      { userId: userDetail?.id },
    );

    const unsubDepth = centrifugoClient.subscribe<DepthWsMessage>(
      CENTRIFUGO_CHANNELS.orderbook(selectedSymbol),
      (msg) => {
        if (msg?.type !== "DEPTH" || !msg.data) return;
        setDepth(msg.data);
      },
      { userId: userDetail?.id },
    );

    const unsubTrades = centrifugoClient.subscribe<TradeWsMessage>(
      CENTRIFUGO_CHANNELS.trades(selectedSymbol),
      (msg) => {
        if (msg?.type !== "TRADE_EXECUTED" || !msg.data) return;
        const d = msg.data;
        const nextTrade: Trade = {
          id: d.tradeId,
          symbol: d.symbol,
          buyOrderId: d.buyOrderId,
          sellOrderId: d.sellOrderId,
          buyerId: d.buyerId,
          sellerId: d.sellerId,
          price: d.price,
          quantity: d.quantity,
          quoteAmount: d.quoteAmount,
          takerSide: d.takerSide,
          isSimulatedLiquidity: d.isSimulatedLiquidity,
          createdAt: new Date(d.timestamp).toISOString(),
        };
        setRecentTrades((prev) => [nextTrade, ...prev].slice(0, 50));
      },
      { userId: userDetail?.id },
    );

    return () => {
      unsubTick();
      unsubCandle();
      unsubDepth();
      unsubTrades();
    };
  }, [selectedSymbol, selectedInterval, upsertTick, userDetail?.id]);

  // Subscribe to private personal channel for instant Order & Balance updates
  useEffect(() => {
    if (!isAuthenticated || !userDetail?.id) return;

    const unsubPersonal = centrifugoClient.subscribe(
      CENTRIFUGO_CHANNELS.personal(userDetail.id),
      () => {
        void refreshUserTradingState();
      },
      { isPrivate: true, userId: userDetail.id },
    );

    return () => {
      unsubPersonal();
    };
  }, [isAuthenticated, userDetail?.id, refreshUserTradingState]);

  // Track live price direction flash
  const currentPrice = tickers[selectedSymbol]?.price ?? null;
  useEffect(() => {
    if (!currentPrice) return;
    const prev = prevPriceRef.current;
    if (prev) {
      const cmp = toBigNumber(currentPrice).comparedTo(toBigNumber(prev));
      if (cmp !== null && cmp > 0) setPriceDirection("up");
      else if (cmp !== null && cmp < 0) setPriceDirection("down");
    }
    prevPriceRef.current = currentPrice;
  }, [currentPrice]);

  const currentSymbolInfo = useMemo(
    () =>
      symbols.find((s) => s.symbol === selectedSymbol) ?? {
        symbol: selectedSymbol,
        baseCurrency: selectedSymbol.replace(/USDT$/, ""),
        quoteCurrency: "USDT",
        priceDecimals: 2,
        quantityDecimals: 5,
      },
    [symbols, selectedSymbol],
  );

  const handleSelectSymbol = (sym: string) => {
    const upper = sym.trim().toUpperCase();
    setSelectedSymbol(upper);
    setClickedPrice(null);
    router.replace(`${Routes.TRADE}?symbol=${encodeURIComponent(upper)}`, {
      scroll: false,
    });
  };

  const handleSelectInterval = (iv: CandleInterval) => {
    setSelectedInterval(iv);
  };

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col bg-background">
      <SymbolSelectorBar
        selectedSymbol={selectedSymbol}
        selectedInterval={selectedInterval}
        symbols={symbols}
        tickers={tickers}
        universes={universes}
        priceDirection={priceDirection}
        onSelectSymbol={handleSelectSymbol}
        onSelectInterval={handleSelectInterval}
      />

      {/* Main 3-Column Trading Grid */}
      <div className="grid flex-1 grid-cols-1 gap-px bg-border lg:grid-cols-12">
        {/* Left/Center: Chart + User Orders/Trades */}
        <div className="flex flex-col lg:col-span-7 xl:col-span-7">
          <CandlestickChart
            symbol={selectedSymbol}
            interval={selectedInterval}
            candles={candles}
            liveCandle={liveCandle}
            loading={loadingCandles}
          />
          <div className="flex-1 bg-card">
            <UserOrdersPanel
              orders={orders}
              myTrades={myTrades}
              isAuthenticated={isAuthenticated}
              onRefresh={() => void refreshUserTradingState()}
            />
          </div>
        </div>

        {/* Middle: Order Book + Recent Trades */}
        <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-2 lg:col-span-3 lg:grid-cols-1 xl:col-span-2">
          <div className="min-h-[360px] lg:h-[420px]">
            <OrderBookPanel
              depth={depth}
              markPrice={currentPrice}
              priceDecimals={currentSymbolInfo.priceDecimals}
              quantityDecimals={currentSymbolInfo.quantityDecimals}
              baseCurrency={currentSymbolInfo.baseCurrency}
              quoteCurrency={currentSymbolInfo.quoteCurrency}
              onSelectPrice={(px) => setClickedPrice(px)}
            />
          </div>
          <div className="min-h-[260px] flex-1">
            <RecentTradesPanel
              trades={recentTrades}
              priceDecimals={currentSymbolInfo.priceDecimals}
              quantityDecimals={currentSymbolInfo.quantityDecimals}
              baseCurrency={currentSymbolInfo.baseCurrency}
              quoteCurrency={currentSymbolInfo.quoteCurrency}
            />
          </div>
        </div>

        {/* Right: Order Execution Form */}
        <div className="lg:col-span-2 xl:col-span-3">
          <OrderFormPanel
            symbol={selectedSymbol}
            baseCurrency={currentSymbolInfo.baseCurrency}
            quoteCurrency={currentSymbolInfo.quoteCurrency}
            priceDecimals={currentSymbolInfo.priceDecimals}
            quantityDecimals={currentSymbolInfo.quantityDecimals}
            markPrice={currentPrice}
            externalPrice={clickedPrice}
            balances={balances}
            isAuthenticated={isAuthenticated}
            onOrderCreated={() => void refreshUserTradingState()}
          />
        </div>
      </div>
    </div>
  );
}

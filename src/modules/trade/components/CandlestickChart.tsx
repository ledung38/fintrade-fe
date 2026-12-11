"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  createChart,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type ISeriesApi,
  type TickMarkType,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useTheme } from "next-themes";
import {
  DEFAULT_DISPLAY_TIMEZONE,
  formatChartCrosshairTime,
  formatChartTickMark,
  type DisplayTimezone,
} from "@/lib/utils/datetime";
import { applyOptimisticTickToCandle } from "@/modules/trade/utils/candle-sync";
import type { CandleInterval, Candlestick, MarketTick } from "@/types/trading";

interface CandlestickChartProps {
  symbol: string;
  interval: CandleInterval;
  candles: Candlestick[];
  liveCandle: Candlestick | null;
  liveTick?: MarketTick | null;
  timezone?: DisplayTimezone;
  loading?: boolean;
  loadingMoreHistory?: boolean;
  hasMoreHistory?: boolean;
  onLoadMoreHistory?: () => void;
}

const HISTORY_TRIGGER_LEFT_BARS = 15;

function toChartCandle(c: Candlestick): CandlestickData<UTCTimestamp> {
  return {
    time: Math.floor(c.openTime / 1000) as UTCTimestamp,
    open: Number(c.open),
    high: Number(c.high),
    low: Number(c.low),
    close: Number(c.close),
  };
}

function toVolumeBar(c: Candlestick): HistogramData<UTCTimestamp> {
  const isUp = Number(c.close) >= Number(c.open);
  return {
    time: Math.floor(c.openTime / 1000) as UTCTimestamp,
    value: Number(c.volume),
    color: isUp ? "rgba(16, 185, 129, 0.35)" : "rgba(244, 63, 94, 0.35)",
  };
}

export function CandlestickChart({
  symbol,
  interval,
  candles,
  liveCandle,
  liveTick = null,
  timezone = DEFAULT_DISPLAY_TIMEZONE,
  loading = false,
  loadingMoreHistory = false,
  hasMoreHistory = false,
  onLoadMoreHistory,
}: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const lastPlottedTimeRef = useRef<number>(0);
  const activeCandleRef = useRef<Candlestick | null>(null);
  const lastTickTsRef = useRef<number>(0);

  // Track dataset identity & previous bar count to preserve viewport when prepending older history
  const hydratedKeyRef = useRef<string>("");
  const prevFirstBarTimeRef = useRef<number>(0);
  const prevBarCountRef = useRef<number>(0);

  // Latest callback & flags for Lightweight Charts event listener
  const hasMoreHistoryRef = useRef<boolean>(hasMoreHistory);
  const loadingMoreRef = useRef<boolean>(loadingMoreHistory);
  const onLoadMoreRef = useRef<(() => void) | undefined>(onLoadMoreHistory);
  const timezoneRef = useRef<DisplayTimezone>(timezone);

  useEffect(() => {
    hasMoreHistoryRef.current = hasMoreHistory;
    loadingMoreRef.current = loadingMoreHistory;
    onLoadMoreRef.current = onLoadMoreHistory;
  }, [hasMoreHistory, loadingMoreHistory, onLoadMoreHistory]);

  useEffect(() => {
    timezoneRef.current = timezone;
    const chart = chartRef.current;
    if (!chart) return;
    chart.applyOptions({
      localization: {
        timeFormatter: (time: Time) =>
          typeof time === "number"
            ? formatChartCrosshairTime(time, timezone, interval)
            : String(time),
      },
      timeScale: {
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          typeof time === "number"
            ? formatChartTickMark(time, tickMarkType, timezone)
            : String(time),
      },
    });
  }, [timezone, interval]);

  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  // Initialize chart instance once and react to theme/interval cleanly
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: isDark ? "#94a3b8" : "#475569",
        fontFamily: "var(--font-geist-mono), monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: {
          color: isDark
            ? "rgba(148, 163, 184, 0.08)"
            : "rgba(15, 23, 42, 0.06)",
        },
        horzLines: {
          color: isDark
            ? "rgba(148, 163, 184, 0.08)"
            : "rgba(15, 23, 42, 0.06)",
        },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
      },
      rightPriceScale: {
        borderColor: isDark
          ? "rgba(148, 163, 184, 0.16)"
          : "rgba(15, 23, 42, 0.12)",
      },
      localization: {
        timeFormatter: (time: Time) =>
          typeof time === "number"
            ? formatChartCrosshairTime(time, timezoneRef.current, interval)
            : String(time),
      },
      timeScale: {
        borderColor: isDark
          ? "rgba(148, 163, 184, 0.16)"
          : "rgba(15, 23, 42, 0.12)",
        timeVisible: true,
        secondsVisible: interval === "1s",
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          typeof time === "number"
            ? formatChartTickMark(time, tickMarkType, timezoneRef.current)
            : String(time),
      },
      width: container.clientWidth,
      height: container.clientHeight || 420,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#10b981",
      downColor: "#f43f5e",
      borderUpColor: "#10b981",
      borderDownColor: "#f43f5e",
      wickUpColor: "#10b981",
      wickDownColor: "#f43f5e",
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    lastPlottedTimeRef.current = 0;
    activeCandleRef.current = null;
    lastTickTsRef.current = 0;
    hydratedKeyRef.current = "";
    prevFirstBarTimeRef.current = 0;
    prevBarCountRef.current = 0;

    // Infinite Scroll History: trigger loading older candles when user pans near left edge
    const handleLogicalRangeChange = (
      range: { from: number; to: number } | null,
    ) => {
      if (!range || interval === "1s") return;
      if (
        range.from < HISTORY_TRIGGER_LEFT_BARS &&
        prevBarCountRef.current > 0 &&
        hasMoreHistoryRef.current &&
        !loadingMoreRef.current
      ) {
        onLoadMoreRef.current?.();
      }
    };
    chart
      .timeScale()
      .subscribeVisibleLogicalRangeChange(handleLogicalRangeChange);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      chart
        .timeScale()
        .unsubscribeVisibleLogicalRangeChange(handleLogicalRangeChange);
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, [isDark, interval]);

  // Hydrate full sorted/deduped candle history & preserve viewport when prepending older bars
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!chart || !candleSeries || !volumeSeries) return;

    const datasetKey = `${symbol.toUpperCase()}_${interval}`;
    const byTime = new Map<number, Candlestick>();
    for (const c of candles) {
      const sec = Math.floor(c.openTime / 1000);
      byTime.set(sec, c);
    }

    // Preserve any newer live candle received while older history was being fetched
    const currentLive = activeCandleRef.current;
    if (
      hydratedKeyRef.current === datasetKey &&
      currentLive &&
      currentLive.symbol.toUpperCase() === symbol.toUpperCase() &&
      currentLive.interval === interval
    ) {
      const liveSec = Math.floor(currentLive.openTime / 1000);
      const existingAtLive = byTime.get(liveSec);
      if (!existingAtLive || !existingAtLive.isClosed) {
        byTime.set(liveSec, currentLive);
      }
    }

    const sorted = Array.from(byTime.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, c]) => c);

    const isSameDataset = hydratedKeyRef.current === datasetKey;
    const newFirstTime = sorted.length > 0 ? sorted[0].openTime : 0;
    const isPrependingOlder =
      isSameDataset &&
      prevBarCountRef.current > 0 &&
      sorted.length > prevBarCountRef.current &&
      newFirstTime < prevFirstBarTimeRef.current;

    const prevLogicalRange = isPrependingOlder
      ? chart.timeScale().getVisibleLogicalRange()
      : null;
    const prependedCount = isPrependingOlder
      ? sorted.length - prevBarCountRef.current
      : 0;

    candleSeries.setData(sorted.map(toChartCandle));
    volumeSeries.setData(sorted.map(toVolumeBar));

    const latestBar = sorted.length > 0 ? sorted[sorted.length - 1] : null;
    activeCandleRef.current = latestBar;
    lastPlottedTimeRef.current = latestBar
      ? Math.floor(latestBar.openTime / 1000)
      : 0;

    if (!isSameDataset) {
      lastTickTsRef.current = 0;
    }

    if (isPrependingOlder && prevLogicalRange && prependedCount > 0) {
      // Shift visible window right by exact number of prepended bars so chart does not jump
      chart.timeScale().setVisibleLogicalRange({
        from: prevLogicalRange.from + prependedCount,
        to: prevLogicalRange.to + prependedCount,
      });
    } else if (!isSameDataset && sorted.length > 0) {
      chart.timeScale().fitContent();
    }

    if (sorted.length > 0) {
      hydratedKeyRef.current = datasetKey;
      prevFirstBarTimeRef.current = newFirstTime;
      prevBarCountRef.current = sorted.length;
    } else {
      hydratedKeyRef.current = "";
      prevFirstBarTimeRef.current = 0;
      prevBarCountRef.current = 0;
    }
  }, [candles, symbol, interval]);

  // Authoritative kline stream from Centrifugo (`public:candles`): self-healing OHLCV + close
  useEffect(() => {
    if (!liveCandle) return;
    if (
      liveCandle.symbol.toUpperCase() !== symbol.toUpperCase() ||
      liveCandle.interval !== interval
    ) {
      return;
    }

    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!candleSeries || !volumeSeries) return;

    const sec = Math.floor(liveCandle.openTime / 1000);
    if (sec < lastPlottedTimeRef.current) {
      return;
    }

    activeCandleRef.current = liveCandle;
    candleSeries.update(toChartCandle(liveCandle));
    volumeSeries.update(toVolumeBar(liveCandle));
    lastPlottedTimeRef.current = sec;
  }, [liveCandle, symbol, interval]);

  // Optimistic tick patch (`public:ticks` or polled altcoin ticker): instant header <-> chart sync
  useEffect(() => {
    if (!liveTick || interval === "1s") return;
    if (liveTick.symbol.toUpperCase() !== symbol.toUpperCase()) return;
    if (liveTick.timestamp < lastTickTsRef.current) return;

    const candleSeries = candleSeriesRef.current;
    if (!candleSeries) return;

    const patched = applyOptimisticTickToCandle(
      activeCandleRef.current,
      liveTick,
    );
    if (!patched) return;

    activeCandleRef.current = patched;
    lastTickTsRef.current = liveTick.timestamp;
    candleSeries.update(toChartCandle(patched));
  }, [liveTick, symbol, interval]);

  return (
    <div className="relative h-[420px] w-full bg-card">
      {loadingMoreHistory && (
        <div className="pointer-events-none absolute left-3 top-2.5 z-10 rounded-md border border-border bg-background/85 px-2.5 py-1 font-mono text-[10px] text-muted-foreground backdrop-blur-sm">
          Đang tải thêm lịch sử...
        </div>
      )}
      {loading && candles.length === 0 && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/70 text-xs text-muted-foreground">
          Đang tải nến {symbol} ({interval})...
        </div>
      )}
      {!loading && candles.length === 0 && !liveCandle && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-xs text-muted-foreground">
          Chưa có dữ liệu nến cho {symbol} ({interval}). Kiểm tra kết nối
          fintrade-be.
        </div>
      )}
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}

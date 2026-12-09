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
  type UTCTimestamp,
} from "lightweight-charts";
import { useTheme } from "next-themes";
import type { CandleInterval, Candlestick } from "@/types/trading";

interface CandlestickChartProps {
  symbol: string;
  interval: CandleInterval;
  candles: Candlestick[];
  liveCandle: Candlestick | null;
  loading?: boolean;
}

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
  loading = false,
}: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const lastPlottedTimeRef = useRef<number>(0);

  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  // Initialize chart instance once and react to theme/resize cleanly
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
          color: isDark ? "rgba(148, 163, 184, 0.08)" : "rgba(15, 23, 42, 0.06)",
        },
        horzLines: {
          color: isDark ? "rgba(148, 163, 184, 0.08)" : "rgba(15, 23, 42, 0.06)",
        },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
      },
      rightPriceScale: {
        borderColor: isDark ? "rgba(148, 163, 184, 0.16)" : "rgba(15, 23, 42, 0.12)",
      },
      timeScale: {
        borderColor: isDark ? "rgba(148, 163, 184, 0.16)" : "rgba(15, 23, 42, 0.12)",
        timeVisible: true,
        secondsVisible: interval === "1s",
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
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, [isDark, interval]);

  // Hydrate full sorted/deduped candle history
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!candleSeries || !volumeSeries) return;

    const byTime = new Map<number, Candlestick>();
    for (const c of candles) {
      const sec = Math.floor(c.openTime / 1000);
      byTime.set(sec, c);
    }

    const sorted = Array.from(byTime.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, c]) => c);

    candleSeries.setData(sorted.map(toChartCandle));
    volumeSeries.setData(sorted.map(toVolumeBar));
    lastPlottedTimeRef.current =
      sorted.length > 0
        ? Math.floor(sorted[sorted.length - 1].openTime / 1000)
        : 0;

    if (sorted.length > 0) {
      chartRef.current?.timeScale().fitContent();
    }
  }, [candles, symbol, interval]);

  // Stream incremental live candle updates at 60fps without full reset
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
    // Lightweight Charts requires monotonic time >= last plotted bar
    if (sec < lastPlottedTimeRef.current) {
      return;
    }

    candleSeries.update(toChartCandle(liveCandle));
    volumeSeries.update(toVolumeBar(liveCandle));
    lastPlottedTimeRef.current = sec;
  }, [liveCandle, symbol, interval]);

  return (
    <div className="relative h-[420px] w-full bg-card">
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

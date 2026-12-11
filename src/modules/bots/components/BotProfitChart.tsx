"use client";

import { useEffect, useMemo, useRef } from "react";
import type {
  IChartApi,
  ISeriesApi,
  LineData,
  TickMarkType,
  Time,
  UTCTimestamp,
} from "lightweight-charts";
import { useTheme } from "next-themes";
import {
  DEFAULT_DISPLAY_TIMEZONE,
  formatChartCrosshairTime,
  formatChartTickMark,
  type DisplayTimezone,
} from "@/lib/utils/datetime";
import type { BenchmarkPoint, EquityPoint } from "@/types/trading";

export interface MultiSeriesCurve {
  id: number;
  label: string;
  color: string;
  points: EquityPoint[];
}

interface BotProfitChartProps {
  points?: EquityPoint[];
  livePoint?: EquityPoint | null;
  benchmark?: BenchmarkPoint[];
  multiSeries?: MultiSeriesCurve[];
  metricMode?: "pnl" | "roi";
  timezone?: DisplayTimezone;
  height?: number;
  loading?: boolean;
  emptyMessage?: string;
}

export function normalizeLineData(
  items: Array<{ timestamp: number; value: string }>,
): LineData<UTCTimestamp>[] {
  const bySec = new Map<number, number>();
  for (const item of items) {
    const sec = Math.floor(item.timestamp / 1000);
    const val = Number(item.value);
    if (!Number.isFinite(sec) || sec <= 0 || !Number.isFinite(val)) continue;
    bySec.set(sec, val);
  }
  return Array.from(bySec.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([sec, value]) => ({
      time: sec as UTCTimestamp,
      value,
    }));
}

export function BotProfitChart({
  points = [],
  livePoint = null,
  benchmark = [],
  multiSeries,
  metricMode = "pnl",
  timezone = DEFAULT_DISPLAY_TIMEZONE,
  height = 280,
  loading = false,
  emptyMessage = "Chưa có dữ liệu snapshot lợi nhuận cho khung thời gian này.",
}: BotProfitChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const baselineSeriesRef = useRef<ISeriesApi<"Baseline"> | null>(null);
  const lastPlottedSecRef = useRef<number>(0);
  const timezoneRef = useRef<DisplayTimezone>(timezone);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  useEffect(() => {
    timezoneRef.current = timezone;
  }, [timezone]);

  const primaryData = useMemo(() => {
    if (multiSeries && multiSeries.length > 0) return [];
    return normalizeLineData(
      points.map((p) => ({
        timestamp: p.timestamp,
        value: metricMode === "roi" ? p.roiPct : p.totalPnl,
      })),
    );
  }, [points, metricMode, multiSeries]);

  const benchmarkData = useMemo(() => {
    if (metricMode !== "roi" || benchmark.length === 0) return [];
    return normalizeLineData(
      benchmark.map((b) => ({
        timestamp: b.timestamp,
        value: b.roiPct,
      })),
    );
  }, [benchmark, metricMode]);

  const normalizedMulti = useMemo(() => {
    if (!multiSeries) return [];
    return multiSeries.map((s) => ({
      ...s,
      data: normalizeLineData(
        s.points.map((p) => ({
          timestamp: p.timestamp,
          value: p.roiPct,
        })),
      ),
    }));
  }, [multiSeries]);

  const hasData =
    multiSeries && multiSeries.length > 0
      ? normalizedMulti.some((s) => s.data.length > 0)
      : primaryData.length > 0;

  useEffect(() => {
    if (typeof window === "undefined" || process.env.NODE_ENV === "test") {
      return;
    }
    const container = containerRef.current;
    if (!container || !hasData) return;

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    const mountChart = async () => {
      const lwc = await import("lightweight-charts");
      if (cancelled || !containerRef.current) return;

      const textColor = isDark ? "#94a3b8" : "#475569";
      const gridColor = isDark
        ? "rgba(148, 163, 184, 0.08)"
        : "rgba(15, 23, 42, 0.06)";
      const borderColor = isDark
        ? "rgba(148, 163, 184, 0.16)"
        : "rgba(15, 23, 42, 0.12)";

      const chart = lwc.createChart(container, {
        width: container.clientWidth || 640,
        height,
        layout: {
          background: { type: lwc.ColorType.Solid, color: "transparent" },
          textColor,
          fontFamily: "var(--font-mono), monospace",
          fontSize: 11,
        },
        grid: {
          vertLines: { color: gridColor },
          horzLines: { color: gridColor },
        },
        crosshair: {
          mode: lwc.CrosshairMode.Normal,
        },
        rightPriceScale: {
          borderColor,
          scaleMargins: { top: 0.12, bottom: 0.12 },
        },
        localization: {
          timeFormatter: (time: Time) => {
            if (typeof time === "number") {
              return formatChartCrosshairTime(time, timezoneRef.current, "5m");
            }
            return String(time);
          },
          priceFormatter: (price: number) =>
            metricMode === "roi" || (multiSeries && multiSeries.length > 0)
              ? `${price >= 0 ? "+" : ""}${price.toFixed(2)}%`
              : `${price >= 0 ? "+" : ""}${price.toFixed(2)} USDT`,
        },
        timeScale: {
          borderColor,
          timeVisible: true,
          secondsVisible: false,
          tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) => {
            if (typeof time === "number") {
              return formatChartTickMark(
                time,
                tickMarkType,
                timezoneRef.current,
              );
            }
            return null;
          },
        },
      });

      chartRef.current = chart;

      if (multiSeries && multiSeries.length > 0) {
        for (const item of normalizedMulti) {
          if (item.data.length === 0) continue;
          const line = chart.addSeries(lwc.LineSeries, {
            color: item.color,
            lineWidth: 2,
            title: item.label,
            priceLineVisible: false,
          });
          line.setData(item.data);
        }
      } else {
        const baseline = chart.addSeries(lwc.BaselineSeries, {
          baseValue: { type: "price", price: 0 },
          topLineColor: "#10b981",
          topFillColor1: "rgba(16, 185, 129, 0.28)",
          topFillColor2: "rgba(16, 185, 129, 0.02)",
          bottomLineColor: "#f43f5e",
          bottomFillColor1: "rgba(244, 63, 94, 0.02)",
          bottomFillColor2: "rgba(244, 63, 94, 0.28)",
          lineWidth: 2,
        });
        baseline.setData(primaryData);
        baselineSeriesRef.current = baseline;
        lastPlottedSecRef.current =
          primaryData.length > 0
            ? Number(primaryData[primaryData.length - 1].time)
            : 0;

        if (benchmarkData.length > 0) {
          const benchSeries = chart.addSeries(lwc.LineSeries, {
            color: "#f59e0b",
            lineWidth: 2,
            lineStyle: lwc.LineStyle.Dashed,
            title: "BTCUSDT",
            priceLineVisible: false,
          });
          benchSeries.setData(benchmarkData);
        }
      }

      chart.timeScale().fitContent();

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver((entries) => {
          const rect = entries[0]?.contentRect;
          if (rect && rect.width > 0 && chartRef.current) {
            chartRef.current.applyOptions({ width: Math.floor(rect.width) });
          }
        });
        resizeObserver.observe(container);
      }
    };

    void mountChart();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      baselineSeriesRef.current = null;
      lastPlottedSecRef.current = 0;
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };
  }, [
    hasData,
    isDark,
    height,
    metricMode,
    timezone,
    primaryData,
    benchmarkData,
    multiSeries,
    normalizedMulti,
  ]);

  // O(1) incremental chart update for 1s client-side Mark-to-Market & Centrifugo live points
  useEffect(() => {
    if (!livePoint || !baselineSeriesRef.current) return;
    if (multiSeries && multiSeries.length > 0) return;
    const sec = Math.floor(livePoint.timestamp / 1000);
    const val = Number(
      metricMode === "roi" ? livePoint.roiPct : livePoint.totalPnl,
    );
    if (!Number.isFinite(sec) || sec <= 0 || !Number.isFinite(val)) return;
    if (sec < lastPlottedSecRef.current) return;
    try {
      baselineSeriesRef.current.update({
        time: sec as UTCTimestamp,
        value: val,
      });
      lastPlottedSecRef.current = sec;
    } catch {
      // Ignore transient chart update errors during unmount
    }
  }, [livePoint, metricMode, multiSeries]);

  return (
    <div
      className="relative w-full overflow-hidden rounded-xl border border-border bg-background/60"
      style={{ height }}
    >
      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
          <span className="font-mono text-xs text-muted-foreground">
            Đang tải dữ liệu biểu đồ...
          </span>
        </div>
      )}

      {!loading && !hasData ? (
        <div className="flex h-full items-center justify-center px-6 text-center text-xs text-muted-foreground">
          {emptyMessage}
        </div>
      ) : (
        <div
          ref={containerRef}
          data-testid="bot-profit-chart-canvas"
          className="h-full w-full"
        />
      )}
    </div>
  );
}

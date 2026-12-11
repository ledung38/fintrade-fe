import BigNumber from "bignumber.js";
import type {
  BotConfig,
  BotStatusWsPayload,
  EnrichedBotPosition,
  EquityPoint,
  MarketTick,
} from "@/types/trading";

export interface LiveBotMtmResult {
  point: EquityPoint;
  positions: EnrichedBotPosition[];
  totalMarketValueUsdt: string;
}

/**
 * Pure client-side Mark-to-Market calculation using BigNumber.js.
 * Recomputes Unrealized PnL, Total PnL, Equity, and ROI% on every live market tick
 * without hitting backend APIs or PostgreSQL.
 */
export function computeLiveBotMtmPoint(
  positions: EnrichedBotPosition[],
  tickers: Record<string, MarketTick>,
  realizedPnl: string,
  initialCapitalUsdt: string,
  now = Date.now(),
): LiveBotMtmResult {
  const initBN = new BigNumber(initialCapitalUsdt || "0");
  const realizedBN = new BigNumber(realizedPnl || "0");
  let unrealizedBN = new BigNumber(0);
  let totalMvBN = new BigNumber(0);

  const enrichedPositions: EnrichedBotPosition[] = positions.map((pos) => {
    const qtyBN = new BigNumber(pos.quantity || "0");
    const avgBN = new BigNumber(pos.avgEntryPrice || "0");
    const liveTick = tickers[pos.symbol.toUpperCase()];
    const resolvedMark = liveTick?.price || pos.markPrice;

    if (!resolvedMark || qtyBN.isLessThanOrEqualTo(0)) {
      const existingPnl = new BigNumber(pos.unrealizedPnl || "0");
      unrealizedBN = unrealizedBN.plus(existingPnl);
      if (pos.marketValueUsdt) {
        totalMvBN = totalMvBN.plus(new BigNumber(pos.marketValueUsdt));
      }
      return pos;
    }

    const markBN = new BigNumber(resolvedMark);
    const mvBN = qtyBN.multipliedBy(markBN);
    const diffBN =
      pos.positionSide === "SHORT" ? avgBN.minus(markBN) : markBN.minus(avgBN);
    const posUnrealizedBN = diffBN.multipliedBy(qtyBN);

    totalMvBN = totalMvBN.plus(mvBN);
    unrealizedBN = unrealizedBN.plus(posUnrealizedBN);

    return {
      ...pos,
      markPrice: markBN.toFixed(8),
      marketValueUsdt: mvBN.toFixed(8),
      unrealizedPnl: posUnrealizedBN.toFixed(8),
    };
  });

  const totalPnlBN = realizedBN.plus(unrealizedBN);
  const equityBN = initBN.plus(totalPnlBN);
  const roiPctBN = initBN.isGreaterThan(0)
    ? totalPnlBN.dividedBy(initBN).multipliedBy(100)
    : new BigNumber(0);

  return {
    point: {
      timestamp: now,
      equityUsdt: equityBN.toFixed(8),
      realizedPnl: realizedBN.toFixed(8),
      unrealizedPnl: unrealizedBN.toFixed(8),
      totalPnl: totalPnlBN.toFixed(8),
      roiPct: roiPctBN.toFixed(6),
      triggerSource: "LIVE",
    },
    positions: enrichedPositions,
    totalMarketValueUsdt: totalMvBN.toFixed(8),
  };
}

/**
 * Immutably merge a Centrifugo `BOT_STATUS` event into the local bots list.
 */
export function applyBotStatusWsEvent(
  bots: BotConfig[],
  event: BotStatusWsPayload,
): BotConfig[] {
  let matched = false;
  const next = bots.map((b) => {
    if (b.id !== event.botId) return b;
    matched = true;
    return {
      ...b,
      isActive: event.isActive,
      lastSignal:
        event.lastSignal !== undefined ? event.lastSignal : b.lastSignal,
      lastRunAt: event.lastRunAt !== undefined ? event.lastRunAt : b.lastRunAt,
      totalTradesCount:
        event.totalTradesCount !== undefined
          ? event.totalTradesCount
          : b.totalTradesCount,
      realizedPnl:
        event.realizedPnl !== undefined ? event.realizedPnl : b.realizedPnl,
    };
  });
  return matched ? next : bots;
}

/**
 * Append or replace the trailing equity point while preserving strictly ascending unix seconds.
 */
export function appendLiveEquityPoint(
  points: EquityPoint[],
  incoming: EquityPoint,
  maxPoints = 1500,
): EquityPoint[] {
  if (points.length === 0) return [incoming];
  const incomingSec = Math.floor(incoming.timestamp / 1000);
  const last = points[points.length - 1];
  const lastSec = Math.floor(last.timestamp / 1000);

  if (incomingSec < lastSec) {
    return points;
  }
  if (incomingSec === lastSec) {
    return [...points.slice(0, -1), incoming];
  }

  const appended = [...points, incoming];
  return appended.length > maxPoints
    ? appended.slice(appended.length - maxPoints)
    : appended;
}

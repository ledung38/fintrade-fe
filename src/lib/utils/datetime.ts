import type { CandleInterval } from "@/types/trading";

export type DisplayTimezone = "Asia/Ho_Chi_Minh" | "UTC";

export const DEFAULT_DISPLAY_TIMEZONE: DisplayTimezone = "Asia/Ho_Chi_Minh";
export const DISPLAY_TIMEZONE_STORAGE_KEY = "fintrade_display_timezone";

export const TIMEZONE_OPTIONS: {
  value: DisplayTimezone;
  label: string;
  shortLabel: string;
}[] = [
  { value: "Asia/Ho_Chi_Minh", label: "Vietnam (UTC+7)", shortLabel: "UTC+7" },
  { value: "UTC", label: "UTC (00:00)", shortLabel: "UTC" },
];

export function isValidDisplayTimezone(value: string): value is DisplayTimezone {
  return value === "Asia/Ho_Chi_Minh" || value === "UTC";
}

export function loadStoredTimezone(): DisplayTimezone {
  if (typeof window === "undefined") return DEFAULT_DISPLAY_TIMEZONE;
  try {
    const saved = window.localStorage.getItem(DISPLAY_TIMEZONE_STORAGE_KEY);
    if (saved && isValidDisplayTimezone(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_DISPLAY_TIMEZONE;
}

export function saveStoredTimezone(tz: DisplayTimezone): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DISPLAY_TIMEZONE_STORAGE_KEY, tz);
  } catch {
    // Ignore storage access errors
  }
}

interface DatePartsMap {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
}

const formatterCache = new Map<DisplayTimezone, Intl.DateTimeFormat>();

function getPartsFormatter(tz: DisplayTimezone): Intl.DateTimeFormat {
  let fmt = formatterCache.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    formatterCache.set(tz, fmt);
  }
  return fmt;
}

function extractDateParts(
  input: number | string | Date,
  tz: DisplayTimezone,
): DatePartsMap | null {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;

  const parts = getPartsFormatter(tz).formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") {
      map[p.type] = p.value;
    }
  }

  // Normalize midnight "24" from some ICU locales to "00"
  const hour = map.hour === "24" ? "00" : (map.hour ?? "00");

  return {
    year: map.year ?? "0000",
    month: map.month ?? "01",
    day: map.day ?? "01",
    hour,
    minute: map.minute ?? "00",
    second: map.second ?? "00",
  };
}

/**
 * Định dạng giờ chuẩn 24h: `HH:mm:ss`
 */
export function formatDisplayTime(
  input: number | string | Date,
  tz: DisplayTimezone = DEFAULT_DISPLAY_TIMEZONE,
): string {
  const p = extractDateParts(input, tz);
  if (!p) return "--";
  return `${p.hour}:${p.minute}:${p.second}`;
}

/**
 * Định dạng ngày giờ đầy đủ: `YYYY-MM-DD HH:mm:ss`
 */
export function formatDisplayDateTime(
  input: number | string | Date,
  tz: DisplayTimezone = DEFAULT_DISPLAY_TIMEZONE,
): string {
  const p = extractDateParts(input, tz);
  if (!p) return "--";
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

/**
 * Format nhãn Crosshair Tooltip trên TradingView Lightweight Charts
 * (`unixSec` là UTC Unix timestamp tính bằng giây, tuyệt đối không cộng offset vào data gốc).
 */
export function formatChartCrosshairTime(
  unixSec: number,
  tz: DisplayTimezone,
  interval: CandleInterval,
): string {
  const p = extractDateParts(unixSec * 1000, tz);
  if (!p) return "";

  if (interval === "1d" && tz === "UTC") {
    return `${p.year}-${p.month}-${p.day}`;
  }
  if (interval === "1s") {
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
  }
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

/**
 * Format mốc trục hoành X trên TradingView Lightweight Charts theo TickMarkType:
 * 0 = Year, 1 = Month, 2 = DayOfMonth, 3 = Time, 4 = TimeWithSeconds
 */
export function formatChartTickMark(
  unixSec: number,
  tickMarkType: number,
  tz: DisplayTimezone,
): string {
  const p = extractDateParts(unixSec * 1000, tz);
  if (!p) return "";

  switch (tickMarkType) {
    case 0: // Year
      return p.year;
    case 1: // Month
      return `${p.month}/${p.year}`;
    case 2: // DayOfMonth
      return `${p.day}/${p.month}`;
    case 4: // TimeWithSeconds
      return `${p.hour}:${p.minute}:${p.second}`;
    case 3: // Time
    default:
      return `${p.hour}:${p.minute}`;
  }
}

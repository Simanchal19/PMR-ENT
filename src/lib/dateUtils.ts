/**
 * Timezone-safe (Asia/Kolkata) calendar date validation, normalization,
 * and DD-MM-YYYY display utilities used across Daily Records and ERP mutations.
 */

const YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_REGEX = /^(\d{2})-(\d{2})-(\d{4})$/;

/**
 * Formats a Date instant into YYYY-MM-DD in the Asia/Kolkata timezone
 * using Intl.DateTimeFormat.formatToParts so output never varies by host locale.
 */
export function toAsiaKolkataYMD(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? String(date.getFullYear());
  const month = parts.find((p) => p.type === "month")?.value ?? String(date.getMonth() + 1).padStart(2, "0");
  const day = parts.find((p) => p.type === "day")?.value ?? String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getTodayYMD(now: Date = new Date()): string {
  return toAsiaKolkataYMD(now);
}

/**
 * Checks whether a string is a strictly valid Gregorian calendar date in YYYY-MM-DD format
 * (rejects non-existent dates like 2026-02-30 or 2026-13-01).
 */
export function isValidYMD(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  const match = YMD_REGEX.exec(trimmed);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcCheck = new Date(Date.UTC(year, month - 1, day));
  return (
    utcCheck.getUTCFullYear() === year &&
    utcCheck.getUTCMonth() === month - 1 &&
    utcCheck.getUTCDate() === day
  );
}

/**
 * Normalizes any supported stored date string (`YYYY-MM-DD`, ISO timestamp with/without offset,
 * or `DD-MM-YYYY`) into a canonical Asia/Kolkata `YYYY-MM-DD` string without UTC day-shift bugs.
 * Returns `null` if missing or invalid.
 */
export function normalizeToYMD(raw: string | null | undefined): string | null {
  if (!raw || raw === "null" || raw === "undefined") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (YMD_REGEX.test(trimmed)) {
    return isValidYMD(trimmed) ? trimmed : null;
  }

  const dmyMatch = DMY_REGEX.exec(trimmed);
  if (dmyMatch) {
    const candidate = `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
    return isValidYMD(candidate) ? candidate : null;
  }

  // ISO datetime string: if it includes explicit Z or offset, convert to Asia/Kolkata calendar date;
  // otherwise keep the local date prefix as entered.
  if (trimmed.includes("T")) {
    const hasExplicitZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
    if (hasExplicitZone) {
      const parsed = new Date(trimmed);
      if (isNaN(parsed.getTime())) return null;
      const ymd = toAsiaKolkataYMD(parsed);
      return isValidYMD(ymd) ? ymd : null;
    }
    const prefix = trimmed.slice(0, 10);
    return isValidYMD(prefix) ? prefix : null;
  }

  // Fallback for full timestamp strings (e.g. "2026-11-06 22:51:35")
  const spacePrefix = trimmed.slice(0, 10);
  if (isValidYMD(spacePrefix)) {
    return spacePrefix;
  }

  return null;
}

/**
 * Formats a stored date into strict DD-MM-YYYY display format without UTC day-shifting.
 */
export function formatDisplayDate(raw: string | null | undefined, fallback = "Not Specified"): string {
  if (!raw || raw === "null" || raw === "undefined") return fallback;
  const ymd = normalizeToYMD(raw);
  if (!ymd) return raw;
  const [y, m, d] = ymd.split("-");
  return `${d}-${m}-${y}`;
}

/**
 * Shifts a valid YYYY-MM-DD string by `deltaDays` using UTC noon arithmetic
 * to eliminate any DST or browser local-offset drift.
 */
export function shiftYMD(ymd: string, deltaDays: number): string {
  const normalized = normalizeToYMD(ymd);
  if (!normalized) return getTodayYMD();
  const [y, m, d] = normalized.split("-").map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  const sy = shifted.getUTCFullYear();
  const sm = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const sd = String(shifted.getUTCDate()).padStart(2, "0");
  return `${sy}-${sm}-${sd}`;
}

export interface DateValidationOptions {
  allowFuture?: boolean;
  label?: string;
  todayYMD?: string;
}

export type DateValidationResult =
  | { ok: true; ymd: string }
  | { ok: false; error: string };

/**
 * Validates a transaction or filter date on both frontend and backend/storage layers.
 */
export function validateTransactionDate(
  raw: string | null | undefined,
  options: DateValidationOptions = {}
): DateValidationResult {
  const label = options.label || "Transaction date";
  const todayYMD = options.todayYMD || getTodayYMD();
  const ymd = normalizeToYMD(raw);

  if (!ymd) {
    return {
      ok: false,
      error: `${label} is invalid. Please enter a valid calendar date.`,
    };
  }

  if (!options.allowFuture && ymd > todayYMD) {
    return {
      ok: false,
      error: `${label} (${formatDisplayDate(ymd)}) cannot be a future date (today is ${formatDisplayDate(todayYMD)}).`,
    };
  }

  return { ok: true, ymd };
}

/**
 * Asserts a transaction date is valid (and non-future unless allowed) and returns normalized YYYY-MM-DD.
 */
export function assertValidTransactionDate(
  raw: string | null | undefined,
  options: DateValidationOptions = {}
): string {
  const res = validateTransactionDate(raw, options);
  if (!res.ok) {
    throw new Error(res.error);
  }
  return res.ymd;
}

import { formatDate, formatSystemDateTime, parseHrisDateTime } from "@/lib/axios/dateFormatter";

// Presentation only. Keep ISO date keys and timestamps unchanged for workflow logic.
export function formatNhoDate(value, fallback = "—", dateOnly = false) {
  if (value == null || value === "") return fallback;
  let input = typeof value === "string" ? value.trim() : value;
  if (typeof input === "string") {
    // Normalize a legacy short date prefix before handling the optional time.
    const shortDate = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})(?=$|[ T])/.exec(input);
    if (shortDate) {
      const [prefix, month, day, year] = shortDate;
      input = `${year.length === 2 ? `20${year}` : year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}${input.slice(prefix.length)}`;
    }
    // The original NHO preview stores Manila wall-clock timestamps with AM/PM.
    const legacyTime = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(input);
    if (legacyTime) {
      const [, day, hour, minute, period] = legacyTime;
      const h = Number(hour);
      if (h < 1 || h > 12 || Number(minute) > 59) return fallback;
      input = `${day} ${String(h % 12 + (period.toUpperCase() === "PM" ? 12 : 0)).padStart(2, "0")}:${minute}`;
    }

  }
  if (!parseHrisDateTime(input)) return fallback;
  return dateOnly || (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input))
    ? formatDate(input)
    : formatSystemDateTime(input);
}

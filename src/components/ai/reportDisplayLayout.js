// Presentation only. Preserve the exact server-provided dates, shift times,
// unknown values and status text. Never infer working dates or logout times.
export function splitScheduleShifts(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const parts = value.split(/;\s*/);
  const shifts = parts.map(part => {
    // A trailing date group is distinct from an overnight "(next day)" note.
    const match = part.trim().match(/^(.*)\s+\(((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d[^()]*)\)$/i);
    const time = match ? match[1] : part.trim();
    if (!/^\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?\s*[–—-]\s*(?:\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?(?:\s*\(next day\))?|logout not provided)$/i.test(time)) return null;
    return { time, dates: match ? match[2] : null };
  });
  return shifts.every(Boolean) ? shifts : null;
}

export function isWideReportField(label = "", value = "", key = "") {
  return /^(?:fullName|account|department|period|schedule|status|coverage|nonWorkingDates|missingDates|unverifiedDates|loginTimes|issue)$/i.test(key) ||
    /\b(?:name|account|department|period|date[s]?|status|punctuality|schedule|description|reason|issue|notes?|address|email|remarks?|details?|supervisor|manager|position)\b/i.test(label) ||
    label.length > 24 || value.length > 24 || /\n/.test(value);
}

export function reportStatusTone(status) {
  if (/^all dates recorded$/.test(status)) return "success";
  if (/^(?:some dates not encoded|partially verified|not verified|no schedule record|partially scheduled|no schedule yet|not fully verified|incomplete evidence|limited evidence)$/.test(status)) return "warning";
  return null;
}

// Only split date-prefixed evidence entries. Ordinary prose and semicolons
// inside an explanation are retained; no dates or reasons are invented.
const evidenceDate = "(?:\\d{4}-\\d{2}-\\d{2}|(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\\s+\\d{1,2},\\s+\\d{4})";
const evidenceEntry = new RegExp(`^(${evidenceDate}):\\s*(.+)$`, "is");
const evidenceBoundary = new RegExp(`;\\s*(?=${evidenceDate}:)`, "i");
export function splitDateEvidence(value) {
  if (typeof value !== "string") return null;
  const entries = value.trim().split(evidenceBoundary).map(part => {
    const match = part.match(evidenceEntry);
    return match ? { date: match[1], reason: match[2] } : null;
  });
  return entries.every(Boolean) ? entries : null;
}

export function groupDateEvidence(entries) {
  const groups = new Map();
  for (const {date, reason} of entries) {
    if (!groups.has(reason)) groups.set(reason, []);
    groups.get(reason).push(date);
  }
  return Array.from(groups, ([reason, dates]) => ({reason, dates}));
}

export function isReportMetric(label = "", value = "", key = "", numeric = false) {
  if (typeof value !== "string" && typeof value !== "number") return false;
  if (!/^(?:-?\d[\d,]*(?:\.\d+)?%?|not verified|unavailable|n\/a|--|—)$/i.test(String(value).trim())) return false;
  // Identity numbers are not metrics, even when an upstream schema calls them numeric.
  if (/\b(?:id|identifier|code|phone|number of record|reference)\b/i.test(label) || /(?:Id|Code)$/.test(key)) return false;
  return numeric === true || /\b(?:days?|counts?|totals?|headcount|employees|requests|hours|rate|percent|balance|score|tickets|records|cases|windows)\b/i.test(label);
}

export function reportMetricTone(key = "", label = "", value = "") {
  const text = String(value).trim();
  if (/^(?:not verified|unavailable|n\/a|--|—)$/i.test(text)) return "unknown";
  if (/^(?:unknownDays|missingWindows|holidayUnverifiedDays)$/.test(key) || /\b(?:unverified|incomplete|missing|without schedule)\b/i.test(label)) return Number(text) > 0 ? "warning" : "normal";
  if (/^(?:observedDays|observedEmployees)$/.test(key) || /\b(?:observed absent|observed absences)\b/i.test(label)) return Number(text) > 0 ? "warning" : "normal";
  return "normal";
}

// Explicit date-only lists (no expansion of ranges, no inferred dates).
const singleEvidenceDate = new RegExp(`^${evidenceDate}$`, "i");
const dateListBoundary = new RegExp(`(?:;|,)\\s*(?=${evidenceDate}(?:[;,]|$))`, "i");
export function splitReportDateList(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const dates = value.trim().split(dateListBoundary).map(date => date.trim());
  return dates.every(date => singleEvidenceDate.test(date)) ? dates : null;
}

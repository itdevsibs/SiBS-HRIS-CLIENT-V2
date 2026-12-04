/**
 * Read verified CHWCP presentation data as numeric amounts for the assistant's
 * progress bars. Numeric coverageItems are preferred; legacy table rows are a
 * read-only fallback for chat reports produced before the UI upgrade.
 *
 * This module does not calculate benefit entitlement or fetch employee data.
 */
const BENEFIT_KEYS = {
  "Medical Benefits": "medical",
  "Hospicash Benefits": "hospicash",
  "Prescribed Medication Benefits": "prescribed-medication",
  "Dental Benefits": "dental",
  "Vision Benefits": "vision",
};

function moneyValue(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== "string" || !/^\s*₱\s*(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?\s*$/u.test(value)) {
    return null;
  }
  const amount = Number(value.replace(/[₱,\s]/gu, ""));
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function normalizeChwcpCoverageItems(section) {
  if (!section || !["chwcp-shared", "chwcp-personal"].includes(section.id)) return [];
  const sources = Array.isArray(section.coverageItems)
    ? section.coverageItems
    : section.type === "table" && Array.isArray(section.table?.rows)
      ? section.table.rows.map((row) => ({
        key: BENEFIT_KEYS[row?.benefit],
        label: row?.benefit,
        used: row?.used,
        total: row?.limit,
        remaining: row?.remaining,
      }))
      : [];

  return sources.flatMap((item) => {
    if (!item || typeof item.label !== "string" || !item.label.trim()) return [];
    const used = moneyValue(item.used);
    const total = moneyValue(item.total);
    const recordedRemaining = moneyValue(item.remaining);
    if (used === null || total === null) return [];
    const remaining = Math.max(0, total - used);
    // Do not silently change conflicting verified values.
    if (recordedRemaining !== null && Math.abs(remaining - recordedRemaining) > 0.011) return [];
    const percentUsed = total > 0 ? Math.min(100, used / total * 100) : 0;
    return [{
      key: typeof item.key === "string" ? item.key : BENEFIT_KEYS[item.label] || "medical",
      label: item.label,
      used,
      total,
      remaining,
      percentUsed,
    }];
  });
}

export function formatChwcpPeso(value) {
  return `₱${Number(value).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

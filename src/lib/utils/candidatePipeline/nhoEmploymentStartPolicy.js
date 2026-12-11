
function normalizeDate(value) {
  const text = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return "";
  const date = new Date(`${text}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : "";
}
function addDays(value, days) {
  const date = normalizeDate(value);
  if (!date) return "";
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}
function automaticStart(value) {
  const date = normalizeDate(value);
  return date && new Date(`${date}T00:00:00Z`).getUTCDay() === 5 ? addDays(date, 3) : "";
}
export function requiresManualNhoEmploymentStartDate(value, referenceDate = new Date()) {
  const month = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "2-digit" }).format(referenceDate);
  return Boolean(normalizeDate(value) && month === "12");
}
export function minimumManualNhoEmploymentStartDate(value) {
  return automaticStart(value) || addDays(value, 1);
}
export function isValidManualNhoEmploymentStartDate(nhoDate, value) {
  const date = normalizeDate(value);
  const minimum = minimumManualNhoEmploymentStartDate(nhoDate);
  return Boolean(date && date === String(value || "").trim() && minimum && date >= minimum);
}

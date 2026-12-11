// Display-only scaling. Never coerce missing or invalid source values to zero.
export function chartValue(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function chartScale(rows, rate = false) {
  const values = rows.map(row => chartValue(row.value)).filter(value => value !== null);
  const peak = values.reduce((max, value) => Math.max(max, value), 0);
  // Percent charts share a 0–100 scale unless the source exceeds 100%.
  // Counts use rounded, integer intervals rather than relative-to-largest bars.
  if (rate && peak <= 100) return { max: 100, ticks: [0, 25, 50, 75, 100] };
  const target = Math.max(1, peak / 4);
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 5, 10].map(n => n * magnitude).find(n => n >= target);
  const max = step * Math.max(1, Math.ceil(peak / step));
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  return { max, ticks };
}

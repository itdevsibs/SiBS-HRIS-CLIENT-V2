const MANILA_TIMESTAMP = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});

export function formatHelpdeskTimestamp(value, missing = "—") {
  if (value === null || value === undefined || value === "") return missing;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? MANILA_TIMESTAMP.format(time) : missing;
}

// Preserve source seconds instead of rounding to minutes. Missing/invalid
// durations must not appear as measured zero-second responses.
export function formatHelpdeskElapsed(value) {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) return "—";
  if (typeof value !== "number" && typeof value !== "string") return "—";
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return "—";
  const total = Math.floor(numeric);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours) return `${hours} hr${hours === 1 ? "" : "s"} ${minutes} min ${seconds} sec`;
  if (minutes) return `${minutes} min ${seconds} sec`;
  return `${seconds} sec`;
}

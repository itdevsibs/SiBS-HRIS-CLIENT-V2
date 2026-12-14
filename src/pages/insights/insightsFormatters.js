import { BarChart3, Clock, HeartHandshake, Users } from "lucide-react";
import { canAccessPath } from "@/config/accessControl";

export const INSIGHTS_SECTIONS = {
  general: {
    title: "General Employee Data",
    subtitle: "Workforce profile and demographic insights",
    icon: Users,
  },
  timekeeping: {
    title: "Timekeeping and Leave Data",
    subtitle: "Today's attendance, filed leave and available leave credits",
    icon: Clock,
  },
  medical: {
    title: "Medical Data (CHWCP)",
    subtitle: "Aggregated employee health benefit claim trends",
    icon: HeartHandshake,
  },
};

export function getAllowedInsightsTabs(user) {
  const tabs = Object.entries(INSIGHTS_SECTIONS)
    .filter(([key]) => canAccessPath(user, `/insights/${key}`))
    .map(([key, item]) => ({ key, label: item.title, icon: item.icon }));

  if (canAccessPath(user, "/insights/timekeeping")) {
    tabs.push({
      key: "hr-reports",
      label: "HR Reports and Automation",
      icon: BarChart3,
    });
  }
  return tabs;
}

export function formatNumber(value, fallback = "—") {
  if (value == null) return fallback;
  return Number(value).toLocaleString("en-PH", { maximumFractionDigits: 2 });
}

export function formatPhtDate(
  value,
  { month = "long", fallback = "—" } = {},
) {
  if (!value) return fallback;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(+date)) return value;
  return date.toLocaleDateString("en-PH", {
    month,
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatTimeLabel(value) {
  const match = String(value ?? "").match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return "—";
  return `${+match[1] % 12 || 12}:${match[2]}${match[3] ? `:${match[3]}` : ""} ${+match[1] >= 12 ? "PM" : "AM"}`;
}

export function getManilaToday() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

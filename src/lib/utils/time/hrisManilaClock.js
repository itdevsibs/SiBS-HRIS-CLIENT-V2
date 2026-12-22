import { createSystemDateTimeFormatter } from "../../axios/dateFormatter";
import { getManilaClock } from "../../axios/getAuditNotifications";

// One authoritative HRIS clock for the header and attendance. Date.now()
// and the device wall clock are deliberately never used as time sources.
const dateFormatter = createSystemDateTimeFormatter("en-PH", {
  timeZone: "Asia/Manila", year: "numeric", month: "long", day: "numeric", weekday: "long",
});
const mobileDateFormatter = createSystemDateTimeFormatter("en-PH", {
  timeZone: "Asia/Manila", month: "short", day: "numeric", weekday: "short",
});
const timeFormatter = createSystemDateTimeFormatter("en-PH", {
  timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true,
});
const listeners = new Set();
let snapshot = { date: "", mobileDate: "", time: "", status: "loading", epochMs: null };
let authoritativeEpochMs = null;
let performanceAnchorMs = null;
let syncInFlight = null;
let lastAttemptMs = -Infinity;
let interval = null;

export function getManilaDisplayNow() {
  if (!Number.isFinite(authoritativeEpochMs) || !Number.isFinite(performanceAnchorMs)) return null;
  return new Date(authoritativeEpochMs + Math.max(0, performance.now() - performanceAnchorMs));
}

// A refresh may finish before the first clock response. Its monotonic
// receipt time can be mapped to the verified anchor once it is available.
export function getManilaEpochAt(monotonicMs) {
  if (!Number.isFinite(authoritativeEpochMs) || !Number.isFinite(performanceAnchorMs) ||
      !Number.isFinite(monotonicMs)) return null;
  return authoritativeEpochMs + monotonicMs - performanceAnchorMs;
}

export function captureManilaRefreshTime() {
  const monotonicMs = performance.now();
  return { monotonicMs, epochMs: getManilaEpochAt(monotonicMs) };
}

export function formatManilaClockTime(epochMs) {
  return Number.isFinite(epochMs) ? timeFormatter.format(new Date(epochMs)) : "";
}

export function getManilaClockSnapshot() {
  return snapshot;
}

export function getManilaClockStatus() {
  return snapshot.status;
}

function updateSnapshot(next) {
  if (snapshot.date === next.date && snapshot.mobileDate === next.mobileDate &&
      snapshot.time === next.time && snapshot.status === next.status) return;
  snapshot = next;
  listeners.forEach(listener => listener());
}

function updateTime() {
  const now = getManilaDisplayNow();
  if (!now) return;
  updateSnapshot({
    date: dateFormatter.format(now),
    mobileDate: mobileDateFormatter.format(now),
    time: formatManilaClockTime(now.getTime()),
    status: "ready",
    epochMs: now.getTime(),
  });
}

export function syncManilaClock() {
  if (syncInFlight) return syncInFlight;
  lastAttemptMs = performance.now();
  if (!getManilaDisplayNow()) updateSnapshot({ ...snapshot, status: "loading" });
  syncInFlight = (async () => {
    try {
      const start = performance.now();
      const payload = await getManilaClock();
      const end = performance.now();
      const serverEpochMs = Number(payload?.serverEpochMs);
      if (!payload?.success || payload?.timeZone !== "Asia/Manila" ||
          !Number.isFinite(serverEpochMs) || serverEpochMs <= 0 ||
          Number.isNaN(new Date(serverEpochMs).getTime())) {
        throw new Error("Invalid authoritative Manila clock response.");
      }
      // Keep the existing header's half-round-trip adjustment. From here,
      // monotonic elapsed time advances the same clock even if the PC time jumps.
      authoritativeEpochMs = serverEpochMs + Math.max(0, end - start) / 2;
      performanceAnchorMs = end;
      updateTime();
    } catch (error) {
      // Continue from a previously verified HRIS anchor if resync fails;
      // never fabricate a first synchronization using the PC clock.
      if (!getManilaDisplayNow()) updateSnapshot({ ...snapshot, status: "unavailable" });
      console.warn("[HRIS Manila clock] Unable to synchronize:", error?.message || error);
    } finally {
      syncInFlight = null;
    }
  })();
  return syncInFlight;
}

function visible() {
  return typeof document === "undefined" || document.visibilityState === "visible";
}

function resume() {
  if (!visible()) return;
  updateTime();
  void syncManilaClock();
}

function start() {
  if (interval !== null || typeof window === "undefined") return;
  updateTime();
  void syncManilaClock();
  interval = window.setInterval(() => {
    if (!visible()) return;
    updateTime();
    const retryAfter = getManilaDisplayNow() ? 5 * 60_000 : 15_000;
    if (performance.now() - lastAttemptMs >= retryAfter) void syncManilaClock();
  }, 1000);
  window.addEventListener("focus", resume);
  document.addEventListener("visibilitychange", resume);
}

function stop() {
  if (listeners.size || interval === null || typeof window === "undefined") return;
  window.clearInterval(interval);
  interval = null;
  window.removeEventListener("focus", resume);
  document.removeEventListener("visibilitychange", resume);
}

export function subscribeManilaClock(listener) {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
    stop();
  };
}

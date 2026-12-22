import { useMemo, useSyncExternalStore } from "react";
import {
  getManilaClockSnapshot, getManilaClockStatus, getManilaEpochAt, subscribeManilaClock,
} from "../lib/utils/time/hrisManilaClock";

const emptySnapshot = { date: "", mobileDate: "", time: "", status: "loading", epochMs: null };
const emptyEpoch = () => null;

export function useHrisClockSnapshot() {
  return useSyncExternalStore(subscribeManilaClock, getManilaClockSnapshot, () => emptySnapshot);
}

export function useHrisClockStatus() {
  return useSyncExternalStore(subscribeManilaClock, getManilaClockStatus, () => "loading");
}

function getSecondEpoch() {
  const epoch = getManilaClockSnapshot().epochMs;
  return Number.isFinite(epoch) ? Math.floor(epoch / 1000) * 1000 : null;
}
function getMinuteEpoch() {
  const epoch = getManilaClockSnapshot().epochMs;
  return Number.isFinite(epoch) ? Math.floor(epoch / 60000) * 60000 : null;
}

export function useHrisClockSecond() {
  return useSyncExternalStore(subscribeManilaClock, getSecondEpoch, emptyEpoch);
}

export function useHrisClockMinute() {
  return useSyncExternalStore(subscribeManilaClock, getMinuteEpoch, emptyEpoch);
}

// Freeze a completed refresh timestamp, rather than making it tick like a
// clock. A response received before first sync is resolved on readiness.
export function useHrisRefreshTime(stamp) {
  const status = useHrisClockStatus();
  return useMemo(() => {
    if (!stamp) return null;
    if (Number.isFinite(stamp.epochMs)) return stamp.epochMs;
    if (status !== "ready") return null;
    return getManilaEpochAt(stamp.monotonicMs);
  }, [stamp, status]);
}

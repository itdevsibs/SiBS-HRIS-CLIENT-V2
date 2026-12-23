import api from "./api-template";

function validCoverage(coverage) {
  return typeof coverage?.kronosAvailable === "boolean" &&
    ["verifiedYears", "unsupportedYears", "pendingEidYears"].every(key => Array.isArray(coverage[key]));
}

export async function getSelfAttendanceHolidays({ dateFrom, dateTo, signal } = {}) {
  try {
    const result = await api.get("/api/attendance/my-holidays", {
      params: { dateFrom, dateTo }, withCredentials: true, timeout: 30000, signal,
    });
    const payload = result.data;
    if (payload?.success !== true || payload.source !== "PH_GOVERNMENT_KRONOS" || !validCoverage(payload.coverage) ||
        !Array.isArray(payload.data) || payload.data.some(day =>
          typeof day?.date !== "string" || day.date < dateFrom || day.date > dateTo || !["off", "duty", "unverified"].includes(day.duty) ||
          !Array.isArray(day.holidays) || !day.holidays.length ||
          day.holidays.some(row => typeof row?.name !== "string" || typeof row?.type !== "string")
        )) return null;
    return {rows: payload.data, coverage: payload.coverage};
  } catch {
    return null;
  }
}

// Calendar-only metadata for authorized admin attendance results. Keep the
// tracker request independent so unavailable holiday data cannot delay logs.
export async function getAdminAttendanceHolidayCalendar({ dateFrom, dateTo, signal } = {}) {
  try {
    const result = await api.get("/api/attendance/holidays", {
      params: { dateFrom, dateTo }, withCredentials: true, timeout: 30000, signal,
    });
    const payload = result.data;
    if (payload?.success !== true || payload.source !== "PH_GOVERNMENT_KRONOS" || !validCoverage(payload.coverage) ||
        !Array.isArray(payload.data) || payload.data.some(row =>
          typeof row?.date !== "string" || row.date < dateFrom || row.date > dateTo ||
          typeof row?.name !== "string" || typeof row?.type !== "string" ||
          typeof row?.location !== "string")) return null;
    return {rows: payload.data, coverage: payload.coverage};
  } catch {
    return null;
  }
}

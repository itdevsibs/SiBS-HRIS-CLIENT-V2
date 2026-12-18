import api from "./api-template";

export async function getSelfAttendanceHolidays({ dateFrom, dateTo, signal } = {}) {
  try {
    const result = await api.get("/api/attendance/my-holidays", {
      params: { dateFrom, dateTo }, withCredentials: true, timeout: 30000, signal,
    });
    const payload = result.data;
    if (payload?.success !== true || payload.source !== "KRONOS_PRODUCTION" ||
        !Array.isArray(payload.data) || payload.data.some(day =>
          typeof day?.date !== "string" || !["off", "duty", "unverified"].includes(day.duty) ||
          !Array.isArray(day.holidays) || !day.holidays.length ||
          day.holidays.some(row => typeof row?.name !== "string" || typeof row?.type !== "string")
        )) return null;
    return payload.data;
  } catch {
    return null;
  }
}

/**
 * One calendar day per selected date for My Attendance.
 * Schedule / leave classifications require verified employee-scoped API rows.
 * Missing trackers alone NEVER prove absence, rest day, or approved leave.
 */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function dayKey(value) {
  if (value instanceof Date && !Number.isNaN(value.valueOf())) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(value);
  }
  const raw = String(value ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : "";
}

function toUtcDay(key) {
  if (!DATE_RE.test(key)) return null;
  const date = new Date(`${key}T12:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === key
    ? date : null;
}

export function getAttendanceCalendarDates(dateFrom, dateTo) {
  const start = toUtcDay(dateFrom);
  const end = toUtcDay(dateTo);
  if (!start || !end || dateFrom > dateTo) return [];
  const count = Math.floor((end - start) / 86400000) + 1;
  if (count < 1 || count > 31) return [];
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

function scheduleKind(value) {
  const mode = String(value ?? "").trim().toUpperCase().replace(/[_-]+/g, " ");
  if (["2", "RD", "REST DAY", "RESTDAY"].includes(mode)) return "rest_day";
  if (["0", "OFF", "DAY OFF", "DAYOFF"].includes(mode)) return "day_off";
  if (["3", "HOLIDAY"].includes(mode)) return "holiday";
  if (["1", "REGULAR", "REGULAR SHIFT", "WORKING DAY", "OFFICE"].includes(mode)) return "scheduled";
  return "unknown";
}

function getScheduleByDay(rows) {
  const result = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const day = dayKey(row?.gy_sched_day ?? row?.scheduleDate ?? row?.date);
    if (!day) continue;
    const type = scheduleKind(row?.gy_sched_mode ?? row?.mode);
    const existing = result.get(day);
    // Contradictory schedule rows do not justify inferring an off day.
    result.set(day, existing && existing !== type ? "unknown" : type);
  }
  return result;
}

// Leave dates may be SQL calendar dates or explicitly zoned timestamps.
function leaveDayKey(value) {
  if (value instanceof Date || /T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(String(value ?? ""))) {
    const instant = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(instant.getTime())) return "";
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(instant).map(({ type, value }) => [type, value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }
  const raw = String(value ?? "").trim();
  return /^(\d{4}-\d{2}-\d{2})(?:$|[ T])/.exec(raw)?.[1] || "";
}

function getApprovedLeaveDays(rows, dates) {
  const result = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const status = String(row?.gy_leave_status ?? row?.leave_status ?? row?.status ?? "").trim().toLowerCase();
    if (!["1", "approved", "approve"].includes(status)) continue;
    const from = leaveDayKey(row?.gy_leave_date_from ?? row?.leave_date_from);
    const rawTo = row?.gy_leave_date_to ?? row?.leave_date_to;
    const to = String(rawTo ?? "").trim() ? leaveDayKey(rawTo) : from;
    if (!toUtcDay(from) || !toUtcDay(to) || from > to) continue;
    // Reuse the exact type name exposed by My Leaves, never private reason or attachments.
    const typeLabel = String(row?.leave_type_label ?? row?.leaveTypeLabel ?? "").trim() ||
      "Leave type not specified";
    const id = String(row?.gy_leave_id ?? row?.leave_id ?? "").trim() || `${from}|${to}|${typeLabel}`;
    for (const day of dates) {
      if (from <= day && day <= to) {
        const approved = result.get(day) || [];
        if (!approved.some(existing => existing.id === id)) approved.push({ id, typeLabel });
        result.set(day, approved);
      }
    }
  }
  return result;
}

export function attachSelfAttendanceApprovedLeaves(trackers, leaves, dateFrom, dateTo) {
  const approved = getApprovedLeaveDays(leaves, getAttendanceCalendarDates(dateFrom, dateTo));
  return (Array.isArray(trackers) ? trackers : []).map(row => {
    const entries = approved.get(dayKey(row?.gy_tracker_date));
    return entries?.length ? { ...row, __attendanceApprovedLeaves: entries } : row;
  });
}

export function holidayTypeLabel(type) {
  return type === "LH" ? "Legal Holiday" : type === "SH" ? "Special Holiday" : "Holiday";
}

function holidayMap(rows) {
  return new Map((Array.isArray(rows) ? rows : []).map(row => [row.date, row]));
}

// Also decorate actual tracker records in search results without overwriting
// their punches, hours, status or approval fields.
export function attachSelfAttendanceHolidays(trackers, holidays) {
  const map = holidayMap(holidays);
  return (Array.isArray(trackers) ? trackers : []).map(row => {
    const holiday = map.get(dayKey(row?.gy_tracker_date));
    return holiday ? { ...row, __attendanceHoliday: holiday } : row;
  });
}

function placeholderStatus(day, todayKey, schedule, approvedLeave, scheduleReady, scheduleChecked, holiday, holidays, holidayChecked, leaves, leaveChecked) {
  if (approvedLeave) return { label: "Approved Leave", cell: "LOA", kind: "leave" };
  if (holiday?.duty === "off") {
    const legal = holiday.holidays.some(row => row.type === "LH" && row.duty === "off");
    return { label: legal ? "Legal Holiday" : "Special Holiday", cell: "NO DUTY", kind: "holiday_off" };
  }
  // A verified scheduled rest day remains off, even on a working special holiday.
  if (schedule === "rest_day") return { label: "Rest Day", cell: "OFF", kind: "rest" };
  if (schedule === "day_off") return { label: "Day Off", cell: "OFF", kind: "rest" };
  if (holiday?.duty === "unverified") return { label: "Holiday Duty Unverified", cell: "—", kind: "unknown" };
  if (!Array.isArray(holidays)) return holidayChecked
    ? { label: "Holiday Check Unavailable", cell: "—", kind: "unknown" }
    : { label: "Checking Holidays", cell: "—", kind: "checking" };
  // With no verified leave coverage, a missing tracker must not be
  // classified as No Logs when it could have an approved leave request.
  if (!Array.isArray(leaves)) return leaveChecked
    ? { label: "Leave Check Unavailable", cell: "—", kind: "unknown" }
    : { label: "Checking Leaves", cell: "—", kind: "checking" };
  if (!scheduleReady) return scheduleChecked
    ? { label: "Schedule Unavailable", cell: "—", kind: "unknown" }
    : { label: "Checking Schedule", cell: "—", kind: "checking" };
  if (schedule === "holiday" && holiday?.duty !== "duty") return { label: "Holiday", cell: "—", kind: "holiday" };
  // A generic Kronos holiday-mode schedule must not override the explicit
  // special-holiday working rule for regular employees / Team Leaders.
  if (schedule === "scheduled" || (schedule === "holiday" && holiday?.duty === "duty")) {
    return day < todayKey
      ? { label: "No Logs", cell: "No Log", kind: "missing" }
      : { label: "Scheduled", cell: "—", kind: "upcoming" };
  }
  return day < todayKey
    ? { label: "No Record", cell: "—", kind: "unknown" }
    : { label: "Upcoming", cell: "—", kind: "upcoming" };
}

/**
 * Calendar rows are drawn for employee self-service only; never apply this
 * to manager/HR tables where pagination and multiple employees are involved.
 */
export function buildSelfAttendanceCalendar({
  trackers = [], schedules = null, leaves = null, holidays = null,
  dateFrom, dateTo, todayKey, scheduleChecked = false, holidayChecked = false, leaveChecked = false,
} = {}) {
  const dates = getAttendanceCalendarDates(dateFrom, dateTo);
  const trackerDays = new Map();
  for (const row of Array.isArray(trackers) ? trackers : []) {
    const day = dayKey(row?.gy_tracker_date);
    if (!day || !dates.includes(day)) continue;
    const existing = trackerDays.get(day) ?? [];
    existing.push(row);
    trackerDays.set(day, existing);
  }
  const scheduleDays = getScheduleByDay(schedules);
  const approvedLeaveDays = getApprovedLeaveDays(leaves, dates);
  const holidayDays = holidayMap(holidays);
  const result = [];
  for (const day of dates) {
    const holiday = holidayDays.get(day);
    const leaveEntries = approvedLeaveDays.get(day);
    const decorations = {
      ...(holiday ? { __attendanceHoliday: holiday } : {}),
      ...(leaveEntries?.length ? { __attendanceApprovedLeaves: leaveEntries } : {}),
    };
    const recorded = trackerDays.get(day);
    if (recorded?.length) {
      result.push(...(Object.keys(decorations).length
        ? recorded.map(row => ({ ...row, ...decorations })) : recorded));
      continue;
    }
    const { label, cell, kind } = placeholderStatus(
      day, todayKey, scheduleDays.get(day), approvedLeaveDays.has(day),
      Array.isArray(schedules), scheduleChecked, holiday, holidays, holidayChecked, leaves, leaveChecked,
    );
    result.push({
      gy_tracker_date: day,
      gy_tracker_status: label,
      __attendanceCalendarPlaceholder: true,
      __attendanceCalendarCell: cell,
      __attendanceCalendarKind: kind,
      ...decorations,
    });
  }
  return result;
}

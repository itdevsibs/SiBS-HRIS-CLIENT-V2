/**
 * One calendar day per selected date for My Attendance.
 * Schedule / leave classifications require verified employee-scoped API rows.
 * Missing trackers alone NEVER prove absence, rest day, or approved leave.
 */
export const ATTENDANCE_CALENDAR_MAX_DAYS = 366;
export const ADMIN_ATTENDANCE_CALENDAR_MAX_DAYS = 93;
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

// Inclusive end: a calendar year ends the day before the next anniversary.
export function validAttendanceCalendarYear(dateFrom, dateTo) {
  const start = toUtcDay(dateFrom);
  const end = toUtcDay(dateTo);
  if (!start || !end || end < start) return false;
  const anniversary = new Date(start);
  anniversary.setUTCFullYear(anniversary.getUTCFullYear() + 1);
  return end < anniversary && (end - start) / 86400000 < ATTENDANCE_CALENDAR_MAX_DAYS;
}

export function getAttendanceCalendarDates(dateFrom, dateTo) {
  const start = toUtcDay(dateFrom);
  const end = toUtcDay(dateTo);
  if (!start || !end || !validAttendanceCalendarYear(dateFrom, dateTo)) return [];
  const count = Math.floor((end - start) / 86400000) + 1;
  if (count < 1 || count > ATTENDANCE_CALENDAR_MAX_DAYS) return [];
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

function isClockTime(value) {
  const text = String(value ?? "").trim();
  const match = /^(?:\d{4}-\d{2}-\d{2}[ T])?(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/.exec(text);
  return !text.startsWith("0000-00-00") && !!match &&
    Number(match[1]) < 24 && Number(match[2]) < 60 && Number(match[3] || 0) < 60;
}

// Schedule API normally supplies clock-only values. Interpret them relative
// to the tracker date in PHT, including midnight and overnight shifts.
function scheduleInstant(day, value) {
  const raw = String(value ?? "").trim();
  const clock = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(raw);
  if (clock && isClockTime(raw)) {
    const [hour, minute, second] = clock.slice(1).map(n => Number(n || 0));
    return {epoch: Date.parse(`${day}T00:00:00+08:00`) + (hour * 3600 + minute * 60 + second) * 1000, clockOnly: true};
  }
  if (!/^\d{4}-\d{2}-\d{2}[ T]/.test(raw) || !toUtcDay(raw.slice(0,10)) || !isClockTime(raw)) return null;
  const normalized = raw.replace(" ", "T").replace(/T(\d):/, "T0$1:");
  const epoch = Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : normalized + "+08:00");
  return Number.isFinite(epoch) ? {epoch, clockOnly: false} : null;
}

function scheduleEndEpoch(day, row) {
  if (!toUtcDay(day)) return null;
  const start = scheduleInstant(day, row?.gy_sched_login ?? row?.schedule_start ?? row?.login);
  const end = scheduleInstant(day, row?.gy_sched_logout ?? row?.schedule_end ?? row?.logout);
  if (!start || !end) return null;
  const midnight = Date.parse(`${day}T00:00:00+08:00`);
  if (start.epoch < midnight || start.epoch >= midnight + 86400000) return null;
  let endAt = end.epoch;
  if (end.clockOnly && endAt < start.epoch) endAt += 86400000;
  // A zero-length or >24h shift is ambiguous; do not infer absence.
  return endAt > start.epoch && endAt - start.epoch <= 86400000 ? endAt : null;
}

function getScheduleByDay(rows) {
  const result = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const day = dayKey(row?.gy_sched_day ?? row?.scheduleDate ?? row?.date);
    if (!day) continue;
    const kind = scheduleKind(row?.gy_sched_mode ?? row?.mode);
    const endAt = kind === "scheduled" || kind === "holiday" ? scheduleEndEpoch(day, row) : null;
    const existing = result.get(day);
    // Conflicting schedules cannot establish a verified ordinary workday.
    result.set(day, existing && (existing.kind !== kind || existing.endAt !== endAt)
      ? {kind: "unknown", endAt: null} : {kind, endAt});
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
  return type === "LH" ? "Legal Holiday" : type === "SH" ? "Special Holiday" : type === "UNVERIFIED_LH" ? "Regular Holiday Unverified" : type === "PROJECTED_LH" ? "Projected Regular Holiday" : "Holiday";
}

function holidayMap(rows) {
  return new Map((Array.isArray(rows) ? rows : []).map(row => [row.date, row]));
}

function hasAttendancePunch(value) {
  const raw = value && typeof value === "object" && !(value instanceof Date) ? value.raw : value;
  if (raw instanceof Date) return Number.isFinite(raw.getTime());
  const text = String(raw ?? "").trim();
  // A dated midnight punch is valid. A bare zero time can be a placeholder.
  if (!text || text.startsWith("0000-00-00") || /^0{1,2}:00(?::00)?$/.test(text)) return false;
  if (/^\d{4}-\d{2}-\d{2}[ T]/.test(text)) {
    return !!toUtcDay(text.slice(0,10)) && isClockTime(text);
  }
  return isClockTime(text);
}

function hasWorked(row) {
  return [row?.gy_tracker_login, row?.gy_tracker_logout, row?.gy_tracker_breakout,
    row?.gy_tracker_breakin].some(hasAttendancePunch);
}

function hasWorkEvidence(row) {
  return hasWorked(row) || [row?.gy_tracker_wh, row?.gy_tracker_bh, row?.gy_tracker_ot, row?.gy_tracker_ath].some(value => Number(value) > 0);
}

function holidayForEvidence(holiday, trackers = []) {
  if (!holiday) return null;
  const legal = holiday.holidays.some(row => row.type === "LH" && row.duty === "off");
  const worked = trackers.some(hasWorked);
  // Legal holidays are optional workdays, not mandatory shifts. Neither a
  // regular schedule nor a missing schedule changes the no-duty policy.
  // Real punches still record that an employee chose to work.
  if (legal) return {
    ...holiday, defaultDuty: "off", duty: "off", optionalDuty: true,
    ...(worked ? {dutyEvidence: "worked"} : {}),
  };
  if (worked) return {...holiday, defaultDuty: holiday.duty, duty: "duty", dutyEvidence: "worked"};
  return holiday;
}

function decorateHolidayTracker(row, holiday) {
  if (!holiday) return row;
  const status = String(row?.gy_tracker_status ?? "").trim().toLowerCase();
  // Leave/approval/rest statuses remain intact. Only an otherwise missing
  // attendance marker is replaced in the UI, never the source tracker data.
  const legal = holiday.optionalDuty === true;
  const missingStatus = ["", "no log", "no logs", "no record", "absent"].includes(status) ||
    (legal && ["scheduled", "upcoming"].includes(status));
  const offStatus = holiday.duty === "off" && !hasWorked(row) && !row.__attendanceApprovedLeaves?.length && missingStatus;
  return {...row, __attendanceHoliday: holiday,
    ...(offStatus ? {__attendanceHolidayStatus: legal ? "Legal Holiday" : "Special Holiday"} : {})};
}

// Decorate tracker rows without overwriting any punches, hours or approvals.
export function attachSelfAttendanceHolidays(trackers, holidays) {
  const map = holidayMap(holidays);
  return (Array.isArray(trackers) ? trackers : []).map(row => {
    const day = dayKey(row?.gy_tracker_date);
    const holiday = holidayForEvidence(map.get(day), [row]);
    return decorateHolidayTracker(row, holiday);
  });
}

function adminHolidayForRow(records, row) {
  const site = String(row?.gy_assignedloc ?? "").trim();
  const applicable = [];
  for (const holiday of records) {
    const local = holiday.location === "Tagum" || holiday.location === "Davao";
    if (local && ["0", "1"].includes(site) &&
        ((site === "0" && holiday.location !== "Tagum") || (site === "1" && holiday.location !== "Davao"))) continue;
    const verifiedSite = holiday.location === "Nationwide" || holiday.location === "Tagum & Davao" || (local && ["0","1"].includes(site));
    let duty = "unverified";
    if (verifiedSite) {
      if (holiday.type === "LH") duty = "off";
      else if (holiday.type === "SH" && typeof row.holiday_manager_policy === "boolean") {
        duty = row.holiday_manager_policy ? "off" : "duty";
      }
    }
    applicable.push({...holiday, duty});
  }
  if (!applicable.length) return null;
  return {date: applicable[0].date, holidays: applicable,
    duty: applicable.some(h => h.duty === "off") ? "off"
      : applicable.some(h => h.duty === "unverified") ? "unverified" : "duty"};
}

// Admin uses only the already-authorized page of tracker rows. No synthetic
// employee rows, additional roster lookups or altered pagination totals.
export function attachAdminAttendanceHolidays(trackers, calendar) {
  const dates = new Map();
  for (const holiday of Array.isArray(calendar) ? calendar : []) {
    const list = dates.get(holiday.date) || [];
    list.push(holiday);
    dates.set(holiday.date, list);
  }
  return (Array.isArray(trackers) ? trackers : []).map(row => {
    const day = dayKey(row?.gy_tracker_date);
    const records = dates.get(day);
    if (!records) return row;
    const holiday = holidayForEvidence(adminHolidayForRow(records, row), [row]);
    return decorateHolidayTracker(row, holiday);
  });
}

function placeholderStatus(day, todayKey, scheduleDetails, approvedLeave, scheduleReady, scheduleChecked, holiday, holidays, holidayChecked, leaves, leaveChecked, holidayCoverage, attendanceObservedAt) {
  const schedule = scheduleDetails?.kind;
  if (approvedLeave) return { label: "Approved Leave", cell: "LOA", kind: "leave" };
  if (holiday?.duty === "off") {
    const legal = holiday.holidays.some(row => row.type === "LH" && row.duty === "off");
    return { label: legal ? "Legal Holiday" : "Special Holiday", cell: "NO DUTY", kind: "holiday_off" };
  }
  // A verified scheduled rest day remains off, even on a working special holiday.
  if (schedule === "rest_day") return { label: "Rest Day", cell: "OFF", kind: "rest" };
  if (schedule === "day_off") return { label: "Day Off", cell: "OFF", kind: "rest" };
  if (holiday?.duty === "unverified") return { label: holiday.holidays.some(row => row.type === "PROJECTED_LH")
    ? "Projected Regular Holiday" : "Holiday Duty Unverified", cell: "—", kind: "unknown" };
  if (!Array.isArray(holidays)) return holidayChecked
    ? { label: "Holiday Check Unavailable", cell: "—", kind: "unknown" }
    : { label: "Checking Holidays", cell: "—", kind: "checking" };
  // A failed special/local source or unsupported government year cannot
  // establish that a missing day was an ordinary working day.
  if (!holiday && holidayCoverage &&
      (!holidayCoverage.kronosAvailable || holidayCoverage.unsupportedYears?.includes(Number(day.slice(0,4))) ||
        (day < todayKey && holidayCoverage.projectedYears?.includes(Number(day.slice(0,4)))))) {
    return { label: "Holiday Check Incomplete", cell: "—", kind: "unknown" };
  }
  // With no verified leave coverage, a missing tracker must not be
  // classified as Absent when it could have an approved leave request.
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
    const endAt = scheduleDetails?.endAt;
    const year = Number(day.slice(0,4));
    const verifiedCalendar = holidayCoverage?.kronosAvailable === true &&
      holidayCoverage?.verifiedYears?.includes(year);
    // Only a full tracker read begun after the shift ended can establish
    // absence. Never infer absence from a PC clock or in-progress shift.
    if (Number.isFinite(endAt) && Number.isFinite(attendanceObservedAt)) {
      if (attendanceObservedAt < endAt) return { label: "Scheduled", cell: "—", kind: "upcoming" };
      if (verifiedCalendar) return { label: "Absent", cell: "ABSENT", kind: "absent" };
    }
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
  dateFrom, dateTo, todayKey, scheduleChecked = false, holidayChecked = false, leaveChecked = false, holidayCoverage = null, attendanceObservedAt = null,
} = {}) {
  const dates = getAttendanceCalendarDates(dateFrom, dateTo);
  const selectedDays = new Set(dates);
  const trackerDays = new Map();
  for (const row of Array.isArray(trackers) ? trackers : []) {
    const day = dayKey(row?.gy_tracker_date);
    if (!day || !selectedDays.has(day)) continue;
    const existing = trackerDays.get(day) ?? [];
    existing.push(row);
    trackerDays.set(day, existing);
  }
  const scheduleDays = getScheduleByDay(schedules);
  const approvedLeaveDays = getApprovedLeaveDays(leaves, dates);
  const holidayDays = holidayMap(holidays);
  const result = [];
  for (const day of dates) {
    const recorded = trackerDays.get(day);
    const schedule = scheduleDays.get(day);
    const holiday = holidayForEvidence(holidayDays.get(day), recorded || []);
    const leaveEntries = approvedLeaveDays.get(day);
    const decorations = {
      ...(holiday ? { __attendanceHoliday: holiday } : {}),
      ...(leaveEntries?.length ? { __attendanceApprovedLeaves: leaveEntries } : {}),
    };
    const { label, cell, kind } = placeholderStatus(
      day, todayKey, schedule, approvedLeaveDays.has(day),
      Array.isArray(schedules), scheduleChecked, holiday, holidays, holidayChecked, leaves, leaveChecked, holidayCoverage, attendanceObservedAt,
    );
    if (recorded?.length) {
      // A manual approval, saved leave/rest status or any evidence of work
      // anywhere on this date prevents an inferred absence on duplicate rows.
      const missingStatuses = ["", "no log", "no logs", "no record", "scheduled", "upcoming", "unverified"];
      const absent = kind === "absent" && recorded.every(row => !hasWorkEvidence(row) &&
        missingStatuses.includes(String(row.gy_tracker_status ?? "").trim().toLowerCase()));
      result.push(...recorded.map(row => {
        const decorated = Object.keys(decorations).length ? decorateHolidayTracker(
          {...row, ...decorations}, holiday?.optionalDuty ? holidayForEvidence(holidayDays.get(day), [row]) : holiday
        ) : row;
        const missing = missingStatuses.includes(String(row.gy_tracker_status ?? "").trim().toLowerCase()) ||
          String(row.gy_tracker_status ?? "").trim().toLowerCase() === "absent";
        if (kind === "leave" && missing && !hasWorkEvidence(row)) return {...decorated, __attendanceLeaveStatus: true};
        return absent ? {...decorated, __attendanceAbsenceStatus: true} : decorated;
      }));
      continue;
    }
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

// All options operate on the complete self-service calendar, including
// placeholders, approved leave and holiday metadata on days actually worked.
export const SELF_ATTENDANCE_STATUS_OPTIONS = [
  ["all", "All Statuses"], ["absent", "Absent"], ["holiday", "All Holidays"],
  ["legal", "Legal Holiday"], ["special", "Special Holiday"], ["projected", "Projected Holiday"],
  ["worked_holiday", "Worked on Holiday"], ["leave", "Approved Leave"], ["rest", "Day Off / Rest Day"],
  ["scheduled", "Scheduled"], ["approved", "Approved"], ["pending", "Pending"],
  ["rejected", "Rejected"], ["escalating", "Escalating"], ["missing", "No Logs / Unverified"],
].map(([value,label]) => ({value,label}));

export function attendanceDisplayStatus(row) {
  return row.__attendanceHolidayStatus || (row.__attendanceLeaveStatus ? "Approved Leave" : row.__attendanceAbsenceStatus ? "Absent" : row.gy_tracker_status) || "Unverified";
}

function matchesAttendanceStatus(row, filter) {
  const status = String(attendanceDisplayStatus(row)).trim().toLowerCase();
  const holidays = row.__attendanceHoliday?.holidays || [];
  if (filter === "all") return true;
  if (filter === "holiday") return holidays.length > 0 || ["holiday","legal holiday","special holiday","projected regular holiday","holiday duty unverified"].includes(status);
  if (filter === "legal") return holidays.some(h => h.type === "LH") || status === "legal holiday";
  if (filter === "special") return holidays.some(h => h.type === "SH") || status === "special holiday";
  if (filter === "projected") return holidays.some(h => h.type === "PROJECTED_LH");
  if (filter === "worked_holiday") return holidays.length > 0 && row.__attendanceHoliday?.dutyEvidence === "worked";
  if (filter === "leave") return Boolean(row.__attendanceApprovedLeaves?.length) || status === "approved leave";
  if (filter === "rest") return ["day off","rest day","off"].includes(status);
  if (filter === "scheduled") return ["scheduled","upcoming"].includes(status);
  if (filter === "missing") return row.__attendanceCalendarKind === "unknown" || row.__attendanceCalendarKind === "checking" ||
    ["no log","no logs","no record","unverified"].includes(status);
  return status === filter;
}

export function filterSelfAttendanceCalendar(rows, {status = "all", search = "", sort = "date_asc"} = {}) {
  const query = String(search).trim().toLowerCase();
  const result = (Array.isArray(rows) ? rows : []).filter(row => {
    if (!matchesAttendanceStatus(row, status)) return false;
    if (!query) return true;
    const day = dayKey(row.gy_tracker_date);
    const date = toUtcDay(day);
    const dateLabel = date ? new Intl.DateTimeFormat("en-US", {timeZone:"Asia/Manila", month:"long",day:"numeric",year:"numeric"}).format(date) : "";
    const terms = [day,dateLabel,attendanceDisplayStatus(row),row.__attendanceCalendarCell,
      row.gy_tracker_login,row.gy_tracker_logout,row.gy_tracker_breakin,row.gy_tracker_breakout,
      row.gy_tracker_wh,row.gy_tracker_bh,row.gy_tracker_ot,row.gy_tracker_ath,
      ...(row.__attendanceHoliday?.holidays || []).flatMap(h => [h.name,holidayTypeLabel(h.type)]),
      ...(row.__attendanceApprovedLeaves || []).map(l => l.typeLabel),
      row.__attendanceApprovedLeaves?.length ? "Approved Leave" : ""];
    return terms.map(value => String(value ?? "").toLowerCase()).join(" ").includes(query);
  });
  const dateCompare = (a,b) => dayKey(a.gy_tracker_date).localeCompare(dayKey(b.gy_tracker_date));
  if (sort === "status_asc" || sort === "status_desc") {
    const factor = sort === "status_desc" ? -1 : 1;
    return result.sort((a,b) => factor * String(attendanceDisplayStatus(a)).localeCompare(String(attendanceDisplayStatus(b))) || dateCompare(a,b));
  }
  return result.sort((a,b) => (sort === "date_desc" ? -1 : 1) * dateCompare(a,b));
}

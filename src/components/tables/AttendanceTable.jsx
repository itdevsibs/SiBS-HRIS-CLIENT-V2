import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  Check,
  ChevronDown,
  CalendarDays,
  RotateCcw,
  Loader2,
  AlertCircle,
} from "lucide-react";

import { useUser } from "../../services/context/UserContext";
import AttendanceEmployeeDetailsModal from "./AttendanceEmployeeDetailsModal";
import { getAttendance, getAttendanceCount, getAttendanceOptions } from "../../lib/axios/getAttendance";
import { getSchedule } from "../../lib/axios/getSchedule";
import { getLeaves } from "../../lib/axios/getLeaves";
import { getSelfAttendanceHolidays } from "../../lib/axios/getSelfAttendanceHolidays.js";
import { attachSelfAttendanceApprovedLeaves, attachSelfAttendanceHolidays, buildSelfAttendanceCalendar, holidayTypeLabel } from "../../lib/utils/attendance/attendanceCalendarRows.js";
import { socket } from "../../lib/axios/socket";
import {
  getManilaDisplayNow,
  formatManilaClockTime,
  getManilaClockStatus,
  subscribeManilaClock,
  syncManilaClock,
} from "../../lib/utils/time/hrisManilaClock";
import {
  usePagination,
  PaginationDateRangeFilter,
} from "@/services/context/PaginationContext";
import { formatDate } from "@/components/layout/FormatDateTime";
import {
  DataCard,
  DatePicker,
  ResponsiveTableShell,
  SearchInput,
  SelectDropdown,
  TablePagination,
  TableSkeletonRows,
} from "@/components/ui";
import {
  sanitizeDisplayFullName,
  sanitizeMiddleName,
} from "../../lib/utils/employees/employeeNameDisplay.js";
import {
  PAGE_LIMIT,
  LATE_GRACE_MS,
  formatNumber,
  getNumberValue,
  getComputedWorkHours,
  displayCappedWorkHours,
  getLoginIndicator,
  getLogoutIndicator,
  getSiteBadgeClass,
  getAssignedSite,
  getAttendanceInitialDateRange,
  getAttendanceManilaDateKey,
  shouldSyncAttendanceDefaultRange,
} from "../../lib/utils/attendance/attendanceHelpers";

// The Attendance list is a live operational view. Poll only the current page;
// refreshing the exact total is much more expensive and runs less frequently.
// The server sends attendance:changed as soon as its shared Kronos observer
// notices a tracker update. Continue polling as a safety net for missed events,
// historical edits, and instances without a working Socket.IO connection.
const ATTENDANCE_LIVE_REFRESH_MS = 5_000;
const ATTENDANCE_SOCKET_FALLBACK_MS = 15_000;
const ATTENDANCE_COUNT_REFRESH_MS = 60_000;
const SELF_ATTENDANCE_POLL_MS = 30_000;
const MAX_SELF_ATTENDANCE_PAGES = 8;

// Keep historical Attendance requests bounded in the HRIS table itself. This
// protects against old saved filters and manually manipulated picker values.
const ATTENDANCE_MIN_DATE = "2011-01-01";
const ATTENDANCE_MAX_DAYS = 31;

function addCalendarDays(dateKey, amount) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function validAttendanceDate(dateKey, todayKey) {
  if (typeof dateKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const parsed = new Date(`${dateKey}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === dateKey &&
    dateKey >= ATTENDANCE_MIN_DATE && dateKey <= todayKey;
}

function safeAttendanceDateRange(range, fallback, todayKey) {
  const from = range?.dateFrom;
  const to = range?.dateTo;
  if (
    !validAttendanceDate(from, todayKey) ||
    !validAttendanceDate(to, todayKey) ||
    to < from ||
    to > addCalendarDays(from, ATTENDANCE_MAX_DAYS - 1)
  ) return fallback;
  return { dateFrom: from, dateTo: to };
}

// Standard semi-monthly payroll periods. The second cutoff ends on the
// calendar month's actual last day (28/29/30/31), not on today's date.
function getAttendanceCutoffDateRange(dateKey) {
  if (typeof dateKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new TypeError("Expected a YYYY-MM-DD attendance date");
  }
  const [year, month, day] = dateKey.split("-").map(Number);
  const parsed = new Date(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateKey) {
    throw new RangeError("Invalid attendance date");
  }
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= 15
    ? { dateFrom: `${prefix}-01`, dateTo: `${prefix}-15` }
    : { dateFrom: `${prefix}-16`, dateTo: `${prefix}-${String(lastDay).padStart(2, "0")}` };
}

function getAttendancePageDateRange(isEmployee, date) {
  return isEmployee
    ? getAttendanceCutoffDateRange(getAttendanceManilaDateKey(date))
    : getAttendanceInitialDateRange(false, date);
}

function sameAttendanceRows(previous, next) {
  // Max 15 rows: a content comparison avoids re-rendering (and reloading GIF
  // avatars) when the server returned an unchanged page.
  return JSON.stringify(previous) === JSON.stringify(next);
}

function getAttendanceRowKey(item, index) {
  if (item?.gy_tracker_id !== null && item?.gy_tracker_id !== undefined && String(item.gy_tracker_id).trim()) {
    // One tracker can produce multiple displayed rows if it has multiple
    // schedules. Distinguish those without tying normal keys to the row index.
    return `tracker-${item.gy_tracker_id}-${item.gy_sched_day || ""}-${item.gy_sched_login || ""}-${item.gy_sched_logout || ""}`;
  }
  const employeeCode = String(item?.gy_emp_code || item?.gy_emp_id || "").trim();
  const trackerDate = String(item?.gy_tracker_date || "").trim();
  const login = String(item?.gy_tracker_login || "").trim();
  return employeeCode && trackerDate
    ? `attendance-${employeeCode}-${trackerDate}-${login}`
    : `attendance-row-${index}`;
}

const AVATAR_TONES = [
  "border-orange-100 bg-orange-50 text-sibs-orange",
  "border-emerald-100 bg-emerald-50 text-emerald-700",
  "border-blue-100 bg-blue-50 text-sibs-navy",
  "border-pink-100 bg-pink-50 text-pink-700",
  "border-violet-100 bg-violet-50 text-violet-700",
];

function formatEmployeeName(item) {
  const lastName = String(item?.gy_emp_lname || "").trim();
  const firstName = String(item?.gy_emp_fname || "").trim();
  const middleName = sanitizeMiddleName(item?.gy_emp_mname);

  if (lastName || firstName || middleName) {
    return `${lastName}${lastName && firstName ? ", " : ""}${firstName}${
      middleName ? ` ${middleName}` : ""
    }`
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }

  return sanitizeDisplayFullName(item?.gy_emp_fullname).toUpperCase() || "—";
}

function getAttendanceEmployeeDisplayName(item = {}) {
  const cleanFullName = sanitizeDisplayFullName(
    item?.gy_emp_fullname || item?.fullName || item?.name,
  ).trim();

  if (cleanFullName) {
    return cleanFullName.toUpperCase();
  }

  const firstName = String(item?.gy_emp_fname || item?.firstName || "").trim();
  const lastName = String(item?.gy_emp_lname || item?.lastName || "").trim();
  const middleName = sanitizeMiddleName(item?.gy_emp_mname || item?.middleName);

  if (firstName || lastName) {
    return [firstName, middleName, lastName]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }

  return "Unnamed Employee";
}

function getCleanValue(...values) {
  const match = values.find((value) => {
    return value !== undefined && value !== null && String(value).trim() !== "";
  });

  return match === undefined || match === null ? "" : String(match).trim();
}

function getAvatarNameParts(item = {}) {
  return {
    firstName: getCleanValue(
      item.firstName,
      item.first_name,
      item.gy_emp_fname,
    ),
    middleName: sanitizeMiddleName(
      getCleanValue(
        item.middleName,
        item.middle_name,
        item.gy_emp_mname,
      ),
    ),
    lastName: getCleanValue(
      item.lastName,
      item.last_name,
      item.gy_emp_lname,
    ),
  };
}

function getAvatarEmployeeName(item = {}) {
  const { firstName, middleName, lastName } = getAvatarNameParts(item);

  if (firstName || middleName || lastName) {
    const givenNames = [firstName, middleName].filter(Boolean).join(" ");

    return [lastName ? lastName.toUpperCase() : "", givenNames]
      .filter(Boolean)
      .join(lastName && givenNames ? ", " : "")
      .replace(/\s+/g, " ")
      .trim();
  }

  return (
    sanitizeDisplayFullName(
      getCleanValue(
        item.fullName,
        item.full_name,
        item.gy_emp_fullname,
        item.name,
      ),
    ) || "Unnamed Employee"
  );
}

function getEmployeeInitials(item = {}) {
  const { firstName, lastName } = getAvatarNameParts(item);

  if (firstName || lastName) {
    return `${firstName.slice(0, 1)}${lastName.slice(0, 1)}`.toUpperCase();
  }

  const tokens = getAvatarEmployeeName(item)
    .replace(",", " ")
    .split(/\s+/)
    .filter(Boolean);

  return `${tokens[0]?.[0] || "E"}${tokens[1]?.[0] || ""}`.toUpperCase();
}

function getAvatarTone(item = {}) {
  const seed = getAvatarEmployeeName(item)
    .split("")
    .reduce((total, character) => total + character.charCodeAt(0), 0);

  return AVATAR_TONES[seed % AVATAR_TONES.length];
}

function getAttendanceAvatarPreviewPosition(element) {
  if (!element || typeof window === "undefined") return null;

  const rect = element.getBoundingClientRect();
  const previewHeight = 176;
  const gap = 12;
  const placeBelow = rect.top < previewHeight + gap;

  return {
    left: rect.left + rect.width / 2,
    top: placeBelow ? rect.bottom + gap : rect.top - gap,
    placeBelow,
  };
}

function AttendanceEmployeeAvatar({ item, employeeName, className = "h-9 w-9" }) {
  const profilePictureUrl = String(
    item?.profilePictureUrl || item?.profile_picture_url || "",
  ).trim();
  const [failedImageUrl, setFailedImageUrl] = useState("");
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewPosition, setPreviewPosition] = useState(null);
  const avatarRef = useRef(null);
  const showImage =
    Boolean(profilePictureUrl) && failedImageUrl !== profilePictureUrl;
  const initials = getEmployeeInitials(item);
  const avatarTone = getAvatarTone(item);

  const showPreview = () => {
    setPreviewPosition(getAttendanceAvatarPreviewPosition(avatarRef.current));
    setPreviewVisible(true);
  };

  const hidePreview = () => {
    setPreviewVisible(false);
  };

  useEffect(() => {
    if (!previewVisible) return undefined;

    const updatePreviewPosition = () => {
      setPreviewPosition(getAttendanceAvatarPreviewPosition(avatarRef.current));
    };

    window.addEventListener("resize", updatePreviewPosition);
    window.addEventListener("scroll", updatePreviewPosition, true);

    return () => {
      window.removeEventListener("resize", updatePreviewPosition);
      window.removeEventListener("scroll", updatePreviewPosition, true);
    };
  }, [previewVisible]);

  const preview =
    previewVisible && previewPosition && typeof document !== "undefined"
      ? createPortal(
          <span
            className="attendance-avatar-preview pointer-events-none fixed z-[9999] rounded-2xl border border-sibs-border bg-white p-2 shadow-[0_18px_45px_rgba(4,44,81,0.22)]"
            style={{
              position: "fixed",
              left: previewPosition.left,
              top: previewPosition.top,
              transform: previewPosition.placeBelow
                ? "translate(-50%, 0)"
                : "translate(-50%, -100%)",
            }}
            aria-hidden="true"
          >
            <span
              className={`relative flex h-40 w-40 items-center justify-center overflow-hidden rounded-xl border text-[24px] font-extrabold ${avatarTone}`}
            >
              <span>{initials}</span>
              {showImage ? (
                <img
                  src={profilePictureUrl}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                  onError={() => setFailedImageUrl(profilePictureUrl)}
                />
              ) : null}
            </span>
          </span>,
          document.body,
        )
      : null;

  return (
    <>
      <span
        ref={avatarRef}
        className="relative inline-flex shrink-0 outline-none"
        tabIndex={0}
        aria-label={`${employeeName || "Employee"} profile picture`}
        onMouseEnter={showPreview}
        onMouseLeave={hidePreview}
        onFocus={showPreview}
        onBlur={hidePreview}
      >
        <span
          className={`relative inline-flex ${className} shrink-0 items-center justify-center overflow-hidden rounded-full border text-xs font-extrabold shadow-inner ${avatarTone}`}
        >
          <span aria-hidden="true">{initials}</span>
          {showImage ? (
            <img
              src={profilePictureUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              onError={() => setFailedImageUrl(profilePictureUrl)}
            />
          ) : null}
        </span>
      </span>
      {preview}
    </>
  );
}

function normalizeRole(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function getAccessValue(user) {
  return Number(
    user?.admin_access ??
      user?.adminAccess ??
      user?.access ??
      user?.gy_user_access ??
      user?.gyUserAccess ??
      0,
  );
}

function isEmployeeAttendanceSession(user) {
  return normalizeRole(user?.tokenType) === "employee";
}

function getLoggedInSibsId(user) {
  return String(
    user?.username ||
      user?.sibs_id ||
      user?.sibsId ||
      user?.gy_user_code ||
      user?.employeeCode ||
      user?.code ||
      "",
  ).trim();
}

function isOwnAttendanceRow(item, user) {
  const loggedInSibsId = getLoggedInSibsId(user);

  const rowSibsId = String(
    item?.gy_emp_code ||
      item?.sibsId ||
      item?.sibs_id ||
      item?.employeeCode ||
      "",
  ).trim();

  return !!loggedInSibsId && !!rowSibsId && loggedInSibsId === rowSibsId;
}

function isHrAdminUser(user) {
  if (isEmployeeAttendanceSession(user)) return false;

  const roles = [
    user?.role,
    user?.tokenType,
    user?.userRole,
    user?.accountType,
    user?.user_type,
    user?.gy_user_type,
  ].map(normalizeRole);

  return roles.includes("hr_admin") || roles.includes("hradmin");
}

function isSuperAdminUser(user) {
  if (isEmployeeAttendanceSession(user)) return false;

  const roles = [
    user?.role,
    user?.tokenType,
    user?.userRole,
    user?.accountType,
    user?.user_type,
    user?.gy_user_type,
  ].map(normalizeRole);

  return roles.some((role) =>
    ["super_admin", "superadmin", "super_administrator"].includes(role),
  );
}

function isTalentAcquisitionUser(user) {
  if (isEmployeeAttendanceSession(user)) return false;

  const roles = [
    user?.role,
    user?.tokenType,
    user?.userRole,
    user?.accountType,
    user?.user_type,
    user?.gy_user_type,
  ].map(normalizeRole);

  return roles.some((role) =>
    [
      "ta",
      "talent_acquisition",
      "talent_acquisition_admin",
      "ta_admin",
      "recruitment",
      "recruiter",
      "sourcing",
    ].includes(role),
  );
}

function isTeamLeaderUser(user) {
  if (isEmployeeAttendanceSession(user)) return false;

  const access = getAccessValue(user);

  if (access) {
    return access === 8;
  }

  const roles = [
    user?.role,
    user?.userRole,
    user?.accountType,
    user?.user_type,
    user?.gy_user_type,
  ].map(normalizeRole);

  return roles.some((role) =>
    ["team_leader", "teamleader", "tl"].includes(role),
  );
}

function isWfmUser(user) {
  if (isEmployeeAttendanceSession(user)) return false;

  const access = getAccessValue(user);

  if (access) {
    return access === 9;
  }

  const roles = [
    user?.role,
    user?.userRole,
    user?.accountType,
    user?.user_type,
    user?.gy_user_type,
  ].map(normalizeRole);

  return roles.some((role) =>
    ["wfm", "workforce_management"].includes(role),
  );
}

function isFinanceUser(user) {
  if (isEmployeeAttendanceSession(user)) return false;

  const access = getAccessValue(user);

  if (access) {
    return access === 4;
  }

  const roles = [
    user?.role,
    user?.tokenType,
    user?.userRole,
    user?.accountType,
    user?.user_type,
    user?.gy_user_type,
  ].map(normalizeRole);

  return roles.some((role) =>
    ["finance", "finance_admin", "finance_administrator"].includes(role),
  );
}

function isSomUser(user) {
  if (isEmployeeAttendanceSession(user)) return false;

  const access = getAccessValue(user);

  if (access) {
    return access === 10;
  }

  const roles = [
    user?.role,
    user?.userRole,
    user?.accountType,
    user?.user_type,
    user?.gy_user_type,
  ].map(normalizeRole);

  return roles.some((role) =>
    [
      "som",
      "senior_operations_manager",
      "senior_operation_manager",
    ].includes(role),
  );
}

function canUseAttendanceFilters(user) {
  if (isEmployeeAttendanceSession(user)) return false;

  return (
    isHrAdminUser(user) ||
    isSuperAdminUser(user) ||
    isTalentAcquisitionUser(user) ||
    isSomUser(user) ||
    isManagerUser(user) ||
    isTeamLeaderUser(user) ||
    isWfmUser(user) ||
    isFinanceUser(user)
  );
}

function isManagerUser(user) {
  if (isEmployeeAttendanceSession(user)) return false;

  const roles = [
    user?.role,
    user?.tokenType,
    user?.userRole,
    user?.accountType,
    user?.user_type,
    user?.gy_user_type,
  ].map(normalizeRole);

  return roles.includes("manager") || getAccessValue(user) === 5;
}

function normalizeDepartmentOption(option) {
  if (typeof option === "string" || typeof option === "number") {
    return {
      label: String(option),
      value: String(option),
    };
  }

  return {
    label:
      option?.label ||
      option?.name_department ||
      option?.departmentName ||
      option?.name ||
      "N/A",
    value: String(
      option?.value ||
        option?.id_department ||
        option?.departmentId ||
        option?.id ||
        "",
    ),
  };
}

function normalizeAccountOption(option) {
  if (typeof option === "string" || typeof option === "number") {
    return {
      label: String(option),
      value: String(option),
    };
  }

  return {
    label: option?.label || option?.account || option?.gy_acc_name || "N/A",
    value: String(option?.value || option?.account || option?.gy_acc_name || ""),
  };
}

function getAnimationStyle(delay = 0) {
  return {
    animationDelay: `${delay}ms`,
    animationFillMode: "both",
  };
}

function TimeIndicator({ value, label, tone = "neutral" }) {
  const tones = {
    neutral: {
      dot: "bg-slate-400",
      label: "text-slate-500",
    },
    success: {
      dot: "bg-emerald-500",
      label: "text-emerald-600",
    },
    danger: {
      dot: "bg-rose-500",
      label: "text-rose-500",
    },
    warning: {
      dot: "bg-amber-500",
      label: "text-amber-600",
    },
  };

  const selectedTone = tones[tone] || tones.neutral;

  return (
    <div className="flex min-w-[94px] flex-col">
      <span className="text-xs font-extrabold tabular-nums text-sibs-navy">
        {value}
      </span>
      <span
        className={`mt-0.5 inline-flex items-center gap-1 text-[9px] font-extrabold ${selectedTone.label}`}
      >
        <span className={`h-1 w-1 rounded-full ${selectedTone.dot}`} />
        {label}
      </span>
    </div>
  );
}

function AttendanceStatusBadge({ status }) {
  const normalized = String(status || "Unverified").trim();

  const tone =
    normalized === "Approved"
      ? {
          wrap: "border-emerald-200 bg-emerald-50 text-emerald-700",
          dot: "bg-emerald-500",
        }
      : normalized === "Rejected"
        ? {
            wrap: "border-rose-200 bg-rose-50 text-rose-700",
            dot: "bg-rose-500",
          }
        : normalized === "Escalating"
          ? {
              wrap: "border-violet-200 bg-violet-50 text-violet-700",
              dot: "bg-violet-500",
            }
          : normalized === "Pending"
            ? {
                wrap: "border-amber-200 bg-amber-50 text-amber-700",
                dot: "bg-amber-500",
              }
            : {
                wrap: "border-slate-200 bg-slate-50 text-slate-600",
                dot: "bg-slate-400",
              };

  return (
    <span
      className={`inline-flex min-w-[94px] items-center justify-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase ${tone.wrap}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {normalized}
    </span>
  );
}

function InlineDateRangeFilter({ visible }) {
  if (!visible) return null;

  return (
    <div className="attendance-date-filter-inline w-full sm:w-auto">
      <PaginationDateRangeFilter
        entity="attendance"
        visible
        showTopLabels
        className="m-0 w-full"
      />
    </div>
  );
}

// Schedule and leave endpoints already scope employee sessions to the signed-in
// employee. Read all pages needed for a single bounded calendar interval.
async function collectSelfAttendanceEvidence(fetchPage, maxPages = 3) {
  const records = [];
  for (let index = 1; index <= maxPages; index += 1) {
    const result = await fetchPage(index);
    if (!result?.success || !Array.isArray(result.data)) return null;
    records.push(...result.data);
    const pages = Number(result.pagination?.totalPages);
    const hasNext = result.pagination?.hasNextPage === true ||
      (Number.isFinite(pages) && index < pages);
    if (!hasNext) return records;
  }
  // If the source is unexpectedly longer, don't trust incomplete classifications.
  return null;
}

function CalendarStatusBadge({ item }) {
  const status = String(item?.gy_tracker_status || "No Record");
  const theme = item?.__attendanceCalendarKind === "holiday_off"
    ? "border-amber-200 bg-amber-50 text-amber-800"
    : item?.__attendanceCalendarKind === "rest"
    ? "border-blue-200 bg-blue-50 text-blue-700"
    : item?.__attendanceCalendarKind === "leave"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : item?.__attendanceCalendarKind === "missing"
        ? "border-rose-200 bg-rose-50 text-rose-700"
        : "border-slate-200 bg-slate-50 text-slate-600";
  return (
    <span className={`inline-flex rounded-full border px-3 py-1 text-[10px] font-extrabold ${theme}`}>
      {status}
    </span>
  );
}

function AttendanceHolidayDetails({ item }) {
  const holiday = item.__attendanceHoliday;
  if (!holiday) return null;
  const label = holiday.duty === "off" ? "No duty"
    : holiday.duty === "duty"
      ? (item.__attendanceCalendarKind === "rest" ? "Scheduled day off" : "Duty on scheduled workdays")
      : "Duty not verified";
  return (
    <div className="mt-1 max-w-[260px] space-y-1 whitespace-normal">
      {holiday.holidays.map(row => (
        <div key={row.id} className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
            row.type === "LH" ? "border-amber-200 bg-amber-50 text-amber-800"
              : "border-violet-200 bg-violet-50 text-violet-700"
          }`}>
            <CalendarDays size={11} aria-hidden="true" />{holidayTypeLabel(row.type)}
          </span>
          <span className="break-words text-[11px] font-semibold leading-snug text-sibs-navy">{row.name}</span>
        </div>
      ))}
      <div className={`text-[10px] font-bold ${
        holiday.duty === "off" ? "text-amber-700" : holiday.duty === "duty" ? "text-sibs-muted" : "text-rose-600"
      }`}>{label}</div>
    </div>
  );
}

function AttendanceApprovedLeaveDetails({ item }) {
  const entries = item.__attendanceApprovedLeaves;
  if (!Array.isArray(entries) || !entries.length) return null;
  const labels = [...new Set(entries.map(row => row.typeLabel))];
  return (
    <div className="mt-1 flex max-w-[260px] min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 whitespace-normal">
      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
        <Check size={11} aria-hidden="true" />Approved Leave
      </span>
      <span className="break-words text-[11px] font-semibold leading-snug text-sibs-navy">
        {labels.join(" · ")}
      </span>
    </div>
  );
}

export default function AttendanceTable() {
  // Do not initialize attendance filters from a PC whose clock may be wrong.
  // The header and table share this subscription / one network clock request.
  const clockStatus = useSyncExternalStore(
    subscribeManilaClock, getManilaClockStatus, () => "loading",
  );
  if (clockStatus !== "ready") return (
    <section className="sibs-card flex min-h-[180px] flex-col items-center justify-center gap-3 rounded-2xl border border-sibs-border bg-white p-6 text-center" role="status">
      {clockStatus === "unavailable" ? <>
        <AlertCircle className="h-5 w-5 text-amber-600" />
        <p className="text-sm font-semibold text-sibs-navy">Unable to synchronize SiBS HRIS time.</p>
        <button type="button" onClick={() => void syncManilaClock()}
          className="sibs-btn-secondary inline-flex items-center gap-2"><RotateCcw size={14} /> Retry</button>
      </> : <>
        <Loader2 className="h-5 w-5 animate-spin text-sibs-orange" />
        <p className="text-sm font-semibold text-sibs-muted">Synchronizing SiBS HRIS time…</p>
      </>}
    </section>
  );
  return <SynchronizedAttendanceTable />;
}

function SynchronizedAttendanceTable() {
  const [attendance, setAttendance] = useState([]);
  const [completedAttendanceRangeKey, setCompletedAttendanceRangeKey] = useState("");
  const [calendarEvidence, setCalendarEvidence] = useState({
    key: "", status: "idle", schedules: null,
  });
  const [leaveEvidence, setLeaveEvidence] = useState({ key: "", status: "idle", rows: null });
  const [leaveRetry, setLeaveRetry] = useState(0);
  const [holidayEvidence, setHolidayEvidence] = useState({ key: "", status: "idle", rows: null });
  const [holidayRetry, setHolidayRetry] = useState(0);
  const [liveState, setLiveState] = useState({ connected: false, syncedAt: null, delayed: false });
  const [selectedEmployeeAttendance, setSelectedEmployeeAttendance] = useState(null);

  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [accountFilters, setAccountFilters] = useState([]);

  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [accountOptions, setAccountOptions] = useState([]);

  const accountFilterKey = useMemo(
    () => accountFilters.join("||"),
    [accountFilters],
  );
  const accountFilterQuery = accountFilters.length
    ? accountFilterKey
    : "All";

  const loadedDepartmentOptionsRef = useRef(false);
  const loadedAccountOptionsKeyRef = useRef("");

  const [isDraggingTable, setIsDraggingTable] = useState(false);
  const [searchSubmitVersion, setSearchSubmitVersion] = useState(0);
  const [loadError, setLoadError] = useState("");

  const paginationContext = usePagination("attendance");

  const {
    page = 1,
    search = "",
    searchInput = "",
    setSearch,
    setSearchInput,
    loading,
    setLoading,
    setPagination,
    pagination,
    filterValues,
    setDateRange,
    setPage,
    setCurrentPage,
    handlePageChange,
  } = paginationContext;

  const [filtersInitialized, setFiltersInitialized] = useState(false);
  const [manualDateRange, setManualDateRange] = useState(false);
  const [attendanceClock, setAttendanceClock] = useState(getManilaDisplayNow);
  const countCacheRef = useRef(new Map());
  const countCheckedAtRef = useRef(new Map());

  const tableScrollRef = useRef(null);
  const mobileScrollRef = useRef(null);
  const latestRequestIdRef = useRef(0);

  const dragStateRef = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  const { user } = useUser();

  const setLoadingRef = useRef(setLoading);
  const setPaginationRef = useRef(setPagination);

  const hrAdminView = isHrAdminUser(user);
  const superAdminView = isSuperAdminUser(user);
  const managerView = isManagerUser(user);
  const talentAcquisitionView = isTalentAcquisitionUser(user);
  const financeView = isFinanceUser(user);

  const attendanceFiltersView = canUseAttendanceFilters(user);
  const attendanceDateRangeView = true;

  const adminView =
    user?.tokenType === "admin" ||
    hrAdminView ||
    superAdminView ||
    managerView ||
    talentAcquisitionView ||
    financeView;

  const employeeAttendanceView =
    String(user?.role || "").trim().toLowerCase() === "employee" ||
    isEmployeeAttendanceSession(user);
  // Both admin and self-service Attendance reuse the same employee details modal.
  // The server already limits employee sessions to their own attendance rows.
  const canOpenAttendanceDetails = adminView || employeeAttendanceView;

  const initialDateRange = useMemo(
    () => getAttendancePageDateRange(employeeAttendanceView, attendanceClock),
    [employeeAttendanceView, attendanceClock],
  );

  const todayDateKey = getAttendanceManilaDateKey(attendanceClock);
  const defaultFrom = initialDateRange.dateFrom;
  const defaultTo = initialDateRange.dateTo;
  const overnightDefault = !employeeAttendanceView && defaultFrom !== defaultTo;
  const safeDateRange = safeAttendanceDateRange(
    {
      dateFrom: filterValues?.dateFrom || initialDateRange.dateFrom,
      dateTo: filterValues?.dateTo || initialDateRange.dateTo,
    },
    initialDateRange,
    employeeAttendanceView
      ? getAttendanceCutoffDateRange(todayDateKey).dateTo
      : todayDateKey,
  );
  const { dateFrom, dateTo } = safeDateRange;
  const calendarEvidenceKey = [
    String(user?.username || user?.sibs_id || user?.sibsId || ""),
    dateFrom, dateTo,
  ].join("|");
  const attendanceRangeKey = [calendarEvidenceKey, search].join("|");

  useEffect(() => {
    if (!employeeAttendanceView || !filtersInitialized) return undefined;
    let cancelled = false;
    setCalendarEvidence({ key: calendarEvidenceKey, status: "pending", schedules: null });
    collectSelfAttendanceEvidence(
      (pageNumber) => getSchedule(pageNumber, "", { dateFrom, dateTo }), 3,
    ).catch(() => null).then(scheduleRows => {
      if (!cancelled) {
        setCalendarEvidence({
          key: calendarEvidenceKey,
          status: "ready",
          schedules: scheduleRows,
        });
      }
    });
    return () => { cancelled = true; };
  }, [employeeAttendanceView, filtersInitialized, calendarEvidenceKey, dateFrom, dateTo]);

  // Approved leaves have their own refresh cycle and are not blocked by
  // schedule or holiday lookups. The overlap mode retains requests that
  // cross the selected start/end dates; only approved records are returned.
  useEffect(() => {
    if (!employeeAttendanceView || !filtersInitialized) return undefined;
    const controller = new AbortController();
    let cancelled = false;
    let inFlight = false;
    setLeaveEvidence({ key: calendarEvidenceKey, status: "pending", rows: null });
    async function refreshLeaves() {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const rows = await collectSelfAttendanceEvidence(
          async pageNumber => {
            const result = await getLeaves({
              page: pageNumber, dateFrom, dateTo, status: "Approved",
              dateBasis: "leave_overlap", useDefaultDateRange: false,
              signal: controller.signal,
            });
            // Refuse an older or incorrectly scoped response rather than
            // presenting incomplete approved-leave coverage as verified.
            if (result?.selectedDateBasis !== "leave_overlap" ||
                result?.selectedDateFrom !== dateFrom || result?.selectedDateTo !== dateTo ||
                result?.access?.type !== "employee") return null;
            return result;
          }, 8,
        );
        if (!cancelled) {
          setLeaveEvidence({ key: calendarEvidenceKey, status: Array.isArray(rows) ? "ready" : "failed", rows });
        }
      } catch {
        if (!cancelled) setLeaveEvidence({ key: calendarEvidenceKey, status: "failed", rows: null });
      } finally {
        inFlight = false;
      }
    }
    void refreshLeaves();
    const timer = window.setInterval(refreshLeaves, 60_000);
    return () => { cancelled = true; controller.abort(); window.clearInterval(timer); };
  }, [employeeAttendanceView, filtersInitialized, calendarEvidenceKey, dateFrom, dateTo, leaveRetry]);

  // Separate, non-blocking source check. Attendance and schedule requests can
  // finish even during a Kronos holiday outage. Refresh at the reader's TTL.
  useEffect(() => {
    if (!employeeAttendanceView || !filtersInitialized) return undefined;
    let cancelled = false;
    let inFlight = false;
    const controller = new AbortController();
    setHolidayEvidence({ key: calendarEvidenceKey, status: "pending", rows: null });
    async function refreshHolidays() {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const rows = await getSelfAttendanceHolidays({ dateFrom, dateTo, signal: controller.signal });
        if (!cancelled) {
          setHolidayEvidence({ key: calendarEvidenceKey, status: Array.isArray(rows) ? "ready" : "failed", rows });
        }
      } finally {
        inFlight = false;
      }
    }
    void refreshHolidays();
    const timer = window.setInterval(refreshHolidays, 60_000);
    return () => { cancelled = true; controller.abort(); window.clearInterval(timer); };
  }, [employeeAttendanceView, filtersInitialized, calendarEvidenceKey, dateFrom, dateTo, holidayRetry]);

  const currentHolidays = holidayEvidence.key === calendarEvidenceKey ? holidayEvidence : null;
  const currentLeaves = leaveEvidence.key === calendarEvidenceKey ? leaveEvidence : null;
  const attendanceDisplay = useMemo(() => {
    if (!employeeAttendanceView) return attendance;
    if (Boolean(search.trim())) return attachSelfAttendanceApprovedLeaves(
      attachSelfAttendanceHolidays(attendance, currentHolidays?.rows),
      currentLeaves?.rows, dateFrom, dateTo,
    );
    // Never classify a missing tracker when the full attendance request has
    // not yet succeeded for this exact period.
    if (completedAttendanceRangeKey !== attendanceRangeKey) return [];
    const evidence = calendarEvidence.key === calendarEvidenceKey
      ? calendarEvidence : { schedules: null };
    return buildSelfAttendanceCalendar({
      trackers: attendance,
      schedules: evidence.schedules,
      leaves: currentLeaves?.rows,
      leaveChecked: currentLeaves?.status === "ready" || currentLeaves?.status === "failed",
      scheduleChecked: evidence.status === "ready",
      holidays: currentHolidays?.rows,
      holidayChecked: currentHolidays?.status === "ready" || currentHolidays?.status === "failed",
      dateFrom, dateTo, todayKey: todayDateKey,
    });
  }, [employeeAttendanceView, search, attendance, calendarEvidence, currentHolidays, currentLeaves,
      completedAttendanceRangeKey, attendanceRangeKey,
      calendarEvidenceKey, dateFrom, dateTo, todayDateKey]);

  // Employees see the full payroll cutoff, including upcoming days within
  // the current cutoff. HR/admin date filtering keeps its existing limits.
  const currentCutoffEnd = employeeAttendanceView
    ? getAttendanceCutoffDateRange(todayDateKey).dateTo
    : todayDateKey;
  // A cutoff is only the initial default. Once a user edits either picker,
  // dates are independent (subject to the existing 31-day query bound).
  const maximumToDate = [
    employeeAttendanceView ? currentCutoffEnd : todayDateKey,
    addCalendarDays(dateFrom, ATTENDANCE_MAX_DAYS - 1),
  ].sort()[0];

  useEffect(() => {
    setLoadingRef.current = setLoading;
    setPaginationRef.current = setPagination;
  }, [setLoading, setPagination]);

  // Reset old filters on each visit BEFORE starting the first query.
  useEffect(() => {
    setSearch?.("");
    setSearchInput?.("");
    paginationContext.setDateRange?.(initialDateRange);
    setFiltersInitialized(true);

    // This intentionally runs once per AttendanceTable mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep cutoff and daily attendance classifications on HRIS time even
  // if the PC clock changes, or a midnight/8 AM boundary passes.
  // Manual ranges remain independent of the automatic cutoff.
  useEffect(() => {
    let lastDay = getAttendanceManilaDateKey(attendanceClock);
    let lastRange = getAttendancePageDateRange(employeeAttendanceView, attendanceClock);
    const tick = () => {
      const now = getManilaDisplayNow();
      if (!now) return;
      const day = getAttendanceManilaDateKey(now);
      const range = getAttendancePageDateRange(employeeAttendanceView, now);
      if (day !== lastDay || shouldSyncAttendanceDefaultRange(false, lastRange, range)) {
        lastDay = day;
        lastRange = range;
        setAttendanceClock(now);
      }
    };
    const unsubscribe = subscribeManilaClock(tick);
    tick();
    return unsubscribe;
    // The current clock is read directly from the shared store after mounting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeAttendanceView]);

  useEffect(() => {
    const next = { dateFrom: defaultFrom, dateTo: defaultTo };
    if (filtersInitialized && shouldSyncAttendanceDefaultRange(manualDateRange, {
      dateFrom: filterValues?.dateFrom, dateTo: filterValues?.dateTo,
    }, next)) {
      setDateRange?.(next);
    }
  }, [filtersInitialized, manualDateRange, defaultFrom, defaultTo,
      filterValues?.dateFrom, filterValues?.dateTo, setDateRange]);

  const safePagination = pagination || {
    currentPage: page || 1,
    totalPages: 1,
    total: null,
    limit: PAGE_LIMIT,
    hasPreviousPage: false,
    hasNextPage: false,
  };

  const currentPage = Number(safePagination.currentPage || page || 1);
  const totalPages = Number(safePagination.totalPages || currentPage || 1);
  const totalRecords =
    safePagination.total === null || safePagination.total === undefined
      ? null
      : Number(safePagination.total || 0);

  const departmentDropdownOptions = useMemo(() => {
    return (Array.isArray(departmentOptions) ? departmentOptions : [])
      .map(normalizeDepartmentOption)
      .filter((item) => item.value && item.label);
  }, [departmentOptions]);

  const accountDropdownOptions = useMemo(() => {
    const backendOptions = (Array.isArray(accountOptions) ? accountOptions : [])
      .map(normalizeAccountOption)
      .filter((item) => item.value && item.label);

    const loadedOptions = attendance
      .map((item) => String(item?.gy_emp_account || "").trim())
      .filter(Boolean)
      .map((account) => ({
        label: account,
        value: account,
      }));

    const optionMap = new Map();

    [...backendOptions, ...loadedOptions].forEach((option) => {
      if (!option.value) return;
      optionMap.set(option.value, option);
    });

    return [...optionMap.values()].sort((a, b) =>
      String(a.label).localeCompare(String(b.label)),
    );
  }, [accountOptions, attendance]);

  function goToPage(nextPage) {
    const cleanPage = Math.max(Number(nextPage) || 1, 1);

    if (typeof setPage === "function") {
      setPage(cleanPage);
      return;
    }

    if (typeof setCurrentPage === "function") {
      setCurrentPage(cleanPage);
      return;
    }

    if (typeof handlePageChange === "function") {
      handlePageChange(cleanPage);
      return;
    }

    console.error(
      "Pagination context does not expose setPage, setCurrentPage, or handlePageChange.",
    );
  }

  function handleAttendanceSearchSubmit() {
    const cleanSearch = String(searchInput || "").trim();

    goToPage(1);

    if (typeof setSearch === "function") {
      setSearch(cleanSearch);
    }

    setSearchSubmitVersion((prev) => prev + 1);
  }

  function handleDepartmentSelect(departmentId) {
    const cleanDepartment = departmentId || "All";

    if (cleanDepartment === departmentFilter) return;

    setDepartmentFilter(cleanDepartment);
    setAccountFilters([]);
    setAccountOptions([]);
    loadedAccountOptionsKeyRef.current = "";

    goToPage(1);
  }

  function handleAccountSelect(nextAccounts) {
    const normalizedAccounts = [
      ...new Set(
        (Array.isArray(nextAccounts) ? nextAccounts : [])
          .map((value) => String(value || "").trim())
          .filter(Boolean),
      ),
    ];
    const nextKey = normalizedAccounts.join("||");

    if (nextKey === accountFilterKey) return;

    setAccountFilters(normalizedAccounts);
    goToPage(1);
  }

  function handleAttendanceSearchKeyDown(e) {
    if (e.key !== "Enter") return;

    e.preventDefault();
    handleAttendanceSearchSubmit();
  }

  const hasCustomDateRange = manualDateRange || Boolean(
    (filterValues?.dateFrom && filterValues.dateFrom !== defaultFrom) ||
    (filterValues?.dateTo && filterValues.dateTo !== defaultTo)
  );

  const hasActiveFilters = Boolean(
    String(searchInput || "").trim() ||
    (departmentFilter && departmentFilter !== "All") ||
    accountFilters.length > 0 ||
    hasCustomDateRange
  );

  function handleAttendanceDateFromChange(value) {
    if (!value) {
      setManualDateRange(false);
      if (dateFrom !== defaultFrom || dateTo !== defaultTo) setDateRange?.(initialDateRange);
      return;
    }
    if (!validAttendanceDate(value, todayDateKey)) return;
    setManualDateRange(true);
    const maximumEnd = [
      employeeAttendanceView ? currentCutoffEnd : todayDateKey,
      addCalendarDays(value, ATTENDANCE_MAX_DAYS - 1),
    ].sort()[0];
    // Preserve To Date whenever it is still within the chosen range.
    // Only move it when From Date would otherwise create an invalid range.
    const nextTo = dateTo < value ? value : dateTo > maximumEnd ? maximumEnd : dateTo;
    if (value !== dateFrom || nextTo !== dateTo) {
      setDateRange?.({ dateFrom: value, dateTo: nextTo });
    }
  }

  function handleAttendanceDateToChange(value) {
    if (!value) {
      setManualDateRange(false);
      if (dateFrom !== defaultFrom || dateTo !== defaultTo) setDateRange?.(initialDateRange);
      return;
    }
    if (!validAttendanceDate(value, employeeAttendanceView ? currentCutoffEnd : todayDateKey)) return;
    setManualDateRange(true);
    if (employeeAttendanceView) {
      // To Date is an independent choice. Adjust From Date only when needed
      // to keep a valid 31-day interval; never snap to a payroll cutoff.
      const earliestFrom = addCalendarDays(value, -(ATTENDANCE_MAX_DAYS - 1));
      const nextFrom = value < dateFrom ? value : dateFrom < earliestFrom ? earliestFrom : dateFrom;
      if (nextFrom !== dateFrom || value !== dateTo) {
        setDateRange?.({ dateFrom: nextFrom, dateTo: value });
      }
      return;
    }
    if (value < dateFrom || value > maximumToDate) return;
    if (value !== dateTo) setDateRange?.({ dateFrom, dateTo: value });
  }

  function handleClearAttendanceFilters() {
    // Clearing only a draft must not create a loading state without a request.
    // PaginationContext already clears an applied search when the draft is emptied.
    setSearchInput?.("");
    if (departmentFilter !== "All") setDepartmentFilter("All");
    if (accountFilters.length > 0) setAccountFilters([]);
    if (hasCustomDateRange) {
      setManualDateRange(false);
      if (dateFrom !== defaultFrom || dateTo !== defaultTo) setDateRange?.(initialDateRange);
    }
    if (page !== 1) goToPage(1);
  }

  function handleDragStart(e) {
    if (e.button !== 0) return;

    const target = e.target;
    const isInteractiveElement = target.closest(
      "button, a, input, select, textarea, [data-no-table-drag='true']",
    );

    if (isInteractiveElement) return;

    const container = tableScrollRef.current;
    if (!container) return;

    dragStateRef.current = {
      isDown: true,
      startX: e.pageX - container.offsetLeft,
      scrollLeft: container.scrollLeft,
      moved: false,
    };

    setIsDraggingTable(true);
  }

  function handleDragMove(e) {
    const container = tableScrollRef.current;
    const dragState = dragStateRef.current;

    if (!dragState.isDown || !container) return;

    e.preventDefault();

    const x = e.pageX - container.offsetLeft;
    const walk = (x - dragState.startX) * 1.4;

    if (Math.abs(walk) > 4) {
      dragStateRef.current.moved = true;
    }

    container.scrollLeft = dragState.scrollLeft - walk;
  }

  function handleDragEnd() {
    dragStateRef.current.isDown = false;

    window.setTimeout(() => {
      setIsDraggingTable(false);
      dragStateRef.current.moved = false;
    }, 0);
  }

  useEffect(() => {
    if (!attendanceFiltersView) {
      if (departmentFilter !== "All") setDepartmentFilter("All");
      if (accountFilters.length > 0) setAccountFilters([]);

      loadedDepartmentOptionsRef.current = false;
      loadedAccountOptionsKeyRef.current = "";
    }
  }, [attendanceFiltersView, departmentFilter, accountFilterKey, accountFilters.length]);

  useEffect(() => {
    if (tableScrollRef.current) {
      tableScrollRef.current.scrollTo({
        top: 0,
        left: 0,
        behavior: "smooth",
      });
    }

    if (mobileScrollRef.current) {
      mobileScrollRef.current.scrollTo({
        top: 0,
        left: 0,
        behavior: "smooth",
      });
    }
  }, [
    page,
    search,
    searchSubmitVersion,
    dateFrom,
    dateTo,
    departmentFilter,
    accountFilterKey,
  ]);

  // Dropdown metadata is fetched independently. A slow Department/Account
  // lookup cannot hold back the first attendance rows.
  useEffect(() => {
    if (!filtersInitialized || !attendanceFiltersView) return;

    const shouldLoadDepartments = !loadedDepartmentOptionsRef.current;
    const accountOptionsKey = departmentFilter || "All";
    const shouldLoadAccounts =
      loadedAccountOptionsKeyRef.current !== accountOptionsKey;
    if (!shouldLoadDepartments && !shouldLoadAccounts) return;

    let cancelled = false;
    getAttendanceOptions({
      department: accountOptionsKey,
      includeDepartments: shouldLoadDepartments,
      includeAccounts: shouldLoadAccounts,
    }).then((result) => {
      if (cancelled || !result?.success) return;
      if (shouldLoadDepartments && Array.isArray(result.departmentOptions)) {
        setDepartmentOptions(result.departmentOptions);
        loadedDepartmentOptionsRef.current = true;
      }
      if (shouldLoadAccounts && Array.isArray(result.accountOptions)) {
        setAccountOptions(result.accountOptions);
        loadedAccountOptionsKeyRef.current = accountOptionsKey;
      }
    });
    return () => { cancelled = true; };
  }, [filtersInitialized, attendanceFiltersView, departmentFilter]);

  useEffect(() => {
    // Wait for mount-time filter reset, avoiding a stale-range fetch.
    if (!filtersInitialized) return undefined;

    let cancelled = false;
    let requestInFlight = false;
    let queuedRealtimeRefresh = false;
    let lastFallbackCheck = performance.now();
    let hasConnectedOnce = socket.connected;
    let subscriptionConfirmed = false;
    setLiveState({ connected: false, syncedAt: null, delayed: false });
    const requestId = latestRequestIdRef.current + 1;
    latestRequestIdRef.current = requestId;

    const currentAccountFilter = attendanceFiltersView
      ? accountFilterQuery
      : "All";
    const currentDepartment = attendanceFiltersView
      ? departmentFilter
      : "All";
    const countKey = JSON.stringify([
      user?.sibs_id || user?.sibsId || user?.username || "",
      user?.tokenType || user?.role || "",
      search,
      dateFrom,
      dateTo,
      currentDepartment,
      currentAccountFilter,
    ]);

    const isCurrentRequest = () =>
      !cancelled && latestRequestIdRef.current === requestId;

    const updateExactCount = (total, pageInfo) => {
      if (!isCurrentRequest() || !Number.isFinite(Number(total))) return;
      const safeTotal = Math.max(0, Number(total));
      setPaginationRef.current?.({
        ...pageInfo,
        total: safeTotal,
        totalPages: Math.max(1, Math.ceil(safeTotal / PAGE_LIMIT)),
        hasNextPage: page * PAGE_LIMIT < safeTotal,
      });
    };

    const syncAttendanceCount = (pageInfo, isBackgroundRefresh) => {
      if (pageInfo.total !== null && pageInfo.total !== undefined) {
        countCacheRef.current.set(countKey, Number(pageInfo.total));
        countCheckedAtRef.current.set(countKey, performance.now());
        if (isBackgroundRefresh) {
          updateExactCount(pageInfo.total, pageInfo);
        }
        return;
      }

      const cached = countCacheRef.current.get(countKey);
      // Keep a previously confirmed pagination total visible during polling.
      if (!isBackgroundRefresh && typeof cached === "number") {
        updateExactCount(cached, pageInfo);
      }

      const recentlyChecked =
        performance.now() - (countCheckedAtRef.current.get(countKey) || 0) <
        ATTENDANCE_COUNT_REFRESH_MS;
      if (cached && typeof cached.then === "function") {
        cached.then((result) => {
          if (result?.success) updateExactCount(result.total, pageInfo);
        });
        return;
      }
      if (recentlyChecked && typeof cached === "number") return;

      // Count only once per minute, not on every 5-second row update.
      countCheckedAtRef.current.set(countKey, performance.now());
      const countPromise = getAttendanceCount(search, currentAccountFilter, {
        dateFrom,
        dateTo,
        department: currentDepartment,
      });
      countCacheRef.current.set(countKey, countPromise);
      countPromise.then((countResult) => {
        if (!countResult?.success || !Number.isFinite(Number(countResult.total))) {
          countCacheRef.current.delete(countKey);
          countCheckedAtRef.current.delete(countKey);
          return;
        }
        const total = Math.max(0, Number(countResult.total));
        countCacheRef.current.set(countKey, total);
        updateExactCount(total, pageInfo);
      }).catch(() => {
        countCacheRef.current.delete(countKey);
        countCheckedAtRef.current.delete(countKey);
      });
    };

    const fetchAttendance = async (isBackgroundRefresh = false, fromSocketEvent = false) => {
      // One request per active filter state. If a socket update arrives during
      // an in-flight request, queue one more read so the change isn't lost.
      if (!isCurrentRequest()) return;
      if (requestInFlight) {
        if (fromSocketEvent) queuedRealtimeRefresh = true;
        return;
      }
      if (isBackgroundRefresh && typeof document !== "undefined" && document.hidden) return;
      requestInFlight = true;

      try {
        // Background updates must not show skeletons, disable filters, or reset
        // the search input, scroll position, and existing avatar components.
        if (!isBackgroundRefresh) {
          setLoadingRef.current?.(true);
          setLoadError("");
        }

        const calendarQuery = employeeAttendanceView && !String(search || "").trim();
        const fetchAttendancePage = (pageNumber) => getAttendance(
          pageNumber, search, currentAccountFilter, {
            dateFrom,
            dateTo,
            department: currentDepartment,
            includeDepartments: false,
            includeAccounts: false,
            fast: !employeeAttendanceView,
          },
        );
        const result = await fetchAttendancePage(calendarQuery ? 1 : page);

        if (!isCurrentRequest()) return;
        if (!result?.success) {
          setLiveState(previous => ({ ...previous, delayed: true }));
          // Retain the last successful page if a background request fails.
          if (!isBackgroundRefresh) {
            setLoadError(result?.message || "Unable to load attendance records. Please try again.");
          }
          return;
        }

        let nextRows = Array.isArray(result.data) ? result.data : [];
        if (calendarQuery) {
          // The ordinary API pages tracker rows at 15. Collect the signed-in
          // employee's full period before merging with schedule calendar dates.
          let hasMore = result.pagination?.hasNextPage === true;
          let nextPage = 2;
          while (hasMore && nextPage <= MAX_SELF_ATTENDANCE_PAGES) {
            const extra = await fetchAttendancePage(nextPage);
            if (!extra?.success || !Array.isArray(extra.data)) {
              throw new Error("Unable to retrieve the complete attendance period.");
            }
            nextRows = [...nextRows, ...extra.data];
            hasMore = extra.pagination?.hasNextPage === true;
            nextPage += 1;
          }
          if (hasMore) throw new Error("Attendance period contains too many records to display completely.");
        }
        if (!isCurrentRequest()) return;
        const syncedAt = getManilaDisplayNow()?.getTime() ?? null;
        setLiveState(previous => ({ ...previous, syncedAt, delayed: false }));
        // Keep an open detail view in sync with the same authorized tracker row.
        // Do not replace it with a different employee or another day's record.
        setSelectedEmployeeAttendance(previous => {
          if (!previous) return previous;
          const key = getAttendanceRowKey(previous, -1);
          const matching = nextRows.find((row, index) => getAttendanceRowKey(row, index) === key);
          return matching && !sameAttendanceRows(previous, matching) ? matching : previous;
        });
        setAttendance((previous) =>
          sameAttendanceRows(previous, nextRows) ? previous : nextRows,
        );
        if (calendarQuery) setCompletedAttendanceRangeKey(attendanceRangeKey);

        const pageInfo = calendarQuery ? {
          currentPage: 1, totalPages: 1, total: nextRows.length,
          limit: nextRows.length || PAGE_LIMIT,
          hasPreviousPage: false, hasNextPage: false,
        } : (result.pagination || {
          currentPage: page,
          totalPages: page,
          total: null,
          limit: PAGE_LIMIT,
          hasPreviousPage: page > 1,
          hasNextPage: false,
        });
        if (!isBackgroundRefresh) {
          setPaginationRef.current?.(pageInfo);
        }
        if (!calendarQuery) syncAttendanceCount(pageInfo, isBackgroundRefresh);
      } catch (err) {
        if (!isCurrentRequest()) return;
        setLiveState(previous => ({ ...previous, delayed: true }));
        console.error("Fetch attendance error:", err);
        if (!isBackgroundRefresh) {
          setLoadError(err?.message || "Unable to load attendance records. Please try again.");
        }
      } finally {
        requestInFlight = false;
        if (!isBackgroundRefresh && isCurrentRequest()) {
          setLoadingRef.current?.(false);
        }
        if (queuedRealtimeRefresh && isCurrentRequest()) {
          queuedRealtimeRefresh = false;
          // Drain the coalesced notification after the previous request ends.
          void fetchAttendance(true);
        }
      }
    };

    void fetchAttendance();

    const handleAttendanceEvent = () => {
      if (document.hidden || !isCurrentRequest()) return;
      void fetchAttendance(true, true);
    };
    const subscribe = () => {
      subscriptionConfirmed = false;
      socket.emit("attendance:subscribe", (reply) => {
        if (isCurrentRequest()) {
          subscriptionConfirmed = reply?.subscribed === true;
          setLiveState(previous => ({ ...previous, connected: subscriptionConfirmed }));
        }
      });
      // The initial page fetch is already running; only refresh on reconnect.
      if (hasConnectedOnce) void fetchAttendance(true, true);
      hasConnectedOnce = true;
    };
    const onDisconnect = () => {
      subscriptionConfirmed = false;
      if (isCurrentRequest()) setLiveState(previous => ({ ...previous, connected: false }));
    };

    socket.on("attendance:changed", handleAttendanceEvent);
    // Existing HRIS attendance edits already emit this legacy event.
    socket.on("attendance-updated", handleAttendanceEvent);
    socket.on("connect", subscribe);
    socket.on("disconnect", onDisconnect);
    if (!socket.connected) socket.connect();
    else subscribe();

    // Poll less frequently when the socket is connected; use the original
    // 5-second fallback if the socket is disconnected or cannot connect.
    const interval = window.setInterval(() => {
      const now = performance.now();
      // Personal attendance is a small, employee-scoped query. Keep it fresh
      // even when the company-wide observer misses a tracker outside its sample.
      const timeout = employeeAttendanceView
        ? SELF_ATTENDANCE_POLL_MS
        : socket.connected && subscriptionConfirmed
          ? ATTENDANCE_SOCKET_FALLBACK_MS
          : ATTENDANCE_LIVE_REFRESH_MS;
      if (now - lastFallbackCheck < timeout) return;
      lastFallbackCheck = now;
      void fetchAttendance(true);
    }, ATTENDANCE_LIVE_REFRESH_MS);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        lastFallbackCheck = performance.now();
        void fetchAttendance(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleVisibilityChange);
      socket.off("attendance:changed", handleAttendanceEvent);
      socket.off("attendance-updated", handleAttendanceEvent);
      socket.off("connect", subscribe);
      socket.off("disconnect", onDisconnect);
      socket.emit("attendance:unsubscribe");
      // This socket is shared with candidate and notification features.
      // Do not disconnect it when leaving Attendance.
    };
  }, [
    page,
    search,
    searchSubmitVersion,
    dateFrom,
    dateTo,
    departmentFilter,
    accountFilterKey,
    accountFilterQuery,
    attendanceFiltersView,
    employeeAttendanceView,
    filtersInitialized,
    attendanceRangeKey,
    user?.sibs_id,
    user?.sibsId,
    user?.username,
    user?.tokenType,
    user?.role,
  ]);

  function formatTime(time) {
    if (!time) return "—";

    const parsed = new Date(time);

    if (Number.isNaN(parsed.getTime())) return "—";

    return parsed.toLocaleTimeString("en-PH", {
      timeZone: "Asia/Manila",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }


  function renderStatusBadge(status) {
    return <AttendanceStatusBadge status={status} />;
  }

  const attendanceRowKeys = useMemo(() => {
    const seen = new Map();
    return attendanceDisplay.map((item, index) => {
      const baseKey = getAttendanceRowKey(item, index);
      const duplicate = seen.get(baseKey) || 0;
      seen.set(baseKey, duplicate + 1);
      return `${baseKey}-${duplicate}`;
    });
  }, [attendanceDisplay]);

  const emptyColSpan = adminView
    ? attendanceFiltersView
      ? 15
      : 12
    : attendanceFiltersView
      ? 13
      : 10;

  return (
    <div className="flex shrink-0 grow flex-col gap-5 sm:gap-6">
      <style>{`
        @keyframes sibsAttendanceRowReveal {
          from {
            opacity: 0;
            transform: translateY(8px);
          }

          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .sibs-attendance-row-reveal {
          animation: sibsAttendanceRowReveal 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        @media (prefers-reduced-motion: reduce) {
          .sibs-attendance-row-reveal {
            animation: none !important;
            transform: none !important;
          }
        }
      `}</style>
      {loadError ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-800">
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <p className="sibs-text-xs font-bold">{loadError}</p>
          </div>
          <button
            type="button"
            onClick={() => setSearchSubmitVersion((version) => version + 1)}
            disabled={loading}
            className="shrink-0 rounded-lg border border-rose-300 bg-white px-3 py-1.5 sibs-text-xs font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
          >
            Retry
          </button>
        </div>
      ) : null}
      {employeeAttendanceView && currentLeaves?.status === "failed" ? (
        <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <p className="sibs-text-xs font-semibold">Approved leave information is unavailable. Recorded attendance is unchanged.</p>
          </div>
          <button type="button" onClick={() => setLeaveRetry(value => value + 1)}
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 sibs-text-xs font-bold">Retry</button>
        </div>
      ) : null}
      {employeeAttendanceView && currentHolidays?.status === "failed" ? (
        <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <p className="sibs-text-xs font-semibold">Kronos production holiday information is unavailable. Recorded attendance and approved leave are unchanged.</p>
          </div>
          <button type="button" onClick={() => setHolidayRetry(value => value + 1)}
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 sibs-text-xs font-bold">Retry</button>
        </div>
      ) : null}
      <section
        className="sibs-page-card-in sibs-card flex flex-1 flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta"
        style={getAnimationStyle(120)}
      >
        <div className="border-b border-sibs-border p-4 sm:p-5 2xl:p-6 font-jakarta">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-sm sm:text-base 2xl:text-lg font-bold text-sibs-navy tracking-tight">
              Attendance Records
            </h3>
            <span className="inline-flex items-center gap-1.5 sibs-text-xs font-semibold text-sibs-muted" role="status">
              <span className={`h-2 w-2 rounded-full ${liveState.connected && liveState.syncedAt && !liveState.delayed ? "bg-emerald-500" : "bg-amber-500"}`} />
              {liveState.delayed ? "Sync delayed" : !liveState.syncedAt ? "Synchronizing" : liveState.connected ? "Live updates" : "Auto-refresh"}
              {liveState.syncedAt && ` · ${formatManilaClockTime(liveState.syncedAt)} PHT`}
            </span>
          </div>
          <p className="mt-1 sibs-text-xs 2xl:text-sm font-semibold text-sibs-muted">
            {adminView
              ? "Review employee time entries, work hours, breaks, and approval status."
              : "Review your time entries, work hours, breaks, and approval status."}
          </p>

          {overnightDefault && !manualDateRange && (
            <p className="mt-1 sibs-text-xs font-semibold text-sibs-muted">
              Overnight view: includes yesterday and today until 8:00 AM PHT.
            </p>
          )}
          <div className="mt-3.5 2xl:mt-4 flex flex-col gap-3 overflow-visible xl:flex-row xl:items-end">
            <div className="relative w-full min-w-0 xl:min-w-[180px] xl:flex-[1_1_220px] 2xl:min-w-[280px] 2xl:flex-[1_1_360px]">
              <SearchInput
                label="Search"
                labelClassName="sibs-text-micro font-extrabold tracking-normal text-sibs-navy"
                value={searchInput}
                placeholder={
                  adminView
                    ? "Search by employee, SIBS ID, department, or account..."
                    : "Search attendance records..."
                }
                onChange={(val) =>
                  setSearchInput?.(typeof val === "string" ? val : val?.target?.value ?? "")
                }
                onKeyDown={handleAttendanceSearchKeyDown}
              />
            </div>

            {attendanceFiltersView ? (
              <>
                <div className="w-full xl:w-[150px] 2xl:w-[210px] xl:flex-none">
                  <SelectDropdown
                    className="sibs-attendance-directory-filter"
                    label="Department"
                    labelClassName="sibs-text-micro font-extrabold tracking-normal text-sibs-navy"
                    value={departmentFilter || "All"}
                    options={[
                      { value: "All", label: "All Departments" },
                      ...departmentDropdownOptions,
                    ]}
                    onChange={handleDepartmentSelect}
                    searchable
                    placeholder="All Departments"
                    clearable={false}
                    disabled={loading}
                  />
                </div>

                <div className="w-full xl:w-[150px] 2xl:w-[210px] xl:flex-none">
                  <SelectDropdown
                    className="sibs-attendance-directory-filter"
                    label="Account"
                    labelClassName="sibs-text-micro font-extrabold tracking-normal text-sibs-navy"
                    multiple
                    value={accountFilters}
                    options={[
                      { value: "All", label: "All Accounts" },
                      ...accountDropdownOptions,
                    ]}
                    onChange={handleAccountSelect}
                    searchable
                    placeholder="All Accounts"
                    clearable={false}
                    disabled={loading}
                  />
                </div>
              </>
            ) : null}

            {attendanceDateRangeView ? (
              <>
                <div className="w-full xl:w-[165px] 2xl:w-[195px] xl:flex-none">
                  <label className="mb-1 block font-jakarta sibs-text-micro font-extrabold tracking-normal text-sibs-navy">
                    From Date
                  </label>
                  <DatePicker
                    value={dateFrom || ""}
                    min={ATTENDANCE_MIN_DATE}
                    max={todayDateKey}
                    onChange={(val) => handleAttendanceDateFromChange(val)}
                    disabled={loading}
                    hideLabel
                    placeholder="Select date"
                    clearable
                    showToday
                  />
                </div>

                <div className="w-full xl:w-[165px] 2xl:w-[195px] xl:flex-none">
                  <label className="mb-1 block font-jakarta sibs-text-micro font-extrabold tracking-normal text-sibs-navy">
                    To Date
                  </label>
                  <DatePicker
                    value={dateTo || ""}
                    min={employeeAttendanceView ? ATTENDANCE_MIN_DATE : (dateFrom || ATTENDANCE_MIN_DATE)}
                    max={employeeAttendanceView ? currentCutoffEnd : maximumToDate}
                    onChange={(val) => handleAttendanceDateToChange(val)}
                    disabled={loading}
                    hideLabel
                    placeholder="Select date"
                    clearable
                    showToday
                  />
                </div>
              </>
            ) : null}

            {hasActiveFilters ? (
              <div className="flex w-full min-w-0 items-end xl:w-auto xl:flex-none">
                <button
                  type="button"
                  onClick={handleClearAttendanceFilters}
                  className="inline-flex h-8.5 2xl:h-10 w-full items-center justify-center gap-1.5 rounded-[10px] border border-sibs-border bg-white px-3.5 2xl:px-4 sibs-text-xs font-extrabold text-sibs-muted transition hover:border-sibs-orange/40 hover:bg-sibs-cream-light hover:text-sibs-orange disabled:cursor-not-allowed disabled:opacity-50 xl:w-auto"
                >
                  <RotateCcw size={14} />
                  Clear
                </button>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={handleAttendanceSearchSubmit}
            className="mt-3 sibs-btn-primary !h-10 w-full text-xs font-extrabold lg:hidden"
          >
            {loading ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Search size={15} />
            )}
            Apply Search
          </button>
        </div>

        <div className="flex flex-1 flex-col p-3 sm:p-5 2xl:p-6">
          <ResponsiveTableShell
            desktopContent={
              <div className="overflow-hidden rounded-xl border border-sibs-border bg-white">
            <div
              ref={tableScrollRef}
              onMouseDown={handleDragStart}
              onMouseMove={handleDragMove}
              onMouseUp={handleDragEnd}
              onMouseLeave={handleDragEnd}
              className={`max-h-[480px] 2xl:max-h-[640px] select-none overflow-auto sibs-scrollbar ${
                isDraggingTable ? "cursor-grabbing" : "cursor-grab"
              }`}
            >
              <table className="w-full min-w-[1510px] border-collapse bg-white text-left">
                <thead className="sibs-data-table-head sticky top-0 z-10 bg-sibs-surface">
                  <tr className="sibs-data-table-head-row">
                      {adminView ? (
                        <th className="sibs-data-table-th">
                          SIBS ID
                        </th>
                      ) : null}

                      {adminView ? (
                        <th className="sibs-data-table-th min-w-[190px]">
                          Employee Name
                        </th>
                      ) : null}

                      {attendanceFiltersView ? (
                        <th className="sibs-data-table-th min-w-[170px]">
                          Department
                        </th>
                      ) : null}

                      {attendanceFiltersView ? (
                        <th className="sibs-data-table-th min-w-[145px]">
                          Account
                        </th>
                      ) : null}

                      {attendanceFiltersView ? (
                        <th className="sibs-data-table-th">
                          Site
                        </th>
                      ) : null}

                      <th className="sibs-data-table-th">
                        Tracker Date
                      </th>
                      <th className="sibs-data-table-th">
                        Login (In)
                      </th>
                      <th className="sibs-data-table-th">
                        Start Break
                      </th>
                      <th className="sibs-data-table-th">
                        End Break
                      </th>
                      <th className="sibs-data-table-th">
                        Logout (Out)
                      </th>
                      <th className="sibs-data-table-th px-3 text-center">
                        WH
                      </th>
                      <th className="sibs-data-table-th px-3 text-center">
                        BH
                      </th>
                      <th className="sibs-data-table-th px-3 text-center">
                        OT
                      </th>
                      <th className="sibs-data-table-th px-3 text-center">
                        ATH
                      </th>
                      <th className="sibs-data-table-th text-center">
                        Status
                      </th>
                    </tr>
                  </thead>

                  <tbody
                    key={`${page}-${search}-${searchSubmitVersion}-${dateFrom}-${dateTo}-${departmentFilter}-${accountFilterKey}-${loading}`}
                    className="divide-y divide-sibs-border"
                  >
                    {loading ? (
                      <TableSkeletonRows
                        count={PAGE_LIMIT}
                        columns={emptyColSpan}
                        cellClassName="px-3 2xl:px-4 py-2 2xl:py-2.5 align-middle"
                      />
                    ) : attendanceDisplay.length === 0 ? (
                      <tr>
                        <td
                          colSpan={emptyColSpan}
                          className="px-5 py-12 text-center sibs-text-xs font-bold text-sibs-muted"
                        >
                          No attendance records found.
                        </td>
                      </tr>
                    ) : (
                      attendanceDisplay.map((item, index) => {
                        if (employeeAttendanceView && !adminView && item.__attendanceCalendarPlaceholder) {
                          const calendarText = item.__attendanceCalendarCell || "—";
                          const kind = item.__attendanceCalendarKind;
                          return (
                            <tr key={attendanceRowKeys[index]} className="sibs-data-table-row bg-slate-50/30">
                              <td className="whitespace-nowrap px-3 2xl:px-4 py-2 2xl:py-2.5 sibs-text-xs font-semibold text-sibs-secondary">
                                {formatDate(item.gy_tracker_date)}
                                <AttendanceHolidayDetails item={item} />
                                <AttendanceApprovedLeaveDetails item={item} />
                              </td>
                              <td className={`whitespace-nowrap px-3 2xl:px-4 py-2 2xl:py-2.5 sibs-text-xs font-bold ${
                                kind === "missing" ? "text-rose-600" : kind === "holiday_off" ? "text-amber-700" : "text-sibs-muted"
                              }`}>{calendarText}</td>
                              <td className="px-3 2xl:px-4 py-2 2xl:py-2.5 sibs-text-xs text-sibs-muted">{kind === "rest" || kind === "holiday_off" ? "OFF" : "—"}</td>
                              <td className="px-3 2xl:px-4 py-2 2xl:py-2.5 sibs-text-xs text-sibs-muted">{kind === "rest" || kind === "holiday_off" ? "OFF" : "—"}</td>
                              <td className="px-3 2xl:px-4 py-2 2xl:py-2.5 sibs-text-xs text-sibs-muted">{kind === "rest" || kind === "holiday_off" ? "OFF" : "—"}</td>
                              <td className="bg-slate-50/60 px-3 2xl:px-4 py-2 2xl:py-2.5 text-center sibs-text-xs text-sibs-muted">{kind === "rest" ? "0" : "—"}</td>
                              <td className="px-3 2xl:px-4 py-2 2xl:py-2.5 text-center sibs-text-xs text-sibs-muted">{kind === "rest" ? "0" : "—"}</td>
                              <td className="px-3 2xl:px-4 py-2 2xl:py-2.5 text-center sibs-text-xs text-sibs-muted">{kind === "rest" ? "0" : "—"}</td>
                              <td className="px-3 2xl:px-4 py-2 2xl:py-2.5 text-center sibs-text-xs text-sibs-muted">{kind === "rest" ? "0" : "—"}</td>
                              <td className="whitespace-nowrap px-3 2xl:px-4 py-2 2xl:py-2.5 text-center"><CalendarStatusBadge item={item} /></td>
                            </tr>
                          );
                        }
                        const loginTime = formatTime(item.gy_tracker_login);
                        const breakoutTime = formatTime(item.gy_tracker_breakout);
                        const breakinTime = formatTime(item.gy_tracker_breakin);
                        const logoutTime = formatTime(item.gy_tracker_logout);
                        const employeeName = formatEmployeeName(item);
                        const site = getAssignedSite(item);
                        const loginIndicator = getLoginIndicator(item);
                        const managerOwnRowCompleted =
                          managerView &&
                          isOwnAttendanceRow(item, user) &&
                          getComputedWorkHours(item) >= 8;
                        const logoutIndicator = managerOwnRowCompleted
                          ? { label: "Full shift", tone: "success" }
                          : getLogoutIndicator(item);
                        const ot = getNumberValue(item.gy_tracker_ot);
                        const ath = getNumberValue(item.gy_tracker_ath);

                        // These rows mount only after the foreground request completes;
                        // stable tracker keys prevent live refreshes from replaying animations.
                        return (
                          <tr
                            key={attendanceRowKeys[index]}
                            className={`sibs-data-table-row sibs-attendance-row-reveal transition-colors ${canOpenAttendanceDetails ? "cursor-pointer hover:bg-sibs-cream-light focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sibs-orange" : "hover:bg-sibs-cream-light"}`}
                            style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }}
                            role={canOpenAttendanceDetails ? "button" : undefined}
                            tabIndex={canOpenAttendanceDetails ? 0 : undefined}
                            aria-label={canOpenAttendanceDetails ? `View schedule and employee information for ${employeeName} on ${formatDate(item.gy_tracker_date)}` : undefined}
                            onClick={canOpenAttendanceDetails ? () => setSelectedEmployeeAttendance(item) : undefined}
                            onKeyDown={canOpenAttendanceDetails ? (event) => {
                              if (event.target !== event.currentTarget) return;
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                setSelectedEmployeeAttendance(item);
                              }
                            } : undefined}
                          >
                            {adminView ? (
                              <td className="whitespace-nowrap px-3 2xl:px-4 py-2 2xl:py-2.5 sibs-text-xs font-extrabold tabular-nums text-sibs-orange">
                                {item.gy_emp_code || "—"}
                              </td>
                            ) : null}

                            {adminView ? (
                              <td className="px-3 2xl:px-4 py-2 2xl:py-2.5">
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <AttendanceEmployeeAvatar
                                    item={item}
                                    employeeName={employeeName}
                                  />
                                  <span className="max-w-[190px] min-w-0 break-words text-left sibs-text-xs font-extrabold leading-tight text-sibs-navy">
                                    {employeeName}
                                  </span>
                                </div>
                              </td>
                            ) : null}

                            {attendanceFiltersView ? (
                              <td
                                className="max-w-[190px] truncate px-3 2xl:px-4 py-2 2xl:py-2.5 sibs-text-xs font-semibold text-sibs-secondary"
                                title={item.department || "—"}
                              >
                                {item.department || "—"}
                              </td>
                            ) : null}

                            {attendanceFiltersView ? (
                              <td
                                className="max-w-[160px] truncate px-3 2xl:px-4 py-2 2xl:py-2.5 sibs-text-xs font-semibold text-sibs-secondary"
                                title={item.gy_emp_account || "—"}
                              >
                                {item.gy_emp_account || "—"}
                              </td>
                            ) : null}

                            {attendanceFiltersView ? (
                              <td className="whitespace-nowrap px-3 2xl:px-4 py-2 2xl:py-2.5">
                                <span
                                  className={`inline-flex rounded-md border px-2 py-0.5 sibs-text-micro font-extrabold uppercase ${getSiteBadgeClass(
                                    site,
                                  )}`}
                                >
                                  {site}
                                </span>
                              </td>
                            ) : null}

                            <td className="whitespace-nowrap px-3 2xl:px-4 py-2 2xl:py-2.5 sibs-text-xs font-semibold text-sibs-secondary">
                              {formatDate(item.gy_tracker_date)}
                              <AttendanceHolidayDetails item={item} />
                              <AttendanceApprovedLeaveDetails item={item} />
                            </td>

                            <td className="whitespace-nowrap px-3 2xl:px-4 py-2 2xl:py-2.5">
                              <TimeIndicator
                                value={loginTime}
                                label={loginIndicator.label}
                                tone={loginIndicator.tone}
                              />
                            </td>

                            <td className="whitespace-nowrap px-3 2xl:px-4 py-2 2xl:py-2.5 sibs-text-xs font-extrabold tabular-nums text-sibs-muted">
                              {breakoutTime}
                            </td>

                            <td className="whitespace-nowrap px-3 2xl:px-4 py-2 2xl:py-2.5 sibs-text-xs font-extrabold tabular-nums text-sibs-muted">
                              {breakinTime}
                            </td>

                            <td className="whitespace-nowrap px-3 2xl:px-4 py-2 2xl:py-2.5">
                              <TimeIndicator
                                value={logoutTime}
                                label={logoutIndicator.label}
                                tone={logoutIndicator.tone}
                              />
                            </td>

                            <td className="bg-slate-50/60 px-3 2xl:px-4 py-2 2xl:py-2.5 text-center sibs-text-xs font-extrabold tabular-nums text-sibs-navy">
                              {displayCappedWorkHours(item)}
                            </td>

                            <td className="px-3 2xl:px-4 py-2 2xl:py-2.5 text-center sibs-text-xs font-semibold tabular-nums text-sibs-muted">
                              {item.gy_tracker_bh ?? "—"}
                            </td>

                            <td className="bg-blue-50/20 px-3 2xl:px-4 py-2 2xl:py-2.5 text-center sibs-text-xs font-extrabold tabular-nums text-blue-600">
                              {ot > 0 ? `+${formatNumber(ot)}` : "—"}
                            </td>

                            <td className="bg-orange-50/20 px-3 2xl:px-4 py-2 2xl:py-2.5 text-center sibs-text-xs font-extrabold tabular-nums text-sibs-orange">
                              {ath > 0 ? formatNumber(ath) : "—"}
                            </td>

                            <td className="whitespace-nowrap px-3 2xl:px-4 py-2 2xl:py-2.5 text-center">
                              {renderStatusBadge(item.gy_tracker_status)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          }
          mobileContent={
            <div ref={mobileScrollRef} className="max-h-[650px] overflow-y-auto space-y-3">
              {loading ? (
                <DataCard.Skeleton count={4} />
              ) : attendanceDisplay.length === 0 ? (
                <DataCard.Empty
                  icon={<CalendarDays size={22} />}
                  title="No attendance records found"
                  description="Adjust your search, department, account, or date range filters."
                />
              ) : (
                attendanceDisplay.map((item, index) => {
                  if (employeeAttendanceView && !adminView && item.__attendanceCalendarPlaceholder) {
                    return (
                      <div key={attendanceRowKeys[index]} className="rounded-xl border border-sibs-border bg-slate-50/40 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-jakarta text-xs font-extrabold text-sibs-navy">
                            {formatDate(item.gy_tracker_date)}
                          </span>
                          <CalendarStatusBadge item={item} />
                        </div>
                        <AttendanceHolidayDetails item={item} />
                        <AttendanceApprovedLeaveDetails item={item} />
                        <p className="mt-3 text-xs font-semibold text-sibs-muted">
                          {item.__attendanceCalendarKind === "holiday_off"
                            ? "No attendance required."
                            : item.__attendanceCalendarKind === "rest"
                            ? "No attendance required (verified rest day)."
                            : item.__attendanceCalendarKind === "leave"
                              ? "Approved leave recorded."
                              : item.__attendanceCalendarKind === "missing"
                                ? "No tracker log available for a scheduled day."
                                : "No attendance log available for this date."}
                        </p>
                      </div>
                    );
                  }
                  const employeeDisplayName = getAttendanceEmployeeDisplayName(item);
                  const loginTime = formatTime(item.gy_tracker_login);
                  const breakoutTime = formatTime(item.gy_tracker_breakout);
                  const breakinTime = formatTime(item.gy_tracker_breakin);
                  const logoutTime = formatTime(item.gy_tracker_logout);
                  const loginIndicator = getLoginIndicator(item);
                  const managerOwnRowCompleted =
                    managerView &&
                    isOwnAttendanceRow(item, user) &&
                    getComputedWorkHours(item) >= 8;
                  const logoutIndicator = managerOwnRowCompleted
                    ? { label: "Full shift", tone: "success" }
                    : getLogoutIndicator(item);
                  const ot = getNumberValue(item.gy_tracker_ot);
                  const ath = getNumberValue(item.gy_tracker_ath);

                  return (
                    <DataCard
                      key={attendanceRowKeys[index]}
                      index={index}
                      onClick={canOpenAttendanceDetails ? () => setSelectedEmployeeAttendance(item) : undefined}
                      aria-label={canOpenAttendanceDetails ? `View schedule and employee information for ${employeeDisplayName} on ${formatDate(item.gy_tracker_date)}` : undefined}
                    >
                      <DataCard.Header
                        avatar={
                          adminView ? (
                            <AttendanceEmployeeAvatar
                              item={item}
                              employeeName={employeeDisplayName}
                              className="h-9 w-9"
                            />
                          ) : (
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-sibs-navy">
                              <CalendarDays size={15} />
                            </span>
                          )
                        }
                        title={adminView ? employeeDisplayName : formatDate(item.gy_tracker_date)}
                        subtitle={
                          adminView ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] font-extrabold text-sibs-orange">
                                {item.gy_emp_code || "—"}
                              </span>
                              <span className="text-[10px] text-slate-300">•</span>
                              <span className="text-[11px] font-semibold text-sibs-navy">
                                {formatDate(item.gy_tracker_date)}
                              </span>
                            </div>
                          ) : null
                        }
                        badge={renderStatusBadge(item.gy_tracker_status)}
                      />
                      <AttendanceHolidayDetails item={item} />
                      <AttendanceApprovedLeaveDetails item={item} />

                      {(item.department || item.gy_emp_account || (getAssignedSite(item) && getAssignedSite(item) !== "—")) ? (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-sibs-border pt-2">
                          {item.department ? (
                            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                              {item.department}
                            </span>
                          ) : null}
                          {item.gy_emp_account ? (
                            <span className="inline-flex items-center rounded-md border border-blue-100 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-sibs-primary-1">
                              {item.gy_emp_account}
                            </span>
                          ) : null}
                          {getAssignedSite(item) && getAssignedSite(item) !== "—" ? (
                            <span className="inline-flex items-center rounded-md border border-teal-100 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">
                              {getAssignedSite(item)}
                            </span>
                          ) : null}
                        </div>
                      ) : null}

                      <DataCard.Metrics cols={4}>
                        <DataCard.MetricItem
                          label="Login"
                          value={loginTime}
                          tone={loginIndicator.tone === "danger" ? "amber" : "emerald"}
                        />
                        <DataCard.MetricItem
                          label="Logout"
                          value={logoutTime}
                          tone={logoutIndicator.tone === "warning" ? "amber" : "emerald"}
                        />
                        <DataCard.MetricItem
                          label="WH"
                          value={displayCappedWorkHours(item)}
                          tone="default"
                        />
                        <DataCard.MetricItem
                          label="BH"
                          value={item.gy_tracker_bh ?? "—"}
                          tone="secondary"
                        />
                      </DataCard.Metrics>

                      <div className="mt-2 grid grid-cols-4 divide-x divide-sibs-border rounded-lg border border-sibs-border bg-sibs-surface py-1.5 text-center">
                        <DataCard.MetricItem label="Break Out" value={breakoutTime} tone="dim" />
                        <DataCard.MetricItem label="Break In" value={breakinTime} tone="dim" />
                        <DataCard.MetricItem label="OT" value={ot > 0 ? `+${formatNumber(ot)}` : "—"} tone="blue" />
                        <DataCard.MetricItem label="ATH" value={ath > 0 ? formatNumber(ath) : "—"} tone="orange" />
                      </div>
                    </DataCard>
                  );
                })
              )}
            </div>
          }
        />

          <div className="mt-auto pt-5">
            {employeeAttendanceView && !String(search || "").trim() ? (
              <p className="text-xs font-semibold text-sibs-muted">
                Showing all {attendanceDisplay.length} calendar dates in the selected range.
                Schedule-dependent statuses are shown only when verified.
              </p>
            ) : (
              <TablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalRecords={totalRecords}
                hasNextPage={safePagination.hasNextPage}
                unknownTotal={totalRecords === null}
                pageSize={PAGE_LIMIT}
                loadedCount={attendanceDisplay.length}
                onPageChange={goToPage}
                recordLabel="attendance records"
                loading={loading}
              />
            )}
          </div>
        </div>
      </section>
      <AttendanceEmployeeDetailsModal
        row={selectedEmployeeAttendance}
        onClose={() => setSelectedEmployeeAttendance(null)}
      />
    </div>
  );
}

import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  Calendar,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  Loader2,
  Menu,
  Search,
  Table2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { useUser } from "../../services/context/UserContext";
import { useHeader } from "../../services/context/HeaderContext";
import { usePersistentHeader } from "../../services/context/PersistentHeaderContext";
import { getEmployee } from "../../lib/axios/getEmployee";
import { getJobDescriptions } from "../../lib/axios/getJobDescription";
import { getAvailablePositions } from "../../lib/axios/getAvailablePosition";
import { normalizeAvailablePositionRecord } from "../../lib/utils/availablePositions/availablePositionId";
import { buildGlobalSearchModules, getGlobalSearchNavigation, globalSearchScope, normalizeGlobalSearchText, scoreGlobalSearchModule, subscribeGlobalSearchNavigation } from "../../lib/utils/search/globalSearchNavigationClient";
import { RECRUITMENT_TABS, canViewRecruitmentQuestionBank } from "../recruitment/settings/recruitmentSettingsConstants";
import { getMyEmployeeProfilePicture } from "../../lib/axios/employeeProfile";
import { getManilaClockSnapshot, subscribeManilaClock } from "../../lib/utils/time/hrisManilaClock";
import {
  sanitizeDisplayFullName,
  sanitizeMiddleName,
} from "../../lib/utils/employees/employeeNameDisplay.js";
import UserDropdown from "./dropdown/UserDropdown";
import NotificationDropdown from "./dropdown/NotificationDropdown";
import HeaderCalendarModal from "./HeaderCalendarModal";
import AuditNotificationBell from "./AuditNotificationBell";
import RecruitmentSettingsTabs from "../recruitment/settings/RecruitmentSettingsTabs";
import { HR_SETTINGS_GROUPS, canViewHrSettingsGroups, getHrSettingsGroup } from "../../config/hrSettingsNavigation";

const ManilaClockText = memo(function ManilaClockText({ field, fallback }) {
  const value = useSyncExternalStore(
    subscribeManilaClock,
    () => getManilaClockSnapshot()[field],
    () => "",
  );
  return value || fallback;
});

const HEADER_PROFILE_PICTURE_UPDATED_EVENT = "sibs:profile-picture-updated";
const EMPTY_SEARCH = { key: "", rows: {}, pending: [], failed: [] };
const CATEGORY_LABELS = { all: "All", modules: "Modules", employees: "Employees", jobs: "Job Descriptions", positions: "Positions", accounts: "Accounts" };

function directoryQuery(query) {
  return String(query).trim().replace(/^sibs[\s-]*([0-9]+)$/i, "$1");
}

function makeSettingsSearchItems(user, sidebarItems) {
  if (!sidebarItems.some(item => item.path === "/settings/recruitment")) return [];
  const settings = RECRUITMENT_TABS
    .filter(tab => tab.subpanel && (tab.subpanel !== "question-bank" || canViewRecruitmentQuestionBank(user)))
    .map(tab => ({ label: tab.label, group: "Recruitment Settings", path: "/settings/recruitment/" + tab.subpanel, icon: tab.icon }));
  if (canViewHrSettingsGroups(user)) {
    for (const group of HR_SETTINGS_GROUPS) {
      for (const item of group.items) {
        settings.push({ label: item.label, group: "Recruitment Settings / " + group.label, path: item.path, icon: FileText });
      }
    }
  }
  return settings;
}

function getAccountSearchResults(result, query) {
  const q = normalizeGlobalSearchText(query);
  if (!q) return [];
  const accounts = (Array.isArray(result.accountOptions) ? result.accountOptions : [])
    .map(option => typeof option === "string" ? option : String(option?.value ?? option?.label ?? ""))
    .filter(name => name && name.toLowerCase() !== "all" && q.split(" ").every(term => normalizeGlobalSearchText(name).includes(term)));
  return [...new Map(accounts.map(name => [normalizeGlobalSearchText(name), name])).values()]
    .sort((a,b) => Number(normalizeGlobalSearchText(b) === q) - Number(normalizeGlobalSearchText(a) === q) || a.localeCompare(b))
    .slice(0,8).map(name => ({
      type: "account", label: name, group: "Account", description: "View employees assigned to this account",
      path: "/employee?globalSearchAccount=" + encodeURIComponent(name), icon: Building2,
    }));
}

function getJobSearchResults(rows) {
  const matches = (Array.isArray(rows) ? rows : []).filter(Boolean).flatMap(row => {
    const rawId = firstValue(row.rawId, row.raw_id, row.raw?.id, row.id);
    const label = firstValue(row.roleTitle, row.role_title, row.documentTitle, row.document_title, row.title);
    if (!rawId || !label) return [];
    return [{ type: "job", label, group: "Job Description", icon: ClipboardList,
      description: [row.jdCode || row.jd_code, row.documentTitle || row.document_title].filter(Boolean).join(" • "),
      path: "/recruitment/job-description/view/" + encodeURIComponent(rawId) }];
  });
  return [...new Map(matches.map(item => [item.path, item])).values()].slice(0, 8);
}

function getPositionSearchResults(rows) {
  const matches = (Array.isArray(rows) ? rows : []).filter(Boolean).flatMap(row => {
    const position = normalizeAvailablePositionRecord(row);
    const title = firstValue(position.positionTitle, position.position_title, position.title);
    const identifier = position.positionId && position.positionId !== "—" ? position.positionId : title;
    const lookup = firstValue(position.sourcePositionId, title);
    if (!title || !identifier) return [];
    return [{ type: "position", label: title, group: "Available Position", icon: BriefcaseBusiness,
      description: [position.positionId, position.accountName || position.account_name, position.status].filter(Boolean).join(" • "),
      path: "/recruitment/available-positions?globalSearch=" + encodeURIComponent(identifier) + "&globalSearchLookup=" + encodeURIComponent(lookup) }];
  });
  return [...new Map(matches.map(item => [item.path, item])).values()].slice(0, 8);
}

function successfulSearch(result) {
  if (result?.success === false || !result) throw new Error("Search source unavailable");
  return result;
}

function firstValue(...values) {
  return values.find((value) => String(value ?? "").trim()) || "";
}

function getEmployeeSibsId(employee) {
  return String(
    firstValue(
      employee?.sibsId,
      employee?.sibs_id,
      employee?.employeeSibsId,
      employee?.employee_sibs_id,
      employee?.gy_emp_code,
      employee?.gy_user_code,
      employee?.userCode,
      employee?.user_code,
      employee?.username,
    ),
  ).trim();
}

function formatEmployeeName(employee) {
  const lastName = String(
    firstValue(employee?.lastName, employee?.last_name, employee?.gy_emp_lname),
  ).trim();
  const firstName = String(
    firstValue(
      employee?.firstName,
      employee?.first_name,
      employee?.gy_emp_fname,
    ),
  ).trim();
  const middleName = sanitizeMiddleName(
    firstValue(
      employee?.middleName,
      employee?.middle_name,
      employee?.gy_emp_mname,
    ),
  );

  if (lastName || firstName || middleName) {
    return `${lastName}${lastName && firstName ? ", " : ""}${firstName}${
      middleName ? ` ${middleName}` : ""
    }`
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }

  return sanitizeDisplayFullName(
    firstValue(
      employee?.fullName,
      employee?.full_name,
      employee?.gy_emp_fullname,
      employee?.name,
      "Employee",
    ),
  ).toUpperCase();
}

function getEmployeeInitials(employee) {
  const name = formatEmployeeName(employee).replace(",", " ");

  return (
    name
      .split(/\s+/)
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("") || "E"
  );
}

// Header avatar: first word of the given name, then first word of the surname.
// "MISA, KATHRINA JONES NAMATA" displays "KM", not "KJ".
function getHeaderAvatarInitials(employee) {
  const firstName = String(
    firstValue(employee?.firstName, employee?.first_name, employee?.gy_emp_fname),
  ).trim();
  const lastName = String(
    firstValue(employee?.lastName, employee?.last_name, employee?.gy_emp_lname),
  ).trim();

  // Allow accounts with a combined "LASTNAME, FIRSTNAME MIDDLENAME" value.
  const combinedName = firstValue(
    employee?.fullName,
    employee?.full_name,
    employee?.gy_emp_fullname,
    employee?.name,
  );
  const displayName = combinedName ? formatEmployeeName(employee) : "";
  const commaIndex = displayName.indexOf(",");
  const fallbackLastName = commaIndex >= 0 ? displayName.slice(0, commaIndex).trim() : "";
  const fallbackFirstName = commaIndex >= 0 ? displayName.slice(commaIndex + 1).trim() : displayName;

  const firstInitial = (firstName || fallbackFirstName).split(/\s+/)[0]?.[0] || "";
  const lastInitial = (lastName || fallbackLastName).split(/\s+/)[0]?.[0] || "";
  return `${firstInitial}${lastInitial}`.toUpperCase() || "U";
}

function getEmployeeDetails(employee) {
  const position = firstValue(
    employee?.position,
    employee?.jobTitle,
    employee?.job_title,
    employee?.roleTitle,
  );
  const department = firstValue(
    employee?.department,
    employee?.departmentName,
    employee?.department_name,
  );
  const account = firstValue(
    employee?.account,
    employee?.accountName,
    employee?.account_name,
  );

  return [position, department, account]
    .map((value) => String(value ?? "").trim())
    .filter(Boolean)
    .join(" • ");
}

function normalizeEmployeeResults(result, searchKeyword = "") {
  const rows = Array.isArray(result?.data)
    ? result.data
    : Array.isArray(result?.data?.data)
      ? result.data.data
      : Array.isArray(result?.data?.employees)
        ? result.data.employees
        : Array.isArray(result?.employees)
          ? result.employees
          : Array.isArray(result?.rows)
            ? result.rows
            : [];

  const cleanKeyword = String(searchKeyword ?? "").trim().toLowerCase();

  const mappedRows = rows
    .map((employee) => ({
      type: "employee",
      employee,
      sibsId: getEmployeeSibsId(employee),
      label: formatEmployeeName(employee),
      initials: getEmployeeInitials(employee),
      details: getEmployeeDetails(employee),
      breadcrumb: "Employees › Employee Data",
    }))
    .filter((item) => item.sibsId);
  const mapped = [...new Map(mappedRows.map(item => [item.sibsId, item])).values()];

  if (!cleanKeyword) return mapped.slice(0, 6);

  return mapped
    .sort((a, b) => {
      const nameA = a.label.toLowerCase();
      const nameB = b.label.toLowerCase();
      const idA = a.sibsId.toLowerCase();
      const idB = b.sibsId.toLowerCase();

      const directA = nameA.includes(cleanKeyword) || idA.includes(cleanKeyword);
      const directB = nameB.includes(cleanKeyword) || idB.includes(cleanKeyword);

      if (directA && !directB) return -1;
      if (!directA && directB) return 1;
      return 0;
    })
    .slice(0, 6);
}

function HighlightMatch({ text, query }) {
  const safeText = String(text ?? "");
  const cleanQuery = String(query ?? "").trim();

  if (!cleanQuery || !safeText) {
    return <span>{safeText}</span>;
  }

  const escapedQuery = cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escapedQuery})`, "gi");
  const parts = safeText.split(regex);

  return (
    <span>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span
            key={i}
            className="font-black text-sibs-orange underline decoration-sibs-orange/40"
          >
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </span>
  );
}

function SearchResultButton({
  item,
  index,
  active,
  query,
  onHover,
  onSelect,
}) {
  const Icon = item.icon || (item.type === "module" ? FileText : UserRound);

  if (item.type === "employee") {
    return (
      <button
        id={`header-search-result-${index}`}
        type="button"
        role="option"
        aria-selected={active}
        onMouseEnter={() => onHover(index)}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => onSelect(item)}
        className={[
          "group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition",
          active ? "bg-sibs-cream-light ring-1 ring-sibs-orange/30" : "hover:bg-sibs-surface",
        ].join(" ")}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-sibs-border-subtle bg-sibs-surface-subtle text-xs font-black text-sibs-navy shadow-xs group-hover:border-sibs-orange/40 group-hover:text-sibs-orange">
          {item.initials}
        </span>

        <span className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-extrabold text-sibs-navy">
              <HighlightMatch text={item.label} query={query} />
            </span>
            <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[8.5px] font-black uppercase text-emerald-700">
              <HighlightMatch text={item.sibsId} query={query} />
            </span>
          </div>

          <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-sibs-muted">
            {item.details ? (
              <span className="truncate">
                <HighlightMatch text={item.details} query={query} />
              </span>
            ) : (
              <span className="font-semibold text-sibs-primary-2">
                {item.breadcrumb}
              </span>
            )}
          </div>
        </span>

        <ArrowRight
          className={[
            "h-3.5 w-3.5 shrink-0 transition-transform",
            active
              ? "translate-x-0.5 text-sibs-orange"
              : "text-sibs-faint group-hover:text-sibs-navy",
          ].join(" ")}
        />
      </button>
    );
  }

  return (
    <button
      id={`header-search-result-${index}`}
      type="button"
      role="option"
      aria-selected={active}
      onMouseEnter={() => onHover(index)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onSelect(item)}
      className={[
        "group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition",
        active ? "bg-sibs-cream-light ring-1 ring-sibs-orange/30" : "hover:bg-sibs-surface",
      ].join(" ")}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sibs-navy text-white shadow-xs group-hover:bg-sibs-orange">
        <Icon className="h-4 w-4" />
      </span>

      <span className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-xs font-extrabold text-sibs-navy">
            <HighlightMatch text={item.label} query={query} />
          </span>
          <span className="inline-flex items-center rounded bg-sibs-surface-subtle px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase text-sibs-navy">
            {item.group || "Module"}
          </span>
        </div>
        <span className="mt-0.5 block truncate text-[10px] text-sibs-muted">
          <HighlightMatch text={item.description} query={query} />
        </span>
      </span>

      <ArrowRight
        className={[
          "h-3.5 w-3.5 shrink-0 transition-transform",
          active
            ? "translate-x-0.5 text-sibs-orange"
            : "text-sibs-faint group-hover:text-sibs-navy",
        ].join(" ")}
      />
    </button>
  );
}

const RECENT_SEARCHES_STORAGE_KEY = "sibs_hris_recent_searches";
const RECENT_PROFILES_STORAGE_KEY = "sibs_hris_recent_profiles";

function getRecentSearchesFromStorage(scope) {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(RECENT_SEARCHES_STORAGE_KEY + ":" + scope);
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed.filter(Boolean).slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecentSearchToStorage(term, scope) {
  if (!term || typeof term !== "string" || typeof window === "undefined") return [];
  const cleanTerm = term.trim();
  if (cleanTerm.length < 2) return getRecentSearchesFromStorage(scope);
  try {
    const existing = getRecentSearchesFromStorage(scope).filter(
      (t) => String(t).toLowerCase() !== cleanTerm.toLowerCase(),
    );
    const updated = [cleanTerm, ...existing].slice(0, 5);
    sessionStorage.setItem(RECENT_SEARCHES_STORAGE_KEY + ":" + scope, JSON.stringify(updated));
    return updated;
  } catch {
    return getRecentSearchesFromStorage(scope);
  }
}

function removeRecentSearchFromStorage(term, scope) {
  if (typeof window === "undefined") return [];
  try {
    const updated = getRecentSearchesFromStorage(scope).filter(
      (t) => String(t).toLowerCase() !== String(term).toLowerCase(),
    );
    sessionStorage.setItem(RECENT_SEARCHES_STORAGE_KEY + ":" + scope, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

function clearRecentSearchesFromStorage(scope) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(RECENT_SEARCHES_STORAGE_KEY + ":" + scope);
  } catch {
    // Ignore
  }
}

function getRecentProfilesFromStorage(scope) {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(RECENT_PROFILES_STORAGE_KEY + ":" + scope);
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed.filter((p) => p && p.sibsId).slice(0, 4) : [];
  } catch {
    return [];
  }
}

function saveRecentProfileToStorage(profile, scope) {
  if (!profile || !profile.sibsId || typeof window === "undefined") return [];
  try {
    const existing = getRecentProfilesFromStorage(scope).filter(
      (p) => String(p.sibsId).toLowerCase() !== String(profile.sibsId).toLowerCase(),
    );
    const updated = [
      {
        sibsId: profile.sibsId,
        label: profile.label,
        initials: profile.initials,
        details: profile.details,
        timestamp: Date.now(),
      },
      ...existing,
    ].slice(0, 4);
    sessionStorage.setItem(RECENT_PROFILES_STORAGE_KEY + ":" + scope, JSON.stringify(updated));
    return updated;
  } catch {
    return getRecentProfilesFromStorage(scope);
  }
}

function removeRecentProfileFromStorage(sibsId, scope) {
  if (typeof window === "undefined") return [];
  try {
    const updated = getRecentProfilesFromStorage(scope).filter(
      (p) => String(p.sibsId).toLowerCase() !== String(sibsId).toLowerCase(),
    );
    sessionStorage.setItem(RECENT_PROFILES_STORAGE_KEY + ":" + scope, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

function clearRecentProfilesFromStorage(scope) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(RECENT_PROFILES_STORAGE_KEY + ":" + scope);
  } catch {
    // Ignore
  }
}

const QUICK_SEARCH_CATEGORIES = [
  {
    label: "Employees",
    description: "Directory & Records",
    path: "/employee",
    icon: Users,
    color: "bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100",
  },
  {
    label: "Positions",
    description: "Available Positions",
    path: "/recruitment/available-positions",
    icon: BriefcaseBusiness,
    color: "bg-orange-50 text-orange-600 border-orange-200 hover:bg-orange-100",
  },
  {
    label: "Pipeline",
    description: "Candidate Stages",
    path: "/recruitment/candidate-pipeline",
    icon: Table2,
    color: "bg-purple-50 text-purple-600 border-purple-200 hover:bg-purple-100",
  },
  {
    label: "Job Descriptions",
    description: "Canonical JDs",
    path: "/recruitment/job-description",
    icon: FileText,
    color: "bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100",
  },
];

function HeaderContent() {
  const { user, loading, isSwitchingRole = false } = useUser();
  const scope = loading || isSwitchingRole ? "" : globalSearchScope(user);
  const { setMobileSidebarOpen } = useHeader();
  const navigate = useNavigate();
  const location = useLocation();
  const pathname = location.pathname;
  const profileLookupKey = String(
    firstValue(
      user?.sibsId,
      user?.sibs_id,
      user?.username,
      user?.gy_user_code,
    ),
  ).trim();

  const [mounted, setMounted] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  // Only SiBS Calendar instances opened from an interview should return to it.
  const returnToInterviewRef = useRef(false);
  const closeCalendar = useCallback(() => {
    const resumeInterview = returnToInterviewRef.current;
    returnToInterviewRef.current = false;
    setCalendarOpen(false);
    if (resumeInterview) {
      window.dispatchEvent(new Event("sibs:return-to-interview"));
    }
  }, []);
  const handleCalendarSyncComplete = useCallback(() => {
    // Regular header-launched SiBS Calendar must stay open after syncing.
    if (returnToInterviewRef.current) closeCalendar();
  }, [closeCalendar]);

  useEffect(() => {
    const handleOpenCalendar = (event) => {
      returnToInterviewRef.current = event.detail?.source === "schedule-interview";
      setCalendarOpen(true);
    };
    window.addEventListener("sibs:open-calendar", handleOpenCalendar);
    return () => window.removeEventListener("sibs:open-calendar", handleOpenCalendar);
  }, []);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState(() => scope ? getRecentSearchesFromStorage(scope) : []);
  const [recentProfiles, setRecentProfiles] = useState(() => scope ? getRecentProfilesFromStorage(scope) : []);
  const [activeCategory, setActiveCategory] = useState("all");
  const [recordSearch, setRecordSearch] = useState(EMPTY_SEARCH);
  const [profilePictureUrl, setProfilePictureUrl] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [compactSearch, setCompactSearch] = useState(() =>
    typeof window === "undefined"
      ? false
      : window.matchMedia("(max-width: 430px)").matches,
  );

  const searchRootRef = useRef(null);
  const searchInputRef = useRef(null);
  const searchResultsRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!profileLookupKey) {
      setProfilePictureUrl("");
      return undefined;
    }

    let cancelled = false;

    // Never carry a previous user's image into a newly loaded session.
    setProfilePictureUrl("");

    async function loadHeaderProfilePicture() {
      const result = await getMyEmployeeProfilePicture();

      if (cancelled) return;

      const savedProfilePictureUrl = String(
        result?.data?.profilePictureUrl ||
          result?.data?.profile_picture_url ||
          "",
      ).trim();

      setProfilePictureUrl(savedProfilePictureUrl);
    }

    void loadHeaderProfilePicture();

    return () => {
      cancelled = true;
    };
  }, [profileLookupKey]);

  useEffect(() => {
    function handleProfilePictureUpdated(event) {
      const nextProfilePictureUrl = String(
        event?.detail?.profilePictureUrl ||
          event?.detail?.profile_picture_url ||
          "",
      ).trim();

      setProfilePictureUrl(nextProfilePictureUrl);
    }

    window.addEventListener(
      HEADER_PROFILE_PICTURE_UPDATED_EVENT,
      handleProfilePictureUpdated,
    );

    return () => {
      window.removeEventListener(
        HEADER_PROFILE_PICTURE_UPDATED_EVENT,
        handleProfilePictureUpdated,
      );
    };
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 430px)");

    const handleChange = (event) => {
      setCompactSearch(event.matches);
    };

    mediaQuery.addEventListener("change", handleChange);

    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    if (mounted && !loading && !user && pathname !== "/login") {
      navigate("/login", { replace: true });
    }
  }, [mounted, loading, user, pathname, navigate]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        searchRootRef.current &&
        !searchRootRef.current.contains(event.target)
      ) {
        setSearchOpen(false);
        setActiveIndex(-1);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    setSearchOpen(false);
    setActiveIndex(-1);
    setQuery("");
    setActiveCategory("all");
  }, [pathname, location.search]);

  useEffect(() => {
    function handleGlobalKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
    }

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  const normalizedQuery = normalizeGlobalSearchText(query);
  const nav = useSyncExternalStore(subscribeGlobalSearchNavigation, getGlobalSearchNavigation, getGlobalSearchNavigation);
  const sidebarItems = useMemo(() => scope && nav.scope === scope ? nav.items : [], [scope, nav]);
  const modules = useMemo(() => buildGlobalSearchModules(sidebarItems, makeSettingsSearchItems(user, sidebarItems)), [user, sidebarItems]);
  const allowedPaths = useMemo(() => new Set(sidebarItems.map(item => item.path)), [sidebarItems]);
  const employeeSearchAllowed = allowedPaths.has("/employee");
  const jobSearchAllowed = allowedPaths.has("/recruitment/job-description");
  const positionSearchAllowed = allowedPaths.has("/recruitment/available-positions");
  const moduleResults = useMemo(() => normalizedQuery ? modules
    .map(item => ({ ...item, score: scoreGlobalSearchModule(item, normalizedQuery) }))
    .filter(item => Number.isFinite(item.score))
    .sort((a,b) => a.score - b.score || a.label.localeCompare(b.label)) : [], [modules, normalizedQuery]);

  const queryText = query.trim();
  const canQuery = searchOpen && Boolean(scope) && normalizedQuery.length >= 2;
  const searchKey = JSON.stringify([scope, queryText, employeeSearchAllowed, jobSearchAllowed, positionSearchAllowed]);
  const sources = useMemo(() => [
    ...(employeeSearchAllowed ? ["employees", "accounts"] : []),
    ...(jobSearchAllowed ? ["jobs"] : []),
    ...(positionSearchAllowed ? ["positions"] : []),
  ], [employeeSearchAllowed, jobSearchAllowed, positionSearchAllowed]);

  useEffect(() => {
    if (!canQuery || sources.length === 0) {
      setRecordSearch(EMPTY_SEARCH);
      return;
    }
    let cancelled = false;
    setRecordSearch({ key: searchKey, rows: {}, pending: sources, failed: [] });
    const finish = (categories, rows = {}, failed = false) => {
      if (cancelled) return;
      setRecordSearch(previous => previous.key !== searchKey ? previous : ({
        key: searchKey, rows: { ...previous.rows, ...rows },
        pending: previous.pending.filter(category => !categories.includes(category)),
        failed: failed ? [...previous.failed, ...categories] : previous.failed,
      }));
    };
    const timer = window.setTimeout(() => {
      if (employeeSearchAllowed) {
        Promise.resolve().then(() => getEmployee(1, directoryQuery(queryText), "All", { department: "All", includeAccounts: true }))
          .then(successfulSearch)
          .then(result => finish(["employees", "accounts"], {
            employees: normalizeEmployeeResults(result, directoryQuery(queryText)),
            accounts: getAccountSearchResults(result, queryText),
          })).catch(() => finish(["employees", "accounts"], {}, true));
      }
      if (jobSearchAllowed) {
        Promise.resolve().then(() => getJobDescriptions({ page: 1, limit: 8, search: queryText }))
          .then(successfulSearch).then(result => finish(["jobs"], { jobs: getJobSearchResults(result.data) }))
          .catch(() => finish(["jobs"], {}, true));
      }
      if (positionSearchAllowed) {
        Promise.resolve().then(() => getAvailablePositions({ page: 1, limit: 8, search: queryText }))
          .then(successfulSearch).then(result => finish(["positions"], { positions: getPositionSearchResults(result.data) }))
          .catch(() => finish(["positions"], {}, true));
      }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [canQuery, searchKey, sources, queryText, employeeSearchAllowed, jobSearchAllowed, positionSearchAllowed]);

  const currentRecords = canQuery && recordSearch.key === searchKey ? recordSearch : EMPTY_SEARCH;
  const employeeResults = currentRecords.rows.employees || [];
  const categories = ["all", ...(employeeSearchAllowed ? ["employees"] : []), ...(jobSearchAllowed ? ["jobs"] : []), ...(positionSearchAllowed ? ["positions"] : []), ...(employeeSearchAllowed ? ["accounts"] : []), "modules"];
  const allResults = normalizedQuery ? [...moduleResults, ...employeeResults, ...(currentRecords.rows.jobs || []), ...(currentRecords.rows.positions || []), ...(currentRecords.rows.accounts || [])] : [];
  const resultsByCategory = { all: allResults, modules: moduleResults, employees: employeeResults, jobs: currentRecords.rows.jobs || [], positions: currentRecords.rows.positions || [], accounts: currentRecords.rows.accounts || [] };
  const effectiveCategory = categories.includes(activeCategory) ? activeCategory : "all";
  const displayedResults = resultsByCategory[effectiveCategory];
  const pendingCategories = canQuery && currentRecords === EMPTY_SEARCH ? sources : currentRecords.pending;
  const categoryLoading = pendingCategories.some(category => effectiveCategory === "all" || effectiveCategory === category);
  const categoryFailures = currentRecords.failed.filter(category => effectiveCategory === "all" || effectiveCategory === category);
  const employeeLoading = pendingCategories.length > 0;
  const resultsSignature = displayedResults.map(item => item.type === "employee" ? "emp-" + item.sibsId : item.path).join("|");

  useEffect(() => {
    setActiveIndex(displayedResults.length ? 0 : -1);
  }, [normalizedQuery, resultsSignature, effectiveCategory]);
  useEffect(() => {
    if (searchOpen && activeIndex >= 0) {
      searchResultsRef.current?.querySelector("#header-search-result-" + activeIndex)?.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, searchOpen]);

  function closeSearch({ clear = false } = {}) {
    setSearchOpen(false);
    setActiveIndex(-1);

    if (clear) {
      setQuery("");
      setRecordSearch(EMPTY_SEARCH);
      setActiveCategory("all");
    }
  }

  function selectSearchResult(item) {
    if (!item || !scope) return;
    if (item.type === "employee" && !employeeSearchAllowed) return;

    if (query.trim()) {
      const updated = saveRecentSearchToStorage(query.trim(), scope);
      setRecentSearches(updated);
    }

    closeSearch({ clear: true });

    if (item.type === "employee") {
      sessionStorage.setItem("selectedEmployeeId", item.sibsId);
      sessionStorage.removeItem("selectedCandidateId");
      const updatedProfiles = saveRecentProfileToStorage(item, scope);
      setRecentProfiles(updatedProfiles);

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("sibs:selected-employee-changed", {
            detail: { sibsId: item.sibsId },
          }),
        );
      }

      navigate("/employee/employee-data", {
        state: {
          sibsId: item.sibsId,
          timestamp: Date.now(),
        },
      });
      return;
    }

    navigate(item.path);
  }

  function handleRecentSearchClick(term) {
    setQuery(term);
    setSearchOpen(true);
    saveRecentSearchToStorage(term, scope);
    searchInputRef.current?.focus();
  }

  function handleRemoveRecent(term, event) {
    event.stopPropagation();
    const updated = removeRecentSearchFromStorage(term, scope);
    setRecentSearches(updated);
  }

  function handleClearAllRecent() {
    clearRecentSearchesFromStorage(scope);
    setRecentSearches([]);
  }

  function handleSearchKeyDown(event) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!displayedResults.length) return;

      setSearchOpen(true);
      setActiveIndex((previous) =>
        previous >= displayedResults.length - 1 ? 0 : previous + 1,
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!displayedResults.length) return;

      setSearchOpen(true);
      setActiveIndex((previous) =>
        previous <= 0 ? displayedResults.length - 1 : previous - 1,
      );
      return;
    }

    if (event.key === "Enter") {
      if (!searchOpen || activeIndex < 0) return;

      event.preventDefault();
      selectSearchResult(displayedResults[activeIndex]);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeSearch();
      searchInputRef.current?.blur();
    }
  }

  if (!mounted) {
    return (
      <header className="sibs-dashboard-header-skeleton">
        <div className="sibs-dashboard-header-inner gap-4">
          <div className="h-10 min-w-0 flex-1 animate-pulse rounded-lg bg-gray-200 sm:max-w-[460px]" />
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 animate-pulse rounded-lg bg-gray-200" />
            <div className="h-10 w-10 animate-pulse rounded-full bg-gray-200 sm:hidden" />
            <div className="hidden h-10 w-52 animate-pulse rounded bg-gray-200 sm:block" />
          </div>
        </div>
      </header>
    );
  }

  const avatar = getHeaderAvatarInitials(user);

  const formattedName = formatEmployeeName(user || {}) || "USER";

  const showSearchPanel = searchOpen && Boolean(scope);
  const isQueryEmpty = !query.trim();
  const noResults = !isQueryEmpty && (normalizedQuery.length >= 2 || sources.length === 0) && !categoryLoading && !categoryFailures.length && displayedResults.length === 0;

  return (
    <header className="sibs-dashboard-header">
      <div className="sibs-dashboard-header-inner">
        {/* Mobile Hamburger Button - inside header so it always stays aligned */}
        <button
          type="button"
          onClick={() => setMobileSidebarOpen?.(true)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sibs-tertiary-2 bg-sibs-primary-1 text-white shadow-xs transition hover:bg-sibs-tertiary-2 active:scale-95 lg:hidden max-[360px]:h-8 max-[360px]:w-8 max-[360px]:rounded-lg"
          aria-label="Open sidebar"
        >
          <Menu
            size={18}
            className="text-white max-[360px]:h-4 max-[360px]:w-4"
          />
        </button>

        <div
          ref={searchRootRef}
          className="relative z-[10000] min-w-[118px] flex-[1_1_auto] lg:max-w-[460px] 2xl:max-w-[560px]"
        >
          <div
            className={[
              "relative flex h-8.5 sm:h-9 2xl:h-10 min-w-0 items-center rounded-xl border bg-sibs-surface transition-all duration-150",
              showSearchPanel
                ? "border-sibs-orange bg-white ring-2 ring-sibs-orange/10"
                : "border-transparent hover:border-sibs-orange/40 focus-within:border-sibs-orange focus-within:bg-white focus-within:ring-2 focus-within:ring-sibs-orange/10",
            ].join(" ")}
          >
            <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 2xl:h-4 2xl:w-4 text-sibs-faint" />

            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(-1);
                setSearchOpen(true);
              }}
              onFocus={() => {
                setSearchOpen(true);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={
                compactSearch
                  ? "Search..."
                  : "Search employees, JD, positions, accounts, or modules (Ctrl+K)"
              }
              autoComplete="off"
              role="combobox"
              aria-label="Global HRIS search"
              aria-expanded={showSearchPanel}
              aria-controls="header-global-search-results"
              aria-activedescendant={
                showSearchPanel && activeIndex >= 0 && activeIndex < displayedResults.length
                  ? `header-search-result-${activeIndex}`
                  : undefined
              }
              className="h-full min-w-0 flex-1 bg-transparent pl-9 pr-14 sibs-text-xs font-semibold text-sibs-navy outline-none placeholder:font-medium placeholder:text-sibs-faint sm:pr-16"
            />

            <div className="absolute right-2 flex items-center gap-1">
              {employeeLoading ? (
                <span className="flex h-5 w-5 items-center justify-center text-sibs-orange" title="Searching directory...">
                  <Loader2 className="h-3.5 w-3.5 2xl:h-4 2xl:w-4 animate-spin" />
                </span>
              ) : null}

              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setActiveCategory("all");
                    setRecordSearch(EMPTY_SEARCH);
                    setSearchOpen(true);
                    searchInputRef.current?.focus();
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-sibs-faint transition hover:bg-sibs-surface-subtle hover:text-sibs-navy"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          {showSearchPanel ? (
            <div
              id="header-global-search-results"
              role="listbox"
              ref={searchResultsRef}
              className="fixed inset-x-3 top-[110px] sm:top-[70px] z-[9999] max-h-[80vh] overflow-hidden rounded-2xl border border-sibs-border-subtle bg-white p-3 shadow-2xl lg:absolute lg:inset-auto lg:left-0 lg:top-[calc(100%+10px)] lg:max-h-[540px] lg:w-[560px] lg:p-3.5 lg:shadow-2xl"
            >
              {isQueryEmpty ? (
                <div className="space-y-4 max-h-[calc(100dvh-130px)] overflow-y-auto thin-scroll sm:max-h-[75vh] lg:max-h-[500px]">
                  {employeeSearchAllowed && recentProfiles.length > 0 ? (
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-sibs-muted">
                          Recently Viewed Profiles
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            clearRecentProfilesFromStorage(scope);
                            setRecentProfiles([]);
                          }}
                          className="text-[10px] font-bold text-sibs-orange hover:underline"
                        >
                          Clear
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {recentProfiles.map((prof) => (
                          <div
                            key={prof.sibsId}
                            className="group flex items-center justify-between gap-2 rounded-xl border border-sibs-border bg-sibs-surface p-2 transition hover:border-sibs-orange/40 hover:bg-sibs-cream-subtle"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                selectSearchResult({
                                  type: "employee",
                                  sibsId: prof.sibsId,
                                  label: prof.label,
                                  initials: prof.initials,
                                  details: prof.details,
                                });
                              }}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-sibs-border-subtle bg-white text-[10px] font-black text-sibs-navy">
                                {prof.initials}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-extrabold text-sibs-navy group-hover:text-sibs-orange">
                                  {prof.label}
                                </span>
                                <span className="block truncate text-[9.5px] text-sibs-muted">
                                  {prof.sibsId}
                                </span>
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const updated = removeRecentProfileFromStorage(prof.sibsId, scope);
                                setRecentProfiles(updated);
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-sibs-faint transition hover:bg-white hover:text-sibs-navy"
                              aria-label={`Remove ${prof.label}`}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {recentSearches.length > 0 ? (
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-sibs-muted">
                          Recent Searches
                        </span>
                        <button
                          type="button"
                          onClick={handleClearAllRecent}
                          className="text-[10px] font-bold text-sibs-orange hover:underline"
                        >
                          Clear All
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {recentSearches.map((term) => (
                          <span
                            key={term}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sibs-border bg-sibs-surface px-2.5 py-1 text-xs font-bold text-sibs-navy transition hover:bg-sibs-surface-subtle"
                          >
                            <button
                              type="button"
                              onClick={() => handleRecentSearchClick(term)}
                              className="hover:underline"
                            >
                              {term}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleRemoveRecent(term, e)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-sibs-faint transition hover:bg-white hover:text-sibs-navy"
                              aria-label={`Remove ${term}`}
                            >
                              <X size={14} />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {QUICK_SEARCH_CATEGORIES.some(cat => allowedPaths.has(cat.path)) ? <div>
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-wider text-sibs-muted">
                        Popular Quick Categories
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {QUICK_SEARCH_CATEGORIES.filter(cat => allowedPaths.has(cat.path)).map((cat) => {
                        const Icon = cat.icon;
                        return (
                          <button
                            key={cat.label}
                            type="button"
                            onClick={() => {
                              navigate(cat.path);
                              setSearchOpen(false);
                            }}
                            className="flex flex-col items-center gap-1.5 rounded-xl border border-sibs-border bg-sibs-surface p-2.5 text-center transition hover:-translate-y-0.5 hover:border-sibs-orange/40 hover:bg-sibs-cream-subtle hover:shadow-sm sm:p-3"
                          >
                            <div className={`flex h-8 w-8 items-center justify-center rounded-xl border sm:h-9 sm:w-9 ${cat.color}`}>
                              <Icon size={17} />
                            </div>
                            <span className="text-[11px] font-extrabold text-sibs-navy">
                              {cat.label}
                            </span>
                            <span className="line-clamp-1 text-[9px] font-semibold text-sibs-muted">
                              {cat.description}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div> : <p className="px-2 py-4 text-xs text-sibs-muted">Search for any available HRIS page.</p>}
                </div>
              ) : (
                <div className="thin-scroll max-h-[500px] overflow-y-auto py-1">
                  <div className="mb-2 flex items-center gap-1.5 overflow-x-auto border-b border-sibs-border pb-2">
                    {categories.map(category => (
                      <button key={category} type="button"
                        onClick={() => { setActiveCategory(category); setActiveIndex(0); searchInputRef.current?.focus(); }}
                        className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition ${effectiveCategory === category ? "bg-sibs-navy text-white shadow-xs" : "bg-sibs-surface text-sibs-muted hover:bg-sibs-border-subtle"}`}>
                        {CATEGORY_LABELS[category]} ({resultsByCategory[category].length})
                      </button>
                    ))}
                  </div>

                  {displayedResults.length > 0 ? (
                    <div className="divide-y divide-sibs-border">
                      {displayedResults.map((item, index) => (
                        <SearchResultButton
                          key={item.type === "employee" ? `emp-${item.sibsId}` : `${item.type}-${item.path}`}
                          item={item}
                          index={index}
                          active={activeIndex === index}
                          query={query}
                          onHover={setActiveIndex}
                          onSelect={selectSearchResult}
                        />
                      ))}
                    </div>
                  ) : null}

                  {employeeSearchAllowed && query.trim().length === 1 ? (
                    <div className="mx-3 my-2 flex items-center gap-2 rounded-lg bg-sibs-surface px-3 py-2 text-[10px] font-semibold text-sibs-muted">
                      <UserRound className="h-3.5 w-3.5 text-sibs-primary-1" />
                      Type one more character to search employees.
                    </div>
                  ) : null}

                  {categoryLoading && <div role="status" className="flex items-center justify-center gap-2 py-4 text-xs text-sibs-muted"><Loader2 className="h-4 w-4 animate-spin text-sibs-orange" /> Searching HRIS records...</div>}
                  {categoryFailures.length > 0 && <div role="status" className="mx-2 my-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-800">Unable to search {categoryFailures.map(category => CATEGORY_LABELS[category]).join(", ")}. Other results remain available. Edit your search or reopen to retry.</div>}
                  {noResults ? (
                    <div className="px-5 py-8 text-center">
                      <Search className="mx-auto h-6 w-6 text-sibs-faint" />
                      <p className="mt-2 text-xs font-extrabold text-sibs-secondary">
                        No matching result
                      </p>
                      <p className="mt-1 text-[10px] leading-relaxed text-sibs-muted">
                        Try a module, employee name, SiBS ID, job description, position, or account.
                      </p>
                    </div>
                  ) : null}
                </div>
              )}

              <div className="mt-2 hidden items-center justify-between border-t border-sibs-border bg-sibs-surface px-3 py-2 text-[9px] font-semibold text-sibs-muted sm:flex">
                <span>↑ ↓ Navigate</span>
                <span>Enter Open</span>
                <span>Ctrl + K Focus</span>
                <span>Esc Close</span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5 2xl:gap-3">
          {/* A real clock is informational; SiBS Calendar has its own action. */}
          <div
            className="hidden min-w-0 items-center gap-2 rounded-xl border border-sibs-border-subtle bg-white px-3 py-1.5 xl:flex"
            aria-label="Current Philippine date and time"
            title="Philippine Standard Time (UTC+8)"
          >
            <Clock className="h-4 w-4 shrink-0 text-sibs-orange" aria-hidden="true" />
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="whitespace-nowrap text-[10px] font-semibold text-sibs-muted"><ManilaClockText field="date" fallback="Loading date..." /></span>
              <span className="whitespace-nowrap text-[12px] font-extrabold tabular-nums text-sibs-navy">
                <time><ManilaClockText field="time" fallback="--:--:--" /></time>
                <span className="ml-1.5 text-[9px] font-bold text-sibs-muted">PHT</span>
              </span>
            </div>
          </div>

          {/* Keep the tablet action compact without squeezing the search bar. */}
          <button
            type="button"
            onClick={() => setCalendarOpen(true)}
            className="group hidden h-9 shrink-0 items-center gap-2 rounded-xl border border-sibs-border-subtle bg-white px-2.5 text-[11px] font-bold text-sibs-navy transition hover:border-sibs-orange/40 hover:bg-sibs-cream-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sibs-orange sm:inline-flex xl:hidden"
            aria-label="Open SiBS Calendar, powered by Google Calendar"
            title="SiBS Calendar · Powered by Google Calendar · Philippine Standard Time"
          >
            <CalendarDays className="h-4 w-4 shrink-0 text-sibs-orange" aria-hidden="true" />
            <span className="whitespace-nowrap tabular-nums"><ManilaClockText field="time" fallback="--:--" /></span>
            <span className="hidden text-[9px] font-extrabold text-sibs-muted lg:inline">PHT</span>
          </button>

          <button
            type="button"
            onClick={() => setCalendarOpen(true)}
            className="group hidden h-9 shrink-0 items-center gap-1.5 rounded-xl border border-sibs-orange/25 bg-sibs-cream-subtle px-3 text-[11px] font-extrabold text-sibs-navy transition hover:border-sibs-orange/50 hover:bg-sibs-orange/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sibs-orange xl:inline-flex 2xl:h-10"
            aria-label="Open SiBS Calendar, powered by Google Calendar"
          >
            <CalendarDays className="h-4 w-4 text-sibs-orange" aria-hidden="true" />
            <span className="whitespace-nowrap">SiBS Calendar</span>
            <ChevronRight className="h-3.5 w-3.5 text-sibs-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button>

          <div className="hidden h-5 w-px bg-sibs-border-subtle xl:block 2xl:h-6" />

          <NotificationDropdown />

          <div className="hidden h-5 2xl:h-6 w-px bg-sibs-border-subtle sm:block" />

          <div className="relative z-[9999] min-w-0 shrink-0">
            {loading || !user ? (
              <>
                <div className="h-10 w-10 animate-pulse rounded-full bg-gray-200 sm:hidden" />
                <div className="hidden h-10 w-52 animate-pulse rounded bg-gray-200 sm:block" />
              </>
            ) : (
              <UserDropdown
                avatar={avatar}
                profilePictureUrl={profilePictureUrl}
                formattedName={formattedName}
                email={user.email}
                mobileCompact
              />
            )}
          </div>
        </div>
      </div>

      {/* Integrated mobile status bar: seamlessly harmonized with the header without an isolated card box */}
      <div className="flex w-full min-w-0 shrink-0 items-center justify-between gap-1.5 border-t border-sibs-border-subtle/70 pt-1.5 pb-1 sm:hidden">
        <div className="flex min-w-0 items-center gap-1.5 min-[380px]:gap-2" aria-label="Current Philippine date and time">
          <div className="flex shrink-0 items-center gap-1">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-sibs-orange" aria-hidden="true" />
            <span className="whitespace-nowrap text-[10.5px] font-semibold text-sibs-muted">
              <ManilaClockText field="mobileDate" fallback="Loading date..." />
            </span>
          </div>
          <span className="text-sibs-border-subtle select-none text-[11px]" aria-hidden="true">•</span>
          <div className="flex shrink-0 items-center gap-1">
            <Clock className="h-3.5 w-3.5 shrink-0 text-sibs-orange" aria-hidden="true" />
            <time className="whitespace-nowrap text-[12px] font-extrabold tabular-nums text-sibs-navy">
              <ManilaClockText field="time" fallback="--:--:--" />
            </time>
            <span className="rounded border border-sibs-border-subtle bg-white px-1 py-0.5 text-[8.5px] font-extrabold leading-none text-sibs-muted">PHT</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCalendarOpen(true)}
          className="group inline-flex shrink-0 items-center gap-1 rounded-lg border border-sibs-orange/30 bg-sibs-cream-subtle px-2 py-1 text-[10.5px] font-extrabold text-sibs-navy transition hover:border-sibs-orange/60 hover:bg-sibs-orange/15 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sibs-orange"
          aria-label="Open SiBS Calendar, powered by Google Calendar"
        >
          <CalendarDays className="h-3.5 w-3.5 shrink-0 text-sibs-orange" aria-hidden="true" />
          <span><span className="hidden min-[360px]:inline">SiBS </span>Calendar</span>
          <ChevronRight className="h-3 w-3 shrink-0 text-sibs-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </button>
      </div>

      <HeaderCalendarModal
        open={calendarOpen}
        user={user}
        onClose={closeCalendar}
        onSyncComplete={handleCalendarSyncComplete}
      />
    </header>
  );
}

export default function Header({ persistent = false }) {
  const persistentHeaderActive = usePersistentHeader();
  const { pathname } = useLocation();
  const { user } = useUser() || {};
  const showHrSettingsTabs =
    !persistent && canViewHrSettingsGroups(user) && Boolean(getHrSettingsGroup(pathname));

  const hrSettingsTabs = showHrSettingsTabs ? (
    <div className="bg-sibs-tertiary-10 px-4 pt-4 sm:px-6 lg:px-7">
      <div className="mx-auto w-full max-w-[1700px]">
        <RecruitmentSettingsTabs activeTab={null} />
      </div>
    </div>
  ) : null;

  /*
   * Authenticated pages historically render <Header /> themselves.
   * AppShell now owns one persistent Header instance so route changes do not
   * remount the clock, profile, search, notification, or calendar state.
   * Keep a height-matched spacer in each page so existing page layouts retain
   * the exact same vertical sizing without rendering a second Header.
   */
  if (persistentHeaderActive && !persistent) {
    return (
      <>
        <div
          className="h-[98px] shrink-0 sm:h-[74px] 2xl:h-[86px]"
          aria-hidden="true"
          data-sibs-header-spacer="true"
        />
        {hrSettingsTabs}
      </>
    );
  }

  return (
    <>
      <HeaderContent key={globalSearchScope(user)} />
      {hrSettingsTabs}
    </>
  );
}

import { Link, useLocation, useNavigate } from "react-router-dom";
import SidebarSnowfall from "./SidebarSnowfall";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion as framerMotion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleUser,
  ClipboardCheck,
  ClipboardList,
  Clock,
  DollarSign,
  FileClock,
  FileCog,
  FileText,
  FolderOpen,
  FolderLock,
  Headset,
  IdCard,
  HeartHandshake,
  Gift,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  ExternalLink,
  LayoutDashboard,
  MapPin,
  Menu,
  PieChart,
  Table2,
  TrendingDown,
  UserCog,
  UserRoundMinus,
  UserRoundPlus,
  Users,
  X,
} from "lucide-react";

import { useUser } from "../../services/context/UserContext";
import { useChat } from "../../services/context/ChatContext";
import { useHeader } from "../../services/context/HeaderContext";
import { useSidebarNotifications } from "../../services/context/SidebarNotificationContext";
import { getApprovalRequestsByModule } from "../../lib/axios/getApprovalRequest";
import { getJobDescriptions } from "../../lib/axios/getJobDescription";
import { getJobDescriptionApprovalUsers } from "../../lib/axios/getJobDescriptionApprovalSettings";
import { getHiringNeedsApprovalUsers } from "../../lib/axios/getHiringNeedsApprovalSettings";
import { getAvailablePositionApprovalUsers } from "../../lib/axios/getAvailablePositionApprovalSettings";
import { getHiringNeeds } from "../../lib/axios/getHiringNeeds";
import { getAvailablePositions } from "../../lib/axios/getAvailablePosition";
import { getApplicantLeads } from "../../lib/axios/getApplicantLeads";
import { hasApplicantLeadsPermission } from "../../lib/utils/applicantLeads/applicantLeadAccess";
import { getActiveCandidatePipelineCount } from "../../lib/axios/getCandidatePipeline";
import { getChatHelpdeskSupportAccess } from "../../lib/axios/sibsChat";
import { socket } from "../../lib/axios/socket";
import { useTalentPool } from "../../services/context/TalentPoolContext";
import {
  filterTalentPoolCandidatesForTab,
  TALENT_POOL_TABS,
} from "../../lib/utils/talentPool/talentPoolTabs";
import { isHiringNeedUnlinkedFromJd } from "../../lib/utils/hiringNeeds/hiringNeedsHelpers";
import { buildSidebarBadgeText } from "../../lib/utils/sidebarNotifications";
import useApprovalRuleRevision from "../../hooks/useApprovalRuleRevision";
import useOfferApproverAccess from "../../hooks/useOfferApproverAccess";
import api from "../../lib/axios/api-template";
import {
  getVisibleSidebarGroups,
  hasSidebarGroupAttention,
  isSidebarGroupActive,
} from "../../lib/utils/sidebarNavigation";
import {
  DASHBOARD_ACCESS,
  getDefaultDashboardPath,
  isEmployeeAllowedPath,
} from "../../config/accessControl";

const APPROVAL_MODULES = [
  "Attrition",
  "Job Description",
  "Hiring Needs",
  "Available Positions",
];

const APPROVAL_NOTIFICATION_TYPES_BY_MODULE = {
  Attrition: ["Resignation", "Attrition"],
  "Job Description": ["Job Description"],
  "Hiring Needs": ["Hiring Needs"],
  "Available Positions": ["Available Position"],
};

const sidebarBadgeToneClass = {
  info: "bg-sibs-tertiary-2 text-slate-200",
  action: "bg-sibs-primary-2 text-white",
  urgent: "bg-red-500 text-white",
  warning: "bg-amber-500 text-white",
};

// Reuse the synchronized SiBS Chat case statuses rather than creating extra
// Helpdesk polling requests. A sidebar badge means ACTIVE CASES (not unread
// messages): Open, In Progress, and Pending are counted; Closed/Resolved and
// empty composer drafts are excluded. Keep this in a child component so chat
// refreshes do not re-render the entire HRIS sidebar.
const ACTIVE_HELPDESK_CASE_STATUSES = new Set(["OPEN", "IN_PROGRESS", "PENDING"]);

function HelpdeskOpenCaseBadge({ category, isActive, variant = "expanded" }) {
  const chat = useChat();
  const conversations = chat?.conversations;
  const activeCount = useMemo(() => {
    if (!Array.isArray(conversations)) return 0;
    const counted = new Set();
    return conversations.reduce((total, conversation) => {
      const isHelpdesk =
        conversation?.isHelpdesk ||
        String(conversation?.conversationType || "").toUpperCase() === "HELPDESK";
      if (!isHelpdesk || String(conversation?.helpdeskCategory || "").toUpperCase() !== category) {
        return total;
      }
      // Only the first message creates a case. Ignore draft conversations and
      // closed tickets even if they contain unread messages.
      const caseId = String(conversation?.caseCode || "").trim();
      const status = String(conversation?.caseStatus || "").trim().toUpperCase();
      if (!caseId || !ACTIVE_HELPDESK_CASE_STATUSES.has(status)) return total;
      const uniqueCase = String(conversation?.caseId || caseId);
      if (counted.has(uniqueCase)) return total;
      counted.add(uniqueCase);
      return total + 1;
    }, 0);
  }, [conversations, category]);

  if (activeCount <= 0) return null;

  const label = `${activeCount} ${category === "IT" ? "IT Support" : "TA/HR Concerns"} case${activeCount === 1 ? "" : "s"} not yet closed`;
  const text = activeCount > 99 ? "99+" : String(activeCount);
  if (variant === "collapsed") {
    return (
      <span
        aria-label={label}
        title={label}
        className={`absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-heading text-[8px] font-bold leading-none ring-2 ring-sibs-primary-1 shadow-sm ${
          isActive ? "bg-white text-sibs-primary-2" : "bg-sibs-orange text-white"
        }`}
      >
        {text}
      </span>
    );
  }
  return (
    <span
      aria-label={label}
      title={label}
      className={`inline-flex h-5 shrink-0 items-center justify-center rounded px-1.5 sibs-text-micro font-bold leading-none transition-all duration-300 ${
        isActive ? "bg-white text-sibs-primary-2" : "bg-sibs-orange text-white"
      }`}
    >
      {text}
    </span>
  );
}

const APPROVAL_MODULE_ACCESS = {
  Attrition: [1, 2, 3, 4, 5, 6, 7, 10],
};

const APPROVAL_SETTINGS_API_BY_MODULE = {
  "Job Description": getJobDescriptionApprovalUsers,
  "Hiring Needs": getHiringNeedsApprovalUsers,
  "Available Positions": getAvailablePositionApprovalUsers,
};

const HIRING_NEEDS_ACCESS = [1, 2, 3, 5, 6, 7, 10];
const AVAILABLE_POSITIONS_ACCESS = [1, 2, 3, 7];

const MotionDiv = framerMotion.div;
const MotionSpan = framerMotion.span;

function normalizeSibsId(value = "") {
  return String(value ?? "")
    .trim()
    .replace(/^SIBS[-_ ]?/i, "");
}

function normalizeRole(value = "") {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function isAvailablePositionUnlinkedFromJd(position = {}) {
  const raw = position?.raw || {};
  const status = String(
    position.jdLinkStatus ||
      position.jd_link_status ||
      raw.jdLinkStatus ||
      raw.jd_link_status ||
      "",
  )
    .trim()
    .toLowerCase();

  return [
    "unlinked from jd",
    "unlinked from job description",
    "unlinked from job descriptions",
    "unlinked",
  ].includes(status);
}

function getRawAdminAccess(user = {}) {
  const access = Number(
    user?.adminAccess ??
      user?.admin_access ??
      user?.access ??
      user?.gy_user_access ??
      user?.gyUserAccess ??
      0,
  );

  return Number.isFinite(access) ? access : 0;
}

function getAdminAccess(user = {}) {
  const access = getRawAdminAccess(user);

  // Team Leaders (8) and WFM (9) keep Manager-compatible visibility for
  // existing modules. Dashboard selection uses the raw access value.
  if (access === 8 || access === 9) return 5;

  return access;
}

function getCurrentUserSibsId(user = {}) {
  return normalizeSibsId(
    user?.sibsId ||
      user?.sibs_id ||
      user?.employeeSibsId ||
      user?.employee_sibs_id ||
      user?.gy_emp_code ||
      user?.gy_user_code ||
      user?.userCode ||
      user?.user_code ||
      user?.employeeCode ||
      user?.employee_code ||
      user?.username ||
      "",
  );
}

function getApprovalSettingsRows(responseData) {
  const rows =
    responseData?.data?.users ||
    responseData?.data?.rows ||
    responseData?.data ||
    responseData?.users ||
    responseData?.rows ||
    responseData ||
    [];

  return Array.isArray(rows) ? rows : [];
}

function getApprovalSettingsSibsId(row = {}) {
  return normalizeSibsId(
    row?.sibsId ||
      row?.sibs_id ||
      row?.employeeSibsId ||
      row?.employee_sibs_id ||
      row?.gy_emp_code ||
      row?.gy_user_code ||
      row?.userCode ||
      row?.user_code ||
      row?.username ||
      "",
  );
}

async function canCountApprovalModuleForUser(moduleName, user) {
  if (!user) return false;

  if (moduleName === "Attrition") {
    const allowedUsers = APPROVAL_MODULE_ACCESS.Attrition || [];
    return allowedUsers.includes(getAdminAccess(user));
  }

  const getApprovalUsers = APPROVAL_SETTINGS_API_BY_MODULE[moduleName];

  if (!getApprovalUsers) return false;

  const currentUserSibsId = getCurrentUserSibsId(user);

  if (!currentUserSibsId) return false;

  try {
    const result = await getApprovalUsers();
    const rows = getApprovalSettingsRows(result);

    return rows.some((row) => {
      return (
        getApprovalSettingsSibsId(row).toLowerCase() ===
        currentUserSibsId.toLowerCase()
      );
    });
  } catch (error) {
    console.error(`Sidebar ${moduleName} approval access error:`, error);
    return false;
  }
}

function getApprovalApiModuleName(moduleName = "") {
  return moduleName === "Available Positions"
    ? "Available Position"
    : moduleName;
}

function normalizeApprovalNotificationStatus(value) {
  const cleanValue = String(value || "")
    .trim()
    .toLowerCase();

  if (cleanValue === "approved") return "Approved";
  if (cleanValue === "for review") return "For Review";
  if (cleanValue === "rejected") return "Rejected";
  if (cleanValue === "declined") return "Rejected";
  if (cleanValue === "retained") return "Rejected";
  if (cleanValue === "pending") return "Pending";

  return "Pending";
}

function normalizeJobDescriptionStatus(value) {
  const cleanValue = String(value || "").trim();

  if (cleanValue === "New JD") return "New Job Description";
  if (cleanValue === "Archived JD") return "Archived";

  return cleanValue || "New Job Description";
}

function getJobDescriptionStatus(item = {}) {
  const raw = item.raw || {};

  return normalizeJobDescriptionStatus(
    item.jdStatus ||
      item.jd_status ||
      raw.jdStatus ||
      raw.jd_status ||
      item.status ||
      raw.status,
  );
}

function getApprovalNotificationStatus(item = {}) {
  const raw = item.raw || {};

  return normalizeApprovalNotificationStatus(
    item.status ||
      item.recruitmentSettingsStatus ||
      item.recruitment_settings_status ||
      item.updateHeadcountStatus ||
      item.update_headcount_status ||
      raw.status ||
      raw.recruitmentSettingsStatus ||
      raw.recruitment_settings_status ||
      raw.updateHeadcountStatus ||
      raw.update_headcount_status ||
      "",
  );
}

function getApprovalNotificationKey(moduleName, item = {}) {
  return [
    moduleName,
    item.source || item.module || "approval",
    item.rawId || item.raw_id || item.id || "",
    item.type || item.requestType || item.request_type || "",
  ].join("::");
}

function countApprovalNotificationData(moduleName, data = []) {
  const uniqueItems = new Map();

  data.forEach((item) => {
    const key = getApprovalNotificationKey(moduleName, item);

    if (!uniqueItems.has(key)) {
      uniqueItems.set(key, item);
    }
  });

  return Array.from(uniqueItems.values()).filter((item) => {
    const status = getApprovalNotificationStatus(item);

    return status === "Pending" || status === "For Review";
  }).length;
}

async function getApprovalNotificationCountByModule(moduleName) {
  if (moduleName === "Job Description") {
    const result = await getJobDescriptions({
      page: 1,
      limit: 500,
      search: "",
      status: "",
    });

    if (!result?.success || !Array.isArray(result.data)) {
      return 0;
    }

    return result.data.filter(
      (item) => getJobDescriptionStatus(item) === "For Approval",
    ).length;
  }

  const types = APPROVAL_NOTIFICATION_TYPES_BY_MODULE[moduleName] || [""];

  const results = await Promise.allSettled(
    types.map((type) =>
      getApprovalRequestsByModule(getApprovalApiModuleName(moduleName), {
        page: 1,
        limit: 500,
        search: "",
        status: "",
        type,
      }),
    ),
  );

  const fulfilledResults = results
    .filter((item) => item.status === "fulfilled")
    .map((item) => item.value)
    .filter((result) => result?.success);

  const mergedData = fulfilledResults.flatMap((result) =>
    Array.isArray(result?.data) ? result.data : [],
  );

  if (mergedData.length > 0) {
    return countApprovalNotificationData(moduleName, mergedData);
  }

  return fulfilledResults.reduce((sum, result) => {
    const counts = result?.counts || {};

    return sum + Number(counts.pending || 0) + Number(counts.forReview || 0);
  }, 0);
}

function SibsLogo({ collapsed = false, isMobile = false }) {
  const showText = !collapsed || isMobile;

  return (
    <div className="flex min-w-0 select-none items-center">
      <MotionDiv
        whileHover={{ rotate: -3, scale: 1.05 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] shadow-[0_8px_20px_rgba(0,25,55,0.25)] 2xl:h-11 2xl:w-11 2xl:rounded-[15px]"
      >
        <img
          src="/sibs-hris-icon-192.png"
          alt="SiBS HRIS logo"
          width={44}
          height={44}
          draggable={false}
          className="block h-full w-full rounded-[13px] object-contain 2xl:rounded-[15px]"
        />
        {/* Ticketing-style floating accent: small, anchored to the icon's upper right.
            Follow the existing 6s SiBS white/orange wordmark color cycle. */}
        <MotionSpan
          aria-hidden="true"
          className="pointer-events-none absolute -right-1 -top-1 z-10 h-3 w-3 rounded-full border-2 border-sibs-primary-1 2xl:h-3.5 2xl:w-3.5"
          animate={{
            // Subtle clockwise floating motion, staying above the icon.
            x: [0, 2, 0, -2, 0],
            y: [-1, 0, 1, 0, -1],
            scale: [1, 1.06, 1.1, 1.06, 1],
            backgroundColor: [
              "rgb(255, 255, 255)",
              "rgb(255, 175, 133)",
              "var(--color-sibs-orange)",
              "rgb(255, 175, 133)",
              "rgb(255, 255, 255)",
            ],
            boxShadow: [
              "0 0 5px rgba(255,255,255,0.45)",
              "0 0 7px rgba(255,175,133,0.55)",
              "0 0 9px rgba(255,110,48,0.65)",
              "0 0 7px rgba(255,175,133,0.55)",
              "0 0 5px rgba(255,255,255,0.45)",
            ],
          }}
          transition={{
            duration: 6,
            repeat: Infinity,
            ease: "easeInOut",
            times: [0, 0.25, 0.5, 0.75, 1],
          }}
        />
      </MotionDiv>

      <div
        className={`min-w-0 leading-none overflow-hidden whitespace-nowrap transition-all duration-300 ${
          showText
            ? "max-w-[150px] 2xl:max-w-[170px] opacity-100 ml-2.5"
            : "max-w-0 opacity-0 pointer-events-none ml-0"
        }`}
      >
        <div className="flex min-w-0 items-baseline whitespace-nowrap">
          <MotionSpan
            className="text-[18px] 2xl:text-[20px] font-bold tracking-[-0.035em]"
            animate={{
              color: [
                "rgb(255, 255, 255)",
                "var(--color-sibs-orange)",
                "rgb(255, 255, 255)",
              ],
            }}
            transition={{
              duration: 6,
              repeat: Infinity,
              ease: "easeInOut",
              times: [0, 0.5, 1],
            }}
          >
            SiBS&nbsp;
          </MotionSpan>

          <MotionSpan
            className="text-[18px] 2xl:text-[20px] font-bold tracking-[-0.035em]"
            animate={{
              color: [
                "var(--color-sibs-orange)",
                "rgb(255, 255, 255)",
                "var(--color-sibs-orange)",
              ],
            }}
            transition={{
              duration: 6,
              repeat: Infinity,
              ease: "easeInOut",
              times: [0, 0.5, 1],
            }}
          >
            HRIS
          </MotionSpan>
        </div>

        <p className="mt-0.5 text-[7.5px] 2xl:text-[8.5px] font-semibold uppercase tracking-[0.08em] 2xl:tracking-[0.1em] text-slate-300/80">
          Human Resource System
        </p>
      </div>
    </div>
  );
}

export default function Sidebar() {
  const { user, loading, isSwitchingRole = false } = useUser() || {};
  const [helpdeskSupportCategories, setHelpdeskSupportCategories] = useState([]);
  const helpdeskUserSibsId = getCurrentUserSibsId(user);
  const helpdeskEmployeeView = normalizeRole(user?.role) === "employee";

  // Hide support-only links until the authenticated server roster confirms
  // membership. The same authority is enforced on the pages and chat APIs.
  useEffect(() => {
    if (!helpdeskUserSibsId) {
      setHelpdeskSupportCategories([]);
      return undefined;
    }
    const controller = new AbortController();
    setHelpdeskSupportCategories([]);
    getChatHelpdeskSupportAccess({ signal: controller.signal })
      .then((categories) => {
        if (!controller.signal.aborted) setHelpdeskSupportCategories(categories);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHelpdeskSupportCategories([]);
      });
    return () => controller.abort();
  }, [helpdeskUserSibsId, helpdeskEmployeeView]);
  const sidebarNotifications = useSidebarNotifications();
  const getNotification = sidebarNotifications?.getNotification;
  const setSidebarNotification = sidebarNotifications?.setSidebarNotification;
  const { candidateList: talentPoolCandidates = [] } = useTalentPool();

  const location = useLocation();
  const pathname = location.pathname;
  const navigate = useNavigate();

  const ADMIN_ROLES = useMemo(
    () => [
      "admin",
      "ta",
      "hr",
      "hr_admin",
      "hradmin",
      "finance",
      "manager",
      "wfm",
      "som",
      "executive",
      "super_admin",
      "superadmin",
      "super_administrator",
    ],
    [],
  );

  const [mounted, setMounted] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [workspaceSelection, setWorkspaceSelection] = useState(null);
  const activeCandidateCountRef = useRef(null);
  const [flyoutGroupId, setFlyoutGroupId] = useState(null);
  const [flyoutPosition, setFlyoutPosition] = useState({ top: 96 });
  const flyoutRef = useRef(null);
  const sidebarRef = useRef(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 1024 : false,
  );
  const { mobileSidebarOpen, setMobileSidebarOpen } = useHeader();
  const [localMobileOpen, setLocalMobileOpen] = useState(false);
  const mobileOpen =
    mobileSidebarOpen !== undefined ? mobileSidebarOpen : localMobileOpen;
  const setMobileOpen = setMobileSidebarOpen || setLocalMobileOpen;

  const [, setApprovalRequestNotificationCount] = useState(0);
  const jdApprovalRuleRevision = useApprovalRuleRevision("jobDescription");
  const hiringNeedsApprovalRuleRevision =
    useApprovalRuleRevision("hiringNeeds");
  const availablePositionApprovalRuleRevision =
    useApprovalRuleRevision("availablePositions");

  const talentPoolNewApplicantCount = useMemo(
    () =>
      filterTalentPoolCandidatesForTab(
        talentPoolCandidates,
        TALENT_POOL_TABS.NEW_APPLICANT,
      ).length,
    [talentPoolCandidates],
  );

  useEffect(() => {
    if (!mounted || loading) return;

    if (!user) {
      setSidebarNotification?.("talentPoolNewApplicant", null);
      return;
    }

    setSidebarNotification?.(
      "talentPoolNewApplicant",
      talentPoolNewApplicantCount > 0
        ? {
            count: talentPoolNewApplicantCount,
            title: `${talentPoolNewApplicantCount} new Talent Pool applicant${
              talentPoolNewApplicantCount === 1 ? "" : "s"
            }`,
            tone: "action",
          }
        : null,
    );
  }, [
    mounted,
    loading,
    user,
    talentPoolNewApplicantCount,
    setSidebarNotification,
  ]);

  // This is an ACTIVE RECORD count, not a new/unread notification.
  // Read only COUNT(*) from HRIS: the full candidate list/offer history can be
  // large, and the sidebar is mounted even on unrelated dashboard pages.
  const candidatePipelineAccess =
    !loading &&
    Boolean(user) &&
    normalizeRole(user?.role) !== "employee" &&
    [1, 2, 3, 6, 7].includes(getAdminAccess(user));
  const candidatePipelineUserId = getCurrentUserSibsId(user);

  useEffect(() => {
    if (!candidatePipelineAccess) {
      activeCandidateCountRef.current = null;
      setSidebarNotification?.("candidatePipelineActive", null);
      return undefined;
    }

    let disposed = false;
    let requestRevision = 0;

    const refreshCount = async () => {
      const revision = ++requestRevision;
      try {
        const result = await getActiveCandidatePipelineCount();
        if (disposed || revision !== requestRevision || !result?.success)
          return;

        const count = Number(result.activeCandidates);
        if (!Number.isSafeInteger(count) || count < 0) return;
        if (activeCandidateCountRef.current === count) return;
        activeCandidateCountRef.current = count;

        setSidebarNotification?.(
          "candidatePipelineActive",
          count > 0
            ? {
                count,
                tone: "action",
                title: `${count} active candidate${count === 1 ? "" : "s"} in Candidate Pipeline`,
              }
            : null,
        );
      } catch (error) {
        // Preserve the last successful count on transient network failures.
        console.warn(
          "Candidate Pipeline sidebar count unavailable:",
          error?.message,
        );
      }
    };

    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refreshCount();
    };
    const refreshOnVisibility = () => refreshIfVisible();
    const initialTimer = window.setTimeout(() => void refreshCount(), 0);
    const pollTimer = window.setInterval(refreshIfVisible, 20000);
    socket.on("candidate-pipeline:changed", refreshCount);
    socket.on("candidate-pipeline:stage-committed", refreshCount);
    window.addEventListener("ta-pipeline-candidates-updated", refreshCount);
    window.addEventListener("ta-talent-pool-updated", refreshCount);
    window.addEventListener("focus", refreshCount);
    document.addEventListener("visibilitychange", refreshOnVisibility);

    return () => {
      disposed = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(pollTimer);
      socket.off("candidate-pipeline:changed", refreshCount);
      socket.off("candidate-pipeline:stage-committed", refreshCount);
      window.removeEventListener(
        "ta-pipeline-candidates-updated",
        refreshCount,
      );
      window.removeEventListener("ta-talent-pool-updated", refreshCount);
      window.removeEventListener("focus", refreshCount);
      document.removeEventListener("visibilitychange", refreshOnVisibility);
    };
  }, [
    candidatePipelineAccess,
    candidatePipelineUserId,
    setSidebarNotification,
  ]);

  // The Applicant Leads endpoint is recruitment-only. Sidebar remains mounted
  // for Finance, OM, WFM, and employee accounts, which must never poll it.
  const canReadApplicantLeads = !loading && hasApplicantLeadsPermission(user);

  const loadApplicantLeadNotifications = useCallback(async () => {
    if (!canReadApplicantLeads) {
      setSidebarNotification?.("applicantLeadsNew", null);
      return;
    }

    try {
      const result = await getApplicantLeads();
      if (!result?.success) return;

      const newLeadCount = (result.data || []).filter(
        (lead) => String(lead?.status || "").trim() === "New Lead",
      ).length;

      setSidebarNotification?.(
        "applicantLeadsNew",
        newLeadCount > 0
          ? {
              count: newLeadCount,
              title: `${newLeadCount} new applicant lead${newLeadCount === 1 ? "" : "s"}`,
              tone: "action",
            }
          : null,
      );
    } catch (error) {
      console.error(
        "Failed to load Applicant Leads notification count:",
        error,
      );
    }
  }, [canReadApplicantLeads, setSidebarNotification]);

  const loadApprovalRequestNotifications = useCallback(async () => {
    try {
      const moduleAccessResults = await Promise.all(
        APPROVAL_MODULES.map(async (moduleName) => {
          const canCount = await canCountApprovalModuleForUser(
            moduleName,
            user,
          );

          return {
            moduleName,
            canCount,
          };
        }),
      );

      const accessibleApprovalModules = moduleAccessResults
        .filter((item) => item.canCount)
        .map((item) => item.moduleName);

      if (accessibleApprovalModules.length === 0) {
        setApprovalRequestNotificationCount(0);
        setSidebarNotification?.("jobDescriptionApprovals", null);
        setSidebarNotification?.("hiringNeedsApprovals", null);
        setSidebarNotification?.("availablePositionApprovals", null);
        setSidebarNotification?.("resignationApprovals", null);
        setSidebarNotification?.("hiringNeedsUnlinkedJd", null);
        setSidebarNotification?.("availablePositionsUnlinkedJd", null);
        setSidebarNotification?.("approvalRequests", null);
        return;
      }

      const moduleCounts = await Promise.all(
        accessibleApprovalModules.map((moduleName) =>
          getApprovalNotificationCountByModule(moduleName),
        ),
      );

      const moduleCountByName = accessibleApprovalModules.reduce(
        (countsByName, moduleName, index) => ({
          ...countsByName,
          [moduleName]: Number(moduleCounts[index] || 0),
        }),
        {},
      );
      const jobDescriptionPending = Number(
        moduleCountByName["Job Description"] || 0,
      );
      const hiringNeedsPending = Number(moduleCountByName["Hiring Needs"] || 0);
      const availablePositionsPending = Number(
        moduleCountByName["Available Positions"] || 0,
      );
      const resignationPending = Number(moduleCountByName.Attrition || 0);
      const centralApprovalPending = ["Attrition", "Job Description"].reduce(
        (sum, moduleName) => sum + Number(moduleCountByName[moduleName] || 0),
        0,
      );

      setApprovalRequestNotificationCount(centralApprovalPending);
      setSidebarNotification?.(
        "jobDescriptionApprovals",
        jobDescriptionPending > 0
          ? {
              name: "Job Description",
              count: jobDescriptionPending,
              tone: "urgent",
              title: `${jobDescriptionPending > 99 ? "99+" : jobDescriptionPending} job descriptions for approval`,
            }
          : null,
      );
      setSidebarNotification?.(
        "hiringNeedsApprovals",
        hiringNeedsPending > 0
          ? {
              name: "Hiring Needs Intake",
              count: hiringNeedsPending,
              tone: "urgent",
              title: `${hiringNeedsPending > 99 ? "99+" : hiringNeedsPending} hiring needs for approval`,
            }
          : null,
      );
      setSidebarNotification?.(
        "availablePositionApprovals",
        availablePositionsPending > 0
          ? {
              name: "Available Positions",
              count: availablePositionsPending,
              tone: "urgent",
              title: `${availablePositionsPending > 99 ? "99+" : availablePositionsPending} available positions for approval`,
            }
          : null,
      );
      setSidebarNotification?.(
        "resignationApprovals",
        resignationPending > 0
          ? {
              name: "Resignation Management",
              count: resignationPending,
              label: "NEW",
              tone: "urgent",
              title: `${resignationPending > 99 ? "99+" : resignationPending} resignation ${resignationPending === 1 ? "case" : "cases"} awaiting your approval`,
            }
          : null,
      );
      setSidebarNotification?.(
        "approvalRequests",
        centralApprovalPending > 0
          ? {
              name: "Approval Requests",
              count: centralApprovalPending,
              label: "PENDING",
              tone: "urgent",
              title: `${centralApprovalPending > 99 ? "99+" : centralApprovalPending} pending approval requests`,
            }
          : null,
      );
    } catch (error) {
      console.error("Sidebar approval request notification error:", error);
      setApprovalRequestNotificationCount(0);
      setSidebarNotification?.("jobDescriptionApprovals", null);
      setSidebarNotification?.("hiringNeedsApprovals", null);
      setSidebarNotification?.("availablePositionApprovals", null);
      setSidebarNotification?.("resignationApprovals", null);
      setSidebarNotification?.("approvalRequests", null);
    }
  }, [setSidebarNotification, user]);

  const loadUnlinkedJdNotifications = useCallback(async () => {
    const adminAccess = getAdminAccess(user);
    const canViewHiringNeeds = HIRING_NEEDS_ACCESS.includes(adminAccess);
    const canViewAvailablePositions =
      AVAILABLE_POSITIONS_ACCESS.includes(adminAccess);

    const [hiringNeedsResult, availablePositionsResult] =
      await Promise.allSettled([
        canViewHiringNeeds ? getHiringNeeds() : Promise.resolve(null),
        canViewAvailablePositions
          ? getAvailablePositions({
              page: 1,
              limit: 1,
              search: "",
              status: "All",
              departmentId: "All",
              accountId: "All",
              jdLinkStatus: "Unlinked from JD",
            })
          : Promise.resolve(null),
      ]);

    if (canViewHiringNeeds && hiringNeedsResult.status === "fulfilled") {
      const response = hiringNeedsResult.value;
      const rows = response?.success
        ? response.data
        : Array.isArray(response)
          ? response
          : [];
      const count = (Array.isArray(rows) ? rows : []).filter(
        isHiringNeedUnlinkedFromJd,
      ).length;

      setSidebarNotification?.(
        "hiringNeedsUnlinkedJd",
        count > 0
          ? {
              name: "Hiring Needs Intake",
              count,
              tone: "warning",
              title: `${count > 99 ? "99+" : count} hiring needs unlinked from Job Descriptions`,
            }
          : null,
      );
    } else {
      setSidebarNotification?.("hiringNeedsUnlinkedJd", null);
    }

    if (
      canViewAvailablePositions &&
      availablePositionsResult.status === "fulfilled"
    ) {
      const response = availablePositionsResult.value;
      const responseCount = Number(
        response?.counts?.unlinkedFromJd ??
          response?.counts?.unlinked_from_jd ??
          response?.pagination?.total,
      );
      const rows = Array.isArray(response?.data) ? response.data : [];
      const count = Number.isFinite(responseCount)
        ? responseCount
        : rows.filter(isAvailablePositionUnlinkedFromJd).length;

      setSidebarNotification?.(
        "availablePositionsUnlinkedJd",
        count > 0
          ? {
              name: "Available Positions",
              count,
              tone: "warning",
              title: `${count > 99 ? "99+" : count} available positions unlinked from Job Descriptions`,
            }
          : null,
      );
    } else {
      setSidebarNotification?.("availablePositionsUnlinkedJd", null);
    }
  }, [setSidebarNotification, user]);

  useEffect(() => {
    const mountedTimer = window.setTimeout(() => {
      setMounted(true);
    }, 0);

    const handleResize = () => {
      setIsMobile(window.innerWidth < 1024);
    };

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => {
      window.clearTimeout(mountedTimer);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  useEffect(() => {
    if (mounted && !loading && !user) {
      navigate("/login", { replace: true });
    }
  }, [mounted, user, loading, navigate]);

  useEffect(() => {
    if (!mounted || loading || isSwitchingRole || !user) return;

    if (normalizeRole(user.role) === "employee") {
      // Use the same central Employee portal allowlist as ProtectedRoute.
      // A separate list here previously redirected authorized IT and TA/HR
      // employees from /helpdesk/* back to their dashboard on navigation.
      // Department-specific Helpdesk access remains verified by the backend.
      if (!isEmployeeAllowedPath(pathname)) {
        navigate("/dashboard/employee", { replace: true });
      }

      return;
    }

    if (
      ADMIN_ROLES.includes(normalizeRole(user.role)) &&
      pathname.startsWith("/dashboard/employee")
    ) {
      navigate(getDefaultDashboardPath(user), { replace: true });
    }
  }, [mounted, user, loading, isSwitchingRole, pathname, navigate, ADMIN_ROLES]);

  useEffect(() => {
    if (isMobile) {
      const closeTimer = window.setTimeout(() => {
        setMobileOpen(false);
      }, 0);

      return () => {
        window.clearTimeout(closeTimer);
      };
    }

    return undefined;
  }, [pathname, isMobile, setMobileOpen]);

  useEffect(() => {
    if (!mounted) return;

    document.body.style.overflow = mobileOpen ? "hidden" : "";

    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen, mounted]);

  useEffect(() => {
    if (!flyoutGroupId) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") setFlyoutGroupId(null);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [flyoutGroupId]);

  useEffect(() => {
    if (!flyoutGroupId) return undefined;

    const dismissOnOutsidePointer = (event) => {
      if (!sidebarRef.current?.contains(event.target)) {
        setFlyoutGroupId(null);
      }
    };

    document.addEventListener("pointerdown", dismissOnOutsidePointer);
    return () =>
      document.removeEventListener("pointerdown", dismissOnOutsidePointer);
  }, [flyoutGroupId]);

  useEffect(() => {
    if (!flyoutGroupId) return;

    const focusTimer = window.setTimeout(() => {
      flyoutRef.current?.querySelector("a")?.focus();
    }, 0);

    return () => window.clearTimeout(focusTimer);
  }, [flyoutGroupId]);

  useEffect(() => {
    if (!mounted || loading || isSwitchingRole || !user) return;

    // Skip costly notification count reads on the Workforce Overview. They
    // fetch complete leads/position lists and contend with its Kronos load.
    // Counts refresh as usual after navigation to another page.
    if (pathname === "/recruitment/workforce-hiring-overview") return;

    if (!ADMIN_ROLES.includes(normalizeRole(user.role))) {
      const resetTimer = window.setTimeout(() => {
        setApprovalRequestNotificationCount(0);
        setSidebarNotification?.("jobDescriptionApprovals", null);
        setSidebarNotification?.("hiringNeedsApprovals", null);
        setSidebarNotification?.("availablePositionApprovals", null);
        setSidebarNotification?.("resignationApprovals", null);
        setSidebarNotification?.("approvalRequests", null);
      }, 0);

      return () => {
        window.clearTimeout(resetTimer);
      };
    }

    if (!canReadApplicantLeads) {
      // Clear a badge retained from a prior (authorized) session/account.
      setSidebarNotification?.("applicantLeadsNew", null);
    }

    const initialLoadTimer = window.setTimeout(() => {
      loadApprovalRequestNotifications();
      loadUnlinkedJdNotifications();
      if (canReadApplicantLeads) loadApplicantLeadNotifications();
    }, 0);

    const interval = window.setInterval(() => {
      loadApprovalRequestNotifications();
      loadUnlinkedJdNotifications();
      if (canReadApplicantLeads) loadApplicantLeadNotifications();
    }, 30000);

    return () => {
      window.clearTimeout(initialLoadTimer);
      window.clearInterval(interval);
    };
  }, [
    mounted,
    loading,
    isSwitchingRole,
    user,
    pathname,
    ADMIN_ROLES,
    loadApprovalRequestNotifications,
    loadUnlinkedJdNotifications,
    loadApplicantLeadNotifications,
    canReadApplicantLeads,
    setSidebarNotification,
    jdApprovalRuleRevision,
    hiringNeedsApprovalRuleRevision,
    availablePositionApprovalRuleRevision,
  ]);

  const employeeCoreMenu = [
    {
      name: "Dashboard",
      icon: LayoutDashboard,
      path: "/dashboard/employee",
    },
    // Employees assigned to a support department can work their Helpdesk
    // requests even while using the employee portal (not admin mode).
    {
      name: "IT Support",
      icon: Headset,
      path: "/helpdesk/it-support",
      helpdeskCategory: "IT",
    },
    {
      name: "TA/HR Concerns",
      icon: HeartHandshake,
      path: "/helpdesk/ta-hr-concerns",
      helpdeskCategory: "TA_HR",
    },
    {
      name: "My Profile",
      icon: CircleUser,
      path: "/profile/user",
    },
    {
      name: "My Attendance",
      icon: Clock,
      path: "/attendance",
    },
    {
      name: "My Schedule",
      icon: CalendarDays,
      path: "/schedule",
    },
    {
      name: "My Leaves",
      icon: Calendar,
      path: "/leaves",
      notificationKey: "leaves",
    },
    {
      name: "Trainee Learning",
      icon: GraduationCap,
      path: "/trainee-learning",
    },
  ];

  const adminCoreMenu = [
    {
      name: "Dashboard",
      icon: LayoutDashboard,
      path: "/dashboard/super-admin",
      allowedUsers: DASHBOARD_ACCESS.SUPER_ADMIN,
    },
    {
      name: "Dashboard",
      icon: LayoutDashboard,
      path: "/dashboard/admin",
      allowedUsers: DASHBOARD_ACCESS.HR,
      notificationKey: "hrDashboard",
    },
    {
      name: "Dashboard",
      icon: LayoutDashboard,
      path: "/recruitment/ta-dashboard",
      allowedUsers: DASHBOARD_ACCESS.TA,
    },
    {
      name: "Dashboard",
      icon: LayoutDashboard,
      path: "/dashboard/finance",
      allowedUsers: DASHBOARD_ACCESS.FINANCE,
      useRawAdminAccess: true,
    },
    {
      name: "Dashboard",
      icon: LayoutDashboard,
      path: "/recruitment/om-dashboard",
      allowedUsers: DASHBOARD_ACCESS.OM,
      excludeRawAdminAccess: [8, 9, 10],
    },
    {
      name: "Dashboard",
      icon: LayoutDashboard,
      path: "/dashboard/team-leader",
      allowedUsers: DASHBOARD_ACCESS.TEAM_LEADER,
      useRawAdminAccess: true,
    },
    {
      name: "Dashboard",
      icon: LayoutDashboard,
      path: "/dashboard/wfm",
      allowedUsers: DASHBOARD_ACCESS.WFM,
      useRawAdminAccess: true,
    },
    {
      name: "Dashboard",
      icon: LayoutDashboard,
      path: "/dashboard/som",
      allowedUsers: DASHBOARD_ACCESS.SOM,
      useRawAdminAccess: true,
    },
    {
      name: "Dashboard",
      icon: LayoutDashboard,
      path: "/dashboard/qds",
      allowedRoles: ["qds", "quality_development_specialist"],
    },
    {
      name: "IT Support",
      icon: Headset,
      path: "/helpdesk/it-support",
      helpdeskCategory: "IT",
    },
    {
      name: "TA/HR Concerns",
      icon: HeartHandshake,
      path: "/helpdesk/ta-hr-concerns",
      helpdeskCategory: "TA_HR",
    },
    {
      name: "Employee Directory",
      icon: Users,
      path: "/employee",
      allowedUsers: [1, 2, 3, 4, 5, 6, 7, 10],
    },
    {
      name: "Time & Attendance",
      icon: Clock,
      path: "/attendance",
      allowedUsers: [1, 2, 3, 4, 5, 6, 7, 10],
    },
    {
      name: "Leaves",
      icon: Calendar,
      path: "/leaves",
      allowedUsers: [1, 2, 3, 4, 5, 6, 7, 10],
      notificationKey: "leaves",
    },
    {
      name: "Resignees",
      icon: UserRoundMinus,
      path: "/resignees",
      allowedUsers: [1, 2, 3, 4, 6, 7, 10],
      useRawAdminAccess: true,
    },
    {
      name: "Resignation Management",
      icon: FileText,
      path: "/resignation",
      allowedUsers: [1, 2, 3, 4, 5, 6, 7, 10],
      notificationKey: "resignationApprovals",
    },
  ];

  const offerMenuAdminAccess = getAdminAccess(user);
  const standardOfferMenuAccess = [1, 2, 3, 6, 7].includes(offerMenuAdminAccess);
  const { canAccessOffers: canAccessAssignedOffers } = useOfferApproverAccess(
    user,
    !loading && !isSwitchingRole && !standardOfferMenuAccess,
  );

  const offerBadgeUserId = getCurrentUserSibsId(user);
  const offerBadgeAccess = !loading && !isSwitchingRole &&
    Boolean(offerBadgeUserId) && normalizeRole(user?.role) !== "employee" &&
    (standardOfferMenuAccess || canAccessAssignedOffers);
  const offerBadgeRuleRevision = useApprovalRuleRevision("offers");

  useEffect(() => {
    // Clear on identity/access changes; never carry a prior user's count.
    setSidebarNotification?.("offersPendingReview", null);
    if (!offerBadgeAccess) return undefined;

    let disposed = false;
    let controller;
    const refreshCount = async () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const response = await api.get("/api/offer-approval-rules/pending-count", {
          withCredentials: true,
          skipHrisCache: true,
          signal: request.signal,
        });
        if (disposed || request.signal.aborted || response?.data?.success !== true) return;
        const count = Number(response.data.pendingOffers);
        if (!Number.isSafeInteger(count) || count < 0) return;
        setSidebarNotification?.("offersPendingReview", count > 0 ? {
          count,
          tone: "action",
          title: `${count} offer${count === 1 ? "" : "s"} awaiting approval`,
        } : null);
      } catch (error) {
        if (disposed || request.signal.aborted) return;
        if ([401, 403].includes(error?.response?.status)) {
          setSidebarNotification?.("offersPendingReview", null);
        }
        // A transient network error must not replace a verified count with zero.
      }
    };
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refreshCount();
    };
    const initialTimer = window.setTimeout(refreshCount, 0);
    const pollTimer = window.setInterval(refreshIfVisible, 20000);
    const socketEvents = ["candidate-pipeline:changed", "candidate-pipeline:stage-committed"];
    const windowEvents = ["ta-offers-updated", "ta-pipeline-candidates-updated", "focus"];
    socketEvents.forEach((event) => socket.on(event, refreshCount));
    windowEvents.forEach((event) => window.addEventListener(event, refreshCount));
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      disposed = true;
      controller?.abort();
      window.clearTimeout(initialTimer);
      window.clearInterval(pollTimer);
      socketEvents.forEach((event) => socket.off(event, refreshCount));
      windowEvents.forEach((event) => window.removeEventListener(event, refreshCount));
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [offerBadgeAccess, offerBadgeUserId, offerBadgeRuleRevision, setSidebarNotification]);

  const recruitmentMenu = [
    {
      name: "Workforce & Hiring Overview",
      icon: CalendarDays,
      path: "/recruitment/workforce-hiring-overview",
      allowedUsers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      notificationKey: "workforceHiringOverview",
    },
    {
      name: "Workforce & Hiring Plan",
      icon: CalendarDays,
      path: "/recruitment/workforce-hiring-plan",
      allowedUsers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    },
    {
      name: "Job Description",
      icon: ClipboardList,
      path: "/recruitment/job-description",
      allowedUsers: [1, 2, 3, 6, 7],
      notificationKey: "jobDescriptionApprovals",
    },
    {
      name: "Hiring Needs Intake",
      icon: FileText,
      path: "/recruitment/hiring-needs",
      allowedUsers: [1, 2, 3, 5, 6, 7, 10],
      notificationKey: "hiringNeedsApprovals",
      alertNotificationKey: "hiringNeedsUnlinkedJd",
    },
    {
      name: "Available Positions",
      icon: BriefcaseBusiness,
      path: "/recruitment/available-positions",
      allowedUsers: [1, 2, 3, 7],
      notificationKey: "availablePositionApprovals",
      alertNotificationKey: "availablePositionsUnlinkedJd",
    },
    {
      name: "Sourcing Analytics",
      icon: BarChart3,
      path: "/recruitment/sourcing-analytics",
      allowedUsers: [1, 2, 3, 6, 7],
    },
    {
      name: "Applicant Leads",
      icon: UserRoundPlus,
      path: "/recruitment/applicant-leads",
      allowedUsers: [1, 2, 3, 6, 7],
      notificationKey: "applicantLeadsNew",
    },
    {
      name: "Talent Pool",
      icon: Users,
      path: "/recruitment/talent-pool",
      allowedUsers: [1, 2, 3, 6, 7],
      notificationKey: "talentPoolNewApplicant",
    },
    {
      name: "Candidate Pipeline",
      icon: Table2,
      path: "/recruitment/candidate-pipeline",
      allowedUsers: [1, 2, 3, 6, 7],
      notificationKey: "candidatePipelineActive",
    },
    {
      name: "Offers",
      icon: Gift,
      path: "/recruitment/offers",
      allowedUsers: canAccessAssignedOffers
        ? [1, 2, 3, 6, 7, offerMenuAdminAccess]
        : [1, 2, 3, 6, 7],
      notificationKey: offerBadgeAccess ? "offersPendingReview" : undefined,
    },
    {
      name: "New Hire Orientation",
      icon: Sparkles,
      path: "/recruitment/new-hire-orientation",
      allowedUsers: [1, 2, 3, 6, 7, 8, 9, 10],
    },
    {
      name: "Applicant Portal",
      icon: ExternalLink,
      path: "/public/applicant-portal",
      allowedUsers: [1, 2, 3, 6, 7, 8, 9, 10],
    },
    {
      name: "Employee Onboarding",
      icon: ClipboardCheck,
      path: "/recruitment/onboarding",
      allowedUsers: [1, 2, 3, 6, 7],
    },
    {
      name: "ID Creation Tracker",
      icon: IdCard,
      path: "/recruitment/id-creation-tracker",
      allowedUsers: [1, 2, 3, 6, 7],
    },
    {
      name: "ESEP Coaching",
      icon: ShieldCheck,
      path: "/recruitment/esep-coaching",
      allowedUsers: [1, 2, 3, 5, 6, 7, 8, 9, 10],
    },
    {
      name: "Trainer Monitoring",
      icon: Users,
      path: "/recruitment/trainer-monitoring",
      allowedUsers: [1, 2, 3, 5, 6, 7, 8, 10],
    },
    {
      name: "Candidate Experience",
      icon: BookOpen,
      path: "/recruitment/candidate-experience",
      allowedUsers: [1, 2, 3, 6, 7],
    },
    {
      name: "Action Items",
      icon: Activity,
      path: "/recruitment/action-items",
      allowedUsers: [1, 2, 3, 6, 7],
    },
    {
      name: "Attrition Reports",
      icon: TrendingDown,
      path: "/recruitment/attrition-reports",
      allowedUsers: [1, 2, 3, 5, 6, 7, 10],
    },
    {
      name: "Weekly Reports",
      icon: FileClock,
      path: "/recruitment/weekly-reports",
      allowedUsers: [1, 2, 3, 5, 6, 7, 10],
    },
    {
      name: "Trainee Learning",
      icon: GraduationCap,
      path: "/trainee-learning",
      allowedUsers: [1, 2, 3, 5, 6, 7, 8, 9, 10],
    },
  ];

  const settingsMenu = [
    {
      name: "Recruitment Settings",
      icon: FileCog,
      path: "/settings/recruitment",
      allowedUsers: [1, 2, 3, 6, 7],
    },
    {
      name: "User Settings",
      icon: UserCog,
      path: "/settings/users",
      allowedUsers: [7],
    },
  ];

  const communicationMenu = [
    // {
    //   name: "Approval Requests",
    //   icon: ClipboardCheck,
    //   path: "/approval-request",
    //   allowedUsers: [3, 4, 5, 6, 7],
    //   notificationKey: "approvalRequests",
    //   notificationCount: approvalRequestNotificationCount,
    // },
    {
      name: "Email Logs",
      icon: FileClock,
      path: "/email-logs",
      allowedUsers: [1, 2, 3, 4, 5, 6, 7, 10],
    },
  ];

  const analyticsMenu = [
    { name: "General Employee Data", icon: Users, path: "/insights/general", allowedUsers: [1, 2, 3, 7, 10] },
    { name: "Timekeeping and Leave Data", icon: Clock, path: "/insights/timekeeping", allowedUsers: [1, 2, 3, 7, 10] },
    { name: "Medical Data (CHWCP)", icon: HeartHandshake, path: "/insights/medical", allowedUsers: [2, 3, 7] },
    { name: "HR Reports and Automation", icon: BarChart3, path: "/insights/timekeeping", to: "/insights/timekeeping?view=hr-reports", reportView: true, allowedUsers: [1, 2, 3, 7, 10] },
  ];
  const financeMenu = [
    { name: "Costs", icon: DollarSign, path: "/costs", allowedUsers: [4, 5, 6, 7, 10] },
    { name: "Payroll", icon: DollarSign, path: "/payroll", allowedUsers: [4, 5, 6, 7, 10] },
  ];

  const administrationMenu = [
    { name: "SiBS Master Folder", icon: FolderOpen, path: "/hr-master-folder", allowedUsers: [1, 2, 3, 6, 7], useRawAdminAccess: true },
    {
      name: "Departments",
      icon: Building2,
      path: "/departments",
      allowedUsers: [3, 4, 5, 6, 7, 10],
    },
    {
      name: "Office Locations",
      icon: MapPin,
      path: "/locations",
      allowedUsers: [3, 4, 5, 6, 7, 10],
    },
  ];

  const employeeRecordsMenu = [
    { name: "Lockers Tracker", icon: FolderLock, path: "/employee-records/lockers", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
    {
      name: "BIR 2316 Folder",
      icon: FolderLock,
      path: "/employee-records/bir-2316",
      allowedUsers: [2, 3, 7],
      useRawAdminAccess: true,
    },
    { name: "Statutory Backlogs", icon: FileClock, path: "/employee-records/statutory-backlogs", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
    { name: "BIR ORUS Reference Guide", icon: BookOpen, path: "/employee-records/bir-orus-guide", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
    { name: "HRIS Credentials (Format)", icon: FileText, path: "/employee-records/hris-credentials-format", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
    { name: "Blue Box Tracker", icon: Gift, path: "/employee-records/blue-box", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
    { name: "Front Desk Files", icon: FolderOpen, path: "/employee-records/front-desk-files", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
    { name: "Contract Progression Updates", icon: ClipboardCheck, path: "/employee-records/contracts/progression", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
    { name: "Contracts / NOSA Files", icon: FolderOpen, path: "/employee-records/contracts/files", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
    { name: "Offboarding Files", icon: FolderOpen, path: "/employee-records/offboarding/files", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
  ];

  const adminNavigationGroups = [
    {
      id: "workforce-planning",
      name: "Workforce Planning",
      icon: CalendarDays,
      items: recruitmentMenu.slice(0, 5),
    },
    {
      id: "recruitment-pipeline",
      name: "Recruitment Pipeline",
      icon: Users,
      items: [
        recruitmentMenu.find((item) => item.path === "/recruitment/applicant-leads"),
        recruitmentMenu.find((item) => item.path === "/recruitment/talent-pool"),
        recruitmentMenu.find((item) => item.path === "/recruitment/candidate-pipeline"),
        recruitmentMenu.find((item) => item.path === "/recruitment/offers"),
        recruitmentMenu.find((item) => item.path === "/recruitment/new-hire-orientation"),
        recruitmentMenu.find((item) => item.path === "/public/applicant-portal"),
        recruitmentMenu.find((item) => item.path === "/recruitment/id-creation-tracker"),
        recruitmentMenu.find((item) => item.path === "/recruitment/candidate-experience"),
      ].filter(Boolean),
    },
    {
      id: "employee-records",
      name: "Employee Records",
      icon: FolderOpen,
      items: employeeRecordsMenu,
    },
    {
      id: "onboarding",
      name: "Onboarding",
      icon: ClipboardCheck,
      items: [
        recruitmentMenu.find((item) => item.path === "/recruitment/onboarding"),
        recruitmentMenu.find((item) => item.path === "/recruitment/esep-coaching"),
        recruitmentMenu.find((item) => item.path === "/recruitment/trainer-monitoring"),
      ].filter(Boolean),
    },
    {
      id: "offboarding",
      name: "Offboarding",
      icon: ClipboardCheck,
      items: [
        { name: "Offboarding Tracker GST", icon: ClipboardList, path: "/employee-records/offboarding/tracker", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
        { name: "Exit Interview Responses", icon: FileText, path: "/employee-records/offboarding/exit-interviews", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
      ],
    },
    {
      id: "employee-engagement",
      name: "Employee Engagement",
      icon: HeartHandshake,
      items: [
        { name: "Employee Retention Program", icon: HeartHandshake, path: "/employee-engagement/retention-program", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
      ],
    },
    {
      id: "employee-relations",
      name: "Employee Relations",
      icon: ShieldCheck,
      items: [
        { name: "ER Violation Tracker", icon: AlertTriangle, path: "/employee-relations/er-violations", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
        { name: "Forced Leave Tracker", icon: ClipboardList, path: "/employee-relations/forced-leave", allowedUsers: [2, 3, 7], useRawAdminAccess: true },
      ],
    },
    {
      id: "recruitment-operations",
      name: "Recruitment Operations",
      icon: Activity,
      items: [
        recruitmentMenu.find((item) => item.path === "/recruitment/sourcing-analytics"),
        recruitmentMenu.find((item) => item.path === "/recruitment/action-items"),
        recruitmentMenu.find((item) => item.path === "/recruitment/attrition-reports"),
        recruitmentMenu.find((item) => item.path === "/recruitment/weekly-reports"),
        recruitmentMenu.find((item) => item.path === "/trainee-learning"),
      ].filter(Boolean),
    },
    {
      id: "insights-finance",
      name: "Insights",
      icon: BarChart3,
      items: analyticsMenu,
    },
    { id: "finance", name: "Finance", icon: DollarSign, items: financeMenu },
    {
      id: "administration",
      name: "Administration",
      icon: Building2,
      items: administrationMenu.concat(communicationMenu),
    },
    {
      id: "settings",
      name: "Settings",
      icon: FileCog,
      items: settingsMenu,
    },
  ];

  const rawAdminAccess = getRawAdminAccess(user);
  const currentRole = normalizeRole(user?.role);
  // A user may retain assigned_accounts.admin_access while logged into the
  // Employee portal. Only the active session role determines which sidebar
  // is displayed; switching to Admin changes the active role separately.
  const isAdminSide =
    currentRole !== "employee" &&
    ((Number.isInteger(rawAdminAccess) &&
      rawAdminAccess >= 1 &&
      rawAdminAccess <= 10) ||
      ADMIN_ROLES.includes(currentRole));
  const coreMenu = isAdminSide ? adminCoreMenu : employeeCoreMenu;
  const coreSectionTitle = isAdminSide ? "CORE HR" : "EMPLOYEE ACCESS";
  const coreSectionShort = isAdminSide ? "HR" : "EMP";

  const getVisibleItems = (items) =>
    items.filter((item) => {
      if (item.helpdeskCategory && !helpdeskSupportCategories.includes(item.helpdeskCategory)) {
        return false;
      }
      if (item.excludeRawAdminAccess?.includes(rawAdminAccess)) return false;

      const userRole = normalizeRole(user?.role);
      if (item.excludeRoles?.includes(userRole)) return false;
      if (item.allowedRoles) {
        if (!item.allowedRoles.includes(userRole)) return false;
      }

      if (!item.allowedUsers) return true;

      const accessValue = item.useRawAdminAccess
        ? rawAdminAccess
        : getAdminAccess(user);

      return item.allowedUsers.includes(accessValue);
    });

  const visibleAdminGroups = getVisibleSidebarGroups(
    adminNavigationGroups,
    getAdminAccess(user),
  );

  // Exactly one workspace may be expanded. Keep the active workspace open
  // unless the user explicitly opens another workspace to navigate there.
  const activeWorkspaceId =
    visibleAdminGroups.find((group) => isSidebarGroupActive(group, pathname))
      ?.id ?? null;
  const openWorkspaceId =
    workspaceSelection?.pathname === pathname
      ? workspaceSelection.groupId ?? activeWorkspaceId
      : activeWorkspaceId;

  useEffect(() => {
    setWorkspaceSelection(null);
  }, [pathname]);

  const handleLinkClick = () => {
    setWorkspaceSelection(null);
    setFlyoutGroupId(null);
    if (isMobile) {
      setMobileOpen(false);
    }
  };

  const renderMenu = (items, { nested = false, forceExpanded = false } = {}) =>
    getVisibleItems(items).map((item, index) => {
      const Icon = item.icon;

      const isPathActive = pathname === item.path || pathname.startsWith(`${item.path}/`);
      const isHrReports = pathname === "/insights/timekeeping" && new URLSearchParams(location.search).get("view") === "hr-reports";
      const isActive = item.path === "/insights/timekeeping"
        ? isPathActive && Boolean(item.reportView) === isHrReports
        : isPathActive;

      const sidebarNotification =
        item.notificationKey && typeof getNotification === "function"
          ? getNotification(item.notificationKey)
          : null;
      const alertSidebarNotification =
        item.alertNotificationKey && typeof getNotification === "function"
          ? getNotification(item.alertNotificationKey)
          : null;
      const notificationCount = Number(item.notificationCount || 0);
      const hasNotification = notificationCount > 0;
      const staticBadge = String(item.badge || "").trim();
      const badgeText =
        staticBadge ||
        buildSidebarBadgeText(sidebarNotification) ||
        (hasNotification
          ? notificationCount > 99
            ? "99+"
            : String(notificationCount)
          : "");
      const badgeTone = sidebarNotification?.tone || "info";
      const badgeClass = isActive
        ? "bg-white text-sibs-primary-2"
        : item.badgeClass
          ? item.badgeClass
          : staticBadge
          ? sidebarBadgeToneClass.info
          : sidebarBadgeToneClass[badgeTone] || sidebarBadgeToneClass.info;
      const badgeTitle = sidebarNotification?.title || badgeText;
      const alertBadgeText = buildSidebarBadgeText(alertSidebarNotification);
      const alertBadgeTitle = alertSidebarNotification?.title || alertBadgeText;
      const combinedBadgeTitle = [badgeTitle, alertBadgeTitle]
        .filter(Boolean)
        .join(". ");

      const isCollapsedMode = !forceExpanded && !isMobile && collapsed;
      const isNumericBadge = /^\d+\+?$/.test(badgeText);

      return (
        <Link
          key={`${item.name}-${index}`}
          to={item.to || item.path}
          draggable={false}
          aria-current={isActive ? "page" : undefined}
          onDragStart={(event) => event.preventDefault()}
          onClick={handleLinkClick}
          title={
            !isCollapsedMode
              ? combinedBadgeTitle || undefined
              : combinedBadgeTitle || item.name
          }
          aria-label={
            combinedBadgeTitle
              ? `${item.name}, ${combinedBadgeTitle}`
              : item.name
          }
          className={[
            "group relative flex select-none items-center font-semibold transition-all duration-300 rounded-xl",
            isCollapsedMode
              ? "mx-auto h-10 w-10 2xl:h-11 2xl:w-11 items-center justify-center p-0 overflow-visible"
              : nested
                ? "w-full justify-between gap-2.5 px-3 py-2 text-left sibs-text-xs overflow-hidden"
                : "w-full justify-between gap-2.5 px-3 py-2 2xl:py-2.5 text-left sibs-text-xs overflow-hidden",
            isActive
              ? "bg-sibs-primary-2 text-white font-bold shadow-md shadow-sibs-primary-2/20 cursor-default hover:bg-sibs-primary-2 hover:text-white"
              : "text-slate-300 hover:bg-sibs-tertiary-2 hover:text-white",
          ].join(" ")}
        >
          <div
            className={`flex min-w-0 items-center ${
              isCollapsedMode
                ? "h-full w-full items-center justify-center"
                : "flex-1"
            }`}
          >
            {/* Centered Icon Container */}
            <div className="relative shrink-0 flex items-center justify-center">
              <Icon
                strokeWidth={1.9}
                draggable={false}
                className={[
                  "pointer-events-none h-4.5 w-4.5 2xl:h-5 2xl:w-5 shrink-0 transition",
                  isActive
                    ? "text-white"
                    : "text-slate-400 group-hover:text-sibs-orange",
                ].join(" ")}
              />

              {/* Active Helpdesk case counts for the collapsed sidebar. */}
              {item.helpdeskCategory && isCollapsedMode && (
                <HelpdeskOpenCaseBadge
                  category={item.helpdeskCategory}
                  isActive={isActive}
                  variant="collapsed"
                />
              )}

              {/* Folded Badge */}
              {badgeText && isCollapsedMode && (
                <span
                  className={`absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-heading text-[8px] font-bold uppercase leading-none ring-2 ring-sibs-primary-1 shadow-sm ${
                    isActive ? "bg-white !text-sibs-primary-2" : badgeClass
                  }`}
                >
                  {isNumericBadge ? badgeText : "•"}
                </span>
              )}

              {alertBadgeText && isCollapsedMode && (
                <span className="absolute -bottom-2 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-sibs-orange px-1 text-[7.5px] font-black leading-none text-white ring-2 ring-sibs-primary-1 shadow-sm">
                  {alertBadgeText}
                </span>
              )}
            </div>

            {/* Expanded Text */}
            {!isCollapsedMode && (
              <div className="min-w-0 flex-1 overflow-hidden whitespace-nowrap transition-all duration-300 max-w-[160px] 2xl:max-w-[180px] opacity-100 ml-3">
                <span
                  draggable={false}
                  className="pointer-events-none block truncate"
                >
                  {item.name}
                </span>
              </div>
            )}
          </div>

          {/* Open-case count uses synchronized SiBS Chat case status.
              Only the authorized IT/TA-HR link is rendered by getVisibleItems. */}
          {item.helpdeskCategory && !isCollapsedMode && (
            <HelpdeskOpenCaseBadge
              category={item.helpdeskCategory}
              isActive={isActive}
            />
          )}

          {/* Expanded Badge */}
          {(badgeText || alertBadgeText) && !isCollapsedMode && (
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {badgeText ? (
                <span
                  className={`inline-flex h-5 max-w-fit items-center justify-center rounded px-1.5 sibs-text-micro font-bold uppercase leading-none tracking-wide transition-all duration-300 opacity-100 2xl:px-2 ${badgeClass}`}
                >
                  {badgeText}
                </span>
              ) : null}

              {alertBadgeText ? (
                <span
                  className={`inline-flex h-5 max-w-[70px] items-center justify-center gap-1 rounded px-1.5 sibs-text-micro font-bold uppercase leading-none tracking-wide transition-all duration-300 ${
                    isActive
                      ? "bg-rose-950 text-white"
                      : "bg-sibs-orange text-white"
                  }`}
                  title={alertBadgeTitle}
                >
                  <AlertTriangle size={9} strokeWidth={2.5} />
                  {alertBadgeText}
                </span>
              ) : null}
            </div>
          )}

          {/* Floating Tooltip in Folded Mode */}
          {isCollapsedMode && (
            <div className="pointer-events-none absolute left-full ml-3.5 hidden items-center gap-2 rounded-lg border border-sibs-tertiary-2 bg-sibs-navy px-3 py-1.5 text-xs font-bold text-white shadow-2xl z-[99999] whitespace-nowrap group-hover:flex">
              <span>{item.name}</span>
              {badgeText && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase leading-none ${badgeClass}`}
                >
                  {badgeText}
                </span>
              )}
              {alertBadgeText && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sibs-orange px-1.5 py-0.5 text-[9px] font-black leading-none text-white">
                  <AlertTriangle size={9} strokeWidth={2.5} />
                  {alertBadgeText}
                </span>
              )}
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 border-y-4 border-r-4 border-y-transparent border-r-sibs-tertiary-2" />
            </div>
          )}
        </Link>
      );
    });

  const sidebarNotificationState = Object.fromEntries(
    [
      "workforceHiringOverview",
      "jobDescriptionApprovals",
      "hiringNeedsApprovals",
      "availablePositionApprovals",
      "hiringNeedsUnlinkedJd",
      "availablePositionsUnlinkedJd",
      "offersPendingReview",
    ].map((key) => [
      key,
      typeof getNotification === "function" ? getNotification(key) : null,
    ]),
  );

  const renderNavigationGroup = (group) => {
    const GroupIcon = group.icon;
    const isActive = isSidebarGroupActive(group, pathname);
    const isOpen = openWorkspaceId === group.id;
    const isCollapsedMode = !isMobile && collapsed;
    const hasAttention = hasSidebarGroupAttention(
      group,
      sidebarNotificationState,
    );
    const groupContentId = `sidebar-group-${group.id}`;

    const toggleGroup = (event) => {
      if (isCollapsedMode) {
        if (flyoutGroupId === group.id) {
          setFlyoutGroupId(null);
        } else {
          const rect = event?.currentTarget?.getBoundingClientRect();
          if (rect) {
            const preferredTop = Math.max(16, Math.min(rect.top, window.innerHeight - 340));
            setFlyoutPosition({ top: preferredTop });
          }
          setFlyoutGroupId(group.id);
        }
        return;
      }

      setWorkspaceSelection((current) => {
        const currentId =
          current?.pathname === pathname
            ? current.groupId ?? activeWorkspaceId
            : activeWorkspaceId;

        // Clicking the workspace that owns the current page must not hide it.
        // Closing a different workspace returns to the active page's group.
        return {
          pathname,
          groupId: currentId === group.id ? activeWorkspaceId : group.id,
        };
      });
    };

    const handleGroupKeyDown = (event) => {
      if (event.key === "Escape") {
        setFlyoutGroupId(null);
        event.currentTarget.focus();
      }

      if (event.key === "ArrowDown" && !isCollapsedMode) {
        event.preventDefault();
        if (!isOpen) toggleGroup(event);
        window.setTimeout(() => {
          document.getElementById(groupContentId)?.querySelector("a")?.focus();
        }, 0);
      }
    };

    return (
      <div key={group.id} className="relative">
        <button
          type="button"
          onClick={toggleGroup}
          onKeyDown={handleGroupKeyDown}
          aria-expanded={isCollapsedMode ? flyoutGroupId === group.id : isOpen}
          aria-controls={groupContentId}
          aria-label={`${group.name}${hasAttention ? ", has notifications" : ""}`}
          title={isCollapsedMode ? group.name : undefined}
          className={[
            "group flex w-full select-none items-center font-semibold transition-all duration-200 rounded-xl",
            isCollapsedMode
              ? "mx-auto h-10 w-10 2xl:h-11 2xl:w-11 justify-center"
              : "justify-between gap-2.5 px-3 py-2 2xl:py-2.5 text-left sibs-text-xs",
            isActive || (isCollapsedMode && flyoutGroupId === group.id)
              ? "bg-sibs-tertiary-2 text-white"
              : "text-slate-300 hover:bg-sibs-tertiary-2 hover:text-white",
          ].join(" ")}
        >
          <span className="relative flex min-w-0 items-center">
            <GroupIcon
              strokeWidth={1.9}
              className="h-4.5 w-4.5 2xl:h-5 2xl:w-5 shrink-0 text-slate-400 transition group-hover:text-sibs-orange"
            />
            {hasAttention && (
              <span className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full bg-sibs-orange ring-2 ring-sibs-primary-1" />
            )}
            {!isCollapsedMode && (
              <span className="ml-3 truncate">{group.name}</span>
            )}
          </span>
          {!isCollapsedMode && (
            <ChevronDown
              size={15}
              className={`shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
            />
          )}
        </button>

        {!isCollapsedMode && (
          <div
            id={groupContentId}
            aria-hidden={!isOpen}
            inert={!isOpen}
            className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
              isOpen
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="ml-4 mt-1 border-l border-sibs-tertiary-2 pl-2">
                {renderMenu(group.items, { nested: true })}
              </div>
            </div>
          </div>
        )}

        {isCollapsedMode &&
          flyoutGroupId === group.id &&
          createPortal(
            <div
              ref={flyoutRef}
              id={groupContentId}
              style={{ top: `${flyoutPosition.top}px` }}
              className="fixed left-[96px] 2xl:left-[102px] z-[99999] w-[245px] max-h-[calc(100dvh-7rem)] overflow-y-auto thin-scroll rounded-xl border border-sibs-tertiary-2 bg-sibs-primary-1 p-2 shadow-2xl"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  setFlyoutGroupId(null);
                }
              }}
            >
              <p className="px-2 py-1.5 sibs-text-micro font-bold uppercase tracking-wider text-slate-400">
                {group.name}
              </p>
              {renderMenu(group.items, { forceExpanded: true })}
            </div>,
            document.body,
          )}
      </div>
    );
  };

  const showMenu = mounted && !loading && !!user;

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close sidebar backdrop"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-[100000] bg-black/50 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        ref={sidebarRef}
        draggable={false}
        onDragStart={(event) => event.preventDefault()}
        className={[
          "fixed left-0 top-0 z-[100005] flex h-dvh shrink-0 select-none flex-col border-r border-sibs-tertiary-2 bg-sibs-primary-1 font-jakarta text-white shadow-xl transition-transform duration-300 ease-in-out",
          collapsed
            ? "lg:w-[84px] 2xl:lg:w-[90px]"
            : "lg:w-[245px] 2xl:lg:w-[260px]",
          "w-[245px] 2xl:w-[260px]",
          mobileOpen
            ? "translate-x-0 shadow-2xl"
            : "-translate-x-full lg:translate-x-0",
          "lg:sticky lg:z-[40]",
        ].join(" ")}
      >
        <div
          className={[
            "relative flex h-[74px] 2xl:h-[86px] min-h-[74px] 2xl:min-h-[86px] shrink-0 items-center border-b border-sibs-tertiary-2 transition-all duration-300",
            !isMobile && collapsed
              ? "justify-center px-0"
              : "justify-between px-3.5 2xl:px-4 py-3",
          ].join(" ")}
        >
          {!isMobile && collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex items-center justify-center rounded-lg p-1 text-slate-300 transition hover:bg-sibs-tertiary-2 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sibs-orange"
            >
              <SibsLogo collapsed={true} isMobile={false} />
            </button>
          ) : (
            <div className="min-w-0 select-none flex-1">
              <SibsLogo collapsed={false} isMobile={isMobile} />
            </div>
          )}

          {isMobile && (
            <button
              onClick={() => setMobileOpen(false)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-300 transition hover:bg-sibs-tertiary-2 hover:text-white active:scale-[0.98]"
              type="button"
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
          )}

          {!isMobile && !collapsed && (
            <button
              onClick={() => setCollapsed(true)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-300 transition hover:bg-sibs-tertiary-2 hover:text-white active:scale-[0.98]"
              type="button"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <ChevronLeft size={16} strokeWidth={2.2} />
            </button>
          )}
        </div>

        <SidebarSnowfall
          enabled={showMenu && (!isMobile || mobileOpen)}
          collapsed={!isMobile && collapsed}
        />

        {!showMenu ? (
          <div className="space-y-3 px-4 pt-4">
            <div className="h-8 animate-pulse rounded-lg bg-sibs-tertiary-2" />
            <div className="h-8 animate-pulse rounded-lg bg-sibs-tertiary-2" />
            <div className="h-8 animate-pulse rounded-lg bg-sibs-tertiary-2" />
            <div className="h-8 animate-pulse rounded-lg bg-sibs-tertiary-2" />
          </div>
        ) : (
          <div
            className={`no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-5 pt-3 2xl:pt-4 sibs-safe-bottom ${
              !isMobile && collapsed
                ? "space-y-3 px-0"
                : "space-y-4 2xl:space-y-6 px-3"
            }`}
          >
            <Section
              title={coreSectionTitle}
              short={coreSectionShort}
              collapsed={!isMobile && collapsed}
            >
              {renderMenu(coreMenu)}
            </Section>

            {isAdminSide && (
              <Section
                title="WORKSPACES"
                short="WKS"
                collapsed={!isMobile && collapsed}
              >
                {visibleAdminGroups.map(renderNavigationGroup)}
              </Section>
            )}
          </div>
        )}
      </aside>
    </>
  );
}

function Section({ title, collapsed, children }) {
  return (
    <section className="select-none">
      <div className="overflow-hidden whitespace-nowrap transition-all duration-300">
        {collapsed ? (
          <div
            className="my-2 flex items-center justify-center"
            aria-hidden="true"
          >
            <div className="h-[1px] w-6 rounded-full bg-sibs-tertiary-2/80" />
          </div>
        ) : (
          <p className="mb-1.5 2xl:mb-2 px-2.5 2xl:px-3 font-heading font-bold text-xs uppercase leading-none tracking-wider text-slate-400 truncate">
            {title}
          </p>
        )}
      </div>

      <nav
        aria-label={title || "Navigation"}
        className={
          collapsed ? "flex flex-col items-center space-y-1.5" : "space-y-1"
        }
      >
        {children}
      </nav>
    </section>
  );
}


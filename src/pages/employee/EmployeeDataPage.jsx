import { createSystemDateTimeFormatter } from "@/lib/axios/dateFormatter";
import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { BriefcaseBusiness, ChevronLeft, HeartPulse, History } from "lucide-react";

import Header from "../../components/layout/Header";
import ProfileDropdown from "../../components/layout/profile/ProfileDropdown";
import ConfirmModal from "@/components/ui/ConfirmModal";
const ResignationModal = lazy(() => import("../../components/modals/resignation/ResignationModal"));
const ViewResignationModal = lazy(() =>
  import("../../components/modals/resignation-management/ResignationManagementModal").then((m) => ({
    default: m.ViewResignationModal,
  }))
);
import EmployeeProfileContent from "../../components/employee/profile/components/EmployeeProfileContent.jsx";
import EmployeeProfileContextPanel from "../../components/employee/profile/components/EmployeeProfileContextPanel.jsx";
import EmployeeProfileHeader from "../../components/employee/profile/components/EmployeeProfileHeader.jsx";
import EmployeeProfileNavigation from "../../components/employee/profile/components/EmployeeProfileNavigation.jsx";
import EmployeeProfilePictureModal from "../../components/employee/profile/components/EmployeeProfilePictureModal.jsx";
import EmployeeProfileSkeleton from "../../components/employee/profile/components/EmployeeProfileSkeleton.jsx";
import ChwcpCoverageSection from "../../components/employee/profile/components/ChwcpCoverageSection.jsx";
import PositionSection from "../../components/employee/profile/sections/PositionSection.jsx";

import { useUser } from "../../services/context/UserContext";
import {
  getEmployeeById,
  getEmployeePdsPdf,
  getEmployeeProfileSections,
  updateEmployeeProfile,
  updateEmployeeProfileSection,
} from "../../lib/axios/getEmployee";
import { buildChangedProfilePayload } from "../../lib/utils/employees/employeeProfilePayload.js";
import {
  buildEmployeeProfileSectionPayload,
  getStructuredProfileSection,
  mergeEmployeeProfileSections,
} from "../../lib/utils/employees/employeeProfileSectionsPayload.js";
import {
  getActivePrimaryKey,
  getActiveProfileLabel,
  getFullName,
  getProfileSibsId,
} from "../../lib/utils/employees/employeeProfileHelpers.js";
import { buildEditableEmployee as buildRawEditableEmployee } from "../../lib/utils/employees/employeeProfileNormalizer.js";
import { sanitizeEmployeeNameFields } from "../../lib/utils/employees/employeeNameDisplay.js";
import { PROFILE_TABS } from "../../lib/utils/employees/employeeProfileSchemas.js";
import { getSupervisorResignations } from "../../lib/axios/getResignationManagement";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5001";

function buildEditableEmployee(employee) {
  return sanitizeEmployeeNameFields(buildRawEditableEmployee(employee));
}

const CHWCP_PROFILE_TAB = {
  key: "chwcp",
  label: "CHWCP",
  icon: HeartPulse,
};

const RESIGNATION_HISTORY_TAB = {
  key: "resignation-history",
  label: "Resignation History",
  icon: History,
};

const POSITION_PROFILE_TAB = {
  key: "position",
  label: "Position",
  icon: BriefcaseBusiness,
};

function buildEmployeeProfileTabs({
  includeResignationHistory = false,
  includePosition = false,
} = {}) {
  return PROFILE_TABS.flatMap((tab) => {
    if (tab.key !== "documents") return [tab];

    const tabs = [tab];

    if (includeResignationHistory) {
      tabs.push(RESIGNATION_HISTORY_TAB);
    }

    tabs.push(CHWCP_PROFILE_TAB);

    if (includePosition) {
      tabs.push(POSITION_PROFILE_TAB);
    }

    return tabs;
  });
}

function cleanResignationText(value) {
  return String(value ?? "").trim();
}

function normalizeSibsId(value) {
  const cleaned = cleanResignationText(value);
  if (!cleaned) return "";

  const numeric = Number(cleaned);
  return Number.isFinite(numeric) ? String(numeric) : cleaned;
}

function getResignationEmployeeSibsId(item = {}) {
  return normalizeSibsId(
    item.employeeSibsId ||
      item.employee_sibs_id ||
      item.sibsId ||
      item.sibs_id ||
      item.raw?.sibsId ||
      item.raw?.sibs_id,
  );
}

function getResignationCaseId(item = {}) {
  return (
    cleanResignationText(
      item.resignationId || item.resignation_id || item.rawId || item.id,
    ).replace(/^RES[-_:]/i, "") || "—"
  );
}

function getResignationStatus(item = {}) {
  return (
    cleanResignationText(
      item.status || item.resignationStatus || item.resignation_status,
    ) || "Pending"
  );
}

function getResignationReason(item = {}) {
  const reason = cleanResignationText(
    item.reason || item.resignationReason || item.resignation_reason,
  );
  const specifyOthers = cleanResignationText(
    item.specifyOthers ||
      item.specify_others ||
      item.resignationSpecifyOthers,
  );

  if (/^other$/i.test(reason) && specifyOthers) return specifyOthers;
  return reason || specifyOthers || "—";
}

function getResignationDateValue(item = {}) {
  return (
    item.resignationDate ||
    item.resignation_date ||
    item.dateRequested ||
    item.requestDate ||
    item.createdAt ||
    item.created_at ||
    ""
  );
}

function getResignationLastWorkingDate(item = {}) {
  return (
    item.lastWorkingDate ||
    item.last_working_date ||
    item.resignationLastWorkingDate ||
    ""
  );
}

function formatResignationDate(value) {
  if (!value) return "—";

  const raw = String(value).trim();
  const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = dateOnly
    ? new Date(
        Date.UTC(
          Number(dateOnly[1]),
          Number(dateOnly[2]) - 1,
          Number(dateOnly[3]),
          12,
        ),
      )
    : new Date(raw);

  if (Number.isNaN(date.getTime())) return raw;

  return createSystemDateTimeFormatter("en-US", {
    timeZone: "Asia/Manila",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function getResignationStage(item = {}) {
  const stages = Array.isArray(item.approvalStages) ? item.approvalStages : [];
  const currentStage = stages.find((stage) => {
    const status = cleanResignationText(stage?.status).toLowerCase();
    return status === "pending" || status === "current" || status === "for approval";
  });

  if (currentStage) {
    return (
      cleanResignationText(
        currentStage.approver ||
          currentStage.approverName ||
          currentStage.label ||
          currentStage.role,
      ) || "Pending Approval"
    );
  }

  const explicit = cleanResignationText(
    item.currentApprover ||
      item.current_approver ||
      item.approver ||
      item.currentStage ||
      item.current_stage,
  );

  if (explicit && !/^assigned approver$/i.test(explicit)) return explicit;

  const status = getResignationStatus(item).toLowerCase();
  if (["completed", "approved"].includes(status)) return "Completed";
  if (["declined", "rejected", "cancelled", "retained"].includes(status)) {
    return "Closed";
  }

  const meta = item.meta || item.raw?.meta || item.raw || item;
  if (Number(meta.somIsApproved || meta.som_is_approved || 0) === 1) {
    return "Completed";
  }
  if (Number(meta.omIsApproved || meta.om_is_approved || 0) === 1) {
    return "Senior Operations Manager";
  }

  const hasTeamLeader = Boolean(
    cleanResignationText(meta.tlSibsId || meta.tl_sibs_id),
  );
  const teamLeaderApproved =
    Number(meta.tlIsApproved || meta.tl_is_approved || 0) === 1;
  const hideTeamLeader = Boolean(meta.hideTl || meta.hide_tl);

  if (hasTeamLeader && !hideTeamLeader && !teamLeaderApproved) {
    return "Team Leader";
  }

  return "Operations Manager";
}

function getResignationStatusClass(status = "") {
  const normalized = String(status).trim().toLowerCase();

  if (["completed", "approved"].includes(normalized)) {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (["declined", "rejected", "cancelled", "retained"].includes(normalized)) {
    return "border-rose-200 bg-rose-50 text-rose-700";
  }
  if (normalized.includes("notice")) {
    return "border-indigo-200 bg-indigo-50 text-indigo-700";
  }
  return "border-amber-200 bg-amber-50 text-amber-700";
}

function normalizeSelectedEmployeeResignationHistory(result = {}, sibsId = "") {
  const selectedSibsId = normalizeSibsId(sibsId);
  if (!selectedSibsId) return [];

  const records = Array.isArray(result?.data) ? result.data.filter(Boolean) : [];

  return records
    .filter(
      (item) => getResignationEmployeeSibsId(item) === selectedSibsId,
    )
    .sort((left, right) => {
      const leftTime = new Date(
        left?.createdAt || left?.created_at || getResignationDateValue(left) || 0,
      ).getTime();
      const rightTime = new Date(
        right?.createdAt || right?.created_at || getResignationDateValue(right) || 0,
      ).getTime();

      if (
        Number.isFinite(rightTime) &&
        Number.isFinite(leftTime) &&
        rightTime !== leftTime
      ) {
        return rightTime - leftTime;
      }

      return (
        Number(getResignationCaseId(right) || 0) -
        Number(getResignationCaseId(left) || 0)
      );
    });
}

function ResignationHistorySection({ items = [], onView }) {
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
        <p className="text-xs font-bold text-sibs-navy">
          Resignation Application History
        </p>
        <p className="mt-1 text-[10px] font-semibold leading-4 text-sibs-muted">
          Review the selected employee&apos;s previous and current resignation
          applications. Select a record to open the complete case details.
        </p>
      </div>

      <div className="sibs-data-table-shell overflow-hidden rounded-xl border border-sibs-border">
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[980px] border-collapse text-left">
            <thead className="sibs-data-table-head bg-sibs-surface">
              <tr className="sibs-data-table-head-row border-b border-sibs-border">
                {[
                  "Case ID",
                  "Filed Date",
                  "Last Working Day",
                  "Status",
                  "Reason",
                  "Approval Stage",
                ].map((label) => (
                  <th
                    key={label}
                    className="sibs-data-table-th px-3 py-3 text-[10px] font-extrabold uppercase tracking-wide text-sibs-muted"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-sibs-border bg-white">
              {items.map((item, index) => {
                const status = getResignationStatus(item);
                return (
                  <tr
                    key={
                      item?.id ||
                      item?.resignationId ||
                      `resignation-history-${index}`
                    }
                    role="button"
                    tabIndex={0}
                    onClick={() => onView?.(item)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onView?.(item);
                      }
                    }}
                    className="sibs-data-table-row cursor-pointer transition hover:bg-sibs-cream-subtle focus-visible:bg-sibs-cream-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sibs-orange/30"
                  >
                    <td className="px-3 py-3 text-xs font-extrabold text-sibs-orange">
                      {getResignationCaseId(item)}
                    </td>
                    <td className="px-3 py-3 text-xs font-semibold text-sibs-text-secondary">
                      {formatResignationDate(getResignationDateValue(item))}
                    </td>
                    <td className="px-3 py-3 text-xs font-semibold text-sibs-text-secondary">
                      {formatResignationDate(getResignationLastWorkingDate(item))}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-md border px-2 py-1 text-[10px] font-extrabold uppercase ${getResignationStatusClass(
                          status,
                        )}`}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="max-w-[280px] px-3 py-3 text-xs font-semibold text-sibs-text-secondary">
                      <span className="line-clamp-2">
                        {getResignationReason(item)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs font-bold text-sibs-navy">
                      {getResignationStage(item)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="space-y-3 bg-sibs-surface p-3 lg:hidden">
          {items.map((item, index) => {
            const status = getResignationStatus(item);
            return (
              <button
                key={
                  item?.id ||
                  item?.resignationId ||
                  `resignation-history-mobile-${index}`
                }
                type="button"
                onClick={() => onView?.(item)}
                className="w-full rounded-xl border border-sibs-border bg-white p-4 text-left shadow-sm transition hover:border-sibs-orange/30 hover:bg-sibs-cream-subtle"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-sibs-muted">
                      Case ID
                    </p>
                    <p className="mt-1 text-sm font-extrabold text-sibs-orange">
                      {getResignationCaseId(item)}
                    </p>
                  </div>
                  <span
                    className={`inline-flex rounded-md border px-2 py-1 text-[10px] font-extrabold uppercase ${getResignationStatusClass(
                      status,
                    )}`}
                  >
                    {status}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-sibs-muted">
                      Filed
                    </p>
                    <p className="mt-1 font-semibold text-sibs-text-secondary">
                      {formatResignationDate(getResignationDateValue(item))}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-sibs-muted">
                      Last Working Day
                    </p>
                    <p className="mt-1 font-semibold text-sibs-text-secondary">
                      {formatResignationDate(
                        getResignationLastWorkingDate(item),
                      )}
                    </p>
                  </div>
                </div>

                <div className="mt-3 border-t border-sibs-border pt-3">
                  <p className="text-[10px] font-bold uppercase text-sibs-muted">
                    Reason
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs font-semibold text-sibs-text-secondary">
                    {getResignationReason(item)}
                  </p>
                  <p className="mt-2 text-[10px] font-bold text-sibs-navy">
                    Approval Stage: {getResignationStage(item)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function normalizeRole(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function getUserAdminAccessValues(user) {
  const directValues = [
    user?.admin_access,
    user?.adminAccess,
    user?.access,
    user?.gy_user_access,
    user?.gyUserAccess,
  ];

  const assignedAccounts =
    user?.assignedAccounts || user?.assigned_accounts || user?.accounts || [];
  const assignedValues = Array.isArray(assignedAccounts)
    ? assignedAccounts.flatMap((account) => [
        account?.admin_access,
        account?.adminAccess,
        account?.access,
        account?.gy_user_access,
        account?.gyUserAccess,
      ])
    : [];

  return [...directValues, ...assignedValues]
    .filter(
      (value) => value !== null && value !== undefined && value !== "",
    )
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value));
}

function canEditProfileDetails(user) {
  const allowedAccessValues = new Set([1, 2, 3, 7]);
  const accessValues = getUserAdminAccessValues(user);

  // assigned_accounts.admin_access is authoritative whenever it is available.
  if (accessValues.length > 0) {
    return accessValues.some((value) => allowedAccessValues.has(value));
  }

  const roles = [
    user?.resolvedRole,
    user?.resolved_role,
    user?.role,
    user?.userRole,
    user?.user_role,
    user?.accountType,
    user?.user_type,
    user?.gy_user_type,
    user?.adminRole,
    user?.admin_role,
    user?.roleName,
    user?.role_name,
  ]
    .map(normalizeRole)
    .filter(Boolean);

  const allowedRoles = new Set([
    "ta",
    "talent_acquisition",
    "hr",
    "human_resource",
    "human_resources",
    "hr_admin",
    "hradmin",
    "super_admin",
    "superadmin",
    "super_administrator",
  ]);

  return roles.some((role) => allowedRoles.has(role));
}

function canManageEmployeePosition(user) {
  return canEditProfileDetails(user);
}

/*
 * Employee profile editing is intentionally restricted to the canonical
 * assigned_accounts.admin_access values:
 * 1 = TA, 2 = HR, 3 = HR Admin, 7 = Super Admin.
 */

export default function EmployeeDataPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user: currentUser } = useUser();

  const [employee, setEmployee] = useState(null);
  const [draftEmployee, setDraftEmployee] = useState(null);
  const [activeTab, setActiveTab] = useState("personal.basic");
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingPds, setIsGeneratingPds] = useState(false);
  const [openProfilePictureModal, setOpenProfilePictureModal] = useState(false);
  const [openProfileDropdown, setOpenProfileDropdown] = useState(false);
  const [openAddResignation, setOpenAddResignation] = useState(false);
  const [selectedResignation, setSelectedResignation] = useState(null);
  const [resignationHistory, setResignationHistory] = useState([]);
  const [resignationHistoryLoading, setResignationHistoryLoading] = useState(true);
  const [statusModal, setStatusModal] = useState({
    open: false,
    type: "success",
    title: "",
    message: "",
  });

  const displayEmployee = isEditing ? draftEmployee || employee : employee;
  const canEditDetails = canEditProfileDetails(currentUser);
  const canManagePosition = canManageEmployeePosition(currentUser);
  const activePrimary = getActivePrimaryKey(activeTab);
  const activeSubTab = String(activeTab).includes(".")
    ? String(activeTab).split(".")[1]
    : "";
  const activeProfileLabel =
    activePrimary === "resignation-history"
      ? { primary: "Resignation History", secondary: "Application Records" }
      : activePrimary === "chwcp"
        ? { primary: "CHWCP", secondary: "Coverage" }
        : activePrimary === "position"
          ? { primary: "Position", secondary: "Employee Assignment" }
          : getActiveProfileLabel(activeTab);
  const activeSectionSupportsSave =
    activePrimary === "position" ||
    (activePrimary === "personal" && activeSubTab !== "blue-box") ||
    Boolean(getStructuredProfileSection(activePrimary));
  const canEditActiveSection =
    activePrimary === "position" ? canManagePosition : canEditDetails;
  const visibleTabs = useMemo(
    () =>
      buildEmployeeProfileTabs({
        includeResignationHistory: resignationHistory.length > 0,
        includePosition: canManagePosition,
      }),
    [canManagePosition, resignationHistory.length],
  );

  const selectedEmployeeSibsId = getProfileSibsId(employee);

  useEffect(() => {
    let cancelled = false;

    async function loadResignationHistory() {
      if (!selectedEmployeeSibsId) {
        if (!cancelled) {
          setResignationHistory([]);
          setResignationHistoryLoading(false);
        }
        return;
      }

      setResignationHistoryLoading(true);

      try {
        const result = await getSupervisorResignations();
        if (cancelled) return;

        setResignationHistory(
          result?.success
            ? normalizeSelectedEmployeeResignationHistory(
                result,
                selectedEmployeeSibsId,
              )
            : [],
        );
      } catch (error) {
        if (cancelled) return;
        console.error("Failed to load selected employee resignation history:", error);
        setResignationHistory([]);
      } finally {
        if (!cancelled) setResignationHistoryLoading(false);
      }
    }

    void loadResignationHistory();

    return () => {
      cancelled = true;
    };
  }, [selectedEmployeeSibsId]);

  useEffect(() => {
    if (
      activeTab === RESIGNATION_HISTORY_TAB.key &&
      resignationHistory.length === 0 &&
      !resignationHistoryLoading
    ) {
      setActiveTab("personal.basic");
    }
  }, [activeTab, resignationHistory.length, resignationHistoryLoading]);

  useEffect(() => {
    let cancelled = false;

    async function fetchEmployee(explicitSibsId) {
      const sibsId =
        explicitSibsId ||
        location.state?.sibsId ||
        sessionStorage.getItem("selectedEmployeeId") ||
        sessionStorage.getItem("selectedCandidateId");

      if (!sibsId) {
        navigate("/employee", { replace: true });
        return;
      }

      setLoading(true);
      setIsEditing(false);
      setDraftEmployee(null);

      try {
        const [employeeResult, sectionsResult] = await Promise.allSettled([
          getEmployeeById(sibsId),
          getEmployeeProfileSections(sibsId),
        ]);

        if (cancelled) return;

        const employeeResponse =
          employeeResult.status === "fulfilled" ? employeeResult.value : null;
        const sectionsResponse =
          sectionsResult.status === "fulfilled" ? sectionsResult.value : null;

        if (!employeeResponse?.success || !employeeResponse?.data) {
          navigate("/employee", { replace: true });
          return;
        }

        const baseEmployee = buildEditableEmployee(employeeResponse.data);
        const mergedEmployee =
          sectionsResponse?.success && sectionsResponse?.data
            ? mergeEmployeeProfileSections(baseEmployee, sectionsResponse.data)
            : baseEmployee;

        setEmployee(buildEditableEmployee(mergedEmployee));

        if (!sectionsResponse?.success) {
          setStatusModal({
            open: true,
            type: "error",
            title: "Structured Profile Not Loaded",
            message:
              sectionsResponse?.message ||
              "The employee record loaded, but some structured profile sections could not be loaded.",
          });
        }
      } catch (error) {
        console.error("Failed to fetch profile:", error);
        if (!cancelled) navigate("/employee", { replace: true });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchEmployee();

    function handleSelectedEmployeeEvent(event) {
      const newSibsId = event?.detail?.sibsId;

      if (newSibsId) {
        void fetchEmployee(newSibsId);
      }
    }

    window.addEventListener(
      "sibs:selected-employee-changed",
      handleSelectedEmployeeEvent,
    );

    return () => {
      cancelled = true;
      window.removeEventListener(
        "sibs:selected-employee-changed",
        handleSelectedEmployeeEvent,
      );
    };
  }, [
    location.key,
    location.state?.sibsId,
    location.state?.timestamp,
    navigate,
  ]);

  function showFeedback(message, type = "success", title) {
    setStatusModal({
      open: true,
      type,
      title: title || (type === "error" ? "Action Failed" : "Action Complete"),
      message,
    });
  }

  function closeStatusModal() {
    setStatusModal({
      open: false,
      type: "success",
      title: "",
      message: "",
    });
  }

  function openResignationModal() {
    setOpenProfileDropdown(false);
    setOpenAddResignation(true);
  }

  function openResignationDetails(item) {
    if (!item) return;

    setOpenProfileDropdown(false);
    setSelectedResignation(item);
  }

  async function handleGeneratePds() {
    const sibsId = getProfileSibsId(employee || displayEmployee);
    if (!sibsId || isGeneratingPds) return;

    const employeeName =
      getFullName(displayEmployee || employee) || "Employee";
    const previewWindow = window.open("", "_blank");
    if (previewWindow) {
      previewWindow.opener = null;
      previewWindow.document.title = `Generating SiBS Employee PDS - ${employeeName}`;
      previewWindow.document.body.textContent =
        "Generating employee Personal Data Sheet (PDS)...";
    }

    setIsGeneratingPds(true);
    try {
      const result = await getEmployeePdsPdf(sibsId);
      if (!result.success || !result.data) {
        throw new Error(
          result.message || "Unable to generate the employee PDS.",
        );
      }

      const objectUrl = URL.createObjectURL(result.data);
      if (previewWindow) {
        previewWindow.location.replace(objectUrl);
      } else {
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = result.filename || `${sibsId}_Employee_PDS.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        showFeedback(
          "The PDF preview was blocked, so the employee PDS was downloaded instead.",
          "success",
          "PDS Generated",
        );
      }
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (error) {
      if (previewWindow && !previewWindow.closed) previewWindow.close();
      showFeedback(
        error?.response?.data?.message ||
          error?.message ||
          "Unable to generate the employee PDS.",
        "error",
        "PDS Generation Failed",
      );
    } finally {
      setIsGeneratingPds(false);
    }
  }

  function startEditing() {
    if (
      !employee ||
      isSaving ||
      !canEditActiveSection ||
      activePrimary === "chwcp" ||
      activePrimary === "resignation-history" ||
      !activeSectionSupportsSave
    ) {
      return;
    }

    setOpenProfileDropdown(false);
    setDraftEmployee(buildEditableEmployee(employee));
    setIsEditing(true);
  }

  function cancelEditing() {
    if (isSaving) return;

    setDraftEmployee(null);
    setIsEditing(false);
  }

  async function saveProfileChanges() {
    if (!draftEmployee || !employee || isSaving) return;

    const sibsId = getProfileSibsId(employee);

    if (!sibsId) {
      showFeedback(
        "The employee SIBS ID is missing. The profile could not be saved.",
        "error",
        "Profile Update Failed",
      );
      return;
    }

    const payload = buildChangedProfilePayload(draftEmployee, employee);

    if (Object.keys(payload).length === 0) {
      setDraftEmployee(null);
      setIsEditing(false);
      showFeedback(
        "No changes were detected in the employee profile.",
        "success",
        "No Changes",
      );
      return;
    }

    setIsSaving(true);

    try {
      const result = await updateEmployeeProfile(sibsId, payload);

      if (!result?.success || !result?.data) {
        showFeedback(
          result?.message || "Failed to update the employee profile.",
          "error",
          "Profile Update Failed",
        );
        return;
      }

      const updatedEmployee = buildEditableEmployee(
        mergeEmployeeProfileSections(result.data, employee),
      );

      setEmployee(updatedEmployee);
      setDraftEmployee(null);
      setIsEditing(false);

      showFeedback(
        result.message || "Employee profile updated successfully.",
        "success",
        "Profile Updated",
      );
    } catch (error) {
      console.error("Failed to update employee profile:", error);
      showFeedback(
        error?.message || "Failed to update the employee profile.",
        "error",
        "Profile Update Failed",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function saveStructuredProfileChanges(section) {
    if (!draftEmployee || !employee || isSaving) return;

    const sibsId = getProfileSibsId(employee);

    if (!sibsId) {
      showFeedback(
        "The employee SIBS ID is missing. The section could not be saved.",
        "error",
        "Section Update Failed",
      );
      return;
    }

    const payload = buildEmployeeProfileSectionPayload(section, draftEmployee);

    if (!payload) {
      showFeedback(
        "The selected profile section is not supported by this endpoint.",
        "error",
        "Section Update Failed",
      );
      return;
    }

    setIsSaving(true);

    try {
      const result = await updateEmployeeProfileSection(
        sibsId,
        section,
        payload,
      );

      if (!result?.success || !result?.data) {
        showFeedback(
          result?.message || "Failed to update the employee section.",
          "error",
          "Section Update Failed",
        );
        return;
      }

      const updatedEmployee = buildEditableEmployee(
        mergeEmployeeProfileSections(employee, result.data),
      );

      setEmployee(updatedEmployee);
      setDraftEmployee(null);
      setIsEditing(false);

      showFeedback(
        result.message || "Employee section saved successfully.",
        "success",
        "Section Updated",
      );
    } catch (error) {
      console.error("Failed to update employee profile section:", error);
      showFeedback(
        error?.message || "Failed to update the employee section.",
        "error",
        "Section Update Failed",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function saveChanges() {
    if (activePrimary === "personal" || activePrimary === "position") {
      return saveProfileChanges();
    }

    const structuredSection = getStructuredProfileSection(activePrimary);

    if (structuredSection) {
      return saveStructuredProfileChanges(structuredSection);
    }

    return undefined;
  }

  function handleTabChange(nextTab) {
    if (isSaving || nextTab === activeTab) return;

    if (
      !visibleTabs.some((tab) => {
        if (tab.key === nextTab) return true;
        return tab.children?.some((child) => child.key === nextTab);
      })
    ) {
      return;
    }

    if (isEditing) {
      showFeedback(
        "Save or cancel your changes before opening another profile section.",
        "error",
        "Unsaved Changes",
      );
      return;
    }

    setActiveTab(nextTab);
  }

  function updateDraftField(field, value) {
    setDraftEmployee((previous) => ({
      ...(previous || buildEditableEmployee(employee)),
      [field]: value,
    }));
  }

  function updateDraftList(listKey, nextList) {
    setDraftEmployee((previous) => ({
      ...(previous || buildEditableEmployee(employee)),
      [listKey]: nextList,
    }));
  }

  function updateEmployeeListImmediately(listKey, nextList) {
    setEmployee((previous) => ({ ...previous, [listKey]: nextList }));
  }

  function handleContextAction(action) {
    if (action === "print") {
      window.print();
      return;
    }

    if (action === "sync") {
      showFeedback(
        "The current employee state is ready for synchronization. Connect this action to your employee refresh endpoint.",
        "success",
        "Sync Ready",
      );
    }
  }

  const sectionProps = {
    employee,
    displayEmployee,
    isEditing,
    isSaving,
    canEditDetails,
    canEditPreferredNameColor: Number(currentUser?.admin_access ?? currentUser?.adminAccess ?? currentUser?.access ?? 0) === 7,
    onEdit:
      canEditActiveSection &&
      activeSectionSupportsSave &&
      activePrimary !== "chwcp" &&
      activePrimary !== "resignation-history"
        ? startEditing
        : undefined,
    onSave: saveChanges,
    onCancel: cancelEditing,
    onChange: updateDraftField,
    onListChange: updateDraftList,
    onDocumentsChange: (nextDocuments) =>
      updateEmployeeListImmediately("documents", nextDocuments),
    onCommitNote: (notes, notesHistory) =>
      setEmployee((previous) => ({
        ...previous,
        notes,
        notesHistory,
      })),
    onFeedback: showFeedback,
  };

  return (
    <div
      onClick={() => setOpenProfileDropdown(false)}
      className="sibs-dashboard-shell flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-sibs-canvas font-jakarta"
    >
      <Header />

      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-sibs-canvas px-3 py-4 sm:p-6">
        <div className="mx-auto w-full max-w-[1600px]">
          <div className="mb-4 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => navigate("/employee")}
              className="inline-flex items-center gap-1.5"
            >
              <ChevronLeft
                size={15}
                className="text-sibs-orange transition hover:scale-110"
              />
              <span className="text-sm font-bold text-sibs-navy hover:text-sibs-orange">
                Back to Employees
              </span>
            </button>

            <div className="hidden min-w-0 items-center gap-1.5 text-[10px] font-semibold text-sibs-muted sm:flex">
              <span>SiBS HRIS Portal</span>
              <span>/</span>
              <span>Employee Directory</span>
              <span>/</span>
              <span className="max-w-[260px] truncate font-black text-sibs-navy">
                {displayEmployee
                  ? `${displayEmployee.lastName || ""}, ${
                      displayEmployee.firstName || ""
                    }`.toUpperCase()
                  : "EMPLOYEE"}
              </span>
            </div>
          </div>

          {loading ? (
            <EmployeeProfileSkeleton />
          ) : !displayEmployee ? (
            <div className="rounded-2xl border border-sibs-border bg-white p-6 text-sm font-semibold text-sibs-muted shadow-sm">
              Profile not found.
            </div>
          ) : (
            <div className="sibs-page-header-in space-y-4 sm:space-y-5">
              <EmployeeProfileHeader
                employee={displayEmployee}
                apiUrl={API_URL}
                onGeneratePds={handleGeneratePds}
                isGeneratingPds={isGeneratingPds}
                canEdit={
                  canEditActiveSection &&
                  activeSectionSupportsSave &&
                  activePrimary !== "chwcp" &&
                  activePrimary !== "resignation-history"
                }
                isEditing={isEditing}
                isSaving={isSaving}
                onEdit={startEditing}
                onCancel={cancelEditing}
                onSave={saveChanges}
                onRequestChange={openResignationModal}
                onToggleMore={(event) => {
                  event?.stopPropagation?.();
                  setOpenProfileDropdown((previous) => !previous);
                }}
                moreOpen={openProfileDropdown}
                onAvatarClick={(event) => {
                  event?.stopPropagation?.();
                  setOpenProfilePictureModal(true);
                }}
                morePanel={
                  <div
                    className="sibs-profile-dropdown-panel absolute right-0 top-full z-[70] mt-2"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <ProfileDropdown
                      openModal={openResignationModal}
                      openDropdown={setOpenProfileDropdown}
                    />
                  </div>
                }
              />

              <EmployeeProfileNavigation
                activeTab={activeTab}
                onTabChange={handleTabChange}
                tabs={visibleTabs}
              />

              <div className="sibs-page-card-in grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
                <section
                  key={activeTab}
                  className="sibs-profile-tab-panel min-w-0 rounded-2xl border border-sibs-border bg-white p-5 shadow-sm"
                >
                  <div className="mb-5 flex min-w-0 flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words text-sm font-black uppercase tracking-wider text-sibs-navy">
                        {activeProfileLabel.primary}
                        {activeProfileLabel.secondary
                          ? ` - ${activeProfileLabel.secondary}`
                          : ""}
                      </h2>
                      <p className="mt-0.5 text-[10px] font-semibold text-slate-400">
                        {activePrimary === "resignation-history"
                          ? "Read-only resignation application history for the selected employee."
                          : activePrimary === "chwcp"
                            ? "Read-only CHWCP shared and personal coverage for the selected employee."
                            : activePrimary === "position"
                              ? isEditing
                                ? "Enter the employee's official position, then save the profile update."
                                : "HRIS-managed employee position maintained by authorized HR and Talent Acquisition users."
                              : isEditing
                                ? "Editable input mode. Save the profile to lock the current updates."
                                : "Official record values are shown from the existing employee data source."}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap sm:self-start">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          isEditing
                            ? "animate-pulse bg-amber-400"
                            : "bg-sibs-navy"
                        }`}
                      />
                      <span className="text-[10px] font-bold uppercase text-slate-500">
                        {activePrimary === "resignation-history" || activePrimary === "chwcp"
                          ? "View Only"
                          : isEditing
                            ? "Modified Draft"
                            : "Official Profile Record"}
                      </span>
                    </div>
                  </div>

                  {activePrimary === "resignation-history" ? (
                    <ResignationHistorySection
                      items={resignationHistory}
                      onView={openResignationDetails}
                    />
                  ) : activePrimary === "chwcp" ? (
                    <ChwcpCoverageSection
                      sibsId={getProfileSibsId(employee)}
                    />
                  ) : activePrimary === "position" ? (
                    <PositionSection
                      employee={displayEmployee}
                      isEditing={isEditing}
                      isSaving={isSaving}
                      canEditDetails={canManagePosition}
                      onEdit={startEditing}
                      onChange={updateDraftField}
                      onSave={saveChanges}
                      onCancel={cancelEditing}
                    />
                  ) : (
                    <EmployeeProfileContent
                      activePrimary={activePrimary}
                      activeSubTab={activeSubTab}
                      sectionProps={sectionProps}
                    />
                  )}
                </section>

                <EmployeeProfileContextPanel
                  employee={employee}
                  onNavigate={handleTabChange}
                  onAction={handleContextAction}
                />
              </div>
            </div>
          )}
        </div>
      </main>

      <EmployeeProfilePictureModal
        open={openProfilePictureModal}
        employee={displayEmployee}
        apiUrl={API_URL}
        onClose={() => setOpenProfilePictureModal(false)}
      />

      {Boolean(openAddResignation) && (
        <Suspense fallback={null}>
          <ResignationModal
            open={Boolean(openAddResignation)}
            onClose={() => setOpenAddResignation(false)}
            onSuccess={() => setOpenAddResignation(false)}
            setStatusModal={setStatusModal}
          />
        </Suspense>
      )}

      {Boolean(selectedResignation) && (
        <Suspense fallback={null}>
          <ViewResignationModal
            open={Boolean(selectedResignation)}
            item={selectedResignation}
            currentUser={currentUser}
            onClose={() => setSelectedResignation(null)}
          />
        </Suspense>
      )}

      <ConfirmModal
        open={Boolean(statusModal.open)}
        variant={statusModal.type === "error" ? "danger" : "primary"}
        title={statusModal.title || "Notification"}
        description={statusModal.message || ""}
        confirmLabel="OK"
        cancelLabel="Close"
        onConfirm={closeStatusModal}
        onClose={closeStatusModal}
      />
    </div>
  );
}

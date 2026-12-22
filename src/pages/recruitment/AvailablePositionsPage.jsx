import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";
import Header from "../../components/layout/Header";
import { useUser } from "../../services/context/UserContext";
import { ConfirmModal, PageHeaderHero } from "@/components/ui";
import { Database, Plus, RefreshCw, RotateCcw } from "lucide-react";
import PaginationTable from "../../services/pagination/PaginationTable";
import {
  createAvailablePosition,
  getAvailablePositionMeta,
  getAvailablePositions,
  relinkAvailablePositionJobDescription,
  updateAvailablePosition,
  updateAvailablePositionStatus,
} from "../../lib/axios/getAvailablePosition";
import { isCancellation } from "../../lib/axios/cancellation";
import { getAvailablePositionApprovalUsers } from "../../lib/axios/getAvailablePositionApprovalSettings";
import useApprovalRuleRevision from "../../hooks/useApprovalRuleRevision";
import {
  approveAvailablePositionRequest,
  getAvailablePositionApprovalRequests,
  rejectAvailablePositionRequest,
} from "../../lib/axios/getApprovalRequest";
import { getApprovedJobDescriptions } from "../../lib/axios/getJobDescription";
import {
  cleanText,
  getUserDisplayName,
  sameText,
} from "../../lib/utils/availablePositions/availablePositionsHelpers";
import {
  emptyForm,
  AVAILABLE_POSITION_STATUS_TABS,
  LOCATION_SITE_OPTIONS,
  POSITIONS_PER_PAGE,
  STATUS_FILTER_OPTIONS,
  STATUS_OPTIONS,
} from "../../lib/utils/availablePositions/availablePositionsConstants";
import PositionFormModal from "../../components/modals/availablePositions/PositionFormModal";
import AvailablePositionsConfirmationModal from "../../components/modals/availablePositions/AvailablePositionsConfirmationModal";
import AvailablePositionsTable from "../../components/tables/availablePositions/AvailablePositionsTable";
import {
  normalizeAvailablePositionRecord,
  normalizeAvailablePositionRecords,
} from "../../lib/utils/availablePositions/availablePositionId";
import { getAvailablePositionSearchText } from "../../lib/utils/availablePositions/availablePositionsPresentation";

const UNLINKED_JD_TAB = "Unlinked From Job Descriptions";
const UNLINKED_JD_STATUS = "Unlinked from JD";

function normalizeSibsId(value = "") {
  return cleanText(value).replace(/^SIBS[-_ ]?/i, "");
}

function normalizeText(value = "") {
  return String(value || "")
    .trim()
    .toLowerCase();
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

function getCurrentUserAuditLabel(user = {}) {
  const sibsId = getCurrentUserSibsId(user);

  const lastName = cleanText(
    user?.lastName ||
      user?.last_name ||
      user?.surname ||
      user?.familyName ||
      user?.family_name ||
      "",
  );

  const firstName = cleanText(
    user?.firstName ||
      user?.first_name ||
      user?.givenName ||
      user?.given_name ||
      "",
  );

  const middleName = cleanText(
    user?.middleName ||
      user?.middle_name ||
      "",
  );

  const structuredName =
    lastName && firstName
      ? `${lastName}, ${[firstName, middleName]
          .filter(Boolean)
          .join(" ")}`
      : "";

  const fallbackName = getUserDisplayName(user);

  const displayName =
    structuredName ||
    cleanText(fallbackName);

  if (sibsId && displayName) {
    return `${sibsId} - ${displayName}`;
  }

  return displayName || sibsId || "Unknown User";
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
      row?.username,
  );
}

function getRequestValue(request = {}, keys = [], fallback = "") {
  const raw = request.raw || {};

  for (const key of keys) {
    const value = request[key] ?? raw[key];

    if (cleanText(value)) {
      return value;
    }
  }

  return fallback;
}

function normalizeApprovalStatus(value = "") {
  const status = cleanText(value).toLowerCase();

  if (!status) return "For Approval";
  if (status === "pending") return "For Approval";
  if (status === "for review") return "For Approval";
  if (status === "for approval") return "For Approval";
  if (["approved", "approve", "published"].includes(status)) return "Approved";
  if (status === "rejected" || status === "declined") return "Rejected";

  return cleanText(value);
}

function normalizeJdLinkStatus(value = "") {
  const status = normalizeText(value);

  if (!status) {
    return "Linked";
  }

  if (
    status === "unlinked from jd" ||
    status === "unlinked from job description" ||
    status === "unlinked from job descriptions" ||
    status === "unlinked"
  ) {
    return UNLINKED_JD_STATUS;
  }

  return cleanText(value);
}

function getPositionJdLinkStatus(position = {}) {
  const raw = position.raw || {};

  return normalizeJdLinkStatus(
    position.jdLinkStatus ||
      position.jd_link_status ||
      raw.jdLinkStatus ||
      raw.jd_link_status ||
      "",
  );
}

function normalizeAvailablePositionApprovalRequest(request = {}) {
  const raw = request.raw || {};

  const recordId = getRequestValue(
    request,
    [
      "rawId",
      "raw_id",
      "availablePositionId",
      "available_position_id",
      "positionRecordId",
      "position_record_id",
    ],
    "",
  );

  const positionId = getRequestValue(
    request,
    ["positionId", "position_id"],
    recordId || request.id || "",
  );

  return normalizeAvailablePositionRecord({
    ...raw,
    ...request,

    id: recordId || request.id,

    rawId: recordId || request.rawId || request.raw_id || "",

    raw_id: recordId || request.raw_id || request.rawId || "",

    positionId,
    position_id: positionId,

    positionTitle: getRequestValue(
      request,
      ["positionTitle", "position_title", "title"],
      request.title || "",
    ),

    position_title: getRequestValue(
      request,
      ["position_title", "positionTitle", "title"],
      request.title || "",
    ),

    jdCode: getRequestValue(request, ["jdCode", "jd_code"], ""),

    jd_code: getRequestValue(request, ["jd_code", "jdCode"], ""),

    documentTitle: getRequestValue(
      request,
      ["documentTitle", "document_title"],
      "",
    ),

    document_title: getRequestValue(
      request,
      ["document_title", "documentTitle"],
      "",
    ),

    department: getRequestValue(request, ["department", "departmentName"], ""),

    accountName: getRequestValue(
      request,
      ["accountName", "account_name", "account"],
      "",
    ),

    account_name: getRequestValue(
      request,
      ["account_name", "accountName", "account"],
      "",
    ),

    locationSite: getRequestValue(
      request,
      ["locationSite", "location_site"],
      "",
    ),

    location_site: getRequestValue(
      request,
      ["location_site", "locationSite"],
      "",
    ),

    status: getRequestValue(
      request,
      ["positionStatus", "position_status"],
      "Inactive",
    ),

    approvalRequestId:
      request.id || request.requestId || request.request_id || "",

    approval_request_id:
      request.id || request.request_id || request.requestId || "",

    approvalStatus: normalizeApprovalStatus(
      request.status ||
        request.approvalStatus ||
        request.approval_status ||
        request.recruitmentSettingsStatus ||
        request.recruitment_settings_status,
    ),

    approval_status: normalizeApprovalStatus(
      request.status ||
        request.approval_status ||
        request.approvalStatus ||
        request.recruitment_settings_status ||
        request.recruitmentSettingsStatus,
    ),

    requestedBy: request.requestedBy || request.requested_by || "",

    requested_by: request.requested_by || request.requestedBy || "",

    dateRequested: request.dateRequested || request.requestDate || "",

    date_requested: request.date_requested || request.dateRequested || "",
  });
}

function getAvailablePositionMergeKeys(position = {}) {
  const raw = position.raw || {};

  return [
    position.rawId,
    position.raw_id,
    position.sourcePositionId,
    position.source_position_id,
    position.positionId,
    position.position_id,
    position.id,
    position.availablePositionId,
    position.available_position_id,
    position.positionRecordId,
    position.position_record_id,
    raw.rawId,
    raw.raw_id,
    raw.positionId,
    raw.position_id,
    raw.availablePositionId,
    raw.available_position_id,
    raw.positionRecordId,
    raw.position_record_id,
    raw.id,
  ]
    .map((value) => cleanText(value).toLowerCase())
    .filter(Boolean);
}

function getAvailablePositionApprovalRequestId(position = {}) {
  const raw = position.raw || {};

  return cleanText(
    position.approvalRequestId ||
      position.approval_request_id ||
      position.requestId ||
      position.request_id ||
      raw.approvalRequestId ||
      raw.approval_request_id ||
      "",
  );
}

function mergeAvailablePositionApprovalRequests(positions = [], requests = []) {
  const merged = normalizeAvailablePositionRecords(positions);

  requests.forEach((request) => {
    const approvalPosition = normalizeAvailablePositionApprovalRequest(request);

    const approvalKeys = new Set(
      getAvailablePositionMergeKeys(approvalPosition),
    );

    const matchIndex = merged.findIndex((position) =>
      getAvailablePositionMergeKeys(position).some((key) =>
        approvalKeys.has(key),
      ),
    );

    if (matchIndex < 0) {
      return;
    }

    merged[matchIndex] = {
      ...merged[matchIndex],

      approvalRequestId: approvalPosition.approvalRequestId,

      approval_request_id: approvalPosition.approval_request_id,

      approvalStatus: merged[matchIndex].approvalStatus || approvalPosition.approvalStatus,

      approval_status: merged[matchIndex].approval_status || approvalPosition.approval_status,
    };
  });

  return merged;
}

export default function AvailablePositionsPage() {
  const mainRef = useRef(null);
  const positionLoadSequence = useRef(0);
  const location = useLocation();
  const globalSearchParams = new URLSearchParams(location.search);
  const globalSearchPosition = globalSearchParams.get("globalSearch")?.trim() || "";
  const globalSearchLookup = globalSearchParams.get("globalSearchLookup")?.trim() || globalSearchPosition;

  const { user } = useUser();

  const currentUserSibsId = useMemo(
    () => getCurrentUserSibsId(user),
    [user],
  );

  const currentUserAuditLabel = useMemo(
    () => getCurrentUserAuditLabel(user),
    [user],
  );

  const [positionList, setPositionList] = useState([]);

  const [meta, setMeta] = useState({
    statusOptions: [],
    departments: [],
    accounts: [],
  });

  const [approvedJdPositions, setApprovedJdPositions] = useState([]);

  const [isLoading, setIsLoading] = useState(true);

  const [isSaving, setIsSaving] = useState(false);

  const [isRefreshing, setIsRefreshing] = useState(false);

  const [canApproveAvailablePositions, setCanApproveAvailablePositions] =
    useState(false);
  const approvalRuleRevision = useApprovalRuleRevision("availablePositions");

  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState(globalSearchPosition);

  const [statusFilter, setStatusFilter] = useState("All");

  const [departmentFilter, setDepartmentFilter] = useState("All");

  const [accountFilter, setAccountFilter] = useState("All");

  const [locationFilter, setLocationFilter] = useState("All");

  const [showFormModal, setShowFormModal] = useState(false);

  const [formMode, setFormMode] = useState("add");

  const [positionForm, setPositionForm] = useState(emptyForm);

  const [editTarget, setEditTarget] = useState(null);

  const [confirmState, setConfirmState] = useState(null);

  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!globalSearchPosition) return;
    setSearch(globalSearchPosition);
    setStatusFilter("All");
    setDepartmentFilter("All");
    setAccountFilter("All");
    setLocationFilter("All");
    setCurrentPage(1);
  }, [location.key, globalSearchPosition]);

  const [statusModal, setStatusModal] = useState({
    open: false,
    type: "success",
    title: "",
    message: "",
  });

  function openStatusModal(type, title, message) {
    setStatusModal({
      open: true,
      type,
      title,
      message,
    });
  }

  function closeStatusModal() {
    setStatusModal((prev) => ({
      ...prev,
      open: false,
    }));
  }

  const databaseStatusOptions = STATUS_OPTIONS;

  const activeStatus = "Active";

  const inactiveStatus = "Inactive";

  const statusFilterOptions = useMemo(() => {
    return STATUS_FILTER_OPTIONS.map((status) => ({
      id: status,
      value: status,
      label: status === "All" ? "All Statuses" : status,
    }));
  }, []);

  const departmentOptions = useMemo(() => {
    return Array.isArray(meta.departments) ? meta.departments : [];
  }, [meta.departments]);

  const accountOptions = useMemo(() => {
    return Array.isArray(meta.accounts) ? meta.accounts : [];
  }, [meta.accounts]);

  const filteredAccountOptions = useMemo(() => {
    if (departmentFilter === "All") {
      return accountOptions;
    }

    return accountOptions.filter(
      (account) => String(account.departmentId) === String(departmentFilter),
    );
  }, [accountOptions, departmentFilter]);

  const departmentFilterOptions = useMemo(() => {
    return [
      {
        id: "All",
        value: "All",
        label: "All Departments",
      },

      ...departmentOptions.map((department) => ({
        id: department.departmentId,

        value: department.departmentId,

        label: department.departmentName,
      })),
    ];
  }, [departmentOptions]);

  const accountFilterOptions = useMemo(() => {
    return [
      {
        id: "All",
        value: "All",
        label: "All Accounts",
      },

      ...filteredAccountOptions.map((account) => ({
        id: account.accountId,

        value: account.accountId,

        label: account.accountName,

        description: account.accountGhlName || "",

        searchText: [
          account.accountId,
          account.accountName,
          account.accountGhlName,
          account.departmentId,
        ]
          .filter(Boolean)
          .join(" "),
      })),
    ];
  }, [filteredAccountOptions]);

  const locationFilterOptions = useMemo(() => {
    return [
      {
        id: "All",
        value: "All",
        label: "All Locations",
      },

      ...LOCATION_SITE_OPTIONS.map((location) => ({
        id: location,
        value: location,
        label: location,
      })),
    ];
  }, []);

  function scrollToTop(behavior = "auto") {
    requestAnimationFrame(() => {
      if (mainRef.current && typeof mainRef.current.scrollTo === "function") {
        mainRef.current.scrollTo({
          top: 0,
          left: 0,
          behavior,
        });
      } else if (mainRef.current) {
        mainRef.current.scrollTop = 0;
        mainRef.current.scrollLeft = 0;
      }

      if (typeof window !== "undefined" && typeof window.scrollTo === "function") {
        window.scrollTo({
          top: 0,
          left: 0,
          behavior,
        });
      }

      if (typeof document !== "undefined") {
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      }
    });
  }

  const refreshPositions = useCallback(
    async ({ showPageLoading = true } = {}) => {
      const requestSequence = ++positionLoadSequence.current;
      if (showPageLoading) {
        setIsLoading(true);
      }

      setLoadError("");

      try {
        const [
          metaResponse,
          positionsResponse,
          approvedJdResponse,
          approvalRequestsResponse,
          targetedPositionsResponse,
        ] = await Promise.all([
          getAvailablePositionMeta(),

          getAvailablePositions({
            page: 1,
            limit: 500,
            search: "",
            status: "All",
            departmentId: "All",
            accountId: "All",
          }),

          getApprovedJobDescriptions({
            page: 1,
            limit: 500,
            search: "",
          }),

          getAvailablePositionApprovalRequests({
            page: 1,
            limit: 500,
            search: "",
            status: "",
            type: "Available Position",
          }),
          globalSearchLookup
            ? getAvailablePositions({ page: 1, limit: 15, search: globalSearchLookup })
            : Promise.resolve({ success: true, data: [] }),
        ]);
        if (requestSequence !== positionLoadSequence.current) return;

        if (!metaResponse?.success) {
          throw new Error(
            metaResponse?.message || "Failed to load position metadata.",
          );
        }

        if (!positionsResponse?.success) {
          throw new Error(
            positionsResponse?.message || "Failed to load available positions.",
          );
        }

        setMeta({
          statusOptions: [...STATUS_OPTIONS],

          departments: Array.isArray(metaResponse.data?.departments)
            ? metaResponse.data.departments.filter(Boolean)
            : [],

          accounts: Array.isArray(metaResponse.data?.accounts)
            ? metaResponse.data.accounts.filter(Boolean)
            : [],
        });

        setPositionList(
          mergeAvailablePositionApprovalRequests(
            [
              ...(Array.isArray(positionsResponse.data) ? positionsResponse.data : []),
              ...(targetedPositionsResponse?.success && Array.isArray(targetedPositionsResponse.data) ? targetedPositionsResponse.data : []),
            ],

            approvalRequestsResponse?.success &&
              Array.isArray(approvalRequestsResponse.data)
              ? approvalRequestsResponse.data
              : [],
          ),
        );

        if (globalSearchLookup && !targetedPositionsResponse?.success) {
          setLoadError("The selected position could not be retrieved. Please refresh to retry.");
        }

        setApprovedJdPositions(
          approvedJdResponse?.success && Array.isArray(approvedJdResponse.data)
            ? approvedJdResponse.data
            : [],
        );
      } catch (error) {
        if (requestSequence !== positionLoadSequence.current || isCancellation(error)) return;
        console.error("Load available positions error:", error);

        const rawMessage = String(error?.message || "");
        const isTechnicalException =
          rawMessage.includes("is not defined") ||
          rawMessage.includes("ReferenceError") ||
          rawMessage.includes("TypeError") ||
          rawMessage.includes("SyntaxError") ||
          rawMessage.includes("Cannot read properties");

        const displayMessage = isTechnicalException
          ? "Unable to load positions due to a server connection issue. Please retry."
          : error?.message || "Failed to load available positions.";

        setLoadError(displayMessage);

        setPositionList([]);

        setApprovedJdPositions([]);

        setMeta({
          statusOptions: [...STATUS_OPTIONS],
          departments: [],
          accounts: [],
        });

        if (showPageLoading) {
          openStatusModal(
            "error",
            "Unable to load positions",
            displayMessage,
          );
        }
      } finally {
        if (requestSequence === positionLoadSequence.current) {
          setIsLoading(false);
        }
      }
    },
    [globalSearchLookup],
  );

  useEffect(() => {
    let cancelled = false;

    async function checkApprovalAccess() {
      const cleanUserSibsId = normalizeSibsId(currentUserSibsId);

      if (!cleanUserSibsId) {
        if (!cancelled) {
          setCanApproveAvailablePositions(false);
        }

        return;
      }

      try {
        const result = await getAvailablePositionApprovalUsers();

        const rows = getApprovalSettingsRows(result);

        const allowed = rows.some(
          (row) =>
            getApprovalSettingsSibsId(row).toLowerCase() ===
            cleanUserSibsId.toLowerCase(),
        );

        if (!cancelled) {
          setCanApproveAvailablePositions(allowed);
        }
      } catch (error) {
        console.error("CHECK AVAILABLE POSITION APPROVAL ACCESS ERROR:", error);

        if (!cancelled) {
          setCanApproveAvailablePositions(false);
        }
      }
    }

    checkApprovalAccess();

    return () => {
      cancelled = true;
    };
  }, [approvalRuleRevision, currentUserSibsId]);

  useLayoutEffect(() => {
    if (
      typeof window !== "undefined" &&
      "scrollRestoration" in window.history
    ) {
      window.history.scrollRestoration = "manual";
    }

    scrollToTop("auto");

    const timer = window.setTimeout(() => {
      scrollToTop("auto");
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    refreshPositions();
  }, [refreshPositions]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing || isSaving) {
      return;
    }

    try {
      setIsRefreshing(true);

      await refreshPositions({
        showPageLoading: false,
      });
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, isSaving, refreshPositions]);

  function requestConfirm({ title, message, confirmLabel, onConfirm }) {
    setConfirmState({
      title,
      message,
      confirmLabel,
      onConfirm,
    });
  }

  function closeConfirm() {
    if (isSaving) {
      return;
    }

    setConfirmState(null);
  }

  function handleAvailablePositionApproval(position, action) {
    if (!canApproveAvailablePositions) {
      openStatusModal(
        "error",
        "Not Allowed",
        "Only users added in Recruitment Settings > Approval Rules > Available Positions can approve or reject this request.",
      );

      return;
    }

    const approvalRequestId = getAvailablePositionApprovalRequestId(position);

    if (!approvalRequestId) {
      openStatusModal(
        "error",
        "Invalid Request",
        "The Available Position approval request ID is missing.",
      );

      return;
    }

    requestConfirm({
      title:
        action === "approve"
          ? "Approve Available Position"
          : "Reject Available Position",

      message:
        action === "approve"
          ? `${
              position.positionTitle || "This position"
            } will be approved and refreshed in the Available Positions table.`
          : `${
              position.positionTitle || "This position"
            } will be rejected and refreshed in the Available Positions table.`,

      confirmLabel: action === "approve" ? "Approve" : "Reject",

      onConfirm: async () => {
        setIsSaving(true);

        try {
          const response =
            action === "approve"
              ? await approveAvailablePositionRequest(approvalRequestId)
              : await rejectAvailablePositionRequest(approvalRequestId);

          if (!response?.success) {
            openStatusModal(
              "error",
              "Approval Update Failed",
              response?.message ||
                "Failed to update the Available Position approval request.",
            );

            return;
          }

          setShowFormModal(false);

          setEditTarget(null);

          await refreshPositions({
            showPageLoading: false,
          });

          openStatusModal(
            "success",
            action === "approve" ? "Position Approved" : "Position Rejected",

            response?.message ||
              `The Available Position request was ${
                action === "approve" ? "approved" : "rejected"
              } successfully.`,
          );
        } catch (error) {
          console.error("Available Position approval action error:", error);

          openStatusModal(
            "error",
            "Approval Update Failed",
            error?.response?.data?.message ||
              error?.message ||
              "Failed to update the Available Position approval request.",
          );
        } finally {
          setIsSaving(false);
          setConfirmState(null);
        }
      },
    });
  }

  function buildAddForm() {
    return {
      ...emptyForm,
      status: "Inactive",
    };
  }

  function resetForm() {
    if (formMode === "edit" && editTarget) {
      setPositionForm({
        id: editTarget.id || "",

        positionId: editTarget.positionId || editTarget.position_id || "",

        position_id: editTarget.position_id || editTarget.positionId || "",

        jdId: editTarget.jdId || editTarget.jd_id || "",

        jd_id: editTarget.jd_id || editTarget.jdId || "",

        jdCode: editTarget.jdCode || editTarget.jd_code || "",

        jd_code: editTarget.jd_code || editTarget.jdCode || "",

        documentTitle:
          editTarget.documentTitle || editTarget.document_title || "",

        document_title:
          editTarget.document_title || editTarget.documentTitle || "",

        positionTitle: editTarget.positionTitle || "",

        departmentId: editTarget.departmentId || "",

        department: editTarget.department || "",

        accountId: editTarget.accountId || "",

        accountName: editTarget.accountName || "",

        accountGhlName: editTarget.accountGhlName || "",

        description: editTarget.description || "",

        preferredSkills: editTarget.preferredSkills || "",

        locationSite: editTarget.locationSite || "",

        status: editTarget.status || "",

        remarks: editTarget.remarks || "",

        approvalStatus:
          editTarget.approvalStatus || editTarget.approval_status || "",

        approval_status:
          editTarget.approval_status || editTarget.approvalStatus || "",

        approvalRequestId:
          editTarget.approvalRequestId || editTarget.approval_request_id || "",

        approval_request_id:
          editTarget.approval_request_id || editTarget.approvalRequestId || "",

        jdLinkStatus:
          editTarget.jdLinkStatus || editTarget.jd_link_status || "Linked",

        jd_link_status:
          editTarget.jd_link_status || editTarget.jdLinkStatus || "Linked",

        createdAt: editTarget.createdAt || editTarget.created_at || null,

        created_at: editTarget.created_at || editTarget.createdAt || null,

        updatedAt: editTarget.updatedAt || editTarget.updated_at || null,

        updated_at: editTarget.updated_at || editTarget.updatedAt || null,
      });

      return;
    }

    setPositionForm(buildAddForm());
  }

  function openAddModal() {
    setFormMode("add");

    setEditTarget(null);

    setPositionForm(buildAddForm());

    setShowFormModal(true);
  }

  function openEditModal(position) {
    setFormMode("edit");

    setEditTarget(position);

    setPositionForm({
      id: position.id || "",

      positionId: position.positionId || position.position_id || "",

      position_id: position.position_id || position.positionId || "",

      jdId: position.jdId || position.jd_id || "",

      jd_id: position.jd_id || position.jdId || "",

      jdCode: position.jdCode || position.jd_code || "",

      jd_code: position.jd_code || position.jdCode || "",

      documentTitle: position.documentTitle || position.document_title || "",

      document_title: position.document_title || position.documentTitle || "",

      positionTitle: position.positionTitle || "",

      departmentId: position.departmentId || "",

      department: position.department || "",

      accountId: position.accountId || "",

      accountName: position.accountName || "",

      accountGhlName: position.accountGhlName || "",

      description: position.description || "",

      preferredSkills: position.preferredSkills || "",

      locationSite: position.locationSite || "",

      status: position.status || "",

      remarks: position.remarks || "",

      approvalStatus: position.approvalStatus || position.approval_status || "",

      approval_status:
        position.approval_status || position.approvalStatus || "",

      approvalRequestId:
        position.approvalRequestId || position.approval_request_id || "",

      approval_request_id:
        position.approval_request_id || position.approvalRequestId || "",

      jdLinkStatus:
        position.jdLinkStatus || position.jd_link_status || "Linked",

      jd_link_status:
        position.jd_link_status || position.jdLinkStatus || "Linked",

      createdAt: position.createdAt || position.created_at || null,

      created_at: position.created_at || position.createdAt || null,

      updatedAt: position.updatedAt || position.updated_at || null,

      updated_at: position.updated_at || position.updatedAt || null,
    });

    setShowFormModal(true);
  }

  function closeFormModal() {
    if (isSaving) {
      return;
    }

    setShowFormModal(false);

    setFormMode("add");

    setEditTarget(null);

    setPositionForm(emptyForm);
  }

  function closeFormAfterSave() {
    setShowFormModal(false);

    setFormMode("add");

    setEditTarget(null);

    setPositionForm(emptyForm);
  }

  async function verifySavedPosition(payload = {}) {
    try {
      const result = await getAvailablePositions({
        page: 1,
        limit: 500,
        search: "",
        status: "All",
        departmentId: "All",
        accountId: "All",
      });

      const rows = normalizeAvailablePositionRecords(result?.data);

      if (result?.success) {
        setPositionList(rows);
      }

      return rows.some((position) => {
        const sameJd =
          payload.jdId || payload.jd_id || payload.jdCode || payload.jd_code
            ? String(position.jdId || position.jd_id || "") ===
                String(payload.jdId || payload.jd_id || "") ||
              sameText(
                position.jdCode || position.jd_code,
                payload.jdCode || payload.jd_code,
              )
            : false;

        const samePosition = sameText(
          position.positionTitle,
          payload.positionTitle,
        );

        const sameLocation = sameText(
          position.locationSite,
          payload.locationSite,
        );

        const sameStatus = sameText(position.status, payload.status);
        const sameRecord = formMode !== "edit" ||
          (editTarget && String(position.id) === String(editTarget.id));
        return sameRecord && sameStatus && samePosition && sameLocation && (sameJd || !payload.jdId);
      });
    } catch (error) {
      console.error("Verify saved available position error:", error);

      return false;
    }
  }

  async function savePosition() {
    if (isSaving) {
      return;
    }

    setIsSaving(true);

    const payload = {
      jdId: positionForm.jdId || positionForm.jd_id || null,

      jd_id: positionForm.jd_id || positionForm.jdId || null,

      jdCode: cleanText(positionForm.jdCode || positionForm.jd_code),

      jd_code: cleanText(positionForm.jd_code || positionForm.jdCode),

      documentTitle: cleanText(
        positionForm.documentTitle || positionForm.document_title,
      ),

      document_title: cleanText(
        positionForm.document_title || positionForm.documentTitle,
      ),

      positionTitle: cleanText(positionForm.positionTitle),

      departmentId: positionForm.departmentId,

      department: cleanText(positionForm.department),

      accountId: positionForm.accountId,

      accountName: cleanText(positionForm.accountName),

      accountGhlName: cleanText(positionForm.accountGhlName),

      description: cleanText(positionForm.description),

      preferredSkills: cleanText(positionForm.preferredSkills),

      locationSite: positionForm.locationSite,

      status: positionForm.status,

      remarks: cleanText(positionForm.remarks),

      createdBy: currentUserAuditLabel,

      updatedBy: currentUserAuditLabel,
    };

    const isRelinking =
      formMode === "edit" &&
      editTarget &&
      normalizeText(getPositionJdLinkStatus(editTarget)) ===
        normalizeText(UNLINKED_JD_STATUS);

    try {
      const response = isRelinking
        ? await relinkAvailablePositionJobDescription(editTarget.id, {
            jobDescriptionId: payload.jdId,
            updatedBy: currentUserAuditLabel,
          })
        : formMode === "edit" && editTarget
          ? await updateAvailablePosition(editTarget.id, payload)
          : await createAvailablePosition(payload);

      if (!response?.success) {
        if (isRelinking) {
          openStatusModal(
            "error",
            "Job Description not relinked",
            response?.message ||
              "Failed to relink the available position Job Description.",
          );

          return;
        }

        const wasActuallySaved = await verifySavedPosition(payload);

        if (!wasActuallySaved) {
          openStatusModal(
            "error",
            "Position not saved",
            response?.message || "Failed to save available position.",
          );

          return;
        }

        closeFormAfterSave();

        scrollToTop("auto");

        openStatusModal(
          "success",
          formMode === "edit" ? "Position updated" : "Position saved",
          "The available position was saved successfully.",
        );

        return;
      }

      if (response.data) {
        setPositionList((prev) => {
          const savedItem = normalizeAvailablePositionRecord(response.data);

          if (formMode === "edit" && editTarget) {
            return prev.map((item) =>
              String(item.id) === String(savedItem.id) ? savedItem : item,
            );
          }

          return [
            savedItem,

            ...prev.filter((item) => String(item.id) !== String(savedItem.id)),
          ];
        });
      }

      closeFormAfterSave();

      scrollToTop("auto");

      window.setTimeout(() => {
        scrollToTop("auto");
      }, 0);

      openStatusModal(
        "success",
        isRelinking
          ? "Job Description relinked"
          : formMode === "edit"
            ? "Position updated"
            : "Position saved",

        isRelinking
          ? "The available position was relinked successfully."
          : formMode === "edit"
          ? "The available position was updated successfully."
          : "The available position was saved successfully.",
      );

      void refreshPositions({
        showPageLoading: false,
      });
    } catch (error) {
      console.error("Save available position error:", error);

      const wasActuallySaved = await verifySavedPosition(payload);

      if (wasActuallySaved) {
        closeFormAfterSave();

        scrollToTop("auto");

        openStatusModal(
          "success",
          formMode === "edit" ? "Position updated" : "Position saved",
          "The available position was saved successfully.",
        );

        return;
      }

      openStatusModal(
        "error",
        "Position not saved",
        error?.response?.data?.message ||
          error?.message ||
          "Failed to save available position.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function handleSubmitPosition(event) {
    event.preventDefault();

    const isRelinking =
      formMode === "edit" &&
      editTarget &&
      normalizeText(getPositionJdLinkStatus(editTarget)) ===
        normalizeText(UNLINKED_JD_STATUS);

    if (!cleanText(positionForm.positionTitle)) {
      openStatusModal(
        "error",
        "Required field missing",
        "Position Title is required.",
      );

      return;
    }

    if (!positionForm.jdId && !positionForm.jd_id && !positionForm.jdCode) {
      openStatusModal(
        "error",
        "Approved JD Required",
        "Please select a position from the approved JD dropdown.",
      );

      return;
    }

    if (isRelinking) {
      requestConfirm({
        title: "Relink Job Description",
        message: `${positionForm.positionTitle} will be linked to the selected approved Job Description without changing its position status or approval details.`,
        confirmLabel: "Relink",
        onConfirm: savePosition,
      });

      return;
    }

    if (!positionForm.departmentId) {
      openStatusModal(
        "error",
        "Required field missing",
        "Department is required.",
      );

      return;
    }

    if (!positionForm.accountId) {
      openStatusModal(
        "error",
        "Required field missing",
        "Account is required.",
      );

      return;
    }

    if (!positionForm.status) {
      openStatusModal("error", "Required field missing", "Status is required.");

      return;
    }

    if (!positionForm.locationSite) {
      openStatusModal(
        "error",
        "Required field missing",
        "Location / Site is required.",
      );

      return;
    }

    requestConfirm({
      title: formMode === "edit" ? "Update Position" : "Save Position",

      message:
        cleanText(positionForm.status) === cleanText(activeStatus)
          ? `${positionForm.positionTitle} will be visible in the Public Form and Talent Pool form.`
          : `${positionForm.positionTitle} will not be visible to applicants unless status is ${
              activeStatus || "configured as visible"
            }.`,

      confirmLabel: formMode === "edit" ? "Update" : "Save",

      onConfirm: savePosition,
    });
  }

  function handleSetStatus(position, nextStatus) {
    if (isSaving) return;
    if (!position?.id || ![activeStatus, inactiveStatus].includes(nextStatus)) {
      openStatusModal(
        "error",
        "Status option missing",
        "A valid position and Active or Inactive status are required.",
      );

      return;
    }

    requestConfirm({
      title: "Update Position Status",

      message:
        nextStatus === activeStatus
          ? `${position.positionId || ""} — ${position.positionTitle} will be set to Active. Only approved positions are visible to applicants. Approval status will not change.`
          : `${position.positionId || ""} — ${position.positionTitle} will be hidden from applicant-facing forms. Approval status will not change.`,

      confirmLabel: `Set ${nextStatus}`,

      onConfirm: async () => {
        setIsSaving(true);

        try {
          const response = await updateAvailablePositionStatus(position.id, {
            status: nextStatus,

            updatedBy: currentUserAuditLabel,
          });

          if (!response?.success || !response.data ||
              String(response.data.id) !== String(position.id) ||
              !sameText(response.data.status, nextStatus)) {
            openStatusModal(
              "error",
              "Status not updated",
              !response?.success ? (response?.message || "Failed to update position status.") :
                "The server did not confirm the requested status for this position. Refresh and try again.",
            );

            return;
          }

          const savedItem = normalizeAvailablePositionRecord(response.data);
          setPositionList((prev) => prev.map((item) =>
            String(item.id) === String(savedItem.id) ? { ...item, ...savedItem } : item,
          ));
          if (editTarget && String(editTarget.id) === String(position.id)) {
            closeFormAfterSave();
          }

          await refreshPositions({
            showPageLoading: false,
          });

          scrollToTop("auto");

          window.setTimeout(() => {
            scrollToTop("auto");
          }, 0);

          openStatusModal(
            "success",
            "Status updated",
            `The position status was updated to ${nextStatus}.`,
          );
        } catch (error) {
          console.error("Update position status error:", error);

          openStatusModal(
            "error",
            "Status not updated",
            error?.message || "Failed to update position status.",
          );
        } finally {
          setIsSaving(false);
        }
      },
    });
  }

  function handleDepartmentFilterChange(value) {
    setDepartmentFilter(value);

    setAccountFilter("All");
  }

  function handleStatusFilterChange(value) {
    setStatusFilter(value);

    setCurrentPage(1);
  }

  useEffect(() => {
    if (!canApproveAvailablePositions && statusFilter === "For Approval") {
      setStatusFilter("All");

      setCurrentPage(1);
    }
  }, [canApproveAvailablePositions, statusFilter]);

  function handleClearFilters() {
    setSearch("");

    setStatusFilter("All");

    setDepartmentFilter("All");

    setAccountFilter("All");

    setLocationFilter("All");

    setCurrentPage(1);

    scrollToTop("auto");

    window.setTimeout(() => {
      scrollToTop("auto");
    }, 0);
  }

  const filteredPositions = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    const normalizedStatusFilter = normalizeText(statusFilter);

    return positionList.filter((position) => {
      const text = getAvailablePositionSearchText(position);

      const operationalStatus = normalizeText(position.status);

      const approvalStatus = normalizeText(
        normalizeApprovalStatus(
          position.approvalStatus || position.approval_status,
        ),
      );

      const jdLinkStatus = normalizeText(getPositionJdLinkStatus(position));

      const matchesSearch = !keyword || text.includes(keyword);

      let matchesStatus = true;

      if (statusFilter === UNLINKED_JD_TAB) {
        matchesStatus = jdLinkStatus === normalizeText(UNLINKED_JD_STATUS);
      } else if (statusFilter !== "All") {
        matchesStatus =
          operationalStatus === normalizedStatusFilter ||
          approvalStatus === normalizedStatusFilter;
      }

      const matchesDepartment =
        departmentFilter === "All" ||
        String(position.departmentId) === String(departmentFilter);

      const matchesAccount =
        accountFilter === "All" ||
        String(position.accountId) === String(accountFilter);

      const matchesLocation =
        locationFilter === "All" || position.locationSite === locationFilter;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesDepartment &&
        matchesAccount &&
        matchesLocation
      );
    });
  }, [
    positionList,
    search,
    statusFilter,
    departmentFilter,
    accountFilter,
    locationFilter,
  ]);

  const statusCounts = useMemo(() => {
    return positionList.reduce(
      (counts, position) => {
        const operationalStatus = cleanText(position.status);

        const approvalStatus = normalizeApprovalStatus(
          position.approvalStatus || position.approval_status,
        );

        const jdLinkStatus = getPositionJdLinkStatus(position);

        const nextCounts = {
          ...counts,

          All: Number(counts.All || 0) + 1,
        };

        if (operationalStatus) {
          nextCounts[operationalStatus] =
            Number(nextCounts[operationalStatus] || 0) + 1;
        }

        if (approvalStatus && approvalStatus !== operationalStatus) {
          nextCounts[approvalStatus] =
            Number(nextCounts[approvalStatus] || 0) + 1;
        }

        if (normalizeText(jdLinkStatus) === normalizeText(UNLINKED_JD_STATUS)) {
          nextCounts[UNLINKED_JD_TAB] =
            Number(nextCounts[UNLINKED_JD_TAB] || 0) + 1;
        }

        return nextCounts;
      },
      {
        All: 0,
        "For Approval": 0,
        Active: 0,
        Inactive: 0,
        Approved: 0,
        Rejected: 0,
        Archived: 0,
        [UNLINKED_JD_TAB]: 0,
      },
    );
  }, [positionList]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredPositions.length / POSITIONS_PER_PAGE),
  );

  const paginatedPositions = useMemo(() => {
    const safePage = Math.min(Math.max(currentPage, 1), totalPages);

    const start = (safePage - 1) * POSITIONS_PER_PAGE;

    const end = start + POSITIONS_PER_PAGE;

    return filteredPositions.slice(start, end);
  }, [filteredPositions, currentPage, totalPages]);

  const showingFrom =
    filteredPositions.length > 0
      ? (currentPage - 1) * POSITIONS_PER_PAGE + 1
      : 0;

  const showingTo = Math.min(
    currentPage * POSITIONS_PER_PAGE,
    filteredPositions.length,
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, departmentFilter, accountFilter, locationFilter]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  function handlePageChange(nextPage) {
    const safePage = Math.min(Math.max(nextPage, 1), totalPages);

    setCurrentPage(safePage);
  }

  const hasActiveFilters =
    search.trim() ||
    statusFilter !== "All" ||
    departmentFilter !== "All" ||
    accountFilter !== "All" ||
    locationFilter !== "All";

  return (
    <div className="sibs-dashboard-shell">
      <div className="shrink-0">
        <Header />
      </div>

      <main ref={mainRef} className="sibs-dashboard-main-wide">
        <div className="mx-auto w-full max-w-[1700px] space-y-5 sm:space-y-6">
          <PageHeaderHero
            kicker="Recruitment View"
            title="Available Positions"
            description="Manage canonical roles, organizational mapping, linked Job Descriptions, and applicant visibility."
            className="z-[30]"
            actions={
              <>
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={isRefreshing || isSaving}
                  aria-label="Refresh available positions"
                  title="Refresh available positions"
                  className="sibs-btn-icon"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 2xl:h-4 2xl:w-4 ${
                      isRefreshing ? "animate-spin text-sibs-orange" : ""
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={openAddModal}
                  disabled={
                    isSaving ||
                    !databaseStatusOptions.length ||
                    !departmentOptions.length ||
                    !accountOptions.length
                  }
                  className="sibs-btn-primary max-sm:flex-1"
                >
                  <Plus className="h-3.5 w-3.5 2xl:h-4 2xl:w-4" />
                  Add New Position
                </button>
              </>
            }
          />

          {loadError ? (
            <section className="rounded-xl border border-red-100 bg-red-50 p-3.5 2xl:p-4 text-xs font-bold text-red-700">
              {loadError}
            </section>
          ) : null}

          <section
            className="sibs-page-card-in overflow-hidden rounded-2xl border border-sibs-border bg-white font-jakarta shadow-xs"
            style={{ animationDelay: "180ms", animationFillMode: "both" }}
          >
            <div className="rounded-t-2xl border-b border-sibs-border bg-white p-4 sm:p-5 2xl:p-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="sibs-card-title">
                    Available Position Records
                  </h2>

                  <p className="sibs-card-subtitle">
                    Search and filter positions by title, department, account,
                    status, and site.
                  </p>
                </div>

                {isLoading ? (
                  <span
                    role="status"
                    aria-label="Loading available position records count"
                    className="inline-flex w-fit items-center rounded-full border border-blue-100 bg-blue-50/70 px-2.5 py-0.5 sibs-text-micro font-extrabold text-sibs-navy animate-sibs-pulse motion-reduce:animate-none"
                  >
                    Loading records...
                  </span>
                ) : (
                  <span className="inline-flex w-fit items-center rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 sibs-text-micro font-extrabold text-sibs-navy">
                    {filteredPositions.length} Records
                  </span>
                )}
              </div>

              <div className="relative z-[90] mt-3.5 2xl:mt-4 overflow-visible">
                <PaginationTable
                  filterLayout="ta-inline"
                  showFilterPanel={false}
                  showFilterHeader={false}
                  showPagination={false}
                  loading={isLoading}
                  searchValue={search}
                  searchPlaceholder="Search position, JD, department, account, or skills..."
                  onSearchChange={setSearch}
                  className="border-0 bg-transparent p-0 shadow-none"
                  filters={[
                    {
                      key: "status",
                      value: statusFilter,
                      options: statusFilterOptions,
                      onChange: handleStatusFilterChange,
                      includeAll: false,
                      allLabel: "All Statuses",
                      label: "Status",
                      placeholder: "All Statuses",
                      searchable: false,
                      disabled: isLoading,
                    },
                    {
                      key: "department",
                      value: departmentFilter,
                      options: departmentFilterOptions,
                      onChange: handleDepartmentFilterChange,
                      includeAll: false,
                      allLabel: "All Departments",
                      label: "Department",
                      placeholder: "Search departments...",
                      searchable: true,
                      disabled: isLoading,
                    },
                    {
                      key: "account",
                      value: accountFilter,
                      options: accountFilterOptions,
                      onChange: setAccountFilter,
                      includeAll: false,
                      allLabel: "All Accounts",
                      label: "Account",
                      placeholder: "Search accounts...",
                      searchable: true,
                      disabled:
                        isLoading ||
                        (departmentFilter !== "All" &&
                          !filteredAccountOptions.length),
                    },
                    {
                      key: "location",
                      value: locationFilter,
                      options: locationFilterOptions,
                      onChange: setLocationFilter,
                      includeAll: false,
                      allLabel: "All Locations",
                      label: "Location",
                      placeholder: "Search locations...",
                      searchable: true,
                      disabled: isLoading,
                    },
                  ]}
                  rightContent={
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      disabled={!hasActiveFilters || isLoading}
                      className="inline-flex h-8.5 2xl:h-10 w-full items-center justify-center gap-1.5 rounded-[10px] border border-sibs-border bg-white px-3.5 2xl:px-4 sibs-text-xs font-extrabold text-sibs-muted transition hover:border-sibs-orange/40 hover:bg-sibs-cream-light hover:text-sibs-orange disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-sibs-border disabled:hover:bg-white disabled:hover:text-sibs-muted xl:w-auto"
                    >
                      <RotateCcw size={14} />
                      Clear
                    </button>
                  }
                />
              </div>
            </div>

            <div className="relative z-[1] min-h-0 flex-1 p-4 sm:p-5 2xl:p-6">
              <AvailablePositionsTable
                isLoading={isLoading}
                paginatedPositions={paginatedPositions}
                filteredPositionsCount={filteredPositions.length}
                showingFrom={showingFrom}
                showingTo={showingTo}
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={handlePageChange}
                onEdit={openEditModal}
                onSetStatus={handleSetStatus}
                isSaving={isSaving}
                canApproveAvailablePositions={canApproveAvailablePositions}
                statusTabs={AVAILABLE_POSITION_STATUS_TABS}
                statusFilter={statusFilter}
                statusCounts={statusCounts}
                onStatusFilterChange={handleStatusFilterChange}
                activeStatus={activeStatus}
                inactiveStatus={inactiveStatus}
              />
            </div>
          </section>

          <section
            className="sibs-page-card-in sibs-process-note"
            style={{ animationDelay: "240ms", animationFillMode: "both" }}
          >
            <div className="flex items-start gap-2.5 sm:gap-3">
              <span className="sibs-process-note__icon">
                <Database className="h-3.5 w-3.5 2xl:h-4 2xl:w-4" />
              </span>

              <div className="min-w-0">
                <h3 className="sibs-process-note__title">
                  Database Mapping Rule
                </h3>

                <p className="mt-1 text-xs font-semibold leading-5 text-sibs-navy/75">
                  Departments and accounts are loaded from the database. Account
                  choices depend on the selected department. Only Active and Approved positions
                  appear in applicant-facing forms, while Inactive and Archived
                  positions remain unavailable.
                </p>
              </div>
            </div>
          </section>
        </div>
      </main>

      <PositionFormModal
        open={showFormModal}
        mode={formMode}
        form={positionForm}
        setForm={setPositionForm}
        onClose={closeFormModal}
        onSubmit={handleSubmitPosition}
        onReset={resetForm}
        meta={meta}
        approvedJdPositions={approvedJdPositions}
        isSaving={isSaving}
        position={editTarget}
        canApproveAvailablePositions={canApproveAvailablePositions}
        onApproveRequest={(position) =>
          handleAvailablePositionApproval(position, "approve")
        }
        onRejectRequest={(position) =>
          handleAvailablePositionApproval(position, "reject")
        }
        onSetStatus={handleSetStatus}
      />

      <AvailablePositionsConfirmationModal
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel}
        isSaving={isSaving}
        onCancel={closeConfirm}
        onConfirm={() => {
          const action = confirmState?.onConfirm;

          setConfirmState(null);

          if (typeof action === "function") {
            action();
          }
        }}
      />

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

import { SiBSTableLoadingRow } from "@/components/ui/TableSkeleton";
import { formatHrisDateLocalized } from "@/lib/axios/dateFormatter";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  FileText,
  RotateCcw,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { usePagination } from "../../../services/context/PaginationContext";
import {
  DataCard,
  ResponsiveTableShell,
  SearchInput,
  SelectDropdown,
  StatusFilterTabs,
  TableEmptyRow,
  TablePagination,
} from "@/components/ui";

const JOB_DESCRIPTION_ENTITY = "job-descriptions";
const PAGE_LIMIT = 15;

const STATUS_TABS = [
  { key: "all", label: "All JDs" },
  { key: "approval", label: "For Approval" },
  { key: "existing", label: "Existing / Ready" },
  { key: "revision", label: "For Revision" },
  { key: "new", label: "New Job Description" },
  { key: "archived", label: "Archived" },
  { key: "rejected", label: "Rejected" },
];

/* =====================================================
GENERIC HELPERS
===================================================== */

function getFirstValue(...values) {
  return values.find((value) => String(value ?? "").trim()) ?? "";
}

function safeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

/* =====================================================
STATUS HELPERS
===================================================== */

function normalizeJdStatus(status) {
  const value = String(status || "").trim();

  if (value === "New JD") {
    return "New Job Description";
  }

  if (value === "Archived JD") {
    return "Archived";
  }

  return value || "New Job Description";
}

function getRealJdStatus(item = {}) {
  return normalizeJdStatus(
    getFirstValue(
      item.jdStatus,
      item.jd_status,
      item.raw?.jdStatus,
      item.raw?.jd_status,
      item.status,
      item.raw?.status,
    ),
  );
}

function isExistingStatus(status) {
  const normalizedStatus = normalizeJdStatus(status);

  return ["Existing", "Active", "Approved"].includes(normalizedStatus);
}

function isRevisionStatus(status) {
  const normalizedStatus = normalizeJdStatus(status);

  return ["For Revision", "Returned for Revision"].includes(normalizedStatus);
}

function isNewStatus(status) {
  const normalizedStatus = normalizeJdStatus(status);

  return ["New Job Description", "Draft"].includes(normalizedStatus);
}

function isArchivedStatus(status) {
  return normalizeJdStatus(status) === "Archived";
}

function isRejectedStatus(status) {
  const normalizedStatus = normalizeJdStatus(status);

  return ["Rejected", "Declined"].includes(normalizedStatus);
}

function matchesStatusTab(status, tabKey) {
  const normalizedStatus = normalizeJdStatus(status);

  switch (tabKey) {
    case "all":
      return true;

    case "approval":
      return normalizedStatus === "For Approval";

    case "existing":
      return isExistingStatus(normalizedStatus);

    case "revision":
      return isRevisionStatus(normalizedStatus);

    case "new":
      return isNewStatus(normalizedStatus);

    case "archived":
      return isArchivedStatus(normalizedStatus);

    case "rejected":
      return isRejectedStatus(normalizedStatus);

    default:
      return true;
  }
}

/* =====================================================
RECORD VALUE HELPERS
===================================================== */

function getRecordId(item = {}) {
  return getFirstValue(item.rawId, item.raw_id, item.raw?.id, item.id);
}

function getRoleTitle(item = {}) {
  return getFirstValue(
    item.roleTitle,
    item.role_title,
    item.title,
    item.raw?.roleTitle,
    item.raw?.role_title,
    item.raw?.title,
  );
}

function getDocumentTitle(item = {}) {
  return getFirstValue(
    item.documentTitle,
    item.document_title,
    item.fileName,
    item.file_name,
    item.raw?.documentTitle,
    item.raw?.document_title,
    item.raw?.fileName,
    item.raw?.file_name,
  );
}

function getJdCode(item = {}) {
  return getFirstValue(
    item.jdCode,
    item.jd_code,
    item.raw?.jdCode,
    item.raw?.jd_code,
  );
}

function getDepartment(item = {}) {
  return getFirstValue(
    item.department,
    item.departmentName,
    item.department_name,
    item.raw?.department,
    item.raw?.departmentName,
    item.raw?.department_name,
  );
}

function getAccount(item = {}) {
  return getFirstValue(
    item.account,
    item.accountName,
    item.account_name,
    item.preparedFor,
    item.prepared_for,
    item.raw?.account,
    item.raw?.accountName,
    item.raw?.account_name,
    item.raw?.preparedFor,
    item.raw?.prepared_for,
  );
}

function getLinkedHiringNeed(item = {}) {
  return getFirstValue(
    item.linkedHiringRequirement,
    item.linked_hiring_requirement,
    item.linkedHiringNeed,
    item.linked_hiring_need,
    item.existingJdId,
    item.existing_jd_id,
    item.raw?.linkedHiringRequirement,
    item.raw?.linked_hiring_requirement,
    item.raw?.linkedHiringNeed,
    item.raw?.linked_hiring_need,
    item.raw?.existingJdId,
    item.raw?.existing_jd_id,
  );
}

function getSupervisoryLevel(item = {}) {
  const explicitLevel = getFirstValue(
    item.supervisoryLevel,
    item.supervisory_level,
    item.level,
    item.raw?.supervisoryLevel,
    item.raw?.supervisory_level,
    item.raw?.level,
  );

  if (explicitLevel) {
    return String(explicitLevel).trim();
  }

  const supervisory = getFirstValue(item.supervisory, item.raw?.supervisory);

  const normalized = safeText(supervisory);

  if (["yes", "true", "1"].includes(normalized)) {
    return "Supervisory";
  }

  if (["no", "false", "0"].includes(normalized)) {
    return "Individual Contributor";
  }

  return String(supervisory || "").trim();
}

function getVersion(item = {}) {
  return getFirstValue(
    item.version,
    item.jdVersion,
    item.jd_version,
    item.currentVersion,
    item.current_version,
    item.revisionNo,
    item.revision_no,
    item.raw?.version,
    item.raw?.jdVersion,
    item.raw?.jd_version,
    item.raw?.currentVersion,
    item.raw?.current_version,
    item.raw?.revisionNo,
    item.raw?.revision_no,
  );
}

function getDateValue(item = {}) {
  return getFirstValue(
    item.lastApproved,
    item.lastApprovedDate,
    item.last_approved_date,
    item.approvedDate,
    item.approved_date,
    item.effectiveDate,
    item.effective_date,
    item.dateRequested,
    item.date_requested,
    item.updatedAt,
    item.updated_at,
    item.raw?.lastApproved,
    item.raw?.approvedDate,
    item.raw?.effectiveDate,
    item.raw?.dateRequested,
    item.raw?.updatedAt,
  );
}

function formatDate(value) {
  if (!value) {
    return "--";
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return String(value);
  }

  return formatHrisDateLocalized(parsed, "en-PH", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

/* =====================================================
STATUS BADGE
===================================================== */

function getJdStatusClass(status) {
  switch (normalizeJdStatus(status)) {
    case "Existing":
    case "Active":
    case "Approved":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";

    case "For Revision":
    case "Returned for Revision":
      return "border-amber-200 bg-amber-50 text-amber-700";

    case "For Approval":
      return "border-orange-200 bg-orange-50 text-orange-700";

    case "New Job Description":
    case "Draft":
      return "border-blue-200 bg-blue-50 text-blue-700";

    case "Rejected":
    case "Declined":
      return "border-rose-200 bg-rose-50 text-rose-700";

    case "Archived":
      return "border-slate-200 bg-slate-50 text-slate-600";

    default:
      return "border-slate-200 bg-slate-50 text-slate-600";
  }
}

function StatusIcon({ status }) {
  if (isExistingStatus(status)) {
    return <CheckCircle2 size={13} />;
  }

  if (isRevisionStatus(status)) {
    return <AlertTriangle size={13} />;
  }

  if (isRejectedStatus(status)) {
    return <AlertCircle size={13} />;
  }

  return <Clock3 size={13} />;
}

function JdStatusBadge({ status }) {
  const normalized = normalizeJdStatus(status);

  return (
    <span
      className={`inline-flex w-fit items-center justify-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-extrabold ${getJdStatusClass(
        normalized,
      )}`}
    >
      <StatusIcon status={normalized} />
      {normalized}
    </span>
  );
}

/* =====================================================
DROPDOWN HELPERS
===================================================== */

function uniqueOptions(items, getter, allLabel) {
  const values = [
    ...new Set(
      items.map((item) => String(getter(item) || "").trim()).filter(Boolean),
    ),
  ].sort((left, right) => left.localeCompare(right));

  return [allLabel, ...values];
}

function _toDropdownOptions(options, allLabel) {
  return options
    .filter((option) => option !== allLabel)
    .map((option) => ({
      label: option,
      value: option,
    }));
}

/* =====================================================
MOBILE CARD
===================================================== */

function JobDescriptionMobileCard({ item, onView }) {
  const status = getRealJdStatus(item);
  const roleTitle = getRoleTitle(item) || "Untitled Job Description";
  const documentTitle = getDocumentTitle(item) || getJdCode(item) || "--";
  const department = getDepartment(item) || "--";
  const account = getAccount(item) || "--";
  const linkedHiringNeed = getLinkedHiringNeed(item) || "--";
  const supervisoryLevel = getSupervisoryLevel(item) || "--";
  const version = getVersion(item) || "--";

  return (
    <DataCard interactive onClick={() => onView(item)}>
      <DataCard.Header
        title={roleTitle}
        subtitle={
          <span className="truncate font-semibold text-sibs-muted">
            {documentTitle}
          </span>
        }
        badge={<JdStatusBadge status={status} />}
      />

      <DataCard.ContextRow>
        <span className="text-[11px] font-extrabold text-sibs-navy">{department}</span>
        <span className="text-[11px] font-semibold text-sibs-muted">{account}</span>
      </DataCard.ContextRow>

      <DataCard.Metrics cols={3}>
        <DataCard.MetricItem
          label="Supervisory"
          value={supervisoryLevel}
        />
        <DataCard.MetricItem
          label="Version"
          value={version}
        />
        <DataCard.MetricItem
          label="Date"
          value={formatDate(getDateValue(item))}
        />
      </DataCard.Metrics>

      <DataCard.Footer>
        <div className="truncate text-[10.5px] font-semibold text-sibs-muted">
          <span className="font-extrabold text-sibs-navy">Linked PRF:</span>{" "}
          <span>{linkedHiringNeed}</span>
        </div>
        <span className="shrink-0 text-[10px] font-extrabold uppercase text-sibs-orange">
          View Details →
        </span>
      </DataCard.Footer>
    </DataCard>
  );
}

/* =====================================================
JOB DESCRIPTION TABLE
===================================================== */

export default function JobDescriptionTable({
  jobDescriptionList = [],
  canApproveJobDescriptions = false,
  loading = false,
  onView,
  // eslint-disable-next-line no-unused-vars
  onRevise,
  onPageChange,
  scrollToTop,
  onRefresh,
  loadError = "",
}) {
  const navigate = useNavigate();

  const { setPagination } = usePagination(JOB_DESCRIPTION_ENTITY);

  /* =====================================================
  LOCAL STATE
  ===================================================== */

  const [selectedStatusTab, setSelectedStatusTab] = useState("all");

  const [searchTerm, setSearchTerm] = useState("");

  const [departmentFilter, setDepartmentFilter] = useState("All Departments");

  const [accountFilter, setAccountFilter] = useState("All Accounts");

  const [supervisoryFilter, setSupervisoryFilter] = useState("All Levels");

  const [currentPage, setCurrentPage] = useState(1);

  /*
   * Prevent identical pagination values from being written
   * repeatedly into PaginationContext.
   *
   * This protects against context-driven render loops when
   * setPagination has an unstable reference.
   */
  const lastPaginationSignatureRef = useRef("");

  /* =====================================================
  VISIBLE STATUS TABS
  ===================================================== */

  const visibleStatusTabs = useMemo(
    () =>
      STATUS_TABS.filter(
        (tab) => tab.key !== "approval" || canApproveJobDescriptions,
      ),
    [canApproveJobDescriptions],
  );

  /* =====================================================
  DROPDOWN OPTIONS
  ===================================================== */

  const departmentOptions = useMemo(
    () => uniqueOptions(jobDescriptionList, getDepartment, "All Departments"),
    [jobDescriptionList],
  );

  const accountOptions = useMemo(
    () => uniqueOptions(jobDescriptionList, getAccount, "All Accounts"),
    [jobDescriptionList],
  );

  const supervisoryOptions = useMemo(
    () => uniqueOptions(jobDescriptionList, getSupervisoryLevel, "All Levels"),
    [jobDescriptionList],
  );

  const departmentDropdownOptions = useMemo(
    () =>
      departmentOptions.map((opt) => ({
        label: opt,
        value: opt,
      })),
    [departmentOptions],
  );

  const accountDropdownOptions = useMemo(
    () =>
      accountOptions.map((opt) => ({
        label: opt,
        value: opt,
      })),
    [accountOptions],
  );

  const supervisoryDropdownOptions = useMemo(
    () =>
      supervisoryOptions.map((opt) => ({
        label: opt,
        value: opt,
      })),
    [supervisoryOptions],
  );

  /* =====================================================
  STATUS COUNTS
  ===================================================== */

  const statusCounts = useMemo(() => {
    const counts = Object.fromEntries(STATUS_TABS.map((tab) => [tab.key, 0]));

    for (const item of jobDescriptionList) {
      const status = getRealJdStatus(item);

      counts.all += 1;

      if (status === "For Approval") {
        counts.approval += 1;
      }

      if (isExistingStatus(status)) {
        counts.existing += 1;
      }

      if (isRevisionStatus(status)) {
        counts.revision += 1;
      }

      if (isNewStatus(status)) {
        counts.new += 1;
      }

      if (isArchivedStatus(status)) {
        counts.archived += 1;
      }

      if (isRejectedStatus(status)) {
        counts.rejected += 1;
      }
    }

    return counts;
  }, [jobDescriptionList]);

  /* =====================================================
  APPROVAL TAB ACCESS
  ===================================================== */

  const effectiveStatusTab =
    !canApproveJobDescriptions && selectedStatusTab === "approval"
      ? "all"
      : selectedStatusTab;

  /* =====================================================
  FILTERED LIST
  ===================================================== */

  const filteredList = useMemo(() => {
    const keyword = safeText(searchTerm);

    return jobDescriptionList.filter((item) => {
      const status = getRealJdStatus(item);

      const department = getDepartment(item);

      const account = getAccount(item);

      const supervisoryLevel = getSupervisoryLevel(item);

      const searchableValues = [
        getRoleTitle(item),
        getDocumentTitle(item),
        getJdCode(item),
        department,
        account,
        getLinkedHiringNeed(item),
        supervisoryLevel,
        status,
      ];

      const matchesSearch =
        !keyword ||
        searchableValues.some((value) => safeText(value).includes(keyword));

      const matchesDepartment =
        departmentFilter === "All Departments" ||
        department === departmentFilter;

      const matchesAccount =
        accountFilter === "All Accounts" || account === accountFilter;

      const matchesSupervisory =
        supervisoryFilter === "All Levels" ||
        supervisoryLevel === supervisoryFilter;

      const matchesTab = matchesStatusTab(status, effectiveStatusTab);

      return (
        matchesSearch &&
        matchesDepartment &&
        matchesAccount &&
        matchesSupervisory &&
        matchesTab
      );
    });
  }, [
    accountFilter,
    departmentFilter,
    effectiveStatusTab,
    jobDescriptionList,
    searchTerm,
    supervisoryFilter,
  ]);

  /* =====================================================
  PAGINATION
  ===================================================== */

  const totalPages = Math.max(Math.ceil(filteredList.length / PAGE_LIMIT), 1);

  const safeCurrentPage = Math.min(Math.max(currentPage, 1), totalPages);

  const paginatedList = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_LIMIT;

    return filteredList.slice(start, start + PAGE_LIMIT);
  }, [filteredList, safeCurrentPage]);

  /*
   * Synchronize local pagination with PaginationContext.
   *
   * Important:
   * Do not repeatedly call setPagination with identical values.
   * This prevents unnecessary context updates and protects
   * against Maximum update depth loops.
   */
  useEffect(() => {
    const paginationSignature = [
      totalPages,
      safeCurrentPage,
      filteredList.length,
      PAGE_LIMIT,
    ].join("|");

    if (lastPaginationSignatureRef.current === paginationSignature) {
      return;
    }

    lastPaginationSignatureRef.current = paginationSignature;

    setPagination({
      totalPages,
      currentPage: safeCurrentPage,
      total: filteredList.length,
      limit: PAGE_LIMIT,
    });
  }, [filteredList.length, safeCurrentPage, setPagination, totalPages]);

  /* =====================================================
  ACTIVE FILTER CHECK
  ===================================================== */

  const hasActiveFilters =
    searchTerm.trim() ||
    departmentFilter !== "All Departments" ||
    accountFilter !== "All Accounts" ||
    supervisoryFilter !== "All Levels" ||
    selectedStatusTab !== "all";

  /* =====================================================
  HANDLERS
  ===================================================== */

  function handleResetFilters() {
    setSearchTerm("");

    setDepartmentFilter("All Departments");

    setAccountFilter("All Accounts");

    setSupervisoryFilter("All Levels");

    setSelectedStatusTab("all");

    setCurrentPage(1);
  }

  function updateFilter(setter, value) {
    setter(value);

    setCurrentPage(1);
  }

  function handleOpenFullPageView(item) {
    if (typeof onView === "function") {
      onView(item);
    }

    const jdId = getRecordId(item);

    if (!jdId) {
      return;
    }

    navigate(`/recruitment/job-description/view/${encodeURIComponent(jdId)}`, {
      state: {
        jobDescription: item,
      },
    });
  }

  /* =====================================================
  RENDER
  ===================================================== */

  return (
    <section
      className="sibs-page-card-in flex flex-1 flex-col overflow-visible rounded-2xl border border-sibs-border bg-white font-jakarta shadow-xs"
      style={{ animationDelay: "240ms", animationFillMode: "both" }}
    >
      <div className="border-b border-sibs-border p-4 sm:p-5 2xl:p-6 font-jakarta">
        <h2 className="sibs-card-title">Job Description Records</h2>

        <p className="sibs-card-subtitle">
          Search and filter JD records by role, department, account, and
          supervisory level.
        </p>

        <div className="relative z-[90] mt-3.5 2xl:mt-4 flex flex-col gap-3 overflow-visible xl:flex-row xl:items-end">
          <div className="relative w-full min-w-0 xl:min-w-[180px] xl:flex-[1_1_220px] 2xl:min-w-[280px] 2xl:flex-[1_1_360px]">
            <SearchInput
              label="Search"
              labelClassName="sibs-text-micro font-extrabold tracking-normal text-sibs-navy"
              value={searchTerm}
              placeholder="Search role title, document, department, account, or hiring need..."
              onChange={(val) =>
                updateFilter(
                  setSearchTerm,
                  typeof val === "string" ? val : val?.target?.value || "",
                )
              }
              disabled={loading}
            />
          </div>

          <div className="w-full xl:w-[160px] 2xl:w-[200px] xl:flex-none">
            <SelectDropdown
              label="Department"
              labelClassName="sibs-text-micro font-extrabold tracking-normal text-sibs-navy"
              value={departmentFilter}
              options={departmentDropdownOptions}
              onChange={(val) =>
                updateFilter(setDepartmentFilter, val || "All Departments")
              }
              searchable
              searchPlaceholder="Search departments..."
              placeholder="All Departments"
              clearable={false}
              disabled={loading}
            />
          </div>

          <div className="w-full xl:w-[160px] 2xl:w-[200px] xl:flex-none">
            <SelectDropdown
              label="Account"
              labelClassName="sibs-text-micro font-extrabold tracking-normal text-sibs-navy"
              value={accountFilter}
              options={accountDropdownOptions}
              onChange={(val) =>
                updateFilter(setAccountFilter, val || "All Accounts")
              }
              searchable
              searchPlaceholder="Search accounts..."
              placeholder="All Accounts"
              clearable={false}
              disabled={loading}
            />
          </div>

          <div className="w-full xl:w-[160px] 2xl:w-[200px] xl:flex-none">
            <SelectDropdown
              label="Supervisory Level"
              labelClassName="sibs-text-micro font-extrabold tracking-normal text-sibs-navy"
              value={supervisoryFilter}
              options={supervisoryDropdownOptions}
              onChange={(val) =>
                updateFilter(setSupervisoryFilter, val || "All Levels")
              }
              placeholder="All Levels"
              clearable={false}
              disabled={loading}
            />
          </div>

          {hasActiveFilters ? (
            <div className="w-full xl:w-auto xl:flex-none">
              <button
                type="button"
                onClick={handleResetFilters}
                disabled={loading}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[10px] border border-sibs-border bg-white px-3.5 2xl:px-4 sibs-text-xs font-extrabold text-sibs-muted transition hover:border-sibs-orange/40 hover:bg-sibs-cream-light hover:text-sibs-orange disabled:cursor-not-allowed disabled:opacity-50 xl:w-auto"
              >
                <RotateCcw size={14} />
                Clear
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5 2xl:p-6">
        <div className="overflow-hidden rounded-xl border border-sibs-border bg-white">
          {/* =================================================
              STATUS TABS
          ================================================= */}
          <StatusFilterTabs
            tabs={visibleStatusTabs}
            activeValue={effectiveStatusTab}
            counts={statusCounts}
            onChange={(tabKey) => updateFilter(setSelectedStatusTab, tabKey)}
            layoutId="jdActiveTabIndicator"
          />

          {/* =================================================
              MOBILE
          ================================================= */}

          {loadError ? (
            <div
              role="alert"
              className="mx-3.5 mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 sm:mx-4"
            >
              <span className="text-xs font-bold">{loadError}</span>
              {typeof onRefresh === "function" ? (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-extrabold text-rose-700 shadow-2xs transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Retry
                </button>
              ) : null}
            </div>
          ) : null}

          <ResponsiveTableShell
            mobileContent={
              loading ? (
                <DataCard.Skeleton count={4} lines={2} className="p-3.5 sm:p-4" />
              ) : paginatedList.length > 0 ? (
                <div className="space-y-3 p-3.5 sm:p-4">
                  {paginatedList.map((item) => (
                    <JobDescriptionMobileCard
                      key={getRecordId(item) || getRoleTitle(item)}
                      item={item}
                      onView={handleOpenFullPageView}
                    />
                  ))}
                </div>
              ) : (
                <div className="p-3.5 sm:p-4">
                  <DataCard.Empty
                    title={loadError ? "Unable to Load Job Descriptions" : "No Job Descriptions Found"}
                    description={loadError || "No records matched the active search, filters, and status tab."}
                    action={
                      <button
                        type="button"
                        onClick={loadError && typeof onRefresh === "function" ? onRefresh : handleResetFilters}
                        className="sibs-btn-primary !h-8.5 text-xs font-extrabold"
                      >
                        {loadError ? "Retry" : "Reset Search & Filters"}
                      </button>
                    }
                  />
                </div>
              )
            }
            desktopContent={
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1180px] table-fixed border-collapse text-left text-xs">
                  <thead className="sibs-data-table-head sticky top-0 z-10 bg-slate-50">
                    <tr className="sibs-data-table-head-row">
                      <th className="sibs-data-table-th w-[32%] text-left">
                        Role & Document Title
                      </th>

                      <th className="sibs-data-table-th w-[26%] text-left">
                        Department / Account
                      </th>

                      <th className="sibs-data-table-th w-[18%] text-left">
                        Supervisory Level
                      </th>

                      <th className="sibs-data-table-th w-[12%] text-left">
                        Status
                      </th>

                      <th className="sibs-data-table-th w-[12%] text-left">
                        Date & Version
                      </th>
                    </tr>
                  </thead>

                  <tbody
                    key={effectiveStatusTab}
                    className="divide-y divide-sibs-border"
                  >
                    {loading ? (
                      <SiBSTableLoadingRow title="Loading job description records…"
                        count={PAGE_LIMIT}
                        columns={5}
                      />
                    ) : paginatedList.length > 0 ? (
                      paginatedList.map((item) => {
                        const status = getRealJdStatus(item);

                        const roleTitle =
                          getRoleTitle(item) || "Untitled Job Description";

                        const documentTitle =
                          getDocumentTitle(item) || getJdCode(item) || "--";

                        return (
                          <tr
                            key={
                              getRecordId(item) || `${roleTitle}-${documentTitle}`
                            }
                            onClick={() => handleOpenFullPageView(item)}
                            className="sibs-data-table-row cursor-pointer"
                          >
                            {/* ROLE / DOCUMENT */}

                            <td className="px-2.5 py-2 2xl:px-4 2xl:py-2.5 align-middle">
                              <div className="flex items-start gap-2">
                                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-sibs-orange" />

                                <div className="min-w-0">
                                  <p
                                    title={documentTitle}
                                    className="max-w-[340px] truncate sibs-text-xs font-extrabold leading-5 text-sibs-navy"
                                  >
                                    {documentTitle}
                                  </p>

                                  <p
                                    title={roleTitle}
                                    className="mt-0.5 max-w-[340px] truncate sibs-text-micro font-semibold text-sibs-muted"
                                  >
                                    {roleTitle}
                                  </p>
                                </div>
                              </div>
                            </td>

                            {/* DEPARTMENT / ACCOUNT */}

                            <td className="px-2.5 py-2 2xl:px-4 2xl:py-2.5 align-middle">
                              <p
                                title={getDepartment(item) || ""}
                                className="truncate sibs-text-xs font-extrabold text-sibs-navy"
                              >
                                {getDepartment(item) || "--"}
                              </p>

                              <p
                                title={getAccount(item) || ""}
                                className="mt-0.5 truncate sibs-text-micro font-semibold text-sibs-muted"
                              >
                                {getAccount(item) || "--"}
                              </p>
                            </td>

                            {/* SUPERVISORY */}

                            <td className="px-2.5 py-2 2xl:px-4 2xl:py-2.5 sibs-text-xs font-semibold text-sibs-muted align-middle">
                              {getSupervisoryLevel(item) || "--"}
                            </td>

                            {/* STATUS */}

                            <td className="px-2.5 py-2 2xl:px-4 2xl:py-2.5 align-middle">
                              <JdStatusBadge status={status} />
                            </td>

                            {/* DATE / VERSION */}

                            <td className="px-2.5 py-2 2xl:px-4 2xl:py-2.5 align-middle">
                              <p className="sibs-text-xs font-extrabold tabular-nums text-sibs-navy">
                                {getVersion(item) || "--"}
                              </p>

                              <p className="mt-0.5 text-[10px] 2xl:text-[10.5px] font-semibold tabular-nums text-sibs-muted">
                                {formatDate(getDateValue(item))}
                              </p>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <TableEmptyRow
                        colSpan={5}
                        icon={FileText}
                        title={loadError ? "Unable to Load Job Descriptions" : "No Job Descriptions Found"}
                        description={loadError || "No records matched the active search, filters, and status tab."}
                        actionLabel={loadError ? "Retry" : "Reset Search & Filters"}
                        onAction={loadError && typeof onRefresh === "function" ? onRefresh : handleResetFilters}
                      />
                    )}
                  </tbody>
                </table>
              </div>
            }
          />
        </div>

        {/* =================================================
            PAGINATION
        ================================================= */}

        <TablePagination
          className="mt-auto"
          currentPage={safeCurrentPage}
          totalPages={totalPages}
          totalRecords={filteredList.length}
          loadedCount={paginatedList.length}
          limit={PAGE_LIMIT}
          recordLabel="job descriptions"
          onPageChange={(page) => {
            setCurrentPage(page);
            if (typeof onPageChange === "function") {
              onPageChange();
            }
            if (typeof scrollToTop === "function") {
              scrollToTop();
            }
          }}
          showCount
        />
      </div>
    </section>
  );
}

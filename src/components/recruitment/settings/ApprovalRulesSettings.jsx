import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  FileText,
  ListChecks,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  UserRoundCheck,
} from "lucide-react";

import { useUser } from "../../../services/context/UserContext";
import { SearchInput, Skeleton } from "@/components/ui";
import StatusModal from "@/components/modals/StatusModal";
import ConfirmModal from "@/components/ui/ConfirmModal";

import {
  addOfferApprovalUser,
  getOfferApprovalUsers,
  removeOfferApprovalUser,
  searchOfferApprovalEmployees,
} from "../../../lib/axios/getOfferApprovalRules";

import {
  addJobDescriptionApprovalUser,
  getJobDescriptionApprovalUsers,
  removeJobDescriptionApprovalUser,
  searchJobDescriptionApprovalEmployees,
} from "../../../lib/axios/getJobDescriptionApprovalSettings";

import {
  addHiringNeedsApprovalUser,
  getHiringNeedsApprovalUsers,
  removeHiringNeedsApprovalUser,
  searchHiringNeedsApprovalEmployees,
} from "../../../lib/axios/getHiringNeedsApprovalSettings";

import {
  addAvailablePositionApprovalUser,
  getAvailablePositionApprovalUsers,
  removeAvailablePositionApprovalUser,
  searchAvailablePositionApprovalEmployees,
} from "../../../lib/axios/getAvailablePositionApprovalSettings.js";

import {
  addDepartmentApprovalUser,
  getDepartmentApprovalUsers,
  removeDepartmentApprovalUser,
  searchDepartmentApprovalEmployees,
} from "../../../lib/axios/getDepartmentApprovalSettings.js";

import {
  addAccountApprovalUser,
  getAccountApprovalUsers,
  removeAccountApprovalUser,
  searchAccountApprovalEmployees,
} from "../../../lib/axios/getAccountApprovalSettings.js";

const APPROVAL_RULE_TABS = [
  {
    key: "jobDescription",
    title: "Job Description Approval",
    shortTitle: "Job Description",
    description:
      "Add the users who can approve, reject, or tag Job Descriptions for revision from the Approval Requests page.",
    icon: FileText,
    badgeText: "JD Rules",
    emptyText: "No Job Description approval users added yet.",
    rowDescription:
      "Can approve, reject, or tag Job Descriptions for revision.",
    isConnected: true,
  },
  {
    key: "hiringNeeds",
    title: "Hiring Needs Approval",
    shortTitle: "Hiring Needs",
    description:
      "Add the users who can approve or reject Hiring Needs from the Approval Requests page. This follows the same add/remove process as Offer Approval rules.",
    icon: ListChecks,
    badgeText: "Hiring Needs Rules",
    emptyText: "No Hiring Needs approval users added yet.",
    rowDescription:
      "Can approve or reject Hiring Needs from the Approval Requests page.",
    isConnected: true,
  },
  {
    key: "availablePositions",
    title: "Available Position Approval",
    shortTitle: "Available Positions",
    description:
      "Add the users who can approve or reject Available Position requests. Only configured approvers should see approval actions for this module.",
    icon: BadgeCheck,
    badgeText: "Available Position Rules",
    emptyText: "No Available Position approval users added yet.",
    rowDescription:
      "Can approve or reject Available Position requests.",
    isConnected: true,
  },
  {
    key: "departments",
    title: "Department Approval",
    shortTitle: "Departments",
    description:
      "Add the users who can approve or reject newly created departments before they become available across SiBS HRIS.",
    icon: Building2,
    badgeText: "Department Rules",
    emptyText: "No Department approval users added yet.",
    rowDescription:
      "Can approve or reject new Department requests from the Departments page.",
    isConnected: true,
  },
  {
    key: "accounts",
    title: "Account Approval",
    shortTitle: "Accounts",
    description:
      "Manage users authorized to approve or reject new Account requests from the Departments page.",
    icon: Building2,
    badgeText: "Account Rules",
    emptyText: "No Account approval users added yet.",
    rowDescription: "Can approve or reject new Account requests.",
    isConnected: true,
  },
  {
    key: "offers",
    title: "Offer Approval",
    shortTitle: "Offers",
    description:
      "Add the users who can approve or reject offers. The Offers page will show approval actions only for authorized users.",
    icon: BriefcaseBusiness,
    badgeText: "Offer Rules",
    emptyText: "No offer approval users added yet.",
    rowDescription: "Can approve or reject offers from the Offers page.",
    isConnected: true,
  },
];

function cleanText(value) {
  return String(value ?? "").trim();
}

function getUserDisplayName(user = {}) {
  return cleanText(
    user.fullName ||
      user.fullname ||
      user.name ||
      user.employeeName ||
      user.employee_name ||
      user.gy_emp_fullname ||
      user.username ||
      user.email ||
      "Current User",
  );
}

function normalizeSibsId(value = "") {
  return cleanText(value).replace(/^SIBS(?:\s+ID\s*:\s*|[-_ ]?)/i, "").trim();
}

function getEmployeeSibsId(item = {}) {
  return normalizeSibsId(
    item.sibsId ||
      item.sibs_id ||
      item.employeeSibsId ||
      item.employee_sibs_id ||
      item.gy_emp_code ||
      item.gy_user_code ||
      item.userCode ||
      item.user_code ||
      item.username ||
      "",
  );
}

function escapeRegExp(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function removeSibsIdPrefix(value = "", sibsId = "") {
  let employeeName = cleanText(value);
  const cleanSibsId = normalizeSibsId(sibsId);

  if (!employeeName || !cleanSibsId) {
    return employeeName;
  }

  const escapedSibsId = escapeRegExp(cleanSibsId);
  const prefixPattern = new RegExp(
    `^(?:SIBS(?:\\s+ID\\s*:\\s*|[-_ ]*))?${escapedSibsId}\\s*[-–—:]\\s*`,
    "i",
  );

  /*
   * Some API responses contain:
   * 2435 - 2435 - BATACAN, ALENA MENDOZA
   *
   * Repeating the replacement removes every duplicated copy of the
   * current employee's SIBS ID from the beginning of the name.
   */
  while (prefixPattern.test(employeeName)) {
    employeeName = employeeName.replace(prefixPattern, "").trim();
  }

  return employeeName;
}

function getEmployeeName(item = {}) {
  const sibsId = getEmployeeSibsId(item);

  /*
   * Do not include displayName in this first group. Some approval-rule
   * APIs return displayName as "SIBS ID - EMPLOYEE NAME".
   */
  const directName = cleanText(
    item.employeeName ||
      item.employee_name ||
      item.fullName ||
      item.full_name ||
      item.name ||
      item.gy_emp_fullname ||
      "",
  );

  const cleanDirectName = removeSibsIdPrefix(
    directName,
    sibsId,
  );

  if (cleanDirectName) {
    return cleanDirectName;
  }

  const displayName = removeSibsIdPrefix(
    item.displayName || item.display_name || "",
    sibsId,
  );

  if (displayName) {
    return displayName;
  }

  const lastName = cleanText(
    item.lastName ||
      item.last_name ||
      item.gy_emp_lname ||
      "",
  );

  const firstName = cleanText(
    item.firstName ||
      item.first_name ||
      item.gy_emp_fname ||
      "",
  );

  const middleName = cleanText(
    item.middleName ||
      item.middle_name ||
      item.gy_emp_mname ||
      "",
  );

  const formattedName =
    `${lastName}${lastName && firstName ? ", " : ""}${firstName}${
      middleName ? ` ${middleName}` : ""
    }`
      .replace(/\s+/g, " ")
      .trim();

  return formattedName || "Unnamed Employee";
}

function buildEmployeeLabel(sibsId, employeeName) {
  const cleanSibsId = normalizeSibsId(sibsId);
  const cleanEmployeeName = removeSibsIdPrefix(
    employeeName,
    cleanSibsId,
  );

  return [cleanSibsId, cleanEmployeeName]
    .filter(Boolean)
    .join(" - ");
}

// Keep the stored display name and identity separate from the UI label.
function formatApprovalEmployeeLabel(sibsId, employeeName) {
  const cleanSibsId = normalizeSibsId(sibsId);
  const label = buildEmployeeLabel(cleanSibsId, employeeName);
  return cleanSibsId ? `SiBS ID: ${label}` : label;
}

function normalizeApprovalUser(item = {}) {
  const sibsId = getEmployeeSibsId(item);
  const employeeName = getEmployeeName(item);
  const label = formatApprovalEmployeeLabel(sibsId, employeeName);

  return {
    id:
      item.id ||
      item.ruleId ||
      item.rule_id ||
      item.approvalUserId ||
      item.approval_user_id ||
      sibsId,
    sibsId,
    employeeName,
    displayName: buildEmployeeLabel(sibsId, employeeName),
    firstName: cleanText(
      item.firstName || item.first_name,
    ),
    middleName: cleanText(
      item.middleName || item.middle_name,
    ),
    lastName: cleanText(
      item.lastName || item.last_name,
    ),
    label,
    raw: item,
  };
}

function normalizeCandidate(item = {}) {
  const sibsId = getEmployeeSibsId(item);
  const employeeName = getEmployeeName(item);

  if (!sibsId) return null;

  const label = formatApprovalEmployeeLabel(
    sibsId,
    employeeName,
  );

  return {
    id:
      item.id ||
      item.employeeId ||
      item.employee_id ||
      sibsId,
    sibsId,
    employeeName,
    displayName: buildEmployeeLabel(sibsId, employeeName),
    firstName: cleanText(
      item.firstName || item.first_name,
    ),
    middleName: cleanText(
      item.middleName || item.middle_name,
    ),
    lastName: cleanText(
      item.lastName || item.last_name,
    ),
    label,
    raw: item,
  };
}

function deduplicatePeopleBySibsId(rows = []) {
  const uniqueRows = new Map();

  rows.forEach((row) => {
    if (!row?.sibsId) return;

    const key = normalizeSibsId(row.sibsId).toLowerCase();

    if (!uniqueRows.has(key)) {
      uniqueRows.set(key, row);
    }
  });

  return Array.from(uniqueRows.values());
}

function normalizeRows(responseData) {
  const rows =
    responseData?.data?.users ||
    responseData?.data?.rows ||
    responseData?.data ||
    responseData?.users ||
    responseData?.rows ||
    responseData?.employees ||
    responseData ||
    [];

  return Array.isArray(rows) ? rows : [];
}

function requireMutationSuccess(result, fallback) {
  if (result?.success !== true || result?.data?.success === false) {
    throw new Error(result?.message || result?.data?.message || fallback);
  }
}

function getRuleLabel(ruleKey) {
  if (ruleKey === "jobDescription") return "Job Description Approval";
  if (ruleKey === "hiringNeeds") return "Hiring Needs Approval";
  if (ruleKey === "availablePositions") {
    return "Available Position Approval";
  }
  if (ruleKey === "departments") return "Department Approval";
  if (ruleKey === "accounts") return "Account Approval";

  return "Offer Approval";
}

function getRuleApi(ruleKey) {
  if (ruleKey === "jobDescription") {
    return {
      getUsers: getJobDescriptionApprovalUsers,
      addUser: addJobDescriptionApprovalUser,
      removeUser: removeJobDescriptionApprovalUser,
      searchEmployees: searchJobDescriptionApprovalEmployees,
    };
  }

  if (ruleKey === "hiringNeeds") {
    return {
      getUsers: getHiringNeedsApprovalUsers,
      addUser: addHiringNeedsApprovalUser,
      removeUser: removeHiringNeedsApprovalUser,
      searchEmployees: searchHiringNeedsApprovalEmployees,
    };
  }

  if (ruleKey === "availablePositions") {
    return {
      getUsers: getAvailablePositionApprovalUsers,
      addUser: addAvailablePositionApprovalUser,
      removeUser: removeAvailablePositionApprovalUser,
      searchEmployees: searchAvailablePositionApprovalEmployees,
    };
  }

  if (ruleKey === "departments") {
    return {
      getUsers: getDepartmentApprovalUsers,
      addUser: addDepartmentApprovalUser,
      removeUser: removeDepartmentApprovalUser,
      searchEmployees: searchDepartmentApprovalEmployees,
    };
  }

  if (ruleKey === "accounts") {
    return {
      getUsers: getAccountApprovalUsers,
      addUser: addAccountApprovalUser,
      removeUser: removeAccountApprovalUser,
      searchEmployees: searchAccountApprovalEmployees,
    };
  }

  return {
    getUsers: getOfferApprovalUsers,
    addUser: addOfferApprovalUser,
    removeUser: removeOfferApprovalUser,
    searchEmployees: searchOfferApprovalEmployees,
  };
}

function RuleInnerNav({ activeRuleKey, counts, onChange }) {
  return (
    <aside className="min-w-0">
      <p className="mb-3 sibs-text-xs font-bold uppercase tracking-wide text-sibs-muted">
        Approval Modules
      </p>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
        {APPROVAL_RULE_TABS.map((rule) => {
          const isActive = activeRuleKey === rule.key;
          const RuleIcon = rule.icon;

          return (
            <button
              key={rule.key}
              type="button"
              onClick={() => onChange(rule.key)}
              aria-pressed={isActive}
              className={`group flex min-w-0 w-full items-center gap-3 rounded-xl border px-3 py-3 2xl:px-4 text-left transition-none ${
                isActive
                  ? "border-sibs-navy bg-sibs-navy text-white shadow-xs"
                  : "border-sibs-border bg-white text-sibs-text-secondary hover:bg-sibs-surface hover:text-sibs-navy"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  isActive
                    ? "bg-white/15 text-white"
                    : "bg-blue-50 text-sibs-primary-1 group-hover:bg-white"
                }`}
              >
                <RuleIcon size={18} strokeWidth={2.4} />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block break-words sibs-text-xs 2xl:text-sm font-bold">
                  {rule.title}
                </span>

                <span
                  className={`mt-0.5 block sibs-text-xs font-semibold ${
                    isActive ? "text-white/75" : "text-sibs-tertiary-5"
                  }`}
                >
                  {counts[rule.key] || 0} approval user
                  {Number(counts[rule.key] || 0) === 1 ? "" : "s"}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

function EmployeeSearchDropdown({
  search,
  setSearch,
  selectedCandidate,
  candidates,
  loading,
  searchError,
  hasSearched,
  onSearch,
  existingIds,
  disabled = false,
  onSelect,
  placeholder,
}) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!open || disabled) return;

    function handleClickOutside(event) {
      if (!dropdownRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleClickOutside, true);

    return () => {
      document.removeEventListener("pointerdown", handleClickOutside, true);
    };
  }, [open, disabled]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const inputValue = open ? search : selectedCandidate?.label || search;
  const submitSearch = () => {
    if (disabled || loading || cleanText(search).length < 2) return;
    setOpen(true);
    onSearch();
  };

  return (
    <div ref={dropdownRef} className="relative min-w-0 flex-1">
      <SearchInput
        label="Add Approval User"
        hideLabel
        value={inputValue}
        disabled={disabled}
        placeholder={placeholder}
        ariaLabel="Search approval employees"
        onFocus={() => {
          if (!disabled && hasSearched && !selectedCandidate) setOpen(true);
        }}
        onChange={(value) => {
          setSearch(value);
          setOpen(false);
        }}
        onSearch={submitSearch}
        searchDisabled={cleanText(search).length < 2}
        searching={loading}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        aria-expanded={open && !disabled}
        aria-busy={loading}
      />


      {open && !disabled && (
        <div className="relative z-[80] max-lg:mt-2 lg:absolute lg:left-0 lg:right-0 lg:top-[calc(100%+8px)]">
          <div className="overflow-hidden rounded-[10px] border border-sibs-border bg-white shadow-[0_18px_40px_rgba(15,23,42,0.16)]">
            <div className="max-h-72 overflow-y-auto py-2 sibs-scrollbar">
              {loading ? (
                <div className="px-4 py-3 text-xs font-bold text-sibs-navy">
                  Searching employees...
                </div>
              ) : searchError ? (
                <div role="alert" className="px-4 py-3 text-xs font-semibold text-red-700">
                  {searchError}
                </div>
              ) : candidates.length > 0 ? (
                candidates.map((candidate) => (
                  <button
                    disabled={existingIds.has(candidate.sibsId)}
                    key={`${candidate.sibsId}-${candidate.employeeName}`}
                    type="button"
                    onClick={() => {
                      onSelect(candidate);
                      setOpen(false);
                    }}
                    className="group block w-full px-4 py-3 text-left transition hover:bg-sibs-cream-light hover:text-sibs-orange disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="block text-xs font-extrabold text-sibs-navy transition-colors group-hover:text-sibs-orange">
                      {candidate.label}
                    </span>

                    <span className="mt-0.5 block sibs-text-xs font-semibold text-sibs-muted transition-colors group-hover:text-sibs-orange/80">
                      {existingIds.has(candidate.sibsId) ? "Already an approver for this module" : "Add as approval user"}
                    </span>
                  </button>
                ))
              ) : hasSearched ? (
                <div className="px-4 py-3 text-xs font-bold text-sibs-muted">
                  No matching employee found.
                </div>
              ) : (
                <div className="px-4 py-3 text-xs font-semibold text-sibs-muted">
                  Enter at least 2 characters, then press Enter or tap Apply Search.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ApprovalUserRow({ user, description, removing, onRemove }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-sibs-border bg-white px-3 py-3 2xl:px-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sibs-primary-1 text-sm font-extrabold text-white">
        {String(user.employeeName || user.label || "?").trim().charAt(0)}
      </div>

      <div className="min-w-0 flex-1">
        <p className="break-words sibs-text-xs 2xl:text-sm font-bold text-sibs-navy">
          {user.label}
        </p>

        <p className="mt-0.5 break-words sibs-text-xs font-semibold text-sibs-muted">
          {description}
        </p>
      </div>

      <div className="shrink-0">
        <button
          type="button"
          onClick={() => onRemove(user)}
          disabled={removing}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-sibs-tertiary-5 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
          title="Remove approval user"
        >
          {removing ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Trash2 size={16} />
          )}
        </button>
      </div>
    </div>
  );
}

function ApprovalRulePanel({
  rule,
  users,
  candidates,
  search,
  selectedCandidate,
  loading,
  searching,
  searchError,
  adding,
  removingId,
  onSearchChange,
  onSearchSubmit,
  hasSearched,
  onSelectCandidate,
  onAddUser,
  onRemoveUser,
}) {
  const isDisabled = !rule.isConnected;

  return (
    <section className="sibs-approval-rule-panel-enter min-w-0 rounded-xl border border-sibs-border bg-sibs-surface p-4 2xl:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase tracking-normal text-sibs-orange">
            Active Module Rules
          </p>

          <h2 className="mt-1 font-heading text-sm sm:text-base 2xl:text-lg font-bold tracking-tight text-sibs-navy">
            {rule.title}
          </h2>

          <p className="mt-1 sibs-text-xs 2xl:text-sm font-semibold leading-relaxed text-sibs-muted">
            {rule.description}
          </p>
        </div>

        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-sibs-border bg-white px-3 py-1 sibs-text-xs font-bold whitespace-nowrap text-sibs-navy">
          <CheckCircle2 size={14} />
          {users.length} Active Approver{users.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="rounded-xl border border-sibs-border bg-white p-3 sm:p-4">
        <label className="mb-1 block sibs-text-xs font-bold text-sibs-navy">
          Add Approval User
        </label>

        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start">
          <EmployeeSearchDropdown
            search={search}
            setSearch={onSearchChange}
            selectedCandidate={selectedCandidate}
            candidates={candidates}
            loading={searching}
            searchError={searchError}
            hasSearched={hasSearched}
            onSearch={onSearchSubmit}
            existingIds={new Set(users.map(person => person.sibsId))}
            disabled={isDisabled}
            onSelect={onSelectCandidate}
            placeholder="Search SiBS ID or employee name..."
          />

          <button
            type="button"
            onClick={onAddUser}
            disabled={adding || loading || !selectedCandidate || isDisabled}
            className="sibs-btn-primary h-8.5 sm:h-9 2xl:h-10 shrink-0 gap-2 px-4 cursor-pointer"
          >
            {adding ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Plus size={17} />
            )}
            Add User
          </button>
        </div>

        <p className="mt-2 sibs-text-xs font-semibold text-sibs-muted">
          Adding a user or confirming a removal automatically saves this approval rule to
          the database.
        </p>
      </div>

      <div className="mt-4 space-y-2.5">
        {loading ? (
          <div className="space-y-3" data-testid="approval-users-skeleton">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={`approval-user-skeleton-${index}`}
                className="flex items-center justify-between gap-4 rounded-xl border border-sibs-border bg-white p-4"
              >
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                </div>
                <Skeleton className="h-9 w-9 rounded-lg" />
              </div>
            ))}
          </div>
        ) : users.length > 0 ? (
          users.map((user) => (
            <ApprovalUserRow
              key={`${rule.key}-${user.id}-${user.sibsId}`}
              user={user}
              description={rule.rowDescription}
              removing={String(removingId) === String(user.id)}
              onRemove={onRemoveUser}
            />
          ))
        ) : (
          <div className="rounded-xl border border-dashed border-sibs-border bg-white px-5 py-12 text-center text-xs font-bold text-sibs-tertiary-5">
            {rule.emptyText}
          </div>
        )}
      </div>
    </section>
  );
}

export default function ApprovalRulesSettings() {
  const { user } = useUser();

  const [activeRuleKey, setActiveRuleKey] = useState("jobDescription");

  const [usersByRule, setUsersByRule] = useState({
    offers: [],
    jobDescription: [],
    hiringNeeds: [],
    availablePositions: [],
    departments: [],
    accounts: [],
  });

  const [loadingByRule, setLoadingByRule] = useState({
    offers: false,
    jobDescription: false,
    hiringNeeds: false,
    availablePositions: false,
    departments: false,
    accounts: false,
  });

  const [searchByRule, setSearchByRule] = useState({
    offers: "",
    jobDescription: "",
    hiringNeeds: "",
    availablePositions: "",
    departments: "",
    accounts: "",
  });

  const [candidatesByRule, setCandidatesByRule] = useState({
    offers: [],
    jobDescription: [],
    hiringNeeds: [],
    availablePositions: [],
    departments: [],
    accounts: [],
  });

  const [selectedByRule, setSelectedByRule] = useState({
    offers: null,
    jobDescription: null,
    hiringNeeds: null,
    availablePositions: null,
    departments: null,
    accounts: null,
  });

  const [searchingByRule, setSearchingByRule] = useState({
    offers: false,
    jobDescription: false,
    hiringNeeds: false,
    availablePositions: false,
    departments: false,
    accounts: false,
  });

  const [searchErrorsByRule, setSearchErrorsByRule] = useState({});
  const [searchedByRule, setSearchedByRule] = useState({});
  const requestVersions = useRef({});
  const mutationInProgress = useRef(false);

  function resetSearchResult(ruleKey) {
    requestVersions.current[ruleKey] = (requestVersions.current[ruleKey] || 0) + 1;
    setCandidatesByRule(previous => ({ ...previous, [ruleKey]: [] }));
    setSearchErrorsByRule(previous => ({ ...previous, [ruleKey]: "" }));
    setSearchingByRule(previous => ({ ...previous, [ruleKey]: false }));
    setSearchedByRule(previous => ({ ...previous, [ruleKey]: false }));
  }

  function handleRuleChange(nextRuleKey) {
    if (nextRuleKey === activeRuleKey || mutationInProgress.current ||
        pendingRemovalRef.current) return;

    // Search state belongs to the current module, not the next one.
    // Invalidate pending search responses before changing the panel.
    resetSearchResult(activeRuleKey);
    resetSearchResult(nextRuleKey);
    setSearchByRule(previous => ({
      ...previous,
      [activeRuleKey]: "",
      [nextRuleKey]: "",
    }));
    setSelectedByRule(previous => ({
      ...previous,
      [activeRuleKey]: null,
      [nextRuleKey]: null,
    }));
    setActiveRuleKey(nextRuleKey);
  }

  function submitEmployeeSearch(ruleKey, keyword) {
    const cleanKeyword = cleanText(keyword);
    if (cleanKeyword.length < 2) return;
    resetSearchResult(ruleKey);
    const version = requestVersions.current[ruleKey];
    setSelectedByRule(previous => ({ ...previous, [ruleKey]: null }));
    setSearchingByRule(previous => ({ ...previous, [ruleKey]: true }));
    setSearchedByRule(previous => ({ ...previous, [ruleKey]: true }));
    void searchEmployees(ruleKey, cleanKeyword, () => requestVersions.current[ruleKey] === version);
  }

  const [addingByRule, setAddingByRule] = useState({
    offers: false,
    jobDescription: false,
    hiringNeeds: false,
    availablePositions: false,
    departments: false,
    accounts: false,
  });

  const [removingId, setRemovingId] = useState("");
  const [pendingRemoval, setPendingRemoval] = useState(null);
  const pendingRemovalRef = useRef(null);

  const [statusModal, setStatusModal] = useState({
    open: false,
    type: "success",
    title: "",
    message: "",
  });

  const activeRule = useMemo(() => {
    return (
      APPROVAL_RULE_TABS.find((rule) => rule.key === activeRuleKey) ||
      APPROVAL_RULE_TABS[0]
    );
  }, [activeRuleKey]);

  const counts = useMemo(() => {
    return {
      offers: usersByRule.offers.length,
      jobDescription: usersByRule.jobDescription.length,
      hiringNeeds: usersByRule.hiringNeeds.length,
      availablePositions: usersByRule.availablePositions.length,
      departments: usersByRule.departments.length,
      accounts: usersByRule.accounts.length,
    };
  }, [usersByRule]);

  function openStatusModal(type, title, message) {
    setStatusModal({
      open: true,
      type,
      title,
      message,
    });
  }

  function closeStatusModal() {
    setStatusModal((previous) => ({
      ...previous,
      open: false,
    }));
  }

  async function loadUsers(ruleKey, { reportError = true } = {}) {
    setLoadingByRule((previous) => ({
      ...previous,
      [ruleKey]: true,
    }));

    try {
      const apiMethods = getRuleApi(ruleKey);
      const result = await apiMethods.getUsers();
      const rawRows = result?.data?.users || result?.data?.rows ||
        result?.data || result?.users || result?.rows || result;
      if (result?.success === false || result?.data?.success === false || !Array.isArray(rawRows)) {
        throw new Error("The approval user list could not be verified.");
      }

      const rows = deduplicatePeopleBySibsId(
        normalizeRows(result)
          .map(normalizeApprovalUser)
          .filter((item) => item.sibsId),
      );

      setUsersByRule((previous) => ({
        ...previous,
        [ruleKey]: rows,
      }));
      return rows;
    } catch (error) {
      console.error(`LOAD ${ruleKey} APPROVAL USERS ERROR:`, error);

      if (reportError && !mutationInProgress.current) {
        openStatusModal(
          "error",
          "Load Failed",
          error?.message || `Failed to load ${getRuleLabel(ruleKey)} users.`,
        );
      }
      return null;
    } finally {
      setLoadingByRule((previous) => ({
        ...previous,
        [ruleKey]: false,
      }));
    }
  }

  async function searchEmployees(ruleKey, keyword, isCurrent) {
    const cleanKeyword = cleanText(keyword);
    if (!isCurrent() || cleanKeyword.length < 2) return;

    try {
      const apiMethods = getRuleApi(ruleKey);
      const result = await apiMethods.searchEmployees(cleanKeyword);
      if (result?.success === false || result?.data?.success === false) {
        throw new Error("Employee search request failed.");
      }

      const candidates = deduplicatePeopleBySibsId(
        normalizeRows(result)
          .map(normalizeCandidate)
          .filter(Boolean),
      );

      if (!isCurrent()) return;
      setCandidatesByRule((previous) => ({
        ...previous,
        [ruleKey]: candidates,
      }));
    } catch (error) {
      if (!isCurrent()) return;
      console.error(`SEARCH ${ruleKey} APPROVAL USERS ERROR:`, error);
      setCandidatesByRule((previous) => ({
        ...previous,
        [ruleKey]: [],
      }));
      setSearchErrorsByRule((previous) => ({
        ...previous,
        [ruleKey]: "Employee search is temporarily unavailable. Please try again.",
      }));
    } finally {
      if (isCurrent()) {
        setSearchingByRule((previous) => ({
          ...previous,
          [ruleKey]: false,
        }));
      }
    }
  }

  async function handleAddUser() {
    if (mutationInProgress.current || pendingRemovalRef.current || loadingByRule[activeRule.key]) return;
    const selected = selectedByRule[activeRule.key];

    if (!selected) {
      openStatusModal(
        "error",
        "No User Selected",
        "Please select an employee first.",
      );
      return;
    }

    const alreadyAdded = usersByRule[activeRule.key].some(
      (item) => String(item.sibsId) === String(selected.sibsId),
    );

    if (alreadyAdded) {
      openStatusModal(
        "error",
        "Already Added",
        "This user is already included in this approval rule.",
      );
      return;
    }

    mutationInProgress.current = true;
    setAddingByRule((previous) => ({
      ...previous,
      [activeRule.key]: true,
    }));
    openStatusModal("loading", "Adding Approval User", "Saving the approval rule and verifying the updated list.");

    try {
      const apiMethods = getRuleApi(activeRule.key);

      const result = await apiMethods.addUser({
        sibsId: selected.sibsId,
        sibs_id: selected.sibsId,
        displayName: selected.displayName || selected.label,
        display_name: selected.displayName || selected.label,
        employeeName: selected.employeeName,
        employee_name: selected.employeeName,
        firstName: selected.firstName,
        first_name: selected.firstName,
        middleName: selected.middleName,
        middle_name: selected.middleName,
        lastName: selected.lastName,
        last_name: selected.lastName,
        createdBy: getUserDisplayName(user),
        created_by: getUserDisplayName(user),
      });
      requireMutationSuccess(result, "The server did not confirm that the approval user was added.");

      resetSearchResult(activeRule.key);
      setSearchByRule((previous) => ({
        ...previous,
        [activeRule.key]: "",
      }));

      setSelectedByRule((previous) => ({
        ...previous,
        [activeRule.key]: null,
      }));

      setCandidatesByRule((previous) => ({
        ...previous,
        [activeRule.key]: [],
      }));

      const rows = await loadUsers(activeRule.key, { reportError: false });
      if (!rows?.some((item) => String(item.sibsId) === String(selected.sibsId))) {
        openStatusModal(
          "warning",
          "Approval Update Not Verified",
          "The server reported that the user was added, but the updated list could not be verified. Reopen Approval Rules to check the saved record before trying again.",
        );
      } else {
        openStatusModal(
          "success",
          "Approval User Added",
          `${selected.label} was successfully added to ${activeRule.title}.`,
        );
      }
    } catch (error) {
      console.error(`ADD ${activeRule.key} APPROVAL USER ERROR:`, error);

      openStatusModal(
        "error",
        "Add Failed",
        error?.message || "Failed to add approval user.",
      );
    } finally {
      mutationInProgress.current = false;
      setAddingByRule((previous) => ({
        ...previous,
        [activeRule.key]: false,
      }));
    }
  }

  function requestRemoveUser(targetUser) {
    if (!targetUser?.sibsId || mutationInProgress.current ||
        pendingRemovalRef.current || loadingByRule[activeRule.key]) return;

    const request = {
      ruleKey: activeRule.key,
      ruleTitle: activeRule.title,
      targetUser: { ...targetUser },
    };
    pendingRemovalRef.current = request;
    setPendingRemoval(request);
  }

  function cancelRemoveUser() {
    pendingRemovalRef.current = null;
    setPendingRemoval(null);
  }

  async function confirmRemoveUser() {
    const request = pendingRemovalRef.current;
    if (!request || mutationInProgress.current) return;
    const { ruleKey, ruleTitle, targetUser } = request;
    cancelRemoveUser();

    // Confirm against the exact module and employee shown in the dialog.
    if (loadingByRule[ruleKey] ||
        !usersByRule[ruleKey]?.some(item =>
          String(item.sibsId) === String(targetUser.sibsId))) {
      openStatusModal("warning", "Approval Rule Changed",
        "The approval user list has changed. Please review it before trying again.");
      return;
    }

    mutationInProgress.current = true;
    setRemovingId(targetUser.id);
    openStatusModal("loading", "Removing Approval User", "Saving the approval rule and verifying the updated list.");

    try {
      const apiMethods = getRuleApi(ruleKey);

      const result = await apiMethods.removeUser(targetUser.sibsId);
      requireMutationSuccess(result, "The server did not confirm that the approval user was removed.");

      const rows = await loadUsers(ruleKey, { reportError: false });
      if (!rows || rows.some((item) => String(item.sibsId) === String(targetUser.sibsId))) {
        openStatusModal(
          "warning",
          "Approval Update Not Verified",
          "The server reported that the user was removed, but the updated list could not be verified. Reopen Approval Rules to check the saved record before trying again.",
        );
      } else {
        openStatusModal(
          "success",
          "Approval User Removed",
          `${targetUser.label} was successfully removed from ${ruleTitle}.`,
        );
      }
    } catch (error) {
      console.error(`REMOVE ${ruleKey} APPROVAL USER ERROR:`, error);

      openStatusModal(
        "error",
        "Remove Failed",
        error?.message || "Failed to remove approval user.",
      );
    } finally {
      mutationInProgress.current = false;
      setRemovingId("");
    }
  }

  useEffect(() => {
    loadUsers("jobDescription");
    loadUsers("hiringNeeds");
    loadUsers("availablePositions");
    loadUsers("departments");
    loadUsers("accounts");
    loadUsers("offers");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Invalidate in-flight work on unmount (including Strict Mode cleanup).
  useEffect(() => () => {
    for (const key of Object.keys(requestVersions.current)) {
      requestVersions.current[key] += 1;
    }
  }, []);

  return (
    <div>
      <style>{`
        @keyframes sibs-approval-rule-panel-enter {
          from { opacity: 0.8; transform: translateY(5px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .sibs-approval-rule-panel-enter {
          animation: sibs-approval-rule-panel-enter 180ms ease-out;
        }
        @media (prefers-reduced-motion: reduce) {
          .sibs-approval-rule-panel-enter { animation: none; }
        }
      `}</style>
      <div className="mb-5 border-b border-sibs-border pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h3 className="font-heading text-sm sm:text-base 2xl:text-lg font-bold text-sibs-navy tracking-tight">
              Recruitment Approval Rules
            </h3>

            <p className="mt-1 sibs-text-xs 2xl:text-sm font-semibold text-sibs-muted">
              Configure approval users for Job Descriptions, Hiring Needs,
              Available Positions, Departments, Accounts, and Offers from one settings panel.
            </p>
          </div>
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(220px,300px)_minmax(0,1fr)] 2xl:gap-5">
        <RuleInnerNav
          activeRuleKey={activeRuleKey}
          counts={counts}
          onChange={handleRuleChange}
        />

        <ApprovalRulePanel
          key={activeRule.key}
          rule={activeRule}
          users={usersByRule[activeRule.key]}
          candidates={candidatesByRule[activeRule.key]}
          search={searchByRule[activeRule.key] || ""}
          hasSearched={Boolean(searchedByRule[activeRule.key])}
          onSearchSubmit={() => submitEmployeeSearch(activeRule.key, searchByRule[activeRule.key])}
          selectedCandidate={selectedByRule[activeRule.key]}
          loading={loadingByRule[activeRule.key]}
          searching={searchingByRule[activeRule.key]}
          searchError={searchErrorsByRule[activeRule.key]}
          adding={addingByRule[activeRule.key]}
          removingId={removingId}
          onSearchChange={(nextSearch) => {
            resetSearchResult(activeRule.key);
            setSearchByRule((previous) => ({
              ...previous,
              [activeRule.key]: nextSearch,
            }));

            setSelectedByRule((previous) => ({
              ...previous,
              [activeRule.key]: null,
            }));
          }}
          onSelectCandidate={(candidate) => {
            resetSearchResult(activeRule.key);
            setSelectedByRule((previous) => ({
              ...previous,
              [activeRule.key]: candidate,
            }));

            setSearchByRule((previous) => ({
              ...previous,
              [activeRule.key]: candidate.label,
            }));
          }}
          onAddUser={handleAddUser}
          onRemoveUser={requestRemoveUser}
        />
      </div>

      <ConfirmModal
        open={Boolean(pendingRemoval)}
        title="Remove Approval User?"
        subtitle="SiBS HRIS · Approval Rules"
        description={pendingRemoval
          ? `Remove ${pendingRemoval.targetUser.label} from ${pendingRemoval.ruleTitle}? This will remove their configured approval permission for this module.`
          : ""}
        confirmLabel="Remove Approver"
        cancelLabel="Cancel"
        variant="danger"
        closeOnEscape
        onClose={cancelRemoveUser}
        onConfirm={confirmRemoveUser}
      />

      <StatusModal
        open={Boolean(statusModal.open)}
        type={statusModal.type}
        subtitle={`SiBS HRIS · ${
          statusModal.type === "success" ? "Success" :
          statusModal.type === "error" ? "Failed" :
          statusModal.type === "warning" ? "Verification required" : "Processing"
        }`}
        title={statusModal.title}
        message={statusModal.message}
        onClose={closeStatusModal}
        initialFocus="dialog"
        closeOnEscape={statusModal.type !== "loading"}
      />
    </div>
  );
}

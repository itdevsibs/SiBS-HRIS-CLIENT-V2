import { createSystemDateTimeFormatter } from "@/lib/axios/dateFormatter";
import SelectDropdown from "@/components/ui/SelectDropdown.jsx";
import "./ChwcpCoverageSection.css";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Eye,
  HeartPulse,
  Hospital,
  Pill,
  RefreshCcw,
  Smile,
} from "lucide-react";

import {
  getEmployeeChwcpCoverage,
  getMyChwcpCoverage,
} from "../../../../lib/axios/getChwcp";
import { useUser } from "../../../../services/context/UserContext";
import { getChwcpPeriodDates, matchesChwcpPeriod } from "../../../../lib/utils/employees/chwcpPeriod";

function normalizeSibsId(value) {
  return String(value ?? "").trim().toLowerCase();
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

const COVERAGE_ICONS = {
  medical: HeartPulse,
  hospicash: Hospital,
  "prescribed-medication": Pill,
  dental: Smile,
  vision: Eye,
};

function formatCurrency(value) {
  const amount = Number(value);

  return `₱ ${Number.isFinite(amount) ? amount.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) : "0.00"}`;
}

function formatDate(value) {
  const text = String(value ?? "").trim();
  if (!text) return "N/A";

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return text;

  const parsed = new Date(
    `${match[1]}-${match[2]}-${match[3]}T00:00:00+08:00`,
  );

  if (Number.isNaN(parsed.getTime())) return text;

  return createSystemDateTimeFormatter("en-US", {
    timeZone: "Asia/Manila",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

function formatShortDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!match) return String(value ?? "");

  const date = new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00+08:00`);
  return createSystemDateTimeFormatter("en-US", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function getPeriodChoices() {
  return ["current", "previous"].map((choice) => {
    const { start, end } = getChwcpPeriodDates(choice);
    return {
      value: choice,
      label: `${formatShortDate(start)} – ${formatShortDate(end)}`,
      description: choice === "current" ? "Current coverage period" : "Previous coverage period",
    };
  });
}

function CoverageRow({ item }) {
  const Icon = COVERAGE_ICONS[item?.key] || HeartPulse;
  const used = Math.max(0, Number(item?.used || 0));
  const total = Math.max(0, Number(item?.total || 0));
  const percentage =
    total > 0 ? Math.min((used / total) * 100, 100) : used > 0 ? 100 : 0;

  return (
    <div className="flex items-center gap-3 sm:gap-4">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-sibs-navy sm:h-11 sm:w-11">
        <Icon size={21} strokeWidth={1.9} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3">
          <div className="relative hidden h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-200 sm:block">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-sibs-navy transition-[width] duration-500 ease-out"
              style={{ width: `${percentage}%` }}
            />
          </div>

          <span className="ml-auto shrink-0 whitespace-nowrap text-[10px] font-extrabold tabular-nums text-sibs-navy sm:text-[11px]">
            {formatCurrency(used)} / {formatCurrency(total)}
          </span>
        </div>

        <p className="mt-1.5 text-xs font-bold text-sibs-navy">
          {item?.label || "Coverage"}
        </p>
      </div>
    </div>
  );
}

function CoverageCard({ title, accentText, items }) {
  return (
    <section className="rounded-2xl border border-sibs-border bg-white p-5 shadow-sm sm:p-6">
      <h3 className="text-base font-black text-sibs-navy sm:text-lg">
        {title}
        {accentText ? (
          <>
            {" "}
            <span className="text-sibs-orange">{accentText}</span>
          </>
        ) : null}
      </h3>

      <div className="mt-5 space-y-6">
        {(items || []).map((item) => (
          <CoverageRow key={item.key || item.label} item={item} />
        ))}
      </div>
    </section>
  );
}

export default function ChwcpCoverageSection({ sibsId = "" }) {
  const { user: currentUser } = useUser();
  const selectedSibsId = normalizeSibsId(sibsId);
  const currentUserSibsId = getCurrentUserSibsId(currentUser);
  const canRedirectToChwcp =
    !selectedSibsId ||
    (Boolean(currentUserSibsId) && selectedSibsId === currentUserSibsId);

  const [period, setPeriod] = useState("current");
  const [coverage, setCoverage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const requestIdRef = useRef(0);

  const loadCoverage = useCallback(async ({ silent = false } = {}) => {
    // Guard against an older request overwriting the newly selected period.
    const requestId = ++requestIdRef.current;
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setCoverage(null);
    }
    setError("");

    try {
      const result = sibsId
        ? await getEmployeeChwcpCoverage(sibsId, period)
        : await getMyChwcpCoverage(period);
      const data = result?.data;

      if (!data) {
        throw new Error("No CHWCP coverage records were returned for this period.");
      }
      // Fail closed against older servers that ignore ?period=previous.
      if (!matchesChwcpPeriod(data, period)) {
        throw new Error(
          "The server returned a different CHWCP period. Update the HRIS Server and try again.",
        );
      }

      if (requestId === requestIdRef.current) {
        setCoverage(data);
      }
    } catch (loadError) {
      if (requestId === requestIdRef.current) {
        setCoverage(null);
        setError(loadError?.message || "Failed to load CHWCP coverage.");
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [sibsId, period]);

  useEffect(() => {
    void loadCoverage();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadCoverage]);

  const changePeriod = (next) => {
    if (next === period || !["current", "previous"].includes(next)) return;
    setCoverage(null);
    setError("");
    setLoading(true);
    setRefreshing(false);
    setPeriod(next);
  };

  const dates = getChwcpPeriodDates(period);
  const employeeName =
    String(coverage?.employee?.name || "").trim() || "Employee";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sibs-border bg-sibs-surface px-4 py-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-wider text-sibs-faint">
            CHWCP Coverage Period
          </p>
          <p className="mt-0.5 text-xs font-extrabold text-sibs-navy">
            {formatDate(coverage?.fiscalPeriod?.start || dates.start)} –{" "}
            {formatDate(coverage?.fiscalPeriod?.end || dates.end)}
          </p>
          {period === "previous" ? (
            <p className="mt-1 text-[11px] font-medium text-sibs-muted">
              Historical coverage for the completed fiscal period.
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-end gap-2 sm:gap-3">
          <div className="w-full min-w-0 sm:w-[290px]">
            <SelectDropdown
              label="Select coverage period"
              labelClassName="text-[10px] font-bold text-sibs-muted"
              value={period}
              onChange={changePeriod}
              options={getPeriodChoices()}
              clearable={false}
              buttonClassName="h-10 rounded-xl bg-white px-3"
              menuClassName="chwcp-period-menu"
            />
          </div>

          {canRedirectToChwcp ? (
            <a
              href="https://chwcp.mysibs.info/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-sibs-border bg-white px-3 sibs-text-micro font-extrabold text-sibs-navy transition hover:border-sibs-orange/40 hover:bg-sibs-cream-subtle hover:text-sibs-orange"
            >
              Redirect to CHWCP Site
            </a>
          ) : null}

          <button
            type="button"
            onClick={() => loadCoverage({ silent: true })}
            disabled={loading || refreshing}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-sibs-border bg-white text-sibs-navy transition hover:border-sibs-orange/40 hover:text-sibs-orange disabled:opacity-50"
            title="Refresh selected CHWCP coverage period"
            aria-label="Refresh selected CHWCP coverage period"
          >
            <RefreshCcw
              size={14}
              className={refreshing ? "animate-spin" : ""}
            />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4" role="status" aria-live="polite">
          <span className="sr-only">Loading selected CHWCP coverage period</span>
          <div className="h-36 animate-pulse rounded-2xl border border-sibs-border bg-sibs-surface" />
          <div className="h-72 animate-pulse rounded-2xl border border-sibs-border bg-sibs-surface" />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-100 bg-red-50 px-5 py-8 text-center" role="alert">
          <p className="text-sm font-black text-red-700">
            Unable to load {period === "previous" ? "previous-period" : "current-period"} CHWCP coverage
          </p>
          <p className="mt-1 text-xs font-semibold text-red-600/80">{error}</p>
          <button
            type="button"
            onClick={() => loadCoverage()}
            className="mt-4 inline-flex h-9 items-center gap-2 rounded-xl bg-sibs-navy px-4 text-xs font-extrabold text-white transition hover:bg-slate-800"
          >
            <RefreshCcw size={14} />
            Retry
          </button>
        </div>
      ) : !coverage?.eligible ? (
        <div className="rounded-2xl border border-sibs-border bg-sibs-surface px-5 py-10 text-center">
          <HeartPulse size={32} className="mx-auto text-sibs-faint" />
          <p className="mt-3 text-sm font-black text-sibs-navy">
            CHWCP coverage is unavailable for this period
          </p>
          <p className="mx-auto mt-1 max-w-xl text-xs font-semibold leading-5 text-sibs-muted">
            The selected fiscal period has no verified eligible coverage for this employee.
            You can choose another period above.
          </p>
        </div>
      ) : (
        <>
          <CoverageCard
            title="Shared"
            accentText="Coverage"
            items={coverage?.sharedCoverage || []}
          />
          <CoverageCard
            title={selectedSibsId && selectedSibsId !== currentUserSibsId
              ? "Employee Personal Coverage"
              : "My Personal Coverage"}
            accentText={`(${employeeName})`}
            items={coverage?.personalCoverage || []}
          />
        </>
      )}
    </div>
  );
}

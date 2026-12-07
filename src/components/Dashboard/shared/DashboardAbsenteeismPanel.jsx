import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, CalendarDays, ChartNoAxesCombined, Info, RefreshCw, ChevronRight } from "lucide-react";
import { getDashboardAbsenteeism } from "../../../lib/axios/getDashboardAbsenteeism";

import DashboardAbsenteeismDetailsModal from "./DashboardAbsenteeismDetailsModal";

const METRICS = [
  { key: "daily", title: "Daily", caption: "Last completed day", Icon: Activity },
  { key: "weekly", title: "Weekly", caption: "Monday to reporting cutoff", Icon: CalendarDays },
  { key: "monthly", title: "Monthly", caption: "Month to reporting cutoff", Icon: ChartNoAxesCombined },
  { key: "yearly", title: "Yearly", caption: "Year to reporting cutoff", Icon: CalendarDays },
];

const formatNumber = (value) => value == null ? "—" : Number(value).toLocaleString("en-PH");
const formatRate = (value) => value == null ? "—" : `${Number(value).toFixed(2)}%`;
const formatDay = (day) => {
  if (!day) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "UTC", month: "short", day: "numeric", year: "numeric",
  }).format(new Date(`${day}T00:00:00Z`));
};
function StatCard({ config, period, loading, onOpen }) {
  const pending = loading || period?.status === "loading";
  const { Icon } = config;
  const provisional = config.key === "yearly" && period?.status !== "available" && period?.status !== "no_completed_schedules" && period?.partial?.rate != null;
  const display = provisional ? period.partial : period;
  return (
    <article className="relative w-full rounded-xl border border-sibs-border-panel bg-sibs-surface p-4 text-left shadow-sm transition hover:border-sibs-orange sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-[.08em] text-sibs-navy">{config.title} absenteeism</p>
          <p className="mt-1 text-[11px] font-medium text-sibs-muted">{config.caption}</p>
        </div>
        <div className="rounded-lg bg-orange-50 p-2.5 text-sibs-orange" aria-hidden="true">
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <span className="text-[29px] font-extrabold tracking-tight text-sibs-navy tabular-nums">
          {pending && !provisional ? <span className="inline-block h-8 w-24 animate-pulse rounded-md bg-slate-200" /> : formatRate(display?.rate)}
        </span>

        {provisional ? <span className="rounded-md bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800">Provisional · verified days only</span> : null}
      </div>
      <div className="mt-2 text-[11px] font-semibold text-sibs-muted">
        {period ? `${formatDay(period.dateFrom)}${period.dateFrom === period.dateTo ? "" : ` – ${formatDay(period.dateTo)}`}` : pending ? "Retrieving workforce metrics…" : "Not available"}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
        {display?.rate != null ? <div className="h-full rounded-full bg-sibs-orange" style={{ width: `${Math.min(100, Math.max(0, display.rate))}%` }} /> : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-sibs-muted">
        <span><strong className="font-extrabold text-sibs-navy">{display ? formatNumber(display.absentDays) : "—"}</strong> absent days</span>
        <span><strong className="font-extrabold text-sibs-navy">{display ? formatNumber(display.eligibleDays) : "—"}</strong> scheduled duty days</span>
      </div>
      {pending ? (
        <p className="mt-2 text-[11px] font-semibold text-sibs-muted">{period?.progress ? `Verified ${period.progress.completedDays} of ${period.progress.totalDays} calendar days.` : "Retrieving workforce metrics…"}</p>
      ) : period?.status === "unavailable" || !period ? (
        <p className="mt-2 text-[11px] font-semibold text-amber-700">{period?.progress ? `Verified ${period.progress.completedDays} of ${period.progress.totalDays} calendar days. Full-year rate unavailable; refresh to retry.` : "Attendance source unavailable. Refresh to retry."}</p>
      ) : period?.status === "no_completed_schedules" ? (
        <p className="mt-2 text-[11px] font-semibold text-sibs-muted">No scheduled duty days returned for this period.</p>
      ) : null}
    <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-sibs-orange">View employee schedules <ChevronRight className="h-3.5 w-3.5" /></span>
      <button type="button" disabled={!period?.dateFrom || !period?.dateTo} onClick={onOpen} aria-label={`View ${config.title.toLowerCase()} employee schedules`} className="absolute inset-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange cursor-pointer disabled:cursor-default" />
    </article>
  );
}

/** Self-contained dashboard section, shared by HR Admin/HR/TA/SOM/Super Admin. */
export default function DashboardAbsenteeismPanel() {
  const [selection, setSelection] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestRef = useRef(0);
  const abortRef = useRef(null);

  const load = useCallback(async (forceRefresh = false) => {
    const requestId = ++requestRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError("");
    try {
      let refresh = forceRefresh;
      const deadline = Date.now() + 25 * 60_000;
      while (!controller.signal.aborted && requestId === requestRef.current) {
        const payload = await getDashboardAbsenteeism({ forceRefresh: refresh, signal: controller.signal });
        if (controller.signal.aborted || requestId !== requestRef.current) return;
        if (!payload?.success || !payload?.periods) throw new Error("Invalid absenteeism report");
        setReport(payload);
        if (payload.status !== "loading" && payload.latestAttendance?.status !== "loading") break;
        if (Date.now() >= deadline) throw new Error("Workforce metrics are taking longer than expected. Refresh to check progress.");
        refresh = false;
        await new Promise(resolve => window.setTimeout(resolve, 3000));
      }
    } catch (cause) {
      if (!controller.signal.aborted && requestId === requestRef.current) {
        setError(cause?.response?.data?.message || cause?.message || "Verified absenteeism data could not be retrieved.");
      }
    } finally {
      if (!controller.signal.aborted && requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => load(false), 180);
    return () => {
      window.clearTimeout(timeout);
      abortRef.current?.abort();
      requestRef.current += 1;
    };
  }, [load]);

  // Refresh the direct Kronos attendance snapshot without reloading the page.
  // The backend reuses completed historical batches.
  useEffect(() => {
    if (loading) return;
    const timer = window.setTimeout(() => load(false), 60_000);
    return () => window.clearTimeout(timer);
  }, [loading, load]);

  const latest = report?.latestAttendance;
  const formatLogin = value => value ? new Intl.DateTimeFormat("en-PH", {
    timeZone:"Asia/Manila", hour:"numeric", minute:"2-digit", second:"2-digit",
  }).format(new Date(value)) + " PHT" : "—";

  return (
    <section className="sibs-page-card-in sibs-card relative overflow-hidden p-4 font-jakarta sm:p-5" aria-label="Absenteeism overview">
      <span className="sibs-top-accent" aria-hidden="true" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="sibs-section-title font-heading">Absenteeism Overview</h2>
          <p className="sibs-section-subtitle mt-1">
            Workforce & Hiring Plan · existing absenteeism metrics
          </p>
        </div>
        <button
          type="button"
          className="sibs-btn-secondary inline-flex h-9 items-center gap-2 !px-3"
          disabled={loading}
          onClick={() => load(true)}
          aria-label="Refresh absenteeism"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Loading" : "Refresh"}
        </button>
      </div>

      {error ? (
        <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          {error}{report ? " Showing any available results." : " No absenteeism metrics are available at this time."}
        </p>
      ) : null}

      {report?.status === "loading" && !error ? (
        <p role="status" className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold text-sibs-muted">
          Loading workforce metrics · {report.coverage?.completed ?? 0} of {report.coverage?.total ?? 4} periods ready. {report.periods?.yearly?.progress ? `Yearly coverage: ${report.periods.yearly.progress.completedDays}/${report.periods.yearly.progress.totalDays} calendar days.` : "Each card appears as soon as its data is available."}
        </p>
      ) : report?.coverage?.failed ? (
        <p role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          Some workforce periods could not be retrieved. Available cards show completed results; refresh to retry unavailable periods.
        </p>
      ) : null}

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {METRICS.map((config) => (
          <StatCard key={config.key} config={config}
            period={error && report?.periods?.[config.key]?.status === "loading" ? { ...report.periods[config.key], status: "unavailable" } : report?.periods?.[config.key]} loading={loading && !report} onOpen={() => setSelection({config, period:report.periods[config.key]})} />
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sibs-border-panel bg-sibs-surface px-4 py-3" aria-live="polite">
        <div>
          <p className="text-xs font-extrabold text-sibs-navy">Latest Kronos attendance · {latest?.date ? formatDay(latest.date) : "Today"}</p>
          <p className="mt-1 text-[11px] text-sibs-muted">Recorded employee logins today, all accounts. Separate from completed-day absenteeism.</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-sibs-muted">
          {latest?.status === "available" ? <>
            <span><strong className="text-lg font-extrabold tabular-nums text-sibs-navy">{formatNumber(latest.recordedEmployees)}</strong> employees logged in</span>
            <span>Latest login: <strong className="text-sibs-navy">{formatLogin(latest.lastLogin)}</strong></span>
            <span>Checked: {formatLogin(latest.fetchedAt)}</span>
          </> : <span>{latest?.status === "unavailable" ? "Latest attendance unavailable" : "Checking Kronos attendance…"}</span>}
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-sibs-muted">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sibs-orange" aria-hidden="true" />
        <p>
          <strong className="text-sibs-navy">Formula:</strong> absent employee-days ÷ scheduled employee-days × 100.
          Uses the existing Workforce & Hiring account scope and upstream attendance rules (excludes training-only accounts).
          All periods are anchored to the last completed day (PHT), including the week containing that day.
          {report?.asOfDate ? ` Data through ${formatDay(report.asOfDate)}.` : ""}
          {report?.generatedAt ? ` Report started ${new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }).format(new Date(report.generatedAt))} PHT.` : ""}
        </p>
      </div>
      {selection ? <DashboardAbsenteeismDetailsModal selection={selection} onClose={() => setSelection(null)} /> : null}
    </section>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { createPortal } from "react-dom";
import {
  CalendarDays, CheckCircle2, Clock3, Download, FileClock, FileText,
  Fingerprint, History, BookOpen, Loader2, Pencil, RefreshCw, ShieldAlert, Users, Layers3,
} from "lucide-react";
import DirectoryAvatarCircle from "@/components/ui/DirectoryAvatarCircle";
import Header from "@/components/layout/Header";
import StatusModal from "@/components/modals/StatusModal";
import SiBSDataLoader from "@/components/ui/SiBSDataLoader";
import {
  DataCard, DatePicker, MetricCard, MetricCardSkeleton, MetricGrid, ModalShell,
  PageHeaderHero, ResponsiveTableShell, SearchInput, SearchSubmitButton,
  SelectDropdown, TableEmptyRow, TablePagination, TableSkeletonRows,
} from "@/components/ui";
import api from "@/lib/axios/api-template";
import "./statutoryBacklogsRemarks.css";

const ENDPOINT = "/api/employee-statutory-backlogs";
const PAGE_SIZE = 15;
const HEADERS = { "X-Statutory-Backlogs-Request": "1" };
const LABEL_CLASS = "sibs-text-micro font-extrabold tracking-normal text-sibs-navy";
// Match the default SelectDropdown label and trigger styling for free-text remarks.
const REMARKS_LABEL_CLASS = "mb-1 block sibs-text-xs font-bold text-sibs-navy";
const REMARKS_FIELD_CLASS = "w-full min-w-0 rounded-[10px] border border-sibs-border bg-sibs-surface px-3 text-left font-jakarta sibs-text-xs font-bold text-sibs-navy";
const CATEGORIES = [
  { value: "sss", label: "SSS", summary: "Social Security System" },
  { value: "phic", label: "PhilHealth (PHIC)", summary: "PhilHealth" },
  { value: "hdmf", label: "Pag-IBIG (HDMF)", summary: "Pag-IBIG" },
  { value: "tin", label: "BIR / TIN", summary: "TIN" },
  { value: "orus", label: "BIR ORUS", summary: "ORUS registration (manual tracking)" },
];
const COVERAGE_KEYS = ["sss", "phic", "hdmf", "tin"];
const EMPTY = {
  data: [], counts: { total: 0, employeesWithOpenFollowUps: 0, orusCompleted: 0 },
  coverage: {}, total: 0, page: 1, pageSize: PAGE_SIZE,
  filters: { departments: [], accounts: [] }, warnings: [],
};
const categoryOptions = [{ value: "all", label: "All statutory categories" }, ...CATEGORIES];
const recordOptions = [
  { value: "all", label: "All record statuses" },
  { value: "recorded", label: "Recorded" },
  { value: "missing", label: "Missing" },
  { value: "unverified", label: "Verification unavailable" },
  { value: "not-tracked", label: "ORUS manually tracked" },
];
const followUpStatuses = [
  { value: "not-started", label: "Not Started" },
  { value: "for-application", label: "For Application / Enrollment" },
  { value: "submitted", label: "Submitted" },
  { value: "for-correction", label: "For Correction" },
  { value: "completed", label: "Completed (Follow-up)" },
];
const followUpOptions = [{ value: "all", label: "All follow-up statuses" }, ...followUpStatuses];
const followUpLabel = (value, category) => {
  if (value === "for-application" && category === "orus") return "For ORUS Registration";
  return followUpStatuses.find(item => item.value === value)?.label || "Not Started";
};
const catLabel = category => CATEGORIES.find(item => item.value === category)?.label || category;
const errorMessage = error => error?.response?.data?.message || error?.message || "Unable to complete the request.";
const emptyFollowUp = {
  applicationStatus: "not-started", applicationSubmittedDate: "",
  nextFollowupDate: "", remarks: "",
};
function longDate(value, time = false) {
  if (!value) return "—";
  const raw = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T12:00:00`)
    : new Date(raw.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "long", day: "numeric", year: "numeric",
    ...(time ? { hour: "numeric", minute: "2-digit", hour12: true } : {}),
  }).format(date);
}
function RecordBadge({ value, category }) {
  if (category === "orus") return <span className="sibs-badge-neutral">Manual tracking</span>;
  const config = {
    recorded: ["sibs-badge-success", "Recorded"],
    missing: ["sibs-badge-warning", "Missing"],
    unverified: ["sibs-badge-neutral", "Verification unavailable"],
  };
  const [className, title] = config[value] || config.unverified;
  return <span className={className}>{title}</span>;
}
function FollowUpBadge({ value, category }) {
  const className = {
    completed: "sibs-badge-success", submitted: "sibs-badge-neutral",
    "for-correction": "sibs-badge-danger", "for-application": "sibs-badge-warning",
    "not-started": "sibs-badge-neutral",
  }[value] || "sibs-badge-neutral";
  return <span className={className}>{followUpLabel(value, category)}</span>;
}
/** Match Employee Directory and Locker Tracker's avatar hover interaction. */
function EmployeePhoto({ employee, size = "md" }) {
  const name = String(employee?.employeeName || "").trim();
  const url = String(employee?.profilePictureUrl || "").trim();
  const [failedUrl, setFailedUrl] = useState("");
  const [preview, setPreview] = useState(false);
  const [position, setPosition] = useState(null);
  const nodeRef = useRef(null);
  const [surname, rest = ""] = name.split(",", 2);
  const first = rest.trim().split(/\s+/).filter(Boolean)[0] || "";
  const initials = `${first[0] || surname[0] || "E"}${surname[0] || ""}`.toUpperCase();
  const validImage = !!url && failedUrl !== url;
  const updatePosition = () => {
    if (!nodeRef.current) return;
    const bounds = nodeRef.current.getBoundingClientRect();
    const below = bounds.top < 190;
    setPosition({
      left: bounds.left + bounds.width / 2,
      top: below ? bounds.bottom + 12 : bounds.top - 12,
      below,
    });
  };
  useEffect(() => {
    if (!preview) return undefined;
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [preview]);
  const circle = enlarged => (
    <DirectoryAvatarCircle name={name} initials={initials} size={enlarged ? "preview" : size}>
      {validImage ? <img src={url} alt="" loading={enlarged ? "eager" : "lazy"}
        className="absolute inset-0 h-full w-full object-cover" onError={() => setFailedUrl(url)} /> : null}
    </DirectoryAvatarCircle>
  );
  return <>
    <span ref={nodeRef} className="relative inline-flex shrink-0" tabIndex={0}
      aria-label={`${name || "Employee"} profile picture`}
      onMouseEnter={() => { updatePosition(); setPreview(true); }}
      onMouseLeave={() => setPreview(false)}
      onFocus={() => { updatePosition(); setPreview(true); }}
      onBlur={() => setPreview(false)}
    >{circle(false)}</span>
    {preview && position && typeof document !== "undefined" ? createPortal(
      <span className="pointer-events-none fixed z-[9999] rounded-2xl border border-sibs-border bg-white p-2 shadow-[0_18px_45px_rgba(4,44,81,0.22)]"
        style={{
          left: position.left, top: position.top,
          transform: position.below ? "translate(-50%,0)" : "translate(-50%,-100%)",
        }} aria-hidden="true">{circle(true)}</span>, document.body) : null}
  </>;
}

function Detail({ icon: Icon, label, children }) {
  return <div className="flex min-w-0 items-start gap-3">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy"><Icon size={17}/></span>
    <div className="min-w-0">
      <p className="sibs-text-xs text-sibs-muted">{label}</p>
      <div className="mt-1 break-words sibs-text-sm font-extrabold text-sibs-navy">{children || "—"}</div>
    </div>
  </div>;
}
function CoverageCard({ category, counts, loading, active, onSelect }) {
  const isOrus = category.value === "orus";
  const total = Number(counts?.total || 0);
  const value = Number(isOrus ? counts?.completed : counts?.recorded) || 0;
  const percent = total > 0 ? value / total * 100 : 0;
  return <button type="button" onClick={onSelect}
    className={`rounded-2xl border bg-white p-4 text-left shadow-xs transition hover:border-sibs-orange focus-visible:outline-2 focus-visible:outline-sibs-orange ${active ? "border-sibs-orange" : "border-sibs-border"}`}
    aria-label={`Filter by ${category.label}`}>
    <div className="flex items-start justify-between gap-2">
      <div>
        <h4 className="font-heading text-sm font-extrabold text-sibs-navy">{category.label}</h4>
        <p className="mt-1 sibs-text-xs text-sibs-muted">
          {isOrus
            ? `${value} manually marked complete · ${total} employees`
            : `${value} recorded · ${Number(counts?.missing || 0)} missing`}
        </p>
      </div>
      <span className="shrink-0 rounded-lg bg-sibs-surface px-2 py-1 text-xs font-bold text-sibs-navy">
        {loading ? "—" : `${percent.toFixed(1)}%`}
      </span>
    </div>
    <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
      <div className="h-full rounded-full bg-sibs-orange transition-all duration-300"
        style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}/>
    </div>
    <p className="mt-2 sibs-text-micro font-semibold text-sibs-muted">
      {isOrus ? "Self-reported ORUS follow-up — not BIR verified" :
        `${Number(counts?.unverified || 0)} verification unavailable · View employees`}
    </p>
  </button>;
}
function StatutoryCell({ category, value }) {
  const item = value || {};
  return <div className="flex min-w-0 flex-col items-start gap-1">
    {category === "orus"
      ? <FollowUpBadge category={category} value={item.applicationStatus}/>
      : <RecordBadge category={category} value={item.recordStatus}/>}
    {category !== "orus" && item.applicationStatus && item.applicationStatus !== "not-started"
      ? <span className="sibs-text-micro text-sibs-muted">{followUpLabel(item.applicationStatus, category)}</span> : null}
  </div>;
}
export default function StatutoryBacklogsPage() {
  const [result, setResult] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [category, setCategory] = useState("all");
  const [recordStatus, setRecordStatus] = useState("all");
  const [applicationStatus, setApplicationStatus] = useState("all");
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState(null);
  const [activeCategory, setActiveCategory] = useState("tin");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(emptyFollowUp);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [exporting, setExporting] = useState(false);
  const tableScrollRef = useRef(null);
  const historySeq = useRef(0);
  const saveLock = useRef(false);
  const refresh = () => setRevision(n => n + 1);
  const departments = result.filters?.departments || [];
  const accounts = useMemo(() => (result.filters?.accounts || []).filter(item =>
    !departmentId || item.departmentId === departmentId), [result.filters?.accounts, departmentId]);
  const setFilter = setter => value => { setter(value); setPage(1); };
  const searchNow = () => { setSearch(draft.trim()); setPage(1); if (draft.trim() === search) refresh(); };
  const currentStatute = selected?.statutes?.[activeCategory] || {};

  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    setLoading(true); setError("");
    api.get(ENDPOINT, {
      params: { page, search, departmentId, accountId, category, recordStatus, applicationStatus },
      skipHrisCache: true, signal: controller.signal,
    }).then(({ data }) => {
      if (!live) return;
      if (data?.success !== true || !Array.isArray(data?.data)) throw new Error("Invalid statutory backlog response.");
      setResult(data);
      if (data.page !== page) setPage(data.page);
    }).catch(err => {
      if (!live || controller.signal.aborted) return;
      setError(errorMessage(err)); setResult(EMPTY);
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; controller.abort(); };
  }, [page, search, departmentId, accountId, category, recordStatus, applicationStatus, revision]);

  useEffect(() => { tableScrollRef.current?.scrollTo({ top: 0 }); },
    [page, search, departmentId, accountId, category, recordStatus, applicationStatus]);

  async function loadHistory(row, which) {
    const seq = ++historySeq.current;
    setHistoryLoading(true); setHistoryError(""); setHistory([]);
    try {
      const { data } = await api.get(`${ENDPOINT}/${encodeURIComponent(row.sibsId)}/history`, {
        params: { category: which }, skipHrisCache: true,
      });
      if (seq !== historySeq.current) return;
      if (!data?.success || !Array.isArray(data?.data)) throw new Error("Invalid follow-up history.");
      setHistory(data.data);
    } catch (err) {
      if (seq === historySeq.current) setHistoryError(errorMessage(err));
    } finally {
      if (seq === historySeq.current) setHistoryLoading(false);
    }
  }
  function selectCategory(row, which) {
    if (saving) return;
    setActiveCategory(which);
    const status = row.statutes?.[which] || emptyFollowUp;
    setForm({
      applicationStatus: status.applicationStatus || "not-started",
      applicationSubmittedDate: status.applicationSubmittedDate || "",
      nextFollowupDate: status.nextFollowupDate || "",
      remarks: status.remarks || "",
    });
    setEditing(false); setError("");
    void loadHistory(row, which);
  }
  function openDetails(row) {
    setSelected(row); setNotice(""); setError("");
    const chosen = category === "all"
      ? (COVERAGE_KEYS.find(key => row.statutes?.[key]?.recordStatus === "missing") || "tin")
      : category;
    selectCategory(row, chosen);
  }
  function closeDetails() {
    if (saving) return;
    historySeq.current += 1;
    setSelected(null); setEditing(false);
  }
  async function saveFollowUp() {
    if (!selected || saveLock.current) return;
    if (form.applicationStatus === "submitted" && !form.applicationSubmittedDate) {
      setError("Enter the submission date for a submitted application."); return;
    }
    if ((form.remarks || "").length > 1500) {
      setError("Notes must be 1,500 characters or fewer."); return;
    }
    saveLock.current = true; setSaving(true); setError(""); setNotice("");
    try {
      const { data } = await api.put(`${ENDPOINT}/${encodeURIComponent(selected.sibsId)}/${activeCategory}`,
        form, { headers: HEADERS });
      if (data?.success !== true) throw new Error(data?.message || "The server did not confirm the follow-up update.");
      setSelected(row => ({
        ...row,
        statutes: {
          ...row.statutes,
          [activeCategory]: { ...row.statutes[activeCategory], ...form },
        },
      }));
      setEditing(false); refresh();
      setNotice(`${catLabel(activeCategory)} follow-up updated successfully.`);
      void loadHistory(selected, activeCategory);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      saveLock.current = false; setSaving(false);
    }
  }
  async function exportCsv() {
    if (exporting) return;
    setExporting(true); setError("");
    try {
      const { data } = await api.get(`${ENDPOINT}/export`, {
        responseType: "blob", skipHrisCache: true,
        params: { search, departmentId, accountId, category, recordStatus, applicationStatus },
      });
      const url = URL.createObjectURL(data);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "SiBS_Statutory_Backlogs.csv";
      document.body.append(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) { setError(errorMessage(err)); }
    finally { setExporting(false); }
  }

  const metrics = [
    { label: "Employees in selection", value: result.counts?.total, icon: Users, tone: "navy",
      description: "Employees matching directory filters" },
    { label: "With active follow-ups", value: result.counts?.employeesWithOpenFollowUps,
      icon: FileClock, tone: "amber", description: "Applications and corrections in progress" },
    { label: "ORUS follow-ups complete", value: result.counts?.orusCompleted,
      icon: CheckCircle2, tone: "emerald", description: "HR recorded; not verified by BIR" },
    { label: "Statutory categories", value: 5, icon: Layers3,
      tone: "navy", description: "TIN, SSS, PhilHealth, Pag-IBIG and ORUS" },
  ];

  return <div className="sibs-dashboard-shell">
    <div className="shrink-0"><Header/></div>
    <main className="sibs-dashboard-main-wide">
      <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-5 sm:gap-6">
        <PageHeaderHero
          kicker="Workspaces / Employee Records"
          title="Statutory Backlogs"
          description="One tracker for BIR/TIN, SSS, PhilHealth, Pag-IBIG and BIR ORUS enrollment and follow-up."
          actions={<div className="flex items-center gap-2">
            <Link to="/employee-records/bir-orus-guide" className="sibs-btn-secondary inline-flex items-center gap-2"><BookOpen size={16}/> BIR ORUS Guide</Link>
            <button type="button" className="sibs-btn-icon" onClick={refresh}
              title="Refresh" aria-label="Refresh statutory backlogs" disabled={loading}>
              <RefreshCw size={16} className={loading ? "animate-spin" : ""}/>
            </button>
            <button type="button" className="sibs-btn-secondary" onClick={exportCsv}
              disabled={exporting || loading}>
              {exporting ? <Loader2 size={16} className="animate-spin"/> : <Download size={16}/>}
              Export status
            </button>
          </div>}
        />
        {error && !selected ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        {result.warnings?.length ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Some statutory coverage sources are unavailable. Unconfirmed IDs are marked Verification unavailable, not Missing.
        </p> : null}
        <MetricGrid columns={4} className="w-full">
          {metrics.map((metric, index) => loading
            ? <MetricCardSkeleton key={metric.label} label={metric.label} delay={index * 60}/>
            : <MetricCard key={metric.label} {...metric}
                value={Number(metric.value || 0).toLocaleString("en-PH")} delay={index * 60}/>)}
        </MetricGrid>

        <section className="sibs-page-card-in sibs-card shrink-0 rounded-2xl border border-sibs-border bg-white p-4 shadow-xs sm:p-5">
          <div className="mb-4">
            <h3 className="font-heading font-bold text-sibs-navy">Statutory Coverage & ORUS Follow-ups</h3>
            <p className="mt-1 sibs-text-xs text-sibs-muted">
              Verified government ID presence for SSS, PhilHealth, Pag-IBIG and TIN. ORUS completion reflects manually entered tracking only.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {CATEGORIES.map(cat => <CoverageCard key={cat.value} category={cat}
              counts={result.coverage?.[cat.value]} loading={loading}
              active={category === cat.value}
              onSelect={() => { setCategory(old => old === cat.value ? "all" : cat.value); setPage(1); }}/>)}
          </div>
        </section>

        <section className="sibs-page-card-in sibs-card flex shrink-0 grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
          <div className="border-b border-sibs-border p-4 sm:p-5 2xl:p-6">
            <h3 className="font-heading text-sm 2xl:text-base font-bold text-sibs-navy">Employee Statutory Backlog Records</h3>
            <p className="mt-1 sibs-text-xs text-sibs-muted">
              Click an employee to review statutory coverage, registration requirements, follow-up dates and audit history.
            </p>
            <div className="mt-4 grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-6">
              <div className="xl:col-span-2">
                <SearchInput label="Search" labelClassName={LABEL_CLASS}
                  value={draft} onChange={setDraft} onSearch={searchNow}
                  showMobileSearch={false} placeholder="Employee name or SiBS ID, then press Enter"/>
              </div>
              <SelectDropdown label="Department" labelClassName={LABEL_CLASS}
                className="sibs-employee-directory-filter" value={departmentId}
                options={[{ value: "", label: "All Departments" }, ...departments]}
                onChange={value => { setDepartmentId(value); setAccountId(""); setPage(1); }}
                clearable={false} searchable/>
              <SelectDropdown label="Account" labelClassName={LABEL_CLASS}
                className="sibs-employee-directory-filter" value={accountId}
                options={[{ value: "", label: "All Accounts" }, ...accounts]}
                onChange={setFilter(setAccountId)} clearable={false} searchable/>
              <SelectDropdown label="Category" labelClassName={LABEL_CLASS}
                className="sibs-employee-directory-filter" value={category}
                options={categoryOptions} onChange={setFilter(setCategory)} clearable={false}/>
              <SelectDropdown label="Record Status" labelClassName={LABEL_CLASS}
                className="sibs-employee-directory-filter" value={recordStatus}
                options={recordOptions} onChange={setFilter(setRecordStatus)} clearable={false}/>
              <SelectDropdown label="Follow-up Status" labelClassName={LABEL_CLASS}
                className="sibs-employee-directory-filter" value={applicationStatus}
                options={followUpOptions} onChange={setFilter(setApplicationStatus)} clearable={false}/>
            </div>
            <SearchSubmitButton onSearch={searchNow} className="mt-4"/>
          </div>
          <div className="min-h-0 flex-1 p-4 sm:p-5 2xl:p-6">
            <div className="overflow-hidden rounded-xl border border-sibs-border bg-white shadow-xs">
              <ResponsiveTableShell
                mobileContent={<div className="space-y-3 p-3.5 sm:p-4">
                  {loading ? <DataCard.Skeleton count={5} lines={3}/> :
                    !result.data.length ? <DataCard.Empty title="No matching employee records"/> :
                      result.data.map(row => <button type="button" key={row.sibsId}
                        onClick={() => openDetails(row)}
                        className="block w-full rounded-xl text-left focus-visible:outline-2 focus-visible:outline-sibs-orange"
                        aria-label={`Open statutory backlog for ${row.employeeName}`}>
                        <DataCard>
                          <DataCard.Header title={row.employeeName} subtitle={`SiBS ID ${row.sibsId}`}
                            avatar={<EmployeePhoto employee={row}/>}
                            badge={<RecordBadge category="tin" value={row.statutes?.tin?.recordStatus}/>}/>
                          <DataCard.ContextRow>
                            <span>{row.departmentName} · {row.accountName}</span>
                            <span>ORUS: {followUpLabel(row.statutes?.orus?.applicationStatus, "orus")}</span>
                          </DataCard.ContextRow>
                        </DataCard>
                      </button>)}
                </div>}
                desktopContent={<div ref={tableScrollRef}
                  className="max-h-[500px] overflow-auto sibs-scrollbar 2xl:max-h-[650px]">
                  <table className="w-full min-w-[1230px] table-fixed border-collapse text-left">
                    <thead className="sticky top-0 z-10 bg-sibs-surface">
                      <tr className="border-b border-sibs-border">
                        {["SiBS ID", "Employee", "Department / Account", "SSS", "PhilHealth", "Pag-IBIG", "TIN", "BIR ORUS"].map((heading, i) =>
                          <th key={heading} scope="col"
                            style={{ width: ["8%", "19%", "20%", "10%", "11%", "11%", "10%", "11%"][i] }}
                            className="px-3 py-3 sibs-text-micro font-extrabold uppercase tracking-wide text-sibs-muted">
                            {heading}
                          </th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sibs-border">
                      {loading ? <TableSkeletonRows columns={8} rows={8}/> :
                        !result.data.length ? <TableEmptyRow colSpan={8} title="No statutory backlog records match your filters."/> :
                          result.data.map(row => <tr key={row.sibsId} role="button" tabIndex={0}
                            onClick={() => openDetails(row)}
                            onKeyDown={event => {
                              if (event.target === event.currentTarget && ["Enter", " "].includes(event.key)) {
                                event.preventDefault(); openDetails(row);
                              }
                            }}
                            className="cursor-pointer transition-colors hover:bg-sibs-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange"
                            aria-label={`View statutory backlog for ${row.employeeName}`}>
                            <td className="px-3 py-3 sibs-text-xs font-bold text-sibs-navy">{row.sibsId}</td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2">
                                <EmployeePhoto employee={row}/>
                                <span className="min-w-0 truncate sibs-text-xs font-extrabold text-sibs-navy">{row.employeeName}</span>
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <div className="sibs-text-xs font-semibold text-sibs-navy">{row.departmentName}</div>
                              <div className="sibs-text-xs text-sibs-muted">{row.accountName}</div>
                            </td>
                            {CATEGORIES.map(cat => <td key={cat.value} className="px-3 py-3">
                              <StatutoryCell category={cat.value} value={row.statutes?.[cat.value]}/>
                            </td>)}
                          </tr>)}
                    </tbody>
                  </table>
                </div>}
              />
            </div>
          </div>
          <div className="shrink-0 px-4 pb-4 sm:px-5 sm:pb-5">
            <TablePagination currentPage={result.page || page}
              totalPages={Math.max(1, Math.ceil(result.total / PAGE_SIZE))}
              totalRecords={result.total} pageSize={PAGE_SIZE} loadedCount={result.data.length}
              recordLabel="employees" onPageChange={setPage} loading={loading}/>
          </div>
        </section>
      </div>
    </main>

    <ModalShell open={!!selected} onClose={closeDetails} closeDisabled={saving || !!notice}
      suspendFocusTrap={!!notice} autoDetectDirty={false} icon={FileClock} maxWidth="max-w-6xl"
      title="Statutory Backlog Details"
      subtitle="Employee statutory coverage, ORUS registration follow-ups and audit history."
      bodyClassName="bg-sibs-surface p-4 sm:p-5 2xl:p-6"
      footerMeta={selected ? <span className="sibs-text-xs text-sibs-muted">SiBS ID: {selected.sibsId}</span> : null}
      footer={editing ? <>
        <button type="button" className="sibs-btn-secondary" onClick={() => { setEditing(false); setError(""); }} disabled={saving}>Cancel Edit</button>
        <button type="button" className="sibs-btn-primary" onClick={saveFollowUp} disabled={saving}>
          {saving ? <Loader2 size={16} className="animate-spin"/> : null}
          {saving ? "Saving…" : "Save Follow-up"}
        </button>
      </> : <>
        <button type="button" className="sibs-btn-secondary" onClick={closeDetails}>Close</button>
        <button type="button" className="sibs-btn-primary" onClick={() => { setEditing(true); setError(""); }}>
          <Pencil size={15}/> Update Follow-up
        </button>
      </>}
    >
      {saving ? (
        <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-sibs-border bg-white">
          <SiBSDataLoader
            title="Saving statutory follow-up…"
            description="Recording the follow-up details and audit history."
            note="Please keep this window open until saving is complete."
          />
        </div>
      ) : selected ? <div className="space-y-4">
        {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <div className="flex items-center gap-4 rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
            <EmployeePhoto employee={selected} size="lg"/>
            <div className="min-w-0">
              <h3 className="break-words text-lg font-extrabold text-sibs-navy">{selected.employeeName}</h3>
              <p className="mt-1 sibs-text-xs text-sibs-muted">
                SiBS ID: {selected.sibsId} · {selected.departmentName} · {selected.accountName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy">
              <Fingerprint size={21}/>
            </span>
            <div>
              <p className="sibs-text-xs text-sibs-muted">{catLabel(activeCategory)} Record</p>
              <div className="mt-2"><RecordBadge category={activeCategory} value={currentStatute.recordStatus}/></div>
            </div>
          </div>
        </div>
        <section className="rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
          <div className="border-b border-sibs-border pb-4">
            <h3 className="font-heading font-bold text-sibs-navy">Statutory Coverage & Follow-up</h3>
            <p className="mt-1 sibs-text-xs text-sibs-muted">
              Select a statutory category to inspect its separate record and follow-up status.
            </p>
          </div>
          <div className="mt-4">
            <SelectDropdown label="Statutory Category"
              value={activeCategory} options={CATEGORIES}
              onChange={value => selectCategory(selected, value)}
              clearable={false} disabled={editing || saving}/>
          </div>
          {activeCategory === "orus"
            ? <p className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
              BIR ORUS registration progress is recorded manually by HR. A Completed follow-up does not independently verify ORUS registration with BIR.
            </p>
            : <p className="mt-3 sibs-text-xs text-sibs-muted">
              Government ID completeness comes from existing statutory sources. Updating follow-up details does not change the employee's statutory ID record.
            </p>}
          {editing ? <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <SelectDropdown label="Follow-up Status" value={form.applicationStatus}
                options={followUpStatuses} clearable={false}
                onChange={value => setForm(old => ({ ...old, applicationStatus: value }))}/>
            </div>
            <DatePicker
              label="Submission Date"
              labelClassName={LABEL_CLASS}
              value={form.applicationSubmittedDate || ""}
              onChange={value => setForm(old => ({ ...old, applicationSubmittedDate: value }))}
              disabled={saving}
              placeholder="Select submission date"
              required={form.applicationStatus === "submitted"}
              clearable
              showToday
            />
            <DatePicker
              label="Next Follow-up Date"
              labelClassName={LABEL_CLASS}
              value={form.nextFollowupDate || ""}
              onChange={value => setForm(old => ({ ...old, nextFollowupDate: value }))}
              disabled={saving}
              placeholder="Select next follow-up date"
              clearable
              showToday
            />
            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="statutory-follow-up-remarks" className={REMARKS_LABEL_CLASS}>
                Requirements / Remarks
              </label>
              <textarea
                id="statutory-follow-up-remarks"
                className={`${REMARKS_FIELD_CLASS} sibs-statutory-remarks block resize-none py-2 outline-none transition-all duration-200 placeholder:text-sibs-muted hover:border-sibs-orange/40 hover:bg-white focus:border-sibs-orange focus:bg-white focus:ring-4 focus:ring-sibs-orange/10 disabled:cursor-not-allowed disabled:opacity-70`}
                rows={3}
                maxLength={1500}
                value={form.remarks || ""}
                disabled={saving}
                placeholder="Document pending requirements, application details, or follow-up actions."
                onChange={event => setForm(old => ({ ...old, remarks: event.target.value }))}
              />
            </div>
          </div> : <div className="grid gap-x-6 gap-y-6 pt-5 sm:grid-cols-2 lg:grid-cols-3">
            <Detail icon={FileText} label="Follow-up Status">
              <FollowUpBadge value={currentStatute.applicationStatus} category={activeCategory}/>
            </Detail>
            <Detail icon={CalendarDays} label="Submission Date">
              {longDate(currentStatute.applicationSubmittedDate)}
            </Detail>
            <Detail icon={Clock3} label="Next Follow-up Date">
              {longDate(currentStatute.nextFollowupDate)}
            </Detail>
            <div className="min-w-0 sm:col-span-2 lg:col-span-3">
              <p className={REMARKS_LABEL_CLASS}>Requirements / Remarks</p>
              <div className={`${REMARKS_FIELD_CLASS} flex min-h-8.5 items-center py-1.5 sm:min-h-9 2xl:min-h-10`}>
                <p className={`min-w-0 whitespace-pre-wrap break-words ${currentStatute.remarks ? "text-sibs-navy" : "text-sibs-muted"}`}>
                  {currentStatute.remarks || "No follow-up remarks recorded."}
                </p>
              </div>
            </div>
          </div>}
        </section>
        <section className="rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3 border-b border-sibs-border pb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy">
              <History size={18}/>
            </span>
            <div>
              <h3 className="font-heading font-bold text-sibs-navy">{catLabel(activeCategory)} Follow-up History</h3>
              <p className="sibs-text-xs text-sibs-muted">Recorded updates, submission details and responsible personnel</p>
            </div>
          </div>
          <div className="space-y-3 pt-4">
            {historyLoading ? <p className="flex items-center gap-2 sibs-text-xs text-sibs-muted"><Loader2 size={16} className="animate-spin"/>Loading history…</p> :
              historyError ? <p role="alert" className="text-sm text-red-700">{historyError}</p> :
                !history.length ? <p className="rounded-xl bg-sibs-surface p-4 sibs-text-xs text-sibs-muted">
                  No follow-up history recorded for {catLabel(activeCategory)}.
                </p> : history.map((item, index) =>
                  <div key={`${item.createdAt}-${index}`} className="rounded-xl border border-sibs-border p-4">
                    <div className="flex items-center justify-between gap-3">
                      <strong className="sibs-text-xs text-sibs-navy">{longDate(item.createdAt, true)}</strong>
                      <FollowUpBadge value={item.applicationStatus} category={activeCategory}/>
                    </div>
                    <p className="mt-2 sibs-text-xs text-sibs-muted">
                      Updated By:{" "}
                      <strong className="text-sibs-navy">{`SiBS ID: ${item.performedBy}${item.performedByName ? ` - ${item.performedByName.toUpperCase()}` : ""}`}</strong>
                    </p>
                    <p className="mt-1 sibs-text-xs text-sibs-muted">
                      Next Follow-up: <strong className="text-sibs-navy">{longDate(item.nextFollowupDate)}</strong>
                    </p>
                    {item.remarks ? <p className="mt-2 whitespace-pre-wrap break-words sibs-text-xs text-sibs-navy">{item.remarks}</p> : null}
                  </div>)}
          </div>
        </section>
      </div> : null}
    </ModalShell>
    <StatusModal
      open={!!notice}
      type="success"
      section="Statutory Backlogs"
      title="Follow-up Saved Successfully"
      message={notice}
      confirmLabel="OK"
      onClose={() => setNotice("")}
      onConfirm={() => setNotice("")}
      initialFocus="dialog"
    />
  </div>;
}

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays, CheckCircle2, Clock3, Download, FileClock, FileText, Fingerprint,
  History, Loader2, Pencil, RefreshCw, ShieldAlert, Users,
} from "lucide-react";
import DirectoryAvatarCircle from "@/components/ui/DirectoryAvatarCircle";
import Header from "@/components/layout/Header";
import {
  DataCard, MetricCard, MetricCardSkeleton, MetricGrid, ModalShell,
  PageHeaderHero, ResponsiveTableShell, SearchInput, SearchSubmitButton,
  SelectDropdown, TableEmptyRow, TablePagination, TableSkeletonRows,
} from "@/components/ui";
import api from "@/lib/axios/api-template";

const ENDPOINT = "/api/employee-bir-backlogs";
const PAGE_SIZE = 15;
const HEADERS = { "X-BIR-Backlogs-Request": "1" };
const LABEL_CLASS = "sibs-text-micro font-extrabold tracking-normal text-sibs-navy";
const EMPTY = {
  data: [], counts: { total: 0, recorded: 0, missing: 0, unverified: 0 },
  total: 0, page: 1, pageSize: PAGE_SIZE,
  filters: { departments: [], accounts: [] }, warnings: [],
};
const tinStatuses = [
  { value: "all", label: "All TIN statuses" },
  { value: "recorded", label: "Recorded" },
  { value: "missing", label: "Missing TIN" },
  { value: "unverified", label: "Verification unavailable" },
];
const applicationStatuses = [
  { value: "not-started", label: "Not Started" },
  { value: "for-application", label: "For Application" },
  { value: "submitted", label: "Submitted" },
  { value: "for-correction", label: "For Correction" },
  { value: "completed", label: "Completed (Follow-up)" },
];
const applicationFilters = [{ value: "all", label: "All application statuses" }, ...applicationStatuses];
const applicationLabel = value => applicationStatuses.find(item => item.value === value)?.label || "Not Started";
const errorMessage = error => error?.response?.data?.message || error?.message || "Unable to complete the request.";
const emptyForm = { applicationStatus: "not-started", applicationSubmittedDate: "", nextFollowupDate: "", remarks: "" };
function longDate(value, time = false) {
  if (!value) return "—";
  const source = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(source)
    ? new Date(`${source}T12:00:00`)
    : new Date(source.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "long", day: "numeric", year: "numeric",
    ...(time ? { hour: "numeric", minute: "2-digit", hour12: true } : {}),
  }).format(date);
}
function TinBadge({ value }) {
  const names = {
    recorded: ["sibs-badge-success", "Recorded"],
    missing: ["sibs-badge-warning", "Missing TIN"],
    unverified: ["sibs-badge-neutral", "Verification unavailable"],
  };
  const [style, label] = names[value] || names.unverified;
  return <span className={style}>{label}</span>;
}
function ApplicationBadge({ value }) {
  const styles = {
    completed: "sibs-badge-success", submitted: "sibs-badge-neutral",
    "for-correction": "sibs-badge-danger", "for-application": "sibs-badge-warning",
    "not-started": "sibs-badge-neutral",
  };
  return <span className={styles[value] || styles["not-started"]}>{applicationLabel(value)}</span>;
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
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy"><Icon size={17} /></span>
    <div className="min-w-0">
      <p className="sibs-text-xs text-sibs-muted">{label}</p>
      <div className="mt-1 break-words sibs-text-sm font-extrabold text-sibs-navy">{children || "—"}</div>
    </div>
  </div>;
}

export default function BirBacklogsPage() {
  const [result, setResult] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [tinStatus, setTinStatus] = useState("all");
  const [applicationStatus, setApplicationStatus] = useState("all");
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [exporting, setExporting] = useState(false);
  const tableScrollRef = useRef(null);
  const historySeq = useRef(0);
  const saveLock = useRef(false);
  const refresh = () => setRevision(value => value + 1);
  const departments = result.filters?.departments || [];
  const accounts = useMemo(() => (result.filters?.accounts || []).filter(item =>
    !departmentId || item.departmentId === departmentId), [result.filters?.accounts, departmentId]);
  const setFilter = setter => value => { setter(value); setPage(1); };
  const searchNow = () => { setSearch(draft.trim()); setPage(1); if (draft.trim() === search) refresh(); };

  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    setLoading(true); setError("");
    api.get(ENDPOINT, {
      params: { page, search, departmentId, accountId, tinStatus, applicationStatus },
      skipHrisCache: true, signal: controller.signal,
    }).then(({ data }) => {
      if (!live) return;
      if (data?.success !== true || !Array.isArray(data?.data)) throw new Error("Invalid BIR backlog response.");
      setResult(data);
      if (data.page !== page) setPage(data.page);
    }).catch(error => {
      if (!live || controller.signal.aborted) return;
      setError(errorMessage(error)); setResult(EMPTY);
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; controller.abort(); };
  }, [page, search, departmentId, accountId, tinStatus, applicationStatus, revision]);

  useEffect(() => { tableScrollRef.current?.scrollTo({ top: 0 }); },
    [page, search, departmentId, accountId, tinStatus, applicationStatus]);

  async function loadHistory(row) {
    const seq = ++historySeq.current;
    setHistoryLoading(true); setHistoryError(""); setHistory([]);
    try {
      const { data } = await api.get(`${ENDPOINT}/${encodeURIComponent(row.sibsId)}/history`, { skipHrisCache: true });
      if (seq !== historySeq.current) return;
      if (!data?.success || !Array.isArray(data?.data)) throw new Error("Invalid follow-up history response.");
      setHistory(data.data);
    } catch (error) {
      if (seq === historySeq.current) setHistoryError(errorMessage(error));
    } finally {
      if (seq === historySeq.current) setHistoryLoading(false);
    }
  }
  function openDetails(row) {
    setSelected(row);
    setEditing(false);
    setForm({
      applicationStatus: row.applicationStatus || "not-started",
      applicationSubmittedDate: row.applicationSubmittedDate || "",
      nextFollowupDate: row.nextFollowupDate || "",
      remarks: row.remarks || "",
    });
    setError(""); setNotice("");
    void loadHistory(row);
  }
  function closeDetails() {
    if (saving) return;
    historySeq.current += 1;
    setSelected(null); setEditing(false);
  }
  async function saveFollowUp() {
    if (!selected || saveLock.current) return;
    if (form.applicationStatus === "submitted" && !form.applicationSubmittedDate) {
      setError("Enter the submission date for a submitted TIN application."); return;
    }
    if ((form.remarks || "").length > 1500) {
      setError("Remarks must be 1,500 characters or fewer."); return;
    }
    saveLock.current = true; setSaving(true); setError(""); setNotice("");
    try {
      await api.put(`${ENDPOINT}/${encodeURIComponent(selected.sibsId)}`, form, { headers: HEADERS });
      setSelected(row => ({ ...row, ...form }));
      setEditing(false);
      refresh();
      setNotice("TIN application follow-up updated.");
      await loadHistory(selected);
    } catch (error) { setError(errorMessage(error)); }
    finally { saveLock.current = false; setSaving(false); }
  }
  async function exportCsv() {
    if (exporting) return;
    setExporting(true); setError("");
    try {
      const { data } = await api.get(`${ENDPOINT}/export`, {
        responseType: "blob", skipHrisCache: true,
        params: { search, departmentId, accountId, tinStatus, applicationStatus },
      });
      const url = URL.createObjectURL(data);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "BIR_TIN_Backlogs.csv"; anchor.style.display = "none";
      document.body.append(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (error) { setError(errorMessage(error)); }
    finally { setExporting(false); }
  }
  const counts = result.counts || EMPTY.counts;
  const metrics = [
    { label: "Employees in selection", value: counts.total, icon: Users, tone: "navy", description: "From employee directory" },
    { label: "TIN recorded", value: counts.recorded, icon: CheckCircle2, tone: "emerald", description: "Present in verified statutory records" },
    { label: "Missing TIN", value: counts.missing, icon: FileClock, tone: "amber", description: "Verified missing; follow-up required" },
    { label: "Verification unavailable", value: counts.unverified, icon: ShieldAlert, tone: "navy", description: "Cannot confirm TIN presence" },
  ];
  return <div className="sibs-dashboard-shell">
    <div className="shrink-0"><Header /></div>
    <main className="sibs-dashboard-main-wide">
      <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-5 sm:gap-6">
        <PageHeaderHero
          kicker="Workspaces / Employee Records"
          title="BIR Backlogs"
          description="Monitor employee TIN record completeness, application follow-ups, and submission progress."
          actions={<div className="flex items-center gap-2">
            <button type="button" className="sibs-btn-icon" onClick={refresh} aria-label="Refresh BIR backlogs" title="Refresh" disabled={loading}>
              <RefreshCw size={16} className={loading ? "animate-spin" : ""}/>
            </button>
            <button type="button" className="sibs-btn-secondary" onClick={exportCsv} disabled={exporting || loading}>
              {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              Export status
            </button>
          </div>}
        />
        {notice ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
        {error && !selected ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        {result.warnings?.length ? <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800" role="status">
          Some TIN verification sources are unavailable. Unconfirmed records are marked Verification unavailable, not Missing TIN.
        </p> : null}
        <MetricGrid columns={4} className="w-full">
          {metrics.map((m, i) => loading
            ? <MetricCardSkeleton key={m.label} label={m.label} delay={i * 60}/>
            : <MetricCard key={m.label} {...m} value={Number(m.value || 0).toLocaleString("en-PH")} delay={i * 60}/>)}
        </MetricGrid>
        <section className="sibs-page-card-in sibs-card flex shrink-0 grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
          <div className="border-b border-sibs-border p-4 sm:p-5 2xl:p-6">
            <h3 className="font-heading text-sm 2xl:text-base font-bold text-sibs-navy tracking-tight">Employee BIR TIN Backlog Records</h3>
            <p className="mt-1 sibs-text-xs text-sibs-muted">Select an employee to review TIN verification and update application follow-up details.</p>
            <div className="mt-4 grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-5">
              <div className="xl:col-span-2">
                <SearchInput label="Search" labelClassName={LABEL_CLASS}
                  value={draft} onChange={setDraft} onSearch={searchNow}
                  showMobileSearch={false} placeholder="Search by employee name or SiBS ID, then press Enter"/>
              </div>
              <div>
                <SelectDropdown label="Department" labelClassName={LABEL_CLASS}
                  className="sibs-employee-directory-filter" value={departmentId}
                  options={[{ value: "", label: "All Departments" }, ...departments]}
                  onChange={value => { setDepartmentId(value); setAccountId(""); setPage(1); }}
                  clearable={false} searchable/>
              </div>
              <div>
                <SelectDropdown label="Account" labelClassName={LABEL_CLASS}
                  className="sibs-employee-directory-filter" value={accountId}
                  options={[{ value: "", label: "All Accounts" }, ...accounts]}
                  onChange={setFilter(setAccountId)} clearable={false} searchable/>
              </div>
              <div>
                <SelectDropdown label="TIN Record Status" labelClassName={LABEL_CLASS}
                  className="sibs-employee-directory-filter" value={tinStatus}
                  options={tinStatuses} onChange={setFilter(setTinStatus)} clearable={false}/>
              </div>
              <div className="md:col-span-2 xl:col-span-2">
                <SelectDropdown label="Application Status" labelClassName={LABEL_CLASS}
                  className="sibs-employee-directory-filter" value={applicationStatus}
                  options={applicationFilters} onChange={setFilter(setApplicationStatus)} clearable={false}/>
              </div>
            </div>
            <SearchSubmitButton onSearch={searchNow} className="mt-4" />
          </div>
          <div className="min-h-0 flex-1 p-4 sm:p-5 2xl:p-6">
            <div className="overflow-hidden rounded-xl border border-sibs-border bg-white shadow-xs">
              <ResponsiveTableShell
                mobileContent={<div className="space-y-3 p-3.5 sm:p-4">
                  {loading ? <DataCard.Skeleton count={5} lines={3}/> :
                    !result.data.length ? <DataCard.Empty title="No employee records found"/> :
                      result.data.map(row => (
                        <button type="button" key={row.sibsId} onClick={() => openDetails(row)}
                          className="block w-full rounded-xl text-left focus-visible:outline-2 focus-visible:outline-sibs-orange"
                          aria-label={`View BIR backlog details for ${row.employeeName}`}>
                          <DataCard>
                            <DataCard.Header title={row.employeeName} subtitle={`SiBS ID ${row.sibsId}`}
                              avatar={<EmployeePhoto employee={row}/>} badge={<TinBadge value={row.tinStatus}/>}/>
                            <DataCard.ContextRow>
                              <span>{row.departmentName} · {row.accountName}</span>
                              <span>{applicationLabel(row.applicationStatus)}</span>
                            </DataCard.ContextRow>
                          </DataCard>
                        </button>
                      ))}
                </div>}
                desktopContent={<div ref={tableScrollRef} className="max-h-[480px] overflow-auto sibs-scrollbar 2xl:max-h-[640px]">
                  <table className="w-full min-w-[980px] table-fixed border-collapse text-left">
                    <thead className="sticky top-0 z-10 bg-sibs-surface">
                      <tr className="border-b border-sibs-border">
                        {["SiBS ID", "Employee", "Department / Account", "TIN Record", "Application Status", "Next Follow-up"].map((text, index) =>
                          <th key={text} scope="col" style={{ width: ["10%","24%","25%","14%","15%","12%"][index] }}
                            className="px-3 py-3 sibs-text-micro font-extrabold uppercase tracking-wide text-sibs-muted">{text}</th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sibs-border">
                      {loading ? <TableSkeletonRows columns={6} rows={8}/> :
                        !result.data.length ? <TableEmptyRow colSpan={6} title="No BIR backlog records match your filters."/> :
                          result.data.map(row => (
                            <tr key={row.sibsId} role="button" tabIndex={0}
                              onClick={() => openDetails(row)}
                              onKeyDown={event => { if (event.target === event.currentTarget && ["Enter", " "].includes(event.key)) { event.preventDefault(); openDetails(row); } }}
                              className="cursor-pointer transition-colors hover:bg-sibs-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange"
                              aria-label={`Open BIR backlog for ${row.employeeName}`}>
                              <td className="px-3 py-3 text-xs font-bold text-sibs-navy">{row.sibsId}</td>
                              <td className="px-3 py-3"><div className="flex items-center gap-2">
                                <EmployeePhoto employee={row}/>
                                <span className="min-w-0 truncate sibs-text-xs font-extrabold text-sibs-navy">{row.employeeName}</span>
                              </div></td>
                              <td className="px-3 py-3">
                                <div className="sibs-text-xs font-semibold text-sibs-navy">{row.departmentName}</div>
                                <div className="sibs-text-xs text-sibs-muted">{row.accountName}</div>
                              </td>
                              <td className="px-3 py-3"><TinBadge value={row.tinStatus}/></td>
                              <td className="px-3 py-3"><ApplicationBadge value={row.applicationStatus}/></td>
                              <td className="px-3 py-3 sibs-text-xs text-sibs-navy">{longDate(row.nextFollowupDate)}</td>
                            </tr>
                          ))}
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

    <ModalShell
      open={!!selected} onClose={closeDetails} closeDisabled={saving}
      autoDetectDirty={false} icon={FileClock} maxWidth="max-w-6xl"
      title="BIR TIN Backlog Details" subtitle="Employee TIN verification, application monitoring, and follow-up history."
      bodyClassName="bg-sibs-surface p-4 sm:p-5 2xl:p-6"
      footerMeta={selected ? <span className="sibs-text-xs text-sibs-muted">SiBS ID: {selected.sibsId}</span> : null}
      footer={<>
        {editing ? <>
          <button type="button" className="sibs-btn-secondary" disabled={saving} onClick={() => { setEditing(false); setError(""); }}>Cancel Edit</button>
          <button type="button" className="sibs-btn-primary" disabled={saving} onClick={saveFollowUp}>
            {saving ? <Loader2 size={16} className="animate-spin"/> : null}
            {saving ? "Saving…" : "Save Follow-up"}
          </button>
        </> : <>
          <button type="button" className="sibs-btn-secondary" onClick={closeDetails}>Close</button>
          <button type="button" className="sibs-btn-primary" onClick={() => { setEditing(true); setError(""); }}><Pencil size={15}/> Update Follow-up</button>
        </>}
      </>}
    >
      {selected ? <div className="space-y-4">
        {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <div className="flex items-center gap-4 rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
            <EmployeePhoto employee={selected} size="lg"/>
            <div className="min-w-0"><h3 className="break-words text-lg font-extrabold text-sibs-navy">{selected.employeeName}</h3>
              <p className="mt-1 sibs-text-xs text-sibs-muted">SiBS ID: {selected.sibsId} · {selected.departmentName} · {selected.accountName}</p></div>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy"><FileText size={20}/></span>
              <div><p className="sibs-text-xs text-sibs-muted">TIN Record Status</p>
                <p className="mt-1 font-bold text-sibs-navy">{tinStatuses.find(item => item.value === selected.tinStatus)?.label || "Verification unavailable"}</p></div>
            </div>
            <TinBadge value={selected.tinStatus}/>
          </div>
        </div>
        <section className="rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3 border-b border-sibs-border pb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy"><Fingerprint size={18}/></span>
            <div><h3 className="font-heading font-bold text-sibs-navy">TIN Application Information</h3>
              <p className="sibs-text-xs text-sibs-muted">Application tracking is separate from the verified statutory TIN record.</p></div>
          </div>
          {editing ? <div className="grid gap-4 pt-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <SelectDropdown label="Application Status" value={form.applicationStatus}
                options={applicationStatuses} onChange={value => setForm(old => ({ ...old, applicationStatus: value }))} clearable={false}/>
            </div>
            <label className="block text-sm font-semibold text-sibs-navy">Application Submitted Date
              <input className="sibs-dashboard-input mt-2 h-10 w-full rounded-[10px] px-3" type="date"
                value={form.applicationSubmittedDate || ""} onChange={event => setForm(old => ({ ...old, applicationSubmittedDate: event.target.value }))}/>
            </label>
            <label className="block text-sm font-semibold text-sibs-navy">Next Follow-up Date
              <input className="sibs-dashboard-input mt-2 h-10 w-full rounded-[10px] px-3" type="date"
                value={form.nextFollowupDate || ""} onChange={event => setForm(old => ({ ...old, nextFollowupDate: event.target.value }))}/>
            </label>
            <label className="block text-sm font-semibold text-sibs-navy sm:col-span-2">Follow-up Notes / Requirements
              <textarea className="sibs-dashboard-input mt-2 min-h-28 w-full rounded-[10px] p-3 text-sm"
                maxLength={1500} value={form.remarks || ""}
                placeholder="Record missing requirements, follow-up actions, or submission updates."
                onChange={event => setForm(old => ({ ...old, remarks: event.target.value }))}/>
            </label>
          </div> : <div className="grid gap-x-6 gap-y-6 pt-5 sm:grid-cols-2 lg:grid-cols-3">
            <Detail icon={FileClock} label="Application Status"><ApplicationBadge value={selected.applicationStatus}/></Detail>
            <Detail icon={CalendarDays} label="Submitted Date">{longDate(selected.applicationSubmittedDate)}</Detail>
            <Detail icon={Clock3} label="Next Follow-up Date">{longDate(selected.nextFollowupDate)}</Detail>
            <div className="sm:col-span-2 lg:col-span-3">
              <p className="sibs-text-xs text-sibs-muted">Follow-up Notes / Requirements</p>
              <p className="mt-2 whitespace-pre-wrap break-words rounded-xl border border-sibs-border bg-sibs-surface p-3 text-sm text-sibs-navy">
                {selected.remarks || "No notes recorded."}
              </p>
            </div>
          </div>}
        </section>
        <section className="rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3 border-b border-sibs-border pb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy"><History size={18}/></span>
            <div><h3 className="font-heading font-bold text-sibs-navy">Follow-up History</h3>
              <p className="sibs-text-xs text-sibs-muted">Recorded status changes and responsible HR personnel</p></div>
          </div>
          <div className="space-y-3 pt-4">
            {historyLoading ? <p className="flex items-center gap-2 sibs-text-xs text-sibs-muted"><Loader2 size={16} className="animate-spin"/>Loading follow-up history…</p> :
              historyError ? <p role="alert" className="text-sm text-red-700">{historyError}</p> :
                !history.length ? <p className="rounded-xl bg-sibs-surface p-4 sibs-text-xs text-sibs-muted">No follow-up actions have been recorded for this employee.</p> :
                  history.map((item, index) => <div key={`${item.createdAt}-${index}`} className="rounded-xl border border-sibs-border p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="sibs-text-xs font-extrabold text-sibs-navy">{longDate(item.createdAt, true)}</p>
                      <ApplicationBadge value={item.applicationStatus}/>
                    </div>
                    <p className="mt-2 break-words sibs-text-xs text-sibs-muted">Updated By:{" "}
                      <strong className="text-sibs-navy">{`SiBS ID: ${item.performedBy}${item.performedByName ? ` - ${item.performedByName.toUpperCase()}` : ""}`}</strong>
                    </p>
                    <p className="mt-1 sibs-text-xs text-sibs-muted">Next Follow-up:{" "}
                      <strong className="text-sibs-navy">{longDate(item.nextFollowupDate)}</strong>
                    </p>
                    {item.remarks ? <p className="mt-2 whitespace-pre-wrap break-words sibs-text-xs text-sibs-navy">{item.remarks}</p> : null}
                  </div>)}
          </div>
        </section>
      </div> : null}
    </ModalShell>
  </div>;
}

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Clock3, Download, Eye, FileCheck2, FileText, FolderLock, Loader2, RefreshCw, Search, UploadCloud, Users } from "lucide-react";
import Header from "@/components/layout/Header";
import SiBSDataLoader from "@/components/ui/SiBSDataLoader";
import StatusModal from "@/components/modals/StatusModal";
import {
  DataCard, MetricCard, MetricCardSkeleton, MetricGrid, ModalShell,
  PageHeaderHero, ResponsiveTableShell, SearchInput, SearchSubmitButton,
  SelectDropdown, TableEmptyRow, TablePagination, TableSkeletonRows,
} from "@/components/ui";
import api from "@/lib/axios/api-template";

const ENDPOINT = "/api/employee-bir-2316";
const PAGE_SIZE = 15;
const WRITE_HEADERS = { "X-BIR2316-Request": "1" };
const UPLOAD_HEADERS = { ...WRITE_HEADERS, "Content-Type": "multipart/form-data" };
const CURRENT_YEAR = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Manila" }).format(new Date()));
const yearOptions = Array.from({ length: CURRENT_YEAR - 2009 }, (_, index) => ({
  value: String(CURRENT_YEAR - index), label: String(CURRENT_YEAR - index),
}));
const statusOptions = [
  { value: "all", label: "All statuses" }, { value: "uploaded", label: "Recorded" },
  { value: "pending", label: "Pending" },
];
const emptyResult = {
  data: [], counts: { total: 0, recorded: 0, pending: 0 },
  total: 0, page: 1, pageSize: PAGE_SIZE, filters: { departments: [], accounts: [] },
};
const errorMessage = error => error?.response?.data?.message || "Unable to complete this request. Please retry.";
const isPdf = file => file && /\.pdf$/i.test(file.name) && file.size > 0 && file.size <= 10 * 1024 * 1024;
const formatBytes = bytes => bytes != null && Number.isFinite(Number(bytes)) && Number(bytes) >= 0
  ? `${Math.max(1, Math.ceil(Number(bytes) / 1024)).toLocaleString("en-PH")} KB` : "—";
const formatDate = raw => {
  if (!raw) return "—";
  const parsed = new Date(String(raw).replace(" ", "T"));
  return Number.isNaN(parsed.getTime()) ? "—" : new Intl.DateTimeFormat("en-US", {
    month: "long", day: "numeric", year: "numeric", timeZone: "Asia/Manila",
  }).format(parsed);
};
function PdfIcon({ compact = false }) {
  return <span className={`flex shrink-0 flex-col items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 ${compact ? "h-9 w-9" : "h-11 w-11"}`}>
    <FileText aria-hidden="true" className={compact ? "h-4 w-4" : "h-5 w-5"} />
    <span className="mt-0.5 text-[9px] font-black leading-none">PDF</span>
  </span>;
}
function PdfFileChooser({ id, value, onChange, multiple = false, disabled = false }) {
  const files = multiple ? value || [] : value ? [value] : [];
  const summary = files.length > 1 ? `${files.length} PDF files selected` : files[0]?.name || "No file selected";
  const size = files.length ? `${files.reduce((total, file) => total + Number(file.size || 0), 0) / 1024 < 1 ? "< 1" : Math.ceil(files.reduce((total, file) => total + Number(file.size || 0), 0) / 1024).toLocaleString("en-PH")} KB selected` : "Choose PDF from your device";
  return <div>
    <span id={`${id}-label`} className="sibs-text-micro font-extrabold text-sibs-navy">{multiple ? "Select PDF Files" : "Select File"} <span className="text-sibs-orange">*</span></span>
    <label htmlFor={id} className={`mt-2 flex min-h-[64px] items-center justify-between gap-3 rounded-[10px] border bg-white px-3 py-3 transition-colors focus-within:ring-2 focus-within:ring-sibs-orange/20 sm:px-4 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-sibs-orange hover:bg-sibs-surface"} ${files.length ? "border-sibs-orange/50" : "border-sibs-border"}`}>
      <span className="flex min-w-0 items-center gap-3">
        {files.length ? <PdfIcon /> : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-sibs-border bg-sibs-surface text-sibs-navy"><UploadCloud className="h-5 w-5" aria-hidden="true" /></span>}
        <span className="min-w-0">
          <span className={`block truncate text-sm font-bold ${files.length ? "text-sibs-navy" : "text-sibs-muted"}`}>{summary}</span>
          <span className="mt-0.5 block sibs-text-xs text-sibs-muted">{size}</span>
        </span>
      </span>
      <span className="shrink-0 rounded-lg border border-sibs-border bg-sibs-surface px-3 py-2 sibs-text-xs font-extrabold text-sibs-navy">Browse</span>
      <input id={id} type="file" className="sr-only" accept=".pdf,application/pdf" multiple={multiple} disabled={disabled}
        aria-labelledby={`${id}-label`}
        onChange={event => { const selected = Array.from(event.target.files || []); onChange(multiple ? selected : selected[0] || null); event.target.value = ""; }} />
    </label>
    <p className="mt-2 sibs-text-xs text-sibs-muted">PDF only; maximum 10 MB {multiple ? "per file, up to 20 files." : "per file."}</p>
  </div>;
}
function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Status({ value }) {
  const styles = {
    uploaded: ["sibs-badge-success", "bg-emerald-500", "File available"],
    pending: ["sibs-badge-warning", "bg-amber-500", "Pending"],
    "file-missing": ["sibs-badge-danger", "bg-rose-500", "File missing"],
    "storage-unavailable": ["sibs-badge-neutral", "bg-slate-500", "Storage unavailable"],
  };
  const [style, dot, label] = styles[value] || styles.pending;
  return <span className={style}><span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />{label}</span>;
}
function FilePreview({ row, open, onClose }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!open || !row?.document?.id) return undefined;
    const controller = new AbortController();
    let objectUrl = "";
    setUrl(""); setError(""); setLoading(true);
    api.get(`${ENDPOINT}/${encodeURIComponent(row.document.id)}/file`, {
      responseType: "blob", params: { preview: "1" }, signal: controller.signal, skipHrisCache: true,
    }).then(response => {
      if (controller.signal.aborted) return;
      if (response.data?.type !== "application/pdf") throw new Error("Invalid PDF response.");
      objectUrl = URL.createObjectURL(response.data);
      setUrl(objectUrl);
    }).catch(e => { if (!controller.signal.aborted) setError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [open, row]);
  return <ModalShell open={open} onClose={onClose} title="BIR 2316 Preview"
    subtitle={row ? `${row.employeeName} · Tax year ${row.document?.taxYear || row.year || ""}` : ""}
    icon={FileText} maxWidth="max-w-5xl" bodyClassName="p-3 sm:p-4" autoDetectDirty={false}>
    {loading ? <div className="flex min-h-64 items-center justify-center gap-2 text-sibs-muted"><Loader2 className="h-5 w-5 animate-spin" /> Loading PDF…</div> :
      error ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p> :
      url ? <iframe title="Employee BIR 2316 PDF" src={url} className="h-[65vh] min-h-[340px] w-full rounded-xl border border-sibs-border" /> : null}
  </ModalShell>;
}
export default function Bir2316FolderPage() {
  const [year, setYear] = useState(String(CURRENT_YEAR));
  const [departmentId, setDepartmentId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [status, setStatus] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(emptyResult);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [savedDocument, setSavedDocument] = useState(null);
  const [preview, setPreview] = useState(null);
  const [documentFile, setDocumentFile] = useState(null);
  const [bulkFiles, setBulkFiles] = useState([]);
  const [lookupInput, setLookupInput] = useState("");
  const [lookupMatches, setLookupMatches] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState("");
  const [bulkReport, setBulkReport] = useState(null);
  const lockRef = useRef(false);

  const departments = result.filters?.departments || [];
  const accounts = useMemo(() => (result.filters?.accounts || [])
    .filter(account => !departmentId || account.departmentId === departmentId), [result.filters?.accounts, departmentId]);
  const resetPage = () => setPage(1);
  const tableScrollRef = useRef(null);
  useEffect(() => {
    tableScrollRef.current?.scrollTo({ top: 0, left: 0 });
  }, [year, departmentId, accountId, status, search, page]);
  const refresh = () => setRevision(value => value + 1);
  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    setLoading(true); setError("");
    api.get(ENDPOINT, {
      params: { year, departmentId, accountId, status, search, page, pageSize: PAGE_SIZE },
      signal: controller.signal, skipHrisCache: true,
    }).then(({ data }) => {
      if (!live) return;
      if (data?.success !== true) throw new Error("Invalid directory response.");
      setResult(data);
    }).catch(e => {
      if (!live || controller.signal.aborted) return;
      setError(errorMessage(e)); setResult(emptyResult);
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; controller.abort(); };
  }, [year, departmentId, accountId, status, search, page, revision]);

  function openUpload(row = null) {
    setSelectedRecord(null);
    setDialog(row?.document ? { type: "replace", row } : { type: "single", row });
    setSelectedEmployee(row || null);
    setLookupInput(row ? `${row.sibsId} - ${row.employeeName}` : "");
    setLookupMatches([]);
    setDocumentFile(null); setBulkFiles([]); setBulkReport(null);
    setError(""); setNotice("");
  }
  function openBulk() {
    setSelectedRecord(null);
    setDialog({ type: "bulk" }); setBulkFiles([]); setBulkReport(null);
    setDocumentFile(null); setError(""); setNotice("");
  }
  async function lookupEmployee() {
    if (!lookupInput.trim()) { setLookupMatches([]); return; }
    setLookupBusy(true); setSelectedEmployee(null);
    try {
      const { data } = await api.get(`${ENDPOINT}/employees`, {
        params: { search: lookupInput.trim() }, skipHrisCache: true,
      });
      setLookupMatches(data?.data || []);
    } catch (e) {
      setError(errorMessage(e)); setLookupMatches([]);
    } finally { setLookupBusy(false); }
  }
  async function submit(event) {
    event.preventDefault();
    if (!dialog || lockRef.current) return;
    if (dialog.type === "bulk" ? !bulkFiles.length || bulkFiles.length > 20 || bulkFiles.some(file => !isPdf(file)) :
      !selectedEmployee?.sibsId || !isPdf(documentFile)) {
      setError(dialog.type === "bulk" ? "Choose 1–20 valid PDF files (up to 10 MB each)." :
        "Select an employee and a valid PDF file (up to 10 MB).");
      return;
    }
    lockRef.current = true; setBusy(true); setError(""); setNotice(""); setBulkReport(null);
    try {
      const form = new FormData();
      if (dialog.type === "bulk") {
        form.append("taxYear", year);
        bulkFiles.forEach(file => form.append("files", file));
        const { data } = await api.post(`${ENDPOINT}/bulk`, form, { headers: UPLOAD_HEADERS });
        setBulkReport(data);
        if (data.uploaded) { refresh(); setNotice(`${data.uploaded} document(s) uploaded; ${data.failed} failed.`); }
      } else if (dialog.type === "replace") {
        form.append("file", documentFile);
        await api.put(`${ENDPOINT}/${dialog.row.document.id}/file`, form, { headers: UPLOAD_HEADERS });
        setSavedDocument({ action: "replaced", filename: documentFile.name, employee: dialog.row.employeeName, sibsId: dialog.row.sibsId, taxYear: dialog.row.year || year });
        setDialog(null); refresh();
      } else {
        form.append("file", documentFile);
        form.append("sibsId", selectedEmployee.sibsId);
        form.append("taxYear", year);
        await api.post(`${ENDPOINT}/upload`, form, { headers: UPLOAD_HEADERS });
        setSavedDocument({ action: "uploaded", filename: documentFile.name, employee: selectedEmployee.employeeName, sibsId: selectedEmployee.sibsId, taxYear: year });
        setDialog(null); refresh();
      }
    } catch (e) { setError(errorMessage(e)); }
    finally { lockRef.current = false; setBusy(false); }
  }
  async function download(row) {
    if (!row?.document?.id || downloading) return;
    setDownloading(String(row.document.id)); setError("");
    try {
      const { data } = await api.get(`${ENDPOINT}/${encodeURIComponent(row.document.id)}/file`, {
        responseType: "blob", skipHrisCache: true,
      });
      if (data?.type !== "application/pdf") throw new Error("Invalid document response.");
      saveBlob(data, `${row.sibsId}_BIR2316_${year}.pdf`);
    } catch (e) { setError(errorMessage(e)); }
    finally { setDownloading(""); }
  }
  async function exportCsv() {
    if (downloading) return;
    setDownloading("export"); setError("");
    try {
      const { data } = await api.get(`${ENDPOINT}/export`, {
        params: { year, departmentId, accountId, status, search },
        responseType: "blob", skipHrisCache: true,
      });
      saveBlob(data, `BIR2316_${year}_status.csv`);
    } catch (e) { setError(errorMessage(e)); }
    finally { setDownloading(""); }
  }
  const count = result.counts || emptyResult.counts;
  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
  function submitSearch() {
    const next = searchInput.trim();
    if (next === search && page === 1) refresh();
    setSearch(next);
    resetPage();
  }
  const record = selectedRecord ? result.data.find(item => item.sibsId === selectedRecord.sibsId) || selectedRecord : null;
  const canViewRecord = record?.document && record.status === "uploaded";
  const details = record ? [
    { label: "SiBS ID", value: record.sibsId },
    { label: "Department", value: record.departmentName },
    { label: "Account", value: record.accountName },
    { label: "Tax Year", value: record.year || year },
  ] : [];
  const openRecord = row => { setSelectedRecord({ ...row, year }); setError(""); };
  const onRowKeyDown = (event, row) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openRecord(row); }
  };
  const metrics = [
    { label: "Employees in selection", value: count.total, description: `Tax year ${year}`, icon: Users, tone: "navy" },
    { label: "Documents recorded", value: count.recorded, description: "Recorded; files checked per row", icon: FileCheck2, tone: "emerald" },
    { label: "Pending", value: count.pending, description: "No document record", icon: Clock3, tone: "amber" },
  ];
  const labelClass = "sibs-text-micro font-extrabold tracking-normal text-sibs-navy";
  return (
    <div className="sibs-dashboard-shell">
      <div className="shrink-0"><Header /></div>
      <main className="sibs-dashboard-main-wide">
        <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-5 sm:gap-6">
          <PageHeaderHero
            kicker="Workspaces / Employee Records"
            title="BIR 2316 Folder"
            description="Manage and monitor annual employee BIR 2316 documents."
            actions={<div className="flex flex-wrap items-center gap-2">
              <button type="button" className="sibs-btn-icon" onClick={refresh} disabled={busy || loading} title="Refresh" aria-label="Refresh BIR documents">
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button type="button" className="sibs-btn-secondary" onClick={exportCsv} disabled={busy || !!downloading}>
                <Download className="h-4 w-4" /> Export status
              </button>
              <button type="button" className="sibs-btn-secondary" onClick={openBulk} disabled={busy}>
                <UploadCloud className="h-4 w-4" /> Bulk upload
              </button>
              <button type="button" className="sibs-btn-primary" onClick={() => openUpload()} disabled={busy}>
                <UploadCloud className="h-4 w-4" /> Upload PDF
              </button>
            </div>}
          />
          {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
          {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          <MetricGrid columns={3} className="w-full">
            {metrics.map((metric, index) => loading
              ? <MetricCardSkeleton key={metric.label} label={metric.label} delay={index * 60} />
              : <MetricCard key={metric.label} {...metric} value={Number(metric.value || 0).toLocaleString("en-PH")} delay={index * 60} />)}
          </MetricGrid>
          <section className="sibs-page-card-in sibs-card flex shrink-0 grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
            <div className="border-b border-sibs-border p-4 sm:p-5 2xl:p-6">
              <h3 className="font-heading text-sm 2xl:text-base font-bold text-sibs-navy tracking-tight">Employee BIR 2316 Records</h3>
              <p className="mt-1 sibs-text-xs font-semibold text-sibs-muted">Manage employee tax documents and verify file availability.</p>
              <div className="mt-4 grid grid-cols-1 gap-3 overflow-visible sm:grid-cols-2 xl:grid-cols-[minmax(180px,1.5fr)_repeat(4,minmax(0,1fr))] xl:items-end">
                <div className="min-w-0 sm:col-span-2 xl:col-span-1">
                  <SearchInput label="Search" labelClassName={labelClass} value={searchInput}
                    placeholder="Search by employee or SiBS ID..."
                    onChange={setSearchInput} onSearch={submitSearch} showMobileSearch={false} />
                </div>
                <SelectDropdown label="Tax Year" labelClassName={labelClass} value={year} options={yearOptions} clearable={false}
                  searchable searchPlaceholder="Search tax years..." onChange={value => { setYear(value); resetPage(); }} />
                <SelectDropdown label="Department" labelClassName={labelClass} value={departmentId}
                  options={[{ value: "", label: "All Departments" }, ...departments]} clearable={false}
                  searchable searchPlaceholder="Search departments..."
                  onChange={value => { setDepartmentId(value); setAccountId(""); resetPage(); }} />
                <SelectDropdown label="Account" labelClassName={labelClass} value={accountId}
                  options={[{ value: "", label: "All Accounts" }, ...accounts]} clearable={false}
                  searchable searchPlaceholder="Search accounts..."
                  onChange={value => { setAccountId(value); resetPage(); }} />
                <SelectDropdown label="Status" labelClassName={labelClass} value={status} options={statusOptions} clearable={false}
                  onChange={value => { setStatus(value); resetPage(); }} />
              </div>
              <SearchSubmitButton onSearch={submitSearch} className="mt-4" />
            </div>
            <div className="min-h-0 flex-1 p-4 sm:p-5 2xl:p-6">
              <div className="overflow-hidden rounded-xl border border-sibs-border bg-white shadow-xs">
                <ResponsiveTableShell
                  mobileContent={
                    <div className="p-3.5 sm:p-4">
                      {loading ? <DataCard.Skeleton count={5} lines={3} /> :
                        !result.data.length ? <DataCard.Empty title={error ? "Unable to load records" : "No employee records found"} description={error || "Try adjusting your search or filters."} /> :
                        <div className="space-y-3">
                          {result.data.map((row, index) => (
                            <div key={row.sibsId} role="button" tabIndex={0} aria-label={`View BIR 2316 details for ${row.employeeName}`} onClick={() => openRecord(row)} onKeyDown={event => onRowKeyDown(event, row)} className="cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sibs-orange">
                            <DataCard index={index}>
                              <DataCard.Header kicker={`SiBS ID ${row.sibsId}`} title={row.employeeName} subtitle={row.departmentName} badge={<Status value={row.status} />} />
                              <DataCard.ContextRow><span>{row.accountName}</span><span>Tax year {year}</span></DataCard.ContextRow>
                              <div className="mt-3 text-xs text-sibs-muted">
                                <p>Updated by: {row.document?.uploadedBy ? `SiBS ID: ${row.document.uploadedBy}` : "—"}</p>
                                <p>{formatDate(row.document?.uploadedAt)}</p>
                              </div>
                              <p className="mt-3 border-t border-sibs-border pt-3 sibs-text-xs font-bold text-sibs-orange">Select to view BIR 2316 details</p>
                            </DataCard>
                            </div>
                          ))}
                        </div>}
                    </div>
                  }
                  desktopContent={
                    <div ref={tableScrollRef} className="max-h-[480px] 2xl:max-h-[640px] overflow-auto sibs-scrollbar">
                      <table className="w-full min-w-[850px] table-fixed border-collapse text-left">
                        <thead className="sticky top-0 z-10 bg-sibs-surface">
                          <tr className="border-b border-sibs-border">
                            {[
                              ["SIBS ID", "w-[10%]"], ["EMPLOYEE NAME", "w-[24%]"],
                              ["DEPARTMENT / ACCOUNT", "w-[23%]"], ["TAX YEAR", "w-[9%]"],
                              ["FILE STATUS", "w-[15%]"], ["UPDATED BY / DATE", "w-[19%]"],
                            ].map(([label, width]) => <th key={label} scope="col" className={`${width} px-3 2xl:px-4 py-2.5 2xl:py-3 sibs-text-micro font-extrabold uppercase tracking-wider text-sibs-muted`}>{label}</th>)}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sibs-border" aria-busy={loading}>
                          {loading ? <TableSkeletonRows count={10} columns={6} title="Loading BIR 2316 records…" /> :
                            !result.data.length ? <TableEmptyRow colSpan={6} title={error ? "Unable to load records" : "No employee records found"} description={error || "Try adjusting your search or filters."} /> :
                            result.data.map(row => (
                              <tr key={row.sibsId} role="button" tabIndex={0} aria-label={`View BIR 2316 details for ${row.employeeName}`} onClick={() => openRecord(row)} onKeyDown={event => onRowKeyDown(event, row)} className="cursor-pointer transition-colors hover:bg-sibs-surface/60 focus-visible:bg-sibs-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange">
                                <td className="px-3 py-3 2xl:px-4 align-middle sibs-text-xs font-extrabold text-sibs-orange break-words">{row.sibsId}</td>
                                <td className="px-3 py-3 2xl:px-4 align-middle sibs-text-xs font-bold text-sibs-navy break-words">{row.employeeName}</td>
                                <td className="px-3 py-3 2xl:px-4 align-middle"><p className="sibs-text-xs font-bold text-sibs-navy break-words">{row.departmentName}</p><p className="sibs-text-micro font-semibold text-sibs-muted break-words">{row.accountName}</p></td>
                                <td className="px-3 py-3 2xl:px-4 align-middle sibs-text-xs font-semibold text-sibs-navy">{year}</td>
                                <td className="px-3 py-3 2xl:px-4 align-middle"><Status value={row.status} /></td>
                                <td className="px-3 py-3 2xl:px-4 align-middle sibs-text-xs"><p className="font-semibold text-sibs-navy break-words">{row.document?.uploadedBy ? `SiBS ID: ${row.document.uploadedBy}` : "—"}</p><p className="sibs-text-micro text-sibs-muted break-words">{formatDate(row.document?.uploadedAt)}</p></td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  }
                />
              </div>
            </div>
            <div className="shrink-0 px-4 pb-4 sm:px-5 sm:pb-5">
              <TablePagination currentPage={page} totalPages={totalPages} totalRecords={result.total}
                pageSize={PAGE_SIZE} loadedCount={result.data.length} recordLabel="employee records"
                onPageChange={setPage} loading={loading} />
            </div>
          </section>
        </div>
      </main>
      <ModalShell open={!!record} onClose={() => setSelectedRecord(null)}
        title="BIR 2316 Document Details" subtitle="Employee tax document and file availability"
        icon={FolderLock} maxWidth="max-w-5xl" bodyClassName="bg-sibs-surface p-4 sm:p-5"
        autoDetectDirty={false}
        footer={<>
          <button type="button" className="sibs-btn-secondary" onClick={() => setSelectedRecord(null)}>Close</button>
          {canViewRecord && <>
            <button type="button" className="sibs-btn-secondary" onClick={() => { setPreview({ ...record, year: record.year || year }); setSelectedRecord(null); }}><Eye className="h-4 w-4" /> View File</button>
            <button type="button" className="sibs-btn-secondary" disabled={!!downloading} onClick={() => download(record)}>
              {downloading === String(record.document.id) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download
            </button>
          </>}
          <button type="button" className="sibs-btn-primary" disabled={busy} onClick={() => openUpload(record)}>
            <UploadCloud className="h-4 w-4" /> {record?.document ? "Replace PDF" : "Upload PDF"}
          </button>
        </>}
      >
        {record && <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(245px,1fr)]">
            <section className="sibs-card flex min-w-0 items-center gap-4 rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sibs-navy text-white"><Users className="h-6 w-6" /></span>
              <div className="min-w-0"><h3 className="break-words font-heading text-base font-extrabold text-sibs-navy">{record.employeeName}</h3>
                <p className="mt-1 sibs-text-xs text-sibs-muted">SiBS ID: {record.sibsId}</p>
                <p className="sibs-text-xs text-sibs-muted">{record.departmentName} · {record.accountName}</p>
              </div>
            </section>
            <section className="sibs-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
              <div><p className="sibs-text-xs text-sibs-muted">File Status</p><p className="mt-1 font-bold text-sibs-navy">{record.status === "uploaded" ? "Available" : record.status === "pending" ? "Pending" : record.status === "file-missing" ? "File Missing" : "Storage Unavailable"}</p></div>
              <Status value={record.status} />
            </section>
          </div>
          <section className="sibs-card rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
            <div className="border-b border-sibs-border pb-3"><h3 className="font-heading text-sm font-extrabold text-sibs-navy">Employee BIR 2316 Information</h3>
              <p className="mt-1 sibs-text-xs text-sibs-muted">Employee details and annual tax document information</p></div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {details.map(item => <div key={item.label}><p className="sibs-text-xs text-sibs-muted">{item.label}</p><p className="mt-1 break-words text-sm font-bold text-sibs-navy">{item.value || "—"}</p></div>)}
            </div>
            <div className="mt-5 border-t border-sibs-border pt-4">
              <p className="mb-3 text-sm font-extrabold text-sibs-navy">Document Information</p>
              {record.document ? <div className="space-y-4">
                <div className="flex min-w-0 items-center gap-3"><PdfIcon /><div className="min-w-0"><p className="sibs-text-xs text-sibs-muted">File Name</p><p className="break-all text-sm font-bold text-sibs-navy">{record.document.originalFilename || "BIR 2316 PDF"}</p></div></div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div><p className="sibs-text-xs text-sibs-muted">File Size</p><p className="mt-1 text-sm font-bold text-sibs-navy">{formatBytes(record.document.sizeBytes)}</p></div>
                  <div><p className="sibs-text-xs text-sibs-muted">Updated By</p><p className="mt-1 break-words text-sm font-bold text-sibs-navy">{record.document.uploadedBy ? `SiBS ID: ${record.document.uploadedBy}` : "—"}</p></div>
                  <div><p className="sibs-text-xs text-sibs-muted">Updated Date</p><p className="mt-1 text-sm font-bold text-sibs-navy">{formatDate(record.document.uploadedAt)}</p></div>
                </div>
              </div> : <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">No BIR 2316 PDF is recorded for tax year {record.year || year}. Choose Upload PDF to add the document.</p>}
              {record.status === "file-missing" && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">The document record exists, but its physical PDF is missing or does not match the recorded file size. Replace it to restore access.</p>}
              {record.status === "storage-unavailable" && <p role="status" className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">File availability could not be verified. Try refreshing or contact HRIS support.</p>}
            </div>
          </section>
        </div>}
      </ModalShell>
      <ModalShell open={!!dialog} onClose={() => { if (!busy) { setDialog(null); setError(""); } }}
        closeDisabled={busy} autoDetectDirty={false}
        title={dialog?.type === "bulk" ? "Bulk BIR 2316 Upload" : dialog?.type === "replace" ? "Replace BIR 2316 PDF" : "Upload BIR 2316 PDF"}
        subtitle={`Tax year ${year} · PDF only · maximum 10 MB per file`}
        icon={FolderLock} maxWidth="max-w-2xl">
        <form onSubmit={submit} className="space-y-4 p-1">
          {busy ? <div aria-busy="true" className="flex min-h-[260px] items-center justify-center rounded-2xl border border-sibs-border bg-white p-5"><SiBSDataLoader title="Saving BIR 2316 document…" description="Uploading the selected PDF securely to the HRIS document storage." note="Please keep this window open until the request finishes." /></div> : <>
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {dialog?.type === "bulk" ? <>
            <p className="rounded-xl bg-sibs-surface p-3 text-sm text-sibs-muted">Name every PDF <strong>SiBSID_BIR2316_{year}.pdf</strong> (for example <strong>6754_BIR2316_{year}.pdf</strong>). Existing documents will not be overwritten by a bulk upload.</p>
            <PdfFileChooser id="bir-2316-bulk" multiple value={bulkFiles} onChange={files => { setBulkFiles(files); setError(""); }} disabled={busy} />
            {bulkFiles.length > 20 && <p role="alert" className="text-xs text-rose-700">Select no more than 20 PDFs.</p>}
            {bulkReport && <div className="max-h-48 overflow-y-auto rounded-xl border border-sibs-border p-3">
              <p className="text-sm font-bold">{bulkReport.uploaded} uploaded · {bulkReport.failed} failed</p>
              {bulkReport.results?.map((item, index) => <div key={index} className="mt-2 text-xs">
                <span className={item.success ? "text-emerald-700" : "text-red-700"}>{item.success ? "Uploaded" : "Failed"}</span>
                {" · "}{item.filename}{!item.success ? ` — ${item.message}` : ""}
              </div>)}
            </div>}
          </> : <>
            {dialog?.row ? <div className="rounded-xl bg-sibs-surface p-3 text-sm">
              <p className="font-semibold">{dialog.row.employeeName}</p><p className="text-sibs-muted">SiBS ID: {dialog.row.sibsId}</p></div> :
              <div className="space-y-2">
                <label htmlFor="bir-lookup" className="text-sm font-semibold">Find employee</label>
                <div className="flex gap-2">
                  <input id="bir-lookup" value={lookupInput}
                    onChange={event => { setLookupInput(event.target.value); setSelectedEmployee(null); }}
                    onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void lookupEmployee(); } }}
                    placeholder="Enter employee name or SiBS ID"
                    className="sibs-dashboard-input min-w-0 flex-1 rounded-[10px] px-3 text-xs font-semibold text-sibs-navy" />
                  <button type="button" onClick={lookupEmployee} disabled={lookupBusy} className="sibs-btn-secondary">
                    {lookupBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Find
                  </button>
                </div>
                {!!lookupMatches.length && <div className="max-h-40 overflow-y-auto rounded-xl border border-sibs-border">
                  {lookupMatches.map(item => <button type="button" key={item.sibsId}
                    onClick={() => { setSelectedEmployee(item); setLookupInput(`${item.sibsId} - ${item.employeeName}`); setLookupMatches([]); }}
                    className="block w-full border-b border-sibs-border px-3 py-2 text-left text-sm hover:bg-sibs-surface">
                    {item.employeeName} <span className="text-sibs-muted">({item.sibsId})</span>
                  </button>)}
                </div>}
                {selectedEmployee && <p className="text-xs font-semibold text-emerald-700">Selected: {selectedEmployee.employeeName} ({selectedEmployee.sibsId})</p>}
              </div>}
            <PdfFileChooser id="bir-2316-single" value={documentFile} onChange={file => { setDocumentFile(file); setError(""); }} disabled={busy} />
            {dialog?.type === "replace" && <p className="text-xs text-amber-800">Replacing changes the current document. The previous file is removed after the replacement is recorded in the audit trail.</p>}
          </>}
          </>}
          <div className="flex justify-end gap-2 border-t border-sibs-border pt-3">
            <button type="button" className="sibs-btn-secondary" onClick={() => setDialog(null)} disabled={busy}>Close</button>
            <button type="submit" className="sibs-btn-primary" disabled={busy || (dialog?.type === "bulk" ? !bulkFiles.length || bulkFiles.length > 20 : !selectedEmployee || !documentFile)}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
              {dialog?.type === "bulk" ? "Upload all" : dialog?.type === "replace" ? "Replace PDF" : "Upload PDF"}
            </button>
          </div>
        </form>
      </ModalShell>
      <StatusModal open={!!savedDocument} type="success" subtitle="BIR 2316 Folder"
        title="Document Saved Successfully" message={`The PDF has been ${savedDocument?.action || "saved"} successfully to the HRIS document storage.`}
        onClose={() => setSavedDocument(null)}>
        {savedDocument && <div className="mt-4 space-y-3 rounded-xl border border-sibs-border bg-sibs-surface p-3.5">
          <div><p className="sibs-text-micro font-bold text-sibs-muted">Employee</p><p className="mt-1 text-sm font-extrabold text-sibs-navy">{savedDocument.employee} (SiBS ID: {savedDocument.sibsId})</p></div>
          <div className="flex min-w-0 items-center gap-2.5"><PdfIcon compact /><span className="min-w-0 break-all text-xs font-semibold text-sibs-navy">{savedDocument.filename}</span></div>
          <div className="flex items-center justify-between border-t border-sibs-border pt-3"><p className="text-xs text-sibs-muted">Tax Year: {savedDocument.taxYear}</p><span className="sibs-badge-success"><CheckCircle2 className="h-3.5 w-3.5" /> Saved</span></div>
        </div>}
      </StatusModal>
      <FilePreview row={preview} open={!!preview} onClose={() => setPreview(null)} />
    </div>
  );
}

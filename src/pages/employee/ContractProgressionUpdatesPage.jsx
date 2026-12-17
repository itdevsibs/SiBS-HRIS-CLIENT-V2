import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, CalendarDays, CheckCircle2, ClipboardCheck, FileCheck2, History, Loader2, RefreshCw, Users } from "lucide-react";
import Header from "@/components/layout/Header";
import StatusModal from "@/components/modals/StatusModal";
import api from "@/lib/axios/api-template";
import ContractEmployeeAvatar from "./ContractEmployeeAvatar";
import {
  DataCard, DatePicker, MetricCard, MetricCardSkeleton, MetricGrid, ModalShell,
  MonthYearPicker, PageHeaderHero, ResponsiveTableShell, SearchInput,
  SearchSubmitButton, SelectDropdown, TableEmptyRow, TablePagination, TableSkeletonRows,
} from "@/components/ui";

const BASE = "/api/employee-contract-records";
const HEADERS = { "X-Contract-Request": "1" };
const PAGE_SIZE = 15;
const LABEL = "sibs-text-micro font-extrabold tracking-normal text-sibs-navy";
const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "not-recorded", label: "Not Recorded" },
  { value: "pending-evaluation", label: "Pending Evaluation" },
  { value: "qualified", label: "Qualified for Regularization" },
  { value: "not-qualified", label: "Not Qualified" },
  { value: "for-preparation", label: "For Contract Preparation" },
  { value: "under-review", label: "Under Review" },
  { value: "for-signature", label: "For Signature" },
  { value: "released", label: "Released" },
  { value: "on-hold", label: "On Hold" },
];
const empty = { data: [], total: 0, page: 1, counts: {}, filters: { departments: [], accounts: [] } };
const blankForm = { status: "pending-evaluation", evaluatedOn: "", targetReleaseOn: "", remarks: "" };
const errorText = error => error?.response?.data?.message || error?.message || "Unable to load the contract tracker.";
const labelFor = status => STATUS_OPTIONS.find(item => item.value === status)?.label || "Not Recorded";
const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};
const displayDate = raw => {
  if (!raw) return "—";
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(raw)) ? `${raw}T00:00:00` : String(raw).replace(" ", "T"));
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-US", {
    year: "numeric", month: "long", day: "numeric",
  }).format(date);
};
function ProgressionBadge({ status }) {
  const tone = ["qualified", "released"].includes(status) ? "sibs-badge-success" :
    ["on-hold", "not-qualified"].includes(status) ? "sibs-badge-neutral" :
    ["for-preparation", "under-review", "for-signature"].includes(status) ? "sibs-badge-warning" : "sibs-badge-neutral";
  return <span className={tone}>{labelFor(status)}</span>;
}
export default function ContractProgressionUpdatesPage() {
  const [period, setPeriod] = useState(currentMonth);
  const [result, setResult] = useState(empty);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [account, setAccount] = useState("");
  const [status, setStatus] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState(null);
  // The modal may view a different month without changing the main table filter.
  const [detailMonth, setDetailMonth] = useState(currentMonth);
  const [detailReadyMonth, setDetailReadyMonth] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const detailRequestRef = useRef(0);
  const [form, setForm] = useState(blankForm);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    setLoading(true); setError("");
    api.get(`${BASE}/progression`, {
      params: { month: period, page, departmentId: department, accountId: account, search, status },
      signal: controller.signal, skipHrisCache: true,
    }).then(({ data }) => {
      if (!alive) return;
      if (!data?.success || !Array.isArray(data.data)) throw new Error("Invalid contract progression response.");
      setResult(data);
      if (data.page !== page) setPage(data.page);
    }).catch(err => { if (alive && err?.code !== "ERR_CANCELED") setError(errorText(err)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; controller.abort(); };
  }, [period, page, department, account, search, status, revision]);
  const departmentOptions = useMemo(() => [{ value: "", label: "All Departments" }, ...(result.filters?.departments || [])], [result.filters]);
  const accountOptions = useMemo(() => [
    { value: "", label: "All Accounts" },
    ...(result.filters?.accounts || []).filter(x => !department || String(x.departmentId) === String(department)),
  ], [result.filters, department]);
  const totalPages = Math.max(1, Math.ceil((result.total || 0) / PAGE_SIZE));
  const submitSearch = () => { setSearch(searchInput.trim()); setPage(1); };
  function openDetails(row) {
    const requestId = ++detailRequestRef.current;
    setActive(row);setModalError("");setSaved(false);
    setDetailMonth(period);setDetailReadyMonth(period);setDetailLoading(false);
    setForm({ status: row.status === "not-recorded" ? "pending-evaluation" : (row.status || "pending-evaluation"), evaluatedOn: row.evaluatedOn || "", targetReleaseOn: row.targetReleaseOn || "", remarks: row.remarks || "" });
    setHistory([]);setHistoryLoading(true);
    api.get(`${BASE}/progression/${encodeURIComponent(row.sibsId)}/history`, { params: { month: period }, skipHrisCache: true })
      .then(({ data }) => { if (detailRequestRef.current === requestId && data.success) setHistory(data.data || []); })
      .catch(() => { if (detailRequestRef.current === requestId) setModalError("Unable to load history. You can still review the employee."); })
      .finally(() => { if (detailRequestRef.current === requestId) setHistoryLoading(false); });
  }
  function closeDetails() {
    if (saving) return;
    detailRequestRef.current += 1;
    setActive(null);
    setDetailReadyMonth("");
    setDetailLoading(false);
  }
  async function changeDetailMonth(value) {
    if (!active || saving || detailLoading || !value || value === detailMonth) return;
    const year = Number(value.slice(0, 4));
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || year < 2025 || year > new Date().getFullYear() + 1) {
      setModalError("Select an evaluation month from 2025 through next year.");
      return;
    }
    const requestId = ++detailRequestRef.current;
    const employeeId = String(active.sibsId);
    setDetailMonth(value);
    setDetailReadyMonth("");
    setDetailLoading(true);
    setHistoryLoading(true);
    setModalError("");
    setHistory([]);
    try {
      // Load the selected month's stored status before allowing another save.
      // Never carry the previous month's decision into a different month.
      const [recordsResponse, historyResponse] = await Promise.all([
        api.get(`${BASE}/progression`, {
          params: { month: value, page: 1, search: employeeId }, skipHrisCache: true,
        }),
        api.get(`${BASE}/progression/${encodeURIComponent(employeeId)}/history`, {
          params: { month: value }, skipHrisCache: true,
        }),
      ]);
      if (detailRequestRef.current !== requestId) return;
      const row = recordsResponse.data?.data?.find(item => String(item.sibsId) === employeeId);
      if (!recordsResponse.data?.success || !row || !historyResponse.data?.success) {
        throw new Error("Unable to load the selected evaluation month.");
      }
      setActive(row);
      setForm({
        status: row.status === "not-recorded" ? "pending-evaluation" : (row.status || "pending-evaluation"),
        evaluatedOn: row.evaluatedOn || "",
        targetReleaseOn: row.targetReleaseOn || "",
        remarks: row.remarks || "",
      });
      setHistory(historyResponse.data.data || []);
      setDetailReadyMonth(value);
    } catch (err) {
      if (detailRequestRef.current === requestId) setModalError(errorText(err));
    } finally {
      if (detailRequestRef.current === requestId) {
        setDetailLoading(false);
        setHistoryLoading(false);
      }
    }
  }
  async function save() {
    if (!active || saving || detailLoading || detailReadyMonth !== detailMonth) return;
    setSaving(true);setModalError("");
    try {
      await api.put(`${BASE}/progression/${encodeURIComponent(active.sibsId)}`,
        { ...form, month: detailMonth }, { headers: HEADERS, skipHrisCache: true });
      detailRequestRef.current += 1;
      setSaved(true);setActive(null);
      setPeriod(detailMonth);setPage(1);setRevision(n => n + 1);
    } catch (err) { setModalError(errorText(err)); }
    finally { setSaving(false); }
  }
  return <div className="sibs-dashboard-shell">
    <div className="shrink-0"><Header /></div>
    <main className="sibs-dashboard-main-wide">
      <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-5 sm:gap-6">
        <PageHeaderHero kicker="Workspaces / Employee Records / Contracts"
          title="Contract Progression Updates"
          description="Monthly HR evaluation, regularization qualification, contract preparation, review, and release tracking."
          actions={<button type="button" className="sibs-btn-icon" aria-label="Refresh progression" onClick={() => setRevision(n => n + 1)}><RefreshCw className="h-4 w-4" /></button>} />
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}
        <MetricGrid columns={4} className="w-full">
          {[
            ["Employees", "total", Users, "navy", "Employees in the selected scope"],
            ["Qualified", "qualified", ClipboardCheck, "emerald", "Manually confirmed qualification"],
            ["For Preparation", "for-preparation", CalendarClock, "amber", "Contracts to prepare"],
            ["Released", "released", FileCheck2, "navy", "Completed progression records"],
          ].map(([label, key, icon, tone, description]) => loading
            ? <MetricCardSkeleton key={key} label={label} />
            : <MetricCard key={key} label={label} value={Number(result.counts?.[key] || 0).toLocaleString("en-PH")}
                icon={icon} tone={tone} description={description} />)}
        </MetricGrid>
        <section className="sibs-page-card-in sibs-card flex min-h-0 grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
          <div className="border-b border-sibs-border p-4 sm:p-5 2xl:p-6">
            <h3 className="font-heading text-sm font-bold text-sibs-navy">Monthly Contract Progression</h3>
            <p className="mt-1 sibs-text-xs text-sibs-muted">Qualification is recorded by authorized HR personnel; the system does not automatically decide employee eligibility.</p>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[1.6fr_1fr_1fr_1fr_1fr]">
              <SearchInput label="Search" labelClassName={LABEL} value={searchInput} onChange={setSearchInput} onSearch={submitSearch} placeholder="Employee name or SiBS ID; press Enter" showMobileSearch={false} />
              <MonthYearPicker label="Evaluation Month" labelClassName={LABEL} value={period} onChange={v => { setPeriod(v);setPage(1); }} clearable={false} />
              <SelectDropdown label="Department" labelClassName={LABEL} value={department} options={departmentOptions} onChange={v => { setDepartment(v);setAccount("");setPage(1); }} searchable clearable={false}/>
              <SelectDropdown label="Account" labelClassName={LABEL} value={account} options={accountOptions} onChange={v => { setAccount(v);setPage(1); }} searchable clearable={false}/>
              <SelectDropdown label="Status" labelClassName={LABEL} value={status} options={STATUS_OPTIONS} onChange={v => { setStatus(v);setPage(1); }} clearable={false}/>
            </div>
            <SearchSubmitButton onSearch={submitSearch} className="mt-4"/>
          </div>
          <div className="min-h-0 flex-1 p-4 sm:p-5 2xl:p-6">
            <div className="overflow-hidden rounded-xl border border-sibs-border bg-white shadow-xs">
              <ResponsiveTableShell
                desktopContent={<div className="max-h-[500px] overflow-auto sibs-scrollbar">
                  <table className="w-full min-w-[850px] table-fixed border-collapse text-left">
                    <thead className="sticky top-0 z-10 bg-sibs-surface"><tr className="border-b border-sibs-border">
                      {[["Employee", "27%"], ["SiBS ID", "12%"], ["Department / Account", "25%"], ["Status", "22%"], ["Evaluated Date", "14%"]].map(([label,width]) =>
                        <th key={label} scope="col" style={{width}} className="px-3 py-3 sibs-text-micro font-extrabold uppercase text-sibs-muted">{label}</th>)}
                    </tr></thead>
                    <tbody className="divide-y divide-sibs-border">{loading
                      ? <TableSkeletonRows count={15} columns={5} />
                      : !result.data.length ? <TableEmptyRow colSpan={5} title="No contract progression records found" />
                      : result.data.map(row => <tr key={row.sibsId} role="button" tabIndex={0} onClick={() => openDetails(row)}
                          onKeyDown={e => { if (e.key === "Enter" || e.key === " ") {e.preventDefault();openDetails(row);} }}
                          aria-label={`View contract progression for ${row.employeeName}`}
                          className="cursor-pointer hover:bg-sibs-cream-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange">
                        <td className="px-3 py-3"><div className="flex items-center gap-3"><ContractEmployeeAvatar employee={row} allowRowClick/><span className="break-words sibs-text-xs font-extrabold text-sibs-navy">{row.employeeName}</span></div></td>
                        <td className="px-3 py-3 sibs-text-xs font-extrabold text-sibs-navy">{row.sibsId}</td>
                        <td className="px-3 py-3 sibs-text-xs"><strong className="block text-sibs-navy">{row.departmentName}</strong><span className="text-sibs-muted">{row.accountName}</span></td>
                        <td className="px-3 py-3"><ProgressionBadge status={row.status}/></td>
                        <td className="px-3 py-3 sibs-text-xs text-sibs-navy">{displayDate(row.evaluatedOn)}</td>
                      </tr>)}
                    </tbody>
                  </table>
                </div>}
                mobileContent={<div className="space-y-3 p-3.5">{loading ? <DataCard.Skeleton count={5} lines={3}/> :
                  result.data.length === 0 ? <DataCard.Empty title="No contract progression records found"/> :
                  result.data.map(row => <button key={row.sibsId} type="button" onClick={() => openDetails(row)} className="block w-full text-left">
                    <DataCard><DataCard.Header avatar={<ContractEmployeeAvatar employee={row} allowRowClick/>} title={row.employeeName}
                      subtitle={`SiBS ID: ${row.sibsId}`} badge={<ProgressionBadge status={row.status}/>}/>
                      <DataCard.ContextRow><span>{row.departmentName} · {row.accountName}</span><span>{displayDate(row.evaluatedOn)}</span></DataCard.ContextRow></DataCard>
                  </button>)}</div>}
              />
            </div>
          </div>
          <div className="shrink-0 px-4 pb-4 sm:px-5"><TablePagination currentPage={result.page || page}
            totalPages={totalPages} totalRecords={result.total || 0} loadedCount={result.data?.length || 0}
            pageSize={PAGE_SIZE} recordLabel="employees" onPageChange={setPage} loading={loading}/></div>
        </section>
      </div>
    </main>
    <ModalShell open={!!active} closeOnBackdrop={false} onClose={closeDetails}
      closeDisabled={saving} autoDetectDirty={false} title="Contract Progression Details"
      subtitle="Monthly qualification, preparation, and approval history." icon={ClipboardCheck} maxWidth="max-w-6xl"
      bodyClassName="bg-sibs-surface p-4 sm:p-5"
      footer={<>
        <button type="button" className="sibs-btn-secondary" onClick={closeDetails} disabled={saving}>Close</button>
        <button type="button" className="sibs-btn-primary" onClick={save} disabled={saving || detailLoading || detailReadyMonth !== detailMonth}>
          {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : "Save Changes"}
        </button>
      </>}>
      {active && <div className="space-y-4">
        {detailLoading && <p role="status" className="flex items-center gap-2 rounded-xl border border-sibs-border bg-white px-4 py-3 sibs-text-xs text-sibs-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading the selected evaluation month's record…</p>}
        {/* Same two-card employee and status summary used by Blue Box Details. */}
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <section className="sibs-card flex min-w-0 items-center gap-4 rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
            <ContractEmployeeAvatar employee={active} size="lg" />
            <div className="min-w-0">
              <h3 className="break-words font-heading text-base font-extrabold text-sibs-navy sm:text-lg">{active.employeeName}</h3>
              <p className="mt-1 sibs-text-xs text-sibs-muted">SiBS ID: <strong className="text-sibs-navy">{active.sibsId}</strong></p>
              <p className="mt-0.5 sibs-text-xs text-sibs-muted">{active.departmentName || "—"} · {active.accountName || "—"}</p>
            </div>
          </section>
          <section className="sibs-card flex min-w-0 items-center gap-3 rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
            <span className="rounded-xl bg-sibs-surface p-2.5 text-sibs-navy"><CheckCircle2 className="h-5 w-5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <p className="sibs-text-xs text-sibs-muted">Current Recorded Status</p>
              <p className="mt-1 break-words font-heading text-sm font-bold text-sibs-navy">{labelFor(active.status)}</p>
            </div>
            <ProgressionBadge status={active.status} />
          </section>
        </div>

        <section className="sibs-card rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-3 border-b border-sibs-border pb-4">
            <span className="rounded-xl bg-sibs-surface p-2.5 text-sibs-navy"><ClipboardCheck className="h-5 w-5" aria-hidden="true" /></span>
            <div className="min-w-0">
              <h4 className="font-heading text-sm font-bold text-sibs-navy">Update Contract Progression</h4>
              <p className="sibs-text-xs text-sibs-muted">Record HR-reviewed evaluation and contract preparation details</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectDropdown label="Progression Status" labelClassName={LABEL} className="sibs-employee-directory-filter"
              value={form.status} options={STATUS_OPTIONS.filter(option => option.value && option.value !== "not-recorded")}
              onChange={value => setForm(previous => ({ ...previous, status: value }))} clearable={false}
              disabled={saving || detailLoading || detailReadyMonth !== detailMonth} />
            <MonthYearPicker label="Evaluation Month" labelClassName={LABEL}
              value={detailMonth} onChange={changeDetailMonth} clearable={false}
              disabled={saving || detailLoading} />
            <DatePicker label="Evaluation Date" labelClassName={LABEL} value={form.evaluatedOn}
              onChange={value => setForm(previous => ({ ...previous, evaluatedOn: value }))}
              max={new Date().toISOString().slice(0, 10)} disabled={saving || detailLoading || detailReadyMonth !== detailMonth} clearable />
            <DatePicker label="Target Release Date" labelClassName={LABEL} value={form.targetReleaseOn}
              onChange={value => setForm(previous => ({ ...previous, targetReleaseOn: value }))}
              disabled={saving || detailLoading || detailReadyMonth !== detailMonth} clearable />
          </div>
          <label htmlFor="progression-remarks" className={`mt-4 block ${LABEL}`}>HR Remarks / Approval Reference</label>
          <textarea id="progression-remarks" disabled={saving || detailLoading || detailReadyMonth !== detailMonth} value={form.remarks}
            onChange={event => setForm(previous => ({ ...previous, remarks: event.target.value }))}
            maxLength={2000} rows={4}
            placeholder="Evaluation notes, decision reference, contract preparation, or follow-up actions"
            className="sibs-input mt-2 min-h-[96px] w-full resize-y p-3" />
        </section>

        <section className="sibs-card rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-3 border-b border-sibs-border pb-4">
            <span className="rounded-xl bg-sibs-surface p-2.5 text-sibs-navy"><History className="h-5 w-5" aria-hidden="true" /></span>
            <div className="min-w-0">
              <h4 className="font-heading text-sm font-bold text-sibs-navy">Progression History</h4>
              <p className="sibs-text-xs text-sibs-muted">Previous monthly status changes and responsible personnel</p>
            </div>
          </div>
          {historyLoading ? <p className="flex items-center gap-2 sibs-text-xs text-sibs-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading history…</p>
            : !history.length ? <p className="sibs-text-xs text-sibs-muted">No progression updates recorded for this month.</p>
            : <div className="space-y-3">{history.map((item, index) =>
              <div key={`${item.changedAt}-${index}`} className="rounded-xl border border-sibs-border bg-white p-4 sibs-text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <strong className="text-sibs-navy">{labelFor(item.previousStatus)} → {labelFor(item.nextStatus)}</strong>
                  <ProgressionBadge status={item.nextStatus} />
                </div>
                <div className="mt-3 space-y-1.5">
                  <p className="text-sibs-muted">Updated Date: <strong className="text-sibs-navy">{displayDate(item.changedAt)}</strong></p>
                  <p className="text-sibs-muted">Updated By: <strong className="text-sibs-navy">SiBS ID: {item.changedBy || "—"}</strong></p>
                  {item.remarks && <p className="text-sibs-muted">Remarks: <strong className="break-words text-sibs-navy">{item.remarks}</strong></p>}
                </div>
              </div>
            )}</div>}
        </section>
        {modalError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 sibs-text-xs text-red-700">{modalError}</p>}
      </div>}
    </ModalShell>
    <StatusModal open={saved} type="success" section="Contract Progression Updates"
      title="Progression Saved Successfully"
      message="The employee's monthly contract progression record was saved."
      confirmLabel="OK" onConfirm={()=>setSaved(false)} onClose={()=>setSaved(false)}/>
  </div>;
}

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2, ClipboardCheck, Clock3, Download, FileCheck2,
  FilePlus2, Files, Pencil, Plus, RefreshCw, Search, Save
} from "lucide-react";
import api from "@/lib/axios/api-template";
import {
  PageHeaderHero, MetricGrid, MetricCard, MetricCardSkeleton,
  ModalShell, SelectDropdown, SearchInput, SearchSubmitButton,
  DatePicker, ResponsiveTableShell, TablePagination,
  TableSkeletonRows, TableEmptyRow, DataCard
} from "@/components/ui";
import ContractEmployeeAvatar from "./ContractEmployeeAvatar";
import { Page, LABEL, Section, Detail, dateLabel, timestampLabel, errorText } from "./OffboardingShared";

const ENDPOINT = "/api/employee-coe-requests";
const WRITE_HEADERS = { "X-COE-Request": "1" };
const STATUSES = [
  ["requested", "Requested"], ["processing", "Processing"],
  ["approved", "Approved"], ["issued", "Issued"],
  ["declined", "Declined"], ["cancelled", "Cancelled"]
].map(([value, label]) => ({ value, label }));
const CHANNELS = [
  ["email", "Email"], ["walk-in", "Walk-in"],
  ["phone", "Phone"], ["online", "Online"], ["other", "Other"]
].map(([value, label]) => ({ value, label }));
const newForm = () => ({
  sibsId: "", employeeName: "", departmentName: "", accountName: "",
  directoryStatus: "", profilePictureUrl: "",
  requestDate: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10),
  purpose: "", channel: "email", status: "requested",
  approvedDate: "", issuedDate: "", remarks: ""
});
const controlClass = "mt-1 block h-10 w-full min-w-0 rounded-xl border border-sibs-border bg-sibs-surface px-3 text-xs font-semibold text-sibs-navy outline-none focus:border-sibs-orange";
const statusLabel = value => STATUSES.find(row => row.value === value)?.label || value || "—";
const channelLabel = value => CHANNELS.find(row => row.value === value)?.label || value || "—";
function CoeStatus({ value }) {
  const colors = {
    issued: "border-emerald-200 bg-emerald-50 text-emerald-800",
    approved: "border-emerald-200 bg-emerald-50 text-emerald-800",
    processing: "border-sky-200 bg-sky-50 text-sky-800",
    requested: "border-amber-200 bg-amber-50 text-amber-800",
    declined: "border-rose-200 bg-rose-50 text-rose-800",
    cancelled: "border-slate-200 bg-slate-50 text-slate-700"
  };
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase ${colors[value] || colors.requested}`}>{statusLabel(value)}</span>;
}
const emptyList = { data: [], total: 0, page: 1, pageSize: 15, counts: {} };

function EmployeeSearch({ selected, onSelect, disabled }) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  useEffect(() => () => { generation.current += 1; }, []);

  const search = async () => {
    const q = term.trim();
    if (q.length < 2) { setError("Enter at least two characters of the name or SiBS ID."); return; }
    const request = ++generation.current;
    setLoading(true); setSearched(false); setResults([]); setError("");
    try {
      const { data } = await api.get(`${ENDPOINT}/employees/search`, { params: { q }, skipHrisCache: true });
      if (!data?.success || !Array.isArray(data.data)) throw Error("The employee directory is unavailable.");
      if (request === generation.current) {
        setResults(data.data);
        setSearched(true);
      }
    } catch (e) {
      if (request === generation.current) setError(errorText(e));
    } finally {
      if (request === generation.current) setLoading(false);
    }
  };
  const pick = person => {
    generation.current += 1;
    onSelect(person); setTerm(""); setResults([]); setError(""); setSearched(false);
  };
  return <Section title="Employee Selection" description="Search employees by name or SiBS ID. Active and inactive employees in the official directory can be selected.">
    <div className="rounded-xl border border-sibs-border bg-white p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <span className={LABEL}>Find Employee</span>
        {selected?.sibsId && <span className="rounded-full border border-sibs-border bg-sibs-surface px-2 py-1 text-[10px] font-bold text-sibs-navy">Employee selected</span>}
      </div>
      <div className="mt-2 flex min-w-0 gap-2">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sibs-muted" />
          <input type="search" value={term} onChange={e => {
            generation.current += 1;
            setTerm(e.target.value); setResults([]); setSearched(false); setError("");
          }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); search(); } }}
            autoComplete="off" disabled={disabled} placeholder="Search name or SiBS ID, then press Enter"
            aria-label="Search for an employee" className={`${controlClass} !mt-0 pl-9`} />
        </div>
        <button type="button" disabled={disabled || loading} className="sibs-btn-secondary !h-10" onClick={search}>
          <Search className="h-4 w-4" /> {loading ? "Searching…" : "Search"}
        </button>
      </div>
      <p className="mt-2 text-xs text-sibs-muted">Select the correct employee from the search results. Identity fields are read-only.</p>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
      {searched && !results.length && <p className="mt-2 text-xs text-sibs-muted">No matching employee found in the official directory.</p>}
      {!!results.length && <div className="mt-3 max-h-52 space-y-1 overflow-y-auto rounded-xl border border-sibs-border bg-sibs-surface p-1.5 sibs-scrollbar">
        {results.map(person => <button key={person.sibsId} type="button" disabled={disabled} onClick={() => pick(person)}
          className="flex w-full items-center gap-3 rounded-lg bg-white px-3 py-2 text-left hover:bg-sibs-cream-light focus-visible:outline focus-visible:outline-sibs-orange">
          <ContractEmployeeAvatar employee={person} size="sm" allowRowClick />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-bold text-sibs-navy">{person.employeeName}</span>
            <span className="block text-[11px] text-sibs-muted">
              SiBS ID: {person.sibsId} · {person.departmentName} / {person.accountName}
            </span>
          </span>
          <span className="shrink-0 rounded-full border border-sibs-border px-2 py-1 text-[10px] font-semibold text-sibs-navy">
            {person.directoryStatus === "active" ? "Active" : "Inactive"}
          </span>
        </button>)}
      </div>}
      {selected?.sibsId && <div className="mt-3 grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
        <div><span className={LABEL}>Employee SiBS ID</span>
          <div className={`${controlClass} flex items-center`}>{selected.sibsId}</div></div>
        <div><span className={LABEL}>Employee Full Name</span>
          <div className={`${controlClass} flex items-center`}>{selected.employeeName}</div></div>
      </div>}
    </div>
  </Section>;
}

function Input({ label, value, onChange, maxLength = 1000, rows = 0, required = false, placeholder = "" }) {
  return <label className={`block min-w-0 ${LABEL}`}>
    <span className="mb-1 block">{label}{required && <span className="text-sibs-orange"> *</span>}</span>
    {rows ? <textarea required={required} rows={rows} maxLength={maxLength}
      value={value || ""} onChange={e => onChange(e.target.value)} placeholder={placeholder}
      className="block w-full resize-y rounded-xl border border-sibs-border bg-sibs-surface p-3 text-xs font-semibold text-sibs-navy outline-none focus:border-sibs-orange" />
      : <input required={required} maxLength={maxLength} value={value || ""}
      onChange={e => onChange(e.target.value)} placeholder={placeholder} className={`${controlClass} !mt-0`} />}
  </label>;
}
function RequestFields({ form, set }) {
  const handleStatus = next => {
    set("status", next);
    if (!["approved", "issued"].includes(next)) {
      set("approvedDate", "");
      set("issuedDate", "");
    } else if (next !== "issued") set("issuedDate", "");
  };
  return <Section title="COE Request Information" description="Record the request, approval and issuance details reviewed by HR.">
    <div className="grid min-w-0 grid-cols-1 items-start gap-x-3 gap-y-4 sm:grid-cols-2">
      <DatePicker label="Request Date" labelClassName={LABEL} required showCalendarIcon
        value={form.requestDate} onChange={value => set("requestDate", value || "")}
        buttonClassName="h-10 rounded-xl" />
      <SelectDropdown label="Request Channel" labelClassName={LABEL} value={form.channel}
        options={CHANNELS} clearable={false} onChange={value => set("channel", value)}
        buttonClassName="h-10 rounded-xl" />
      <SelectDropdown label="Request Status" labelClassName={LABEL} value={form.status}
        options={STATUSES} clearable={false} onChange={handleStatus}
        buttonClassName="h-10 rounded-xl" />
      {["approved", "issued"].includes(form.status) &&
        <DatePicker label="Approval Date" labelClassName={LABEL} required showCalendarIcon
          value={form.approvedDate} onChange={value => set("approvedDate", value || "")}
          buttonClassName="h-10 rounded-xl" />}
      {form.status === "issued" &&
        <DatePicker label="Issuance Date" labelClassName={LABEL} required showCalendarIcon
          value={form.issuedDate} onChange={value => set("issuedDate", value || "")}
          buttonClassName="h-10 rounded-xl" />}
      <div className="sm:col-span-2">
        <Input label="Purpose / Reason for COE Request" required rows={3} maxLength={1000}
          value={form.purpose} onChange={value => set("purpose", value)}
          placeholder="Enter the purpose stated by the employee" />
      </div>
      <div className="sm:col-span-2">
        <Input label="HR Processing Notes" rows={3} maxLength={4000}
          value={form.remarks} onChange={value => set("remarks", value)}
          placeholder="Optional processing, follow-up, or delivery notes" />
      </div>
    </div>
  </Section>;
}

export default function EmployeeCoeRequestTrackerPage() {
  const [list, setList] = useState(emptyList);
  const [page, setPage] = useState(1);
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(newForm);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [certificate, setCertificate] = useState(null);
  const lock = useRef(false);
  const set = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  const refresh = () => setRevision(value => value + 1);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true); setError("");
    api.get(ENDPOINT, { params: { page, search, status: filter }, signal: controller.signal, skipHrisCache: true })
      .then(({ data }) => {
        if (!active) return;
        if (!data?.success || !Array.isArray(data.data)) throw Error("Invalid COE tracker response.");
        setList(data);
        if (data.page !== page) setPage(data.page);
      }).catch(e => {
        if (active && e.code !== "ERR_CANCELED") setError(errorText(e));
      }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [page, search, filter, revision]);

  const close = () => {
    if (lock.current) return;
    setDialog(null); setDetail(null); setEditing(false);
    setCertificate(null); setFormError("");
  };
  const openNew = () => {
    setDialog({ mode: "add" }); setForm(newForm()); setEditing(true); setDetail(null);
    setCertificate(null); setFormError(""); setNotice("");
  };
  const fetchDetail = async (id, preserveForm = false) => {
    setDetailLoading(true);
    try {
      const { data } = await api.get(`${ENDPOINT}/${id}`, { skipHrisCache: true });
      if (!data?.success || !data?.data) throw Error("COE request details are unavailable.");
      setDetail(data);
      if (!preserveForm) setForm({ ...newForm(), ...data.data, approvedDate: data.data.approvedDate || "",
        issuedDate: data.data.issuedDate || "" });
      setFormError("");
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setDetailLoading(false);
    }
  };
  const openDetails = row => {
    setDialog({ mode: "details", id: row.id }); setEditing(false);
    setForm({ ...newForm(), ...row, approvedDate: row.approvedDate || "", issuedDate: row.issuedDate || "" });
    setDetail(null); setCertificate(null); setFormError(""); setNotice("");
    fetchDetail(row.id);
  };
  const save = async () => {
    if (lock.current) return;
    if (dialog?.mode === "add" && !form.sibsId) {
      setFormError("Search and select the employee before saving the COE request."); return;
    }
    if (!form.purpose.trim() || !form.requestDate) {
      setFormError("Complete the request date and COE purpose."); return;
    }
    lock.current = true; setBusy(true); setFormError("");
    const payload = {
      sibsId: form.sibsId, requestDate: form.requestDate, purpose: form.purpose,
      channel: form.channel, status: form.status,
      approvedDate: form.approvedDate || null, issuedDate: form.issuedDate || null,
      remarks: form.remarks || ""
    };
    try {
      const response = dialog.mode === "add"
        ? await api.post(ENDPOINT, payload, { headers: WRITE_HEADERS, skipHrisCache: true })
        : await api.put(`${ENDPOINT}/${dialog.id}`, payload, { headers: WRITE_HEADERS, skipHrisCache: true });
      if (!response.data?.success) throw Error("The server did not confirm the COE request.");
      setNotice(dialog.mode === "add" ? "COE request recorded successfully." : "COE request updated successfully.");
      closeAfterSave(); refresh();
    } catch (e) { setFormError(errorText(e)); }
    finally { lock.current = false; setBusy(false); }
  };
  const closeAfterSave = () => {
    setDialog(null); setDetail(null); setEditing(false); setCertificate(null);
  };
  const uploadSigned = async () => {
    if (lock.current || !certificate || dialog?.mode !== "details") return;
    if (certificate.size > 10 * 1024 * 1024 || !certificate.name.toLowerCase().endsWith(".pdf")) {
      setFormError("Select a signed certificate PDF not exceeding 10 MB."); return;
    }
    lock.current = true; setBusy(true); setFormError("");
    try {
      const body = new FormData();
      body.append("file", certificate);
      const { data } = await api.post(`${ENDPOINT}/${dialog.id}/certificates`, body, {
        headers: { ...WRITE_HEADERS, "Content-Type": "multipart/form-data" },
        skipHrisCache: true
      });
      if (!data?.success) throw Error("The certificate was not saved.");
      setCertificate(null);
      setNotice("Signed COE PDF attached successfully.");
      await fetchDetail(dialog.id, true); refresh();
    } catch (e) { setFormError(errorText(e)); }
    finally { lock.current = false; setBusy(false); }
  };
  const download = async file => {
    if (lock.current || !dialog?.id) return;
    lock.current = true; setBusy(true); setFormError("");
    try {
      const { data } = await api.get(`${ENDPOINT}/${dialog.id}/certificates/${file.id}/download`,
        { responseType: "blob", skipHrisCache: true });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url; link.download = file.filename || "signed-coe.pdf";
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { setFormError(errorText(e)); }
    finally { lock.current = false; setBusy(false); }
  };
  const beginEdit = () => { setEditing(true); setFormError(""); };
  const cancelEdit = () => {
    setEditing(false); setFormError("");
    if (detail?.data) setForm({ ...newForm(), ...detail.data,
      approvedDate: detail.data.approvedDate || "", issuedDate: detail.data.issuedDate || "" });
  };
  const searchAction = () => { setSearch(searchDraft.trim()); setPage(1); };
  const metrics = [
    ["All Requests", null, Files, "navy"],
    ["Requested", "requested", Clock3, "amber"],
    ["Processing", "processing", ClipboardCheck, "navy"],
    ["Issued", "issued", CheckCircle2, "emerald"]
  ];
  return <>
    <Page>
      <PageHeaderHero kicker="Workspaces / Employee Records" title="COE Request Tracker"
        description="Track Certificates of Employment from employee request through approval, issuance, and document record-keeping."
        actions={<>
          <button type="button" className="sibs-btn-icon" onClick={refresh} title="Refresh requests" aria-label="Refresh requests" disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button type="button" className="sibs-btn-primary" onClick={openNew}>
            <Plus className="h-4 w-4" /> Add COE Request
          </button>
        </>} />
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      <MetricGrid columns={4}>
        {metrics.map(([label, key, Icon, tone]) => loading
          ? <MetricCardSkeleton key={label} label={label} />
          : <MetricCard key={label} label={label} icon={Icon} tone={tone}
              value={key ? Number(list.counts?.[key] || 0) : Object.values(list.counts || {}).reduce((sum, n) => sum + Number(n || 0), 0)} />)}
      </MetricGrid>
      <section className="sibs-page-card-in sibs-card flex grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
        <div className="border-b border-sibs-border p-4 sm:p-5">
          <h2 className="font-heading text-sm font-bold text-sibs-navy">Employee COE Requests</h2>
          <p className="mt-1 text-xs text-sibs-muted">HR-restricted request log. Signed certificates remain linked to their individual requests.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-[2fr_1fr]">
            <SearchInput label="Search" labelClassName={LABEL} value={searchDraft}
              onChange={setSearchDraft} onSearch={searchAction} placeholder="Search employee, SiBS ID, or stated purpose" />
            <SelectDropdown label="Status" labelClassName={LABEL} value={filter}
              options={[{ value: "", label: "All Statuses" }, ...STATUSES]}
              onChange={value => { setFilter(value); setPage(1); }} clearable={false} />
          </div>
          <SearchSubmitButton onSearch={searchAction} className="mt-3" />
        </div>
        <div className="min-h-0 flex-1 p-4 sm:p-5">
          <div className="overflow-hidden rounded-xl border border-sibs-border">
            <ResponsiveTableShell desktopContent={<div className="max-h-[520px] overflow-auto sibs-scrollbar">
              <table className="w-full min-w-[900px] text-left">
                <thead className="sticky top-0 z-10 bg-sibs-surface">
                  <tr>{["Employee", "Request Date", "COE Purpose", "Approval / Issuance", "Status", "Certificate"].map(column =>
                    <th key={column} className="border-b border-sibs-border px-3 py-3 sibs-text-micro font-extrabold uppercase text-sibs-muted">{column}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-sibs-border">
                  {loading ? <TableSkeletonRows count={10} columns={6} />
                    : !list.data.length ? <TableEmptyRow colSpan={6} title="No COE requests found" />
                    : list.data.map(row => <tr key={row.id} role="button" tabIndex={0}
                      onClick={() => openDetails(row)}
                      onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openDetails(row); } }}
                      className="cursor-pointer hover:bg-sibs-cream-light focus-visible:outline focus-visible:outline-sibs-orange">
                      <td className="px-3 py-3"><div className="flex items-center gap-2">
                        <ContractEmployeeAvatar employee={row} size="sm" allowRowClick />
                        <span className="min-w-0"><strong className="block text-xs text-sibs-navy">{row.employeeName}</strong>
                          <span className="text-xs text-sibs-muted">SiBS ID: {row.sibsId} · {row.directoryStatus === "active" ? "Active" : "Inactive"}</span></span>
                      </div></td>
                      <td className="px-3 py-3 text-xs">{dateLabel(row.requestDate)}</td>
                      <td className="max-w-64 px-3 py-3 text-xs">{row.purpose}</td>
                      <td className="px-3 py-3 text-xs"><span className="block">Approved: {dateLabel(row.approvedDate)}</span>
                        <span className="block text-sibs-muted">Issued: {dateLabel(row.issuedDate)}</span></td>
                      <td className="px-3 py-3"><CoeStatus value={row.status} /></td>
                      <td className="px-3 py-3 text-xs">{Number(row.certificateCount) ? `${row.certificateCount} PDF(s)` : "None attached"}</td>
                    </tr>)}
                </tbody>
              </table>
            </div>} mobileContent={<div className="space-y-3 p-3">
              {loading ? <DataCard.Skeleton count={3} lines={3} />
                : !list.data.length ? <DataCard.Empty title="No COE requests found" />
                : list.data.map(row => <button key={row.id} type="button" onClick={() => openDetails(row)} className="w-full text-left">
                  <DataCard>
                    <DataCard.Header title={row.employeeName} subtitle={`SiBS ID: ${row.sibsId}`} badge={<CoeStatus value={row.status} />} />
                    <DataCard.ContextRow><span>{dateLabel(row.requestDate)}</span><span>{Number(row.certificateCount) ? "Certificate attached" : "No certificate"}</span></DataCard.ContextRow>
                    <p className="mt-2 text-xs text-sibs-muted">{row.purpose}</p>
                  </DataCard>
                </button>)}
            </div>} />
          </div>
        </div>
        <div className="px-4 pb-4">
          <TablePagination currentPage={list.page || page} totalPages={Math.max(1, Math.ceil(list.total / list.pageSize))}
            totalRecords={list.total} loadedCount={list.data.length} pageSize={list.pageSize}
            recordLabel="requests" loading={loading} onPageChange={setPage} />
        </div>
      </section>
    </Page>

    <ModalShell open={!!dialog} onClose={close} closeDisabled={busy} closeOnBackdrop={false} autoDetectDirty={false}
      title={dialog?.mode === "add" ? "Add COE Request" : "COE Request Details"}
      subtitle="Confidential employee records, approvals, issuance dates, and signed certificates."
      icon={FileCheck2} maxWidth="max-w-5xl" bodyClassName="bg-sibs-surface p-4 sm:p-5"
      footer={<>
        <button type="button" disabled={busy} className="sibs-btn-secondary"
          onClick={editing && dialog?.mode === "details" ? cancelEdit : close}>{editing && dialog?.mode === "details" ? "Cancel" : "Close"}</button>
        {dialog?.mode === "details" && !editing &&
          <button type="button" disabled={busy || detailLoading || !detail} className="sibs-btn-primary" onClick={beginEdit}>
            <Pencil className="h-4 w-4" /> Edit Request
          </button>}
        {editing && <button type="button" disabled={busy || detailLoading} className="sibs-btn-primary" onClick={save}>
          <Save className="h-4 w-4" /> {busy ? "Saving…" : dialog?.mode === "add" ? "Create COE Request" : "Save Changes"}
        </button>}
      </>}>
      <div className="space-y-4">
        {formError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">{formError}</div>}
        {detailLoading && <p role="status" className="text-xs text-sibs-muted">Loading request details…</p>}
        {dialog?.mode === "add" && <EmployeeSearch selected={form.sibsId ? form : null} disabled={busy}
          onSelect={person => setForm(previous => ({ ...previous, ...person }))} />}
        {dialog?.mode === "details" && <section className="sibs-card flex items-center gap-3 rounded-2xl border border-sibs-border bg-white p-4">
          <ContractEmployeeAvatar employee={form} allowRowClick />
          <div className="min-w-0 flex-1">
            <h3 className="font-heading text-sm font-bold text-sibs-navy">{form.employeeName || "—"}</h3>
            <p className="text-xs text-sibs-muted">SiBS ID: {form.sibsId} · {form.departmentName} / {form.accountName} · {form.directoryStatus === "active" ? "Active" : "Inactive"}</p>
          </div>
          <CoeStatus value={form.status} />
        </section>}
        {editing ? <RequestFields form={form} set={set} /> :
          <Section title="COE Request Information" description="HR-confirmed employee request, processing details, and dates.">
            <div className="grid gap-4 sm:grid-cols-3">
              <Detail label="Request Date">{dateLabel(form.requestDate)}</Detail>
              <Detail label="Request Channel">{channelLabel(form.channel)}</Detail>
              <Detail label="Status">{statusLabel(form.status)}</Detail>
              <Detail label="Approval Date">{dateLabel(form.approvedDate)}</Detail>
              <Detail label="Issuance Date">{dateLabel(form.issuedDate)}</Detail>
              <Detail label="Last Updated">{timestampLabel(form.updatedAt)}</Detail>
              <div className="sm:col-span-3"><Detail label="COE Purpose">{form.purpose}</Detail></div>
              <div className="sm:col-span-3"><Detail label="HR Processing Notes">{form.remarks || "—"}</Detail></div>
            </div>
          </Section>}
        {dialog?.mode === "details" && !editing && <Section title="Approved / Signed COE Documents"
          description="Upload approved signed PDFs here. Blank COE formats belong in the separate COE Formats library.">
          <div className="space-y-3">
            {detail?.files?.length ? detail.files.map(file =>
              <div key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sibs-border bg-sibs-surface p-3">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-5 w-5 text-sibs-orange" />
                  <span><strong className="block break-all text-xs text-sibs-navy">{file.filename}</strong>
                    <span className="text-[11px] text-sibs-muted">{(Number(file.sizeBytes) / 1024).toFixed(1)} KB · Uploaded {timestampLabel(file.uploadedAt)} · SiBS ID: {file.uploadedBy}</span></span>
                </div>
                <button type="button" disabled={busy} className="sibs-btn-secondary" onClick={() => download(file)}>
                  <Download className="h-4 w-4" /> Download
                </button>
              </div>) : <p className="text-xs text-sibs-muted">No signed COE PDFs have been attached to this request.</p>}
            {["approved", "issued"].includes(form.status) &&
              <div className="rounded-xl border border-sibs-border bg-white p-3">
                <label className={`block ${LABEL}`}>Attach signed / approved PDF (maximum 10 MB)
                  <input key={certificate?.name || "empty"} type="file" accept=".pdf,application/pdf"
                    className="mt-2 block w-full text-xs" disabled={busy}
                    onChange={e => setCertificate(e.target.files?.[0] || null)} />
                </label>
                <div className="mt-3 flex justify-end">
                  <button type="button" disabled={busy || !certificate} className="sibs-btn-primary" onClick={uploadSigned}>
                    <FilePlus2 className="h-4 w-4" /> {busy ? "Uploading…" : "Upload Signed COE"}
                  </button>
                </div>
              </div>}
          </div>
        </Section>}
        {dialog?.mode === "details" && !editing &&
          <Section title="Processing History" description="HR actions are recorded with the responsible SiBS ID.">
            {detail?.audit?.length
              ? <div className="space-y-2">{detail.audit.map(entry =>
                <div key={entry.id} className="rounded-xl border border-sibs-border bg-sibs-surface p-3 text-xs">
                  <strong className="text-sibs-navy">{entry.action === "created" ? "Request created" :
                    entry.action === "certificate-uploaded" ? "Signed COE uploaded" : "Request updated"}</strong>
                  <p className="mt-1 text-sibs-muted">{entry.details}</p>
                  <p className="mt-1 text-[11px] text-sibs-muted">{timestampLabel(entry.changedAt)} · SiBS ID: {entry.changedBy}
                    {entry.previousStatus && entry.previousStatus !== entry.newStatus &&
                      ` · ${statusLabel(entry.previousStatus)} → ${statusLabel(entry.newStatus)}`}
                  </p>
                </div>)}</div>
              : <p className="text-xs text-sibs-muted">No processing history available.</p>}
          </Section>}
      </div>
    </ModalShell>
  </>;
}

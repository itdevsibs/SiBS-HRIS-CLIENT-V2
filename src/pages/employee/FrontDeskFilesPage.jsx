import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle, Archive, CheckCircle2, Download, Eye, FileImage, FileSpreadsheet, FileText, FileType, FolderOpen,
  Loader2, Pencil, Plus, Presentation, RefreshCw, Search, ShieldCheck, UploadCloud,
} from "lucide-react";
import Header from "@/components/layout/Header";
import SiBSDataLoader from "@/components/ui/SiBSDataLoader";
import StatusModal from "@/components/modals/StatusModal";
import {
  DataCard, MetricCard, MetricCardSkeleton, MetricGrid, ModalShell,
  PageHeaderHero, ResponsiveTableShell, SearchInput, SearchSubmitButton,
  SelectDropdown, TableEmptyRow, TablePagination, TableSkeletonRows,
} from "@/components/ui";
import api from "@/lib/axios/api-template";

const ENDPOINT = "/api/hr-master-folder";
const PREFIX = "Front Desk Files / ";
const HEADERS = { "X-HR-Master-Request": "1" };
const SECTIONS = [
  { value: "", label: "All Document Types" },
  { value: "ER Materials", label: "Employee Relations (ER)" },
  { value: "Exit Clearance", label: "Exit Clearance" },
  { value: "CHWCP Forms", label: "CHWCP Forms" },
  { value: "NHO Files", label: "New Hire Orientation (NHO)" },
  { value: "Other", label: "Other Front Desk Files" },
];
const LABEL_CLASS = "sibs-text-micro font-extrabold tracking-normal text-sibs-navy";
const maxBytes = 10 * 1024 * 1024;
const allowedExtensions = /\.(pdf|doc|docx|xlsx|pptx|csv|txt|png|jpe?g|webp)$/i;
// Display downloaded content only in trusted, browser-supported formats.
// Unsupported Office formats keep the authenticated Download action available.
const INLINE_PREVIEW_TYPES = {
  pdf: { kind: "pdf", mime: "application/pdf" },
  png: { kind: "image", mime: "image/png" },
  jpg: { kind: "image", mime: "image/jpeg" },
  jpeg: { kind: "image", mime: "image/jpeg" },
  webp: { kind: "image", mime: "image/webp" },
  txt: { kind: "text", mime: "text/plain;charset=utf-8" },
  csv: { kind: "text", mime: "text/plain;charset=utf-8" },
};
const fileExtension = filename => String(filename || "").split(".").pop().toLowerCase();
const initial = { data: [], total: 0, page: 1, pageSize: 15, canManage: false };
const emptyForm = { section: "ER Materials", title: "", description: "", file: null };
const errorText = e => e?.response?.data?.message || e?.message || "Unable to complete the request.";
const fullTitle = form => `${PREFIX}${form.section} / ${form.title.trim()}`;
const parseTitle = title => {
  const value = String(title || "");
  const suffix = value.startsWith(PREFIX) ? value.slice(PREFIX.length) : value;
  const slash = suffix.indexOf(" / ");
  return slash >= 0
    ? { section: suffix.slice(0, slash), title: suffix.slice(slash + 3) }
    : { section: "Other", title: suffix };
};
// Show the recorded updater ID alongside the employee directory name.
// Names come from the authenticated API response, never from hard-coded UI values.
const displayUpdatedBy = row => {
  const sibsId = String(row?.updated_by ?? "").trim();
  if (!sibsId) return "—";
  if (!/^\d{1,20}$/.test(sibsId)) return sibsId;
  const fullName = String(row?.updated_by_name ?? "").trim();
  return `SiBS ID: ${sibsId}${fullName ? ` - ${fullName.toLocaleUpperCase("en-US")}` : ""}`;
};
const displayDate = raw => {
  if (!raw) return "—";
  const date = new Date(String(raw).replace(" ", "T"));
  return Number.isNaN(date.getTime()) ? "—" :
    new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric" }).format(date);
};

// Match the selected file to a recognizable document-type icon.
// These are display-only; file type and size are still validated on upload.
const FILE_ICON_STYLES = {
  pdf: { Icon: FileText, label: "PDF", className: "border-rose-200 bg-rose-50 text-rose-700" },
  doc: { Icon: FileType, label: "DOC", className: "border-blue-200 bg-blue-50 text-blue-700" },
  docx: { Icon: FileType, label: "DOCX", className: "border-blue-200 bg-blue-50 text-blue-700" },
  xlsx: { Icon: FileSpreadsheet, label: "XLSX", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  pptx: { Icon: Presentation, label: "PPTX", className: "border-orange-200 bg-orange-50 text-orange-700" },
  csv: { Icon: FileSpreadsheet, label: "CSV", className: "border-teal-200 bg-teal-50 text-teal-700" },
  txt: { Icon: FileText, label: "TXT", className: "border-slate-200 bg-slate-50 text-slate-700" },
  png: { Icon: FileImage, label: "PNG", className: "border-violet-200 bg-violet-50 text-violet-700" },
  jpg: { Icon: FileImage, label: "JPG", className: "border-violet-200 bg-violet-50 text-violet-700" },
  jpeg: { Icon: FileImage, label: "JPEG", className: "border-violet-200 bg-violet-50 text-violet-700" },
  webp: { Icon: FileImage, label: "WEBP", className: "border-violet-200 bg-violet-50 text-violet-700" },
};

function SelectedFileIcon({ file, filename, compact = false }) {
  const name = filename || file?.name;
  if (!name) {
    return <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-sibs-border bg-sibs-surface text-sibs-navy">
      <UploadCloud aria-hidden="true" className="h-5 w-5" />
    </span>;
  }
  const extension = String(name).split(".").pop().toLowerCase();
  const config = FILE_ICON_STYLES[extension] || {
    Icon: FileText, label: "FILE", className: "border-slate-200 bg-slate-50 text-slate-700",
  };
  const Icon = config.Icon;
  return <span title={`${config.label} document`} className={`relative flex shrink-0 flex-col items-center justify-center rounded-lg border ${compact ? "h-9 w-9" : "h-11 w-11"} ${config.className}`}>
    <Icon aria-hidden="true" className={compact ? "h-4 w-4" : "h-[19px] w-[19px]"} />
    <span className="mt-0.5 text-[9px] font-black leading-none tracking-tight">{config.label}</span>
  </span>;
}

function FileAvailability({ status }) {
  if (status === "saved") {
    return <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 sibs-text-micro font-extrabold text-emerald-700">
      <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />Saved
    </span>;
  }
  if (status === "missing") {
    return <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 sibs-text-micro font-extrabold text-rose-700">
      <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />File Missing
    </span>;
  }
  return <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 sibs-text-micro font-extrabold text-slate-600">Not Verified</span>;
}

export default function FrontDeskFilesPage() {
  const [result, setResult] = useState(initial);
  const [page, setPage] = useState(1);
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");
  const [section, setSection] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState({ state: "idle" });
  const fileRef = useRef(null);

  useEffect(() => {
    let live = true;
    const abort = new AbortController();
    setLoading(true);
    setError("");
    api.get(ENDPOINT, {
      params: { scope: "front-desk", section, search, status: "active", page },
      signal: abort.signal, skipHrisCache: true,
    }).then(({ data }) => {
      if (!live) return;
      if (!data?.success || !Array.isArray(data.data)) throw new Error("The document library returned invalid data.");
      setResult(data);
      if (data.page !== page) setPage(data.page);
    }).catch(e => {
      if (live && e?.code !== "ERR_CANCELED") setError(errorText(e));
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; abort.abort(); };
  }, [search, section, page, revision]);

  // Reuse the authenticated, integrity-checked document download endpoint for viewing.
  // The temporary browser URL is revoked whenever the preview closes or changes.
  useEffect(() => {
    if (dialog?.mode !== "preview" || !dialog.row?.id) return;
    const config = INLINE_PREVIEW_TYPES[fileExtension(dialog.row.filename)];
    if (!config) {
      setPreview({ state: "unsupported" });
      return;
    }
    let active = true;
    let objectUrl = null;
    const controller = new AbortController();
    setPreview({ state: "loading" });
    const load = async () => {
      try {
        const response = await api.get(`${ENDPOINT}/${encodeURIComponent(dialog.row.id)}/download`, {
          responseType: "blob", skipHrisCache: true, signal: controller.signal,
        });
        if (!active) return;
        const blob = new Blob([response.data], { type: config.mime });
        if (config.kind === "text") {
          if (blob.size > 1024 * 1024) {
            setPreview({ state: "unsupported", reason: "This text file is too large to preview safely. Download it to view the full content." });
            return;
          }
          const text = await blob.text();
          if (active) setPreview({ state: "ready", kind: "text", text });
        } else {
          objectUrl = URL.createObjectURL(blob);
          setPreview({ state: "ready", kind: config.kind, url: objectUrl });
        }
      } catch (error) {
        if (active && error?.code !== "ERR_CANCELED") {
          setPreview({ state: "error", message: errorText(error) });
        }
      }
    };
    load();
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [dialog?.mode, dialog?.row?.id, dialog?.row?.filename]);

  const submitSearch = () => { setSearch(draftSearch.trim()); setPage(1); };
  const open = (mode, row = null) => {
    setModalError("");
    setForm(row
      ? { ...parseTitle(row.title), description: row.description || "", file: null }
      : emptyForm);
    setDialog({ mode, row });
  };
  const close = () => {
    if (busy) return;
    setDialog(null);
    setModalError("");
  };
  const editField = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  const download = async row => {
    if (!row?.id) return;
    setBusy(true);
    setModalError("");
    try {
      const response = await api.get(`${ENDPOINT}/${encodeURIComponent(row.id)}/download`,
        { responseType: "blob", skipHrisCache: true });
      const blob = new Blob([response.data], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = String(row.filename || "front-desk-document").split(/[\\/]/).pop();
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setModalError(errorText(e));
    } finally { setBusy(false); }
  };
  const save = async () => {
    if (busy || !dialog) return;
    if (!form.section || !form.title.trim()) { setModalError("Select a document type and enter a document title."); return; }
    if (fullTitle(form).length > 180) { setModalError("Document title is too long."); return; }
    if ((form.description || "").length > 1000) { setModalError("Description must be 1,000 characters or less."); return; }
    if (dialog.mode === "add" && (!form.file || !form.file.size)) { setModalError("Select a document to upload."); return; }
    if (dialog.mode === "add" && (form.file.size > maxBytes || !allowedExtensions.test(form.file.name))) {
      setModalError("Select a supported document up to 10 MB."); return;
    }
    setBusy(true);
    setModalError("");
    setNotice("");
    try {
      if (dialog.mode === "add") {
        const body = new FormData();
        body.append("category", "employee-records");
        body.append("title", fullTitle(form));
        body.append("description", form.description.trim());
        body.append("file", form.file);
        // The shared API client defaults to application/json. Multer only receives the
        // file when this request is sent as multipart/form-data.
        const response = await api.post(ENDPOINT, body, {
          headers: { ...HEADERS, "Content-Type": "multipart/form-data" },
        });
        if (response.data?.success !== true || !response.data.id) throw new Error("The server did not confirm that the document was saved.");
        // Upload success is confirmed inside the modal, not in a page-level banner.
        // Keep the dialog open until the user selects Done.
        setDialog({
          mode: "saved",
          saved: {
            id: String(response.data.id),
            filename: form.file.name,
            title: form.title.trim(),
            size: form.file.size,
          },
        });
        // Newly created files should be visible in the refreshed library.
        setSection("");
        setSearch("");
        setDraftSearch("");
      } else {
        await api.put(`${ENDPOINT}/${encodeURIComponent(dialog.row.id)}`, {
          category: "employee-records",
          title: fullTitle(form),
          description: form.description.trim(),
        }, { headers: HEADERS });
        setNotice("Document details updated successfully.");
        setDialog(null);
      }
      setPage(1);
      setRevision(n => n + 1);
    } catch (e) {
      setModalError(`Save failed: ${errorText(e)}`);
    } finally { setBusy(false); }
  };
  const archive = async () => {
    if (busy || !dialog?.row) return;
    setBusy(true);
    setModalError("");
    try {
      await api.post(`${ENDPOINT}/${encodeURIComponent(dialog.row.id)}/archive`, {}, { headers: HEADERS });
      setNotice("Document archived successfully.");
      setDialog(null);
      setPage(1);
      setRevision(n => n + 1);
    } catch (e) {
      setModalError(errorText(e));
    } finally { setBusy(false); }
  };
  const documents = result.data || [];
  const pages = Math.max(1, Math.ceil(Number(result.total || 0) / 15));

  return <div className="sibs-dashboard-shell">
    <div className="shrink-0"><Header /></div>
    <main className="sibs-dashboard-main-wide">
      <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-5 sm:gap-6">
        <PageHeaderHero kicker="Workspaces / Employee Records" title="Front Desk Files"
          description="Reusable HR forms, templates, and printable documents for the Davao Site Front Desk."
          actions={<div className="flex items-center gap-2">
            <button type="button" className="sibs-btn-icon" aria-label="Refresh documents" onClick={() => setRevision(n => n + 1)}><RefreshCw className="h-4 w-4" /></button>
            {result.canManage && <button type="button" className="sibs-btn-primary" onClick={() => open("add")}><Plus className="h-4 w-4" /> Add Document</button>}
          </div>} />
        {notice && <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">
          <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />{notice}
        </p>}
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <MetricGrid columns={3} className="w-full">
          {[
            ["Documents", result.total, FolderOpen, "navy", "Matching active Front Desk files"],
            ["Selected Type", section ? SECTIONS.find(opt => opt.value === section)?.label : "All Types", FileText, "navy", "Employee Relations, Clearance, CHWCP, NHO, and others"],
            ["Shared Library", "SiBS Master Folder", ShieldCheck, "emerald", "Existing HR file storage and access controls"],
          ].map(([label, value, icon, tone, description]) => loading ? <MetricCardSkeleton label={label} key={label} /> :
            <MetricCard key={label} label={label} value={value} icon={icon} tone={tone} description={description} />)}
        </MetricGrid>
        <section className="sibs-page-card-in sibs-card flex min-h-0 grow flex-col rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
          <div className="border-b border-sibs-border p-4 sm:p-5 2xl:p-6">
            <h3 className="font-heading text-sm font-bold tracking-tight text-sibs-navy 2xl:text-base">Front Desk Document Library</h3>
            <p className="mt-1 sibs-text-xs text-sibs-muted">Original Google Drive files have not been imported. Upload approved documents to make them available in HRIS.</p>
            <div className="mt-4 flex flex-col gap-3 xl:flex-row xl:items-end">
              <div className="min-w-0 flex-1">
                <SearchInput label="Search" labelClassName={LABEL_CLASS} value={draftSearch}
                  onChange={setDraftSearch} onSearch={submitSearch} showMobileSearch={false}
                  placeholder="Search document title, file name, or description, then press Enter" />
              </div>
              <div className="w-full xl:w-[260px]">
                <SelectDropdown label="Document Type" labelClassName={LABEL_CLASS}
                  className="sibs-employee-directory-filter" value={section} options={SECTIONS}
                  onChange={value => { setSection(value); setPage(1); }} clearable={false} searchable />
              </div>
            </div>
            <SearchSubmitButton onSearch={submitSearch} className="mt-4" />
          </div>
          <div className="min-h-0 flex-1 p-4 sm:p-5 2xl:p-6">
            <div className="overflow-hidden rounded-xl border border-sibs-border bg-white">
              <ResponsiveTableShell
                desktopContent={<div className="max-h-[520px] overflow-auto sibs-scrollbar 2xl:max-h-[680px]">
                  <table className="w-full min-w-[1160px] table-fixed border-collapse text-left">
                    <thead className="sticky top-0 z-10 bg-sibs-surface">
                      <tr className="border-b border-sibs-border">
                        {["Document Title", "Document Type", "File", "File Status", "Updated By", "Updated Date"].map((name, i) =>
                          <th key={name} scope="col" style={{ width: ["19%", "15%", "21%", "11%", "24%", "10%"][i] }}
                            className="px-4 py-3 sibs-text-micro font-extrabold uppercase tracking-wider text-sibs-muted">{name}</th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sibs-border">
                      {loading ? <TableSkeletonRows columns={6} count={15} /> :
                        !documents.length ? <TableEmptyRow colSpan={6} title="No Front Desk files found" /> :
                          documents.map(row => <tr key={row.id} tabIndex={0} role="button"
                            aria-label={`Open ${parseTitle(row.title).title} details`}
                            onClick={() => open("details", row)}
                            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open("details", row); } }}
                            className="cursor-pointer hover:bg-sibs-cream-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange">
                            <td className="px-4 py-3 sibs-text-xs font-extrabold text-sibs-navy">{parseTitle(row.title).title}</td>
                            <td className="px-4 py-3 sibs-text-xs">{SECTIONS.find(option => option.value === parseTitle(row.title).section)?.label || parseTitle(row.title).section}</td>
                            <td className="px-4 py-3 sibs-text-xs text-sibs-muted">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <SelectedFileIcon filename={row.filename} compact />
                                <span className="min-w-0 break-all">{row.filename || "—"}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3"><FileAvailability status={row.file_status} /></td>
                            <td className="px-4 py-3 sibs-text-xs font-semibold text-sibs-navy"><span className="break-words">{displayUpdatedBy(row)}</span></td>
                            <td className="px-4 py-3 sibs-text-xs">{displayDate(row.updated_at)}</td>
                          </tr>)}
                    </tbody>
                  </table>
                </div>}
                mobileContent={<div className="space-y-3 p-3.5 sm:p-4">
                  {loading ? <DataCard.Skeleton count={5} lines={3} /> :
                    !documents.length ? <DataCard.Empty title="No Front Desk files found" /> :
                      documents.map(row => <button key={row.id} type="button" className="block w-full text-left" onClick={() => open("details", row)}>
                        <DataCard>
                          <DataCard.Header avatar={<SelectedFileIcon filename={row.filename} compact />}
                            title={parseTitle(row.title).title} subtitle={parseTitle(row.title).section} />
                          <DataCard.ContextRow><span className="min-w-0 break-all">{row.filename}</span><FileAvailability status={row.file_status} /></DataCard.ContextRow>
                          <DataCard.ContextRow><span>Updated</span><span>{displayDate(row.updated_at)}</span></DataCard.ContextRow>
                          <DataCard.ContextRow><span>Updated By</span><span className="break-words text-right">{displayUpdatedBy(row)}</span></DataCard.ContextRow>
                        </DataCard>
                      </button>)}
                </div>}
              />
            </div>
          </div>
          <div className="shrink-0 px-4 pb-4 sm:px-5 sm:pb-5">
            <TablePagination currentPage={result.page || page} totalPages={pages}
              totalRecords={result.total || 0} loadedCount={documents.length}
              pageSize={15} recordLabel="documents" onPageChange={setPage} loading={loading} />
          </div>
        </section>
      </div>
    </main>

    <ModalShell open={!!dialog && dialog.mode !== "saved"} onClose={close} closeDisabled={busy}
      autoDetectDirty={false}
      title={dialog?.mode === "preview" ? "View Front Desk Document" : dialog?.mode === "add" ? "Add Front Desk Document" :
          dialog?.mode === "edit" ? "Edit Front Desk Document" :
            dialog?.mode === "archive" ? "Archive Front Desk Document" : "Front Desk Document Details"}
      subtitle="Centralized reusable HR forms and templates."
      icon={FolderOpen} maxWidth={dialog?.mode === "preview" ? "max-w-6xl" : "max-w-2xl"}
      bodyClassName="bg-sibs-surface p-4 sm:p-5"
      footer={<>
        {dialog?.mode === "preview" ? <>
          <button className="sibs-btn-secondary" type="button" onClick={() => open("details", dialog.row)} disabled={busy}>Back to Details</button>
          <button className="sibs-btn-primary" type="button" disabled={busy || dialog.row?.file_status === "missing"}
            onClick={() => download(dialog.row)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download
          </button>
        </> : <>
        <button className="sibs-btn-secondary" type="button" onClick={close} disabled={busy}>Close</button>
        {dialog?.mode === "details" ? <>
          <button className="sibs-btn-primary" type="button" disabled={busy || dialog.row?.file_status === "missing"}
            onClick={() => { setPreview({ state: "loading" }); setDialog({ mode: "preview", row: dialog.row }); }}>
            <Eye className="h-4 w-4" /> View File
          </button>
          <button className="sibs-btn-secondary" type="button" disabled={busy || dialog.row?.file_status === "missing"} onClick={() => download(dialog.row)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download
          </button>
          {result.canManage && <button className="sibs-btn-secondary" type="button" onClick={() => open("edit", dialog.row)}><Pencil className="h-4 w-4" /> Edit</button>}
          {result.canManage && <button className="sibs-btn-secondary" type="button" onClick={() => open("archive", dialog.row)}><Archive className="h-4 w-4" /> Archive</button>}
        </> : dialog?.mode === "archive" ?
          <button className="sibs-btn-primary" type="button" disabled={busy} onClick={archive}>{busy ? "Archiving…" : "Confirm Archive"}</button> :
          <button className="sibs-btn-primary" type="button" disabled={busy} onClick={save}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
            {busy ? "Saving…" : dialog?.mode === "add" ? "Add Document" : "Save Changes"}
          </button>}
        </>}
      </>}
    >
      {dialog && (busy && ["add", "edit"].includes(dialog.mode) ? (
        <div aria-busy="true" className="sibs-card flex min-h-[280px] items-center justify-center rounded-2xl border border-sibs-border bg-white p-5 sm:min-h-[340px]">
          <SiBSDataLoader
            title={dialog.mode === "add" ? "Saving document…" : "Saving document changes…"}
            description={dialog.mode === "add" ? "Uploading your file to the SiBS Master Folder." : "Updating the document information."}
            note="Please keep this window open until the request finishes."
          />
        </div>
      ) : <div className="space-y-4">
        {modalError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{modalError}</p>}
        {dialog.mode === "preview" ? <div className="sibs-card space-y-4 rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
          <div className="flex min-w-0 items-center gap-3 border-b border-sibs-border pb-4">
            <SelectedFileIcon filename={dialog.row.filename} />
            <div className="min-w-0 flex-1">
              <p className="break-all text-sm font-bold text-sibs-navy">{dialog.row.filename}</p>
              <p className="mt-1 sibs-text-xs text-sibs-muted">{parseTitle(dialog.row.title).title}</p>
            </div>
            <FileAvailability status={dialog.row.file_status} />
          </div>
          {preview.state === "loading" && <div className="flex min-h-[340px] items-center justify-center" aria-busy="true">
            <SiBSDataLoader title="Opening document…" description="Retrieving the document securely for preview." />
          </div>}
          {preview.state === "error" && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">Unable to preview this file: {preview.message}</p>}
          {preview.state === "unsupported" && <div className="rounded-xl border border-sibs-border bg-sibs-surface p-5 text-center text-sm text-sibs-navy">
            <FileText className="mx-auto mb-3 h-9 w-9 text-sibs-muted" />
            {preview.reason || "This file type cannot be previewed in the browser. Use Download to open it in a compatible application."}
          </div>}
          {preview.state === "ready" && preview.kind === "pdf" && <iframe title={`Preview of ${dialog.row.filename}`}
            src={preview.url} className="h-[65vh] min-h-[340px] w-full rounded-lg border border-sibs-border" />}
          {preview.state === "ready" && preview.kind === "pdf" && <p className="sibs-text-xs text-sibs-muted">If your browser cannot display PDF files, use Download to open the document.</p>}
          {preview.state === "ready" && preview.kind === "image" && <div className="flex min-h-[250px] items-center justify-center rounded-lg bg-sibs-surface p-3">
            <img src={preview.url} alt={`Preview of ${dialog.row.filename}`} className="max-h-[65vh] max-w-full object-contain" />
          </div>}
          {preview.state === "ready" && preview.kind === "text" && <pre className="max-h-[65vh] min-h-[200px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-sibs-border bg-sibs-surface p-4 text-xs text-sibs-navy">{preview.text}</pre>}
        </div> : dialog.mode === "details" ? <div className="sibs-card rounded-2xl border border-sibs-border bg-white p-5">
          <h3 className="font-heading text-lg font-bold text-sibs-navy">{parseTitle(dialog.row.title).title}</h3>
          <p className="mt-1 sibs-text-xs text-sibs-muted">{parseTitle(dialog.row.title).section}</p>
          <div className="mt-4 grid gap-3 border-t border-sibs-border pt-4 sm:grid-cols-2">
            <div><div className={LABEL_CLASS}>File Name</div>
              <div className="mt-1 flex items-center gap-2.5"><SelectedFileIcon filename={dialog.row.filename} compact /><p className="min-w-0 break-all text-sm">{dialog.row.filename}</p></div>
            </div>
            <div><div className={LABEL_CLASS}>File Status</div><div className="mt-2"><FileAvailability status={dialog.row.file_status} /></div></div>
            <div><div className={LABEL_CLASS}>Updated Date</div><p className="mt-1 text-sm font-bold">{displayDate(dialog.row.updated_at)}</p></div>
            <div><div className={LABEL_CLASS}>Updated By</div><p className="mt-1 text-sm font-bold">{displayUpdatedBy(dialog.row)}</p></div>
            <div><div className={LABEL_CLASS}>File Size</div><p className="mt-1 text-sm font-bold">{Math.ceil(Number(dialog.row.size_bytes || 0) / 1024)} KB</p></div>
          </div>
          {dialog.row.file_status === "missing" && <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
            The database record exists, but its stored file is unavailable. Ask an HR administrator to restore or re-upload it.
          </p>}
          {dialog.row.file_status === "saved" && <p className="mt-4 sibs-text-xs text-sibs-muted">The file is stored in the SiBS Master Folder. Its checksum is verified when downloaded.</p>}
          <div className="mt-4"><div className={LABEL_CLASS}>Description</div><p className="mt-1 whitespace-pre-wrap text-sm">{dialog.row.description || "No description provided."}</p></div>
        </div> : dialog.mode === "archive" ?
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
            Archive <strong>{parseTitle(dialog.row.title).title}</strong>? The file will no longer appear in the active Front Desk library. Authorized HR administrators can restore it from the SiBS Master Folder.
          </div> : <div className="sibs-card space-y-4 rounded-2xl border border-sibs-border bg-white p-5">
          <SelectDropdown label="Document Type" value={form.section} clearable={false}
            options={SECTIONS.filter(item => item.value)}
            onChange={value => editField("section", value)} />
          <div>
            <label className={LABEL_CLASS} htmlFor="front-desk-title">Document Title *</label>
            <input id="front-desk-title" className="sibs-input mt-2 w-full" type="text" maxLength={105}
              value={form.title} onChange={e => editField("title", e.target.value)}
              placeholder="Enter document title" />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="front-desk-description">Description</label>
            <textarea id="front-desk-description" className="sibs-input mt-2 min-h-[90px] w-full resize-y p-3"
              maxLength={1000} value={form.description}
              onChange={e => editField("description", e.target.value)}
              placeholder="Purpose, instructions, or form details" />
          </div>
          {dialog.mode === "add" && <div>
            <span id="front-desk-file-label" className={LABEL_CLASS}>Select File <span className="text-sibs-orange">*</span></span>
            <label htmlFor="front-desk-file"
              className={`mt-2 flex min-h-[64px] items-center justify-between gap-3 rounded-[10px] border bg-white px-3 py-3 transition-colors focus-within:ring-2 focus-within:ring-sibs-orange/20 sm:px-4 ${busy ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-sibs-orange hover:bg-sibs-surface"} ${form.file ? "border-sibs-orange/50" : "border-sibs-border"}`}>
              <span className="flex min-w-0 items-center gap-3">
                <SelectedFileIcon file={form.file} />
                <span className="min-w-0">
                  <span className={`block truncate text-sm font-bold ${form.file ? "text-sibs-navy" : "text-sibs-muted"}`}>
                    {form.file?.name || "No file selected"}
                  </span>
                  <span className="mt-0.5 block sibs-text-xs text-sibs-muted">
                    {form.file ? `${Math.max(1, Math.ceil(form.file.size / 1024)).toLocaleString()} KB selected` : "Choose a document from your device"}
                  </span>
                </span>
              </span>
              <span className="shrink-0 rounded-lg border border-sibs-border bg-sibs-surface px-3 py-2 sibs-text-xs font-extrabold text-sibs-navy">Browse</span>
              <input id="front-desk-file" ref={fileRef} type="file" className="sr-only"
                aria-labelledby="front-desk-file-label" disabled={busy}
                accept=".pdf,.doc,.docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp"
                onChange={e => {
                  editField("file", e.target.files?.[0] || null);
                  setModalError("");
                  e.target.value = "";
                }} />
            </label>
            <p className="mt-2 sibs-text-xs text-sibs-muted">PDF, DOC, DOCX, XLSX, PPTX, CSV, TXT, PNG, JPG, or WEBP; maximum 10 MB.</p>
          </div>}
        </div>}
      </div>)}
    </ModalShell>

    {/* Use the same success-dialog component as the other SiBS HRIS workflows. */}
    <StatusModal
      open={dialog?.mode === "saved"}
      type="success"
      title="Document Saved Successfully"
      subtitle="Front Desk Files"
      message="The document was uploaded to the SiBS Master Folder."
      onClose={close}
    >
      {dialog?.mode === "saved" && dialog.saved && (
        <div className="mt-4 space-y-3 rounded-xl border border-sibs-border bg-sibs-surface p-3.5">
          <div>
            <p className={LABEL_CLASS}>Document Title</p>
            <p className="mt-1 break-words text-sm font-extrabold text-sibs-navy">{dialog.saved.title}</p>
          </div>
          <div className="flex min-w-0 items-center gap-2.5">
            <SelectedFileIcon filename={dialog.saved.filename} compact />
            <span className="min-w-0 break-all text-xs font-semibold text-sibs-navy">{dialog.saved.filename}</span>
          </div>
          <div className="flex items-center justify-end border-t border-sibs-border pt-3">
            <FileAvailability status="saved" />
          </div>
        </div>
      )}
    </StatusModal>
  </div>;
}

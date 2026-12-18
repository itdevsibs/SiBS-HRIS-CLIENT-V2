import { useEffect, useRef, useState } from "react";
import { Archive, Download, Eye, FileImage, FileSpreadsheet, FileText, FolderOpen, LayoutGrid, List, Loader2, Pencil, Plus, Presentation, RefreshCw, RotateCcw, Search, X } from "lucide-react";
import Header from "../../components/layout/Header";
import { PageHeaderHero, Skeleton } from "@/components/ui";
import ConfirmModal from "@/components/ui/ConfirmModal";
import StatusModal from "../../components/modals/StatusModal";
import { renderNhoSpreadsheetPreview } from "../../components/modals/candidatePipeline/nhoSpreadsheetPreview";
import SelectDropdown from "@/components/ui/SelectDropdown";
import api from "../../lib/axios/api-template";
import { useUser } from "../../services/context/UserContext";

const ENDPOINT = "/api/hr-master-folder";
const WRITE_HEADERS = { "X-HR-Master-Request": "1" };
const categories = [
  ["recruitment", "Recruitment"],
  ["nho", "New Hire Orientation"],
  ["onboarding", "Employee Onboarding"],
  ["employee-records", "Employee Records — Forms & Templates"],
  ["employee-relations", "Employee Relations"],
  ["er-templates", "ER Templates"],
  ["coe-formats", "COE Formats"],
  ["timekeeping-leave", "Timekeeping & Leave"],
  ["hr-administration", "HR Administration"],
  ["policies", "Policies & Guidelines"],
  ["other", "Other HR Documents"],
].map(([value, label]) => ({ value, label }));
const categoryLabel = value => categories.find(c => c.value === value)?.label || value;
const allCategories = [{ value: "", label: "All categories" }, ...categories];
const templateRoutes = {
  screening: "/settings/recruitment/screening-forms",
  interview: "/settings/recruitment/interview-forms",
};
function templateHref(row) {
  if (row.source !== "screening") return templateRoutes[row.source];
  const formId = String(row.id || "").match(/^screening:([1-9]\d{0,18})$/)?.[1];
  const position = String(row.source_position_id || "").trim();
  const formKey = String(row.source_form_key || "").trim();
  if (!formId || !position || !formKey) return null;
  const params = new URLSearchParams({ masterFormId: formId, masterPosition: position, masterFormKey: formKey });
  return `${templateRoutes.screening}?${params.toString()}`;
}
const isTemplate = row => Object.prototype.hasOwnProperty.call(templateRoutes, row.source);
const isLinked = row => row.source === "jd" || row.source === "orientation" || isTemplate(row);
const emptyForm = { title: "", category: "", description: "" };
const emptyList = { data: [], total: 0, page: 1, pageSize: 20, categoryCounts: null, canManage: false, sourceWarnings: [] };
const accept = ".pdf,.doc,.docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp";
function readableSize(value) {
  if (value == null) return "Digital record";
  const bytes = Number(value);
  return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(0.1, bytes / 1024).toFixed(1)} KB`;
}
function readableDate(value) {
  if (!value) return "—";
  const iso = String(value).replace(" ", "T") + "+08:00";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric", timeZone: "Asia/Manila",
  });
}
function errorMessage(error) {
  return error?.response?.data?.message || "The request could not be completed. Please try again.";
}

const galleryGrid = "grid grid-cols-1 gap-3 p-4 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 sm:p-5";
const imageMime = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

function fileAppearance(row) {
  const extension = String(row.filename || "").split(".").pop().toLowerCase();
  if (isTemplate(row)) return { Icon: FileText, label: row.source === "screening" ? "SCREENING FORM" : "INTERVIEW FORM", tone: "text-sibs-primary-1", surface: "bg-sibs-surface" };
  if (row.source === "jd") return { Icon: FileText, label: "JOB DESCRIPTION", tone: "text-sibs-primary-1", surface: "bg-sibs-surface" };
  if (imageMime[extension]) return { Icon: FileImage, label: extension.toUpperCase(), tone: "text-sibs-primary-1", surface: "bg-sibs-surface", mime: imageMime[extension] };
  if (["doc", "docx"].includes(extension)) return { Icon: FileText, label: extension.toUpperCase(), tone: "text-blue-700", surface: "bg-blue-50" };
  if (["xlsx", "csv"].includes(extension)) return { Icon: FileSpreadsheet, label: extension.toUpperCase(), tone: "text-emerald-700", surface: "bg-emerald-50" };
  if (extension === "pptx") return { Icon: Presentation, label: "PPTX", tone: "text-orange-700", surface: "bg-orange-50" };
  if (extension === "pdf") return { Icon: FileText, label: "PDF", tone: "text-red-700", surface: "bg-red-50" };
  return { Icon: FileText, label: extension ? extension.toUpperCase() : "DOCUMENT", tone: "text-sibs-primary-1", surface: "bg-sibs-surface" };
}


// All preview requests use the same authenticated, ownership-checked routes as
// original downloads. Never use an arbitrary URL from a document record.
function documentDownloadEndpoint(row) {
  if (row.archived_at || row.source === "jd" || isTemplate(row)) throw new Error("Document is unavailable.");
  const value = String(row.id || "");
  if (row.source === "orientation") {
    const match = value.match(/^orientation:([1-9]\d{0,18})$/);
    if (!match) throw new Error("Invalid orientation document reference.");
    return `${ENDPOINT}/linked/orientation/${match[1]}/download`;
  }
  if ((row.source && row.source !== "uploaded") || !/^[1-9]\d{0,18}$/.test(value))
    throw new Error("Invalid document reference.");
  return `${ENDPOINT}/${value}/download`;
}

async function getDocumentBlob(row, signal) {
  const { data } = await api.get(documentDownloadEndpoint(row), {
    responseType: "blob", signal, skipHrisCache: true,
  });
  if (!(data instanceof Blob) || !data.size ||
      /^(application\/(?:[^;]+\+)?json|text\/html)(?:;|$)/i.test(data.type))
    throw new Error("Invalid document response.");
  return data;
}

function saveDocumentBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = filename || "document";
  document.body.appendChild(link);
  try { link.click(); }
  finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

function previewKind(filename) {
  const ext = String(filename || "").split(".").pop().toLowerCase();
  if (imageMime[ext]) return { kind: "image", mime: imageMime[ext] };
  if (ext === "pdf") return { kind: "pdf", mime: "application/pdf" };
  if (ext === "docx" || ext === "xlsx") return { kind: ext };
  if (ext === "txt" || ext === "csv") return { kind: "text" };
  return { kind: "" };
}

// The download route intentionally serves octet-stream. Only assign a browser
// preview MIME after checking the expected signature, never render HTML/SVG.
async function matchesPreviewSignature(blob, mime) {
  const b = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const ascii = (start, end) => String.fromCharCode(...b.slice(start, end));
  switch (mime) {
    case "application/pdf": return ascii(0, 5) === "%PDF-";
    case "image/png": return [137,80,78,71,13,10,26,10].every((n,i) => b[i] === n);
    case "image/jpeg": return b[0] === 255 && b[1] === 216 && b[2] === 255;
    case "image/gif": return ["GIF87a","GIF89a"].includes(ascii(0, 6));
    case "image/webp": return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    default: return false;
  }
}

async function renderMasterWordPreview(blob) {
  const [{ renderAsync }, { default: DOMPurify }] = await Promise.all([
    import("docx-preview"),
    import("dompurify"),
  ]);
  const content = document.createElement("div");
  const styles = document.createElement("div");
  await renderAsync(blob, content, styles, {
    className: "nho-word",
    inWrapper: true,
    useBase64URL: true,
    renderAltChunks: false,
    renderComments: false,
    ignoreLastRenderedPageBreak: false,
  });

  // Do not inject uploaded document HTML into the HRIS application DOM.
  // Word content is sanitized and isolated in a scriptless, network-blocked iframe.
  const safeMarkup = DOMPurify.sanitize(content.innerHTML, {
    FORBID_TAGS: ["style", "script", "iframe", "object", "embed", "form", "base", "link", "meta"],
    FORBID_ATTR: ["href", "srcset", "action", "formaction", "target"],
  });
  const css = Array.from(styles.querySelectorAll("style"), (node) => node.textContent || "")
    .join("\n").replace(/<\/style/gi, "<\\/style");

  return `<!doctype html><html><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; base-uri 'none'; form-action 'none'">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <style>${css}
      html,body{margin:0;background:#eef2f6;}
      .nho-word-wrapper{padding:8px!important;background:#eef2f6!important;align-items:center!important;}
      .nho-word-wrapper>section.nho-word{max-width:100%!important;box-sizing:border-box;overflow-wrap:anywhere;}
      @media(max-width:720px){
        .nho-word-wrapper>section.nho-word{width:100%!important;min-height:0!important;padding:7%!important;}
        .nho-word-wrapper table{max-width:100%!important;}
        .nho-word-wrapper img{max-width:100%!important;height:auto!important;}
      }
    </style></head><body>${safeMarkup}</body></html>`;
}


function MasterDocumentPreview({ row, onClose }) {
  const { kind, mime } = previewKind(row.filename);
  const [preview, setPreview] = useState({ loading: !!kind });
  const [sheetIndex, setSheetIndex] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const [retry, setRetry] = useState(0);
  const downloadController = useRef(null);
  const alive = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      downloadController.current?.abort();
    };
  }, []);

  useEffect(() => {
    let active = true;
    let url = "";
    const controller = new AbortController();
    setSheetIndex(0);
    setPreview({ loading: !!kind });
    if (kind) {
      (async () => {
        try {
          const blob = await getDocumentBlob(row, controller.signal);
          if (!active) return;
          if (blob.size > 20 * 1024 * 1024)
            throw new Error("This file is too large to preview.");
          let result;
          if (kind === "image" || kind === "pdf") {
            if (!(await matchesPreviewSignature(blob, mime)))
              throw new Error("The document format does not match its filename.");
            if (!active) return;
            url = URL.createObjectURL(blob.slice(0, blob.size, mime));
            result = { url };
          } else if (kind === "docx") {
            result = { html: await renderMasterWordPreview(blob) };
          } else if (kind === "xlsx") {
            result = { sheets: await renderNhoSpreadsheetPreview(blob) };
            if (!result.sheets?.length) throw new Error("No worksheets are available.");
          } else {
            const text = await blob.slice(0, 256 * 1024).text();
            result = { text, truncated: blob.size > 256 * 1024 };
          }
          if (active) setPreview({ ...result, loading: false });
        } catch {
          if (active) setPreview({ loading: false, error: "Unable to preview this file. Try again or download the original." });
        }
      })();
    }
    return () => {
      active = false;
      controller.abort();
        if (url) URL.revokeObjectURL(url);
    };
  }, [row, kind, mime, retry]);

  async function downloadOriginal() {
    if (downloadController.current) return;
    const controller = new AbortController();
    downloadController.current = controller;
    setDownloading(true);
    setDownloadError("");
    try {
      // Revalidate authorization for every explicit download, even if a preview
      // was already loaded.
      const blob = await getDocumentBlob(row, controller.signal);
      if (alive.current && !controller.signal.aborted) saveDocumentBlob(blob, row.filename);
    } catch {
      if (alive.current && !controller.signal.aborted) setDownloadError("Unable to download this file. Refresh the library and try again.");
    } finally {
      if (downloadController.current === controller) downloadController.current = null;
      if (alive.current && !controller.signal.aborted) setDownloading(false);
    }
  }

  function content() {
    if (preview.loading) return <div role="status" className="flex min-h-48 items-center justify-center gap-2 text-sm font-semibold text-sibs-muted"><Loader2 className="h-5 w-5 animate-spin" /> Loading file preview...</div>;
    if (preview.error) return <div role="alert" className="space-y-3 p-5 text-center text-sm text-sibs-muted"><p>{preview.error}</p><button type="button" className="sibs-btn-secondary" onClick={() => setRetry(n => n + 1)}>Retry Preview</button></div>;
    if (kind === "image" && preview.url) return <img src={preview.url} alt={row.filename} className="mx-auto max-h-[65dvh] max-w-full object-contain" onError={() => setPreview(p => ({ ...p, error: "Unable to display this image. Download the original to view it." }))} />;
    if (kind === "pdf" && preview.url) return <iframe src={preview.url} title={`${row.filename} – PDF preview`} className="h-[65dvh] w-full rounded-lg border border-sibs-border" />;
    if (kind === "docx" && preview.html) return <iframe sandbox="" srcDoc={preview.html} title={`${row.filename} – Word preview`} className="h-[65dvh] w-full rounded-lg border border-sibs-border" />;
    if (kind === "xlsx" && preview.sheets?.length) {
      const sheet = preview.sheets[sheetIndex] || preview.sheets[0];
      return <div className="space-y-3">
        <SelectDropdown label="Worksheet" value={String(sheetIndex)} clearable={false} options={preview.sheets.map((item, i) => ({ value: String(i), label: item.name }))} onChange={value => setSheetIndex(Number(value))} />
        <iframe sandbox="" srcDoc={sheet.html} title={`${row.filename} – ${sheet.name}`} className="h-[60dvh] w-full rounded-lg border border-sibs-border" />
      </div>;
    }
    if (kind === "text" && typeof preview.text === "string") return <div className="space-y-2">
      <pre className="max-h-[65dvh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-sibs-border bg-white p-4 text-xs text-sibs-primary-1">{preview.text}</pre>
      {preview.truncated && <p className="text-xs text-sibs-muted">Showing the first 256 KB. Download the original for the complete document.</p>}
    </div>;
    return <div className="p-8 text-center text-sm text-sibs-muted"><FileText className="mx-auto mb-3 h-10 w-10" />A visual preview is not available for this file format. Download the original to open it.</div>;
  }

  return <StatusModal open type="info" icon={Eye} title="View File"
    subtitle="SiBS HRIS · Master Folder" message={row.filename || row.title}
    maxWidth="max-w-4xl" onClose={onClose} closeOnEscape>
    <div className="mt-3 space-y-3">
      <div className="rounded-lg border border-sibs-border bg-sibs-surface p-3 text-xs text-sibs-muted">
        <p className="break-words font-bold text-sibs-primary-1">{row.title}</p>
        <p className="mt-1">{categoryLabel(row.category)} · {readableSize(row.size_bytes)}</p>
      </div>
      <div className="min-w-0" aria-busy={!!preview.loading}>{content()}</div>
      {downloadError && <p role="alert" className="text-xs font-semibold text-red-700">{downloadError}</p>}
      <button type="button" className="sibs-modal-btn-secondary flex w-full items-center justify-center gap-2" disabled={downloading} onClick={downloadOriginal}>
        {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {downloading ? "Downloading..." : "Download File"}
      </button>
    </div>
  </StatusModal>;
}

function DocumentThumbnail({ row }) {
  const { Icon, label, tone, surface, mime } = fileAppearance(row);
  const host = useRef(null);
  const [visible, setVisible] = useState(false);
  const [image, setImage] = useState("");
  const canPreview = !!mime && !row.archived_at && (!row.source || row.source === "uploaded");
  useEffect(() => {
    if (!canPreview || visible) return;
    if (typeof IntersectionObserver === "undefined" || !host.current) { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "120px" });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, [canPreview, visible]);
  useEffect(() => {
    setImage("");
    if (!canPreview || !visible) return;
    const controller = new AbortController();
    let active = true;
    let objectUrl;
    api.get(`${ENDPOINT}/${encodeURIComponent(row.id)}/download`, {
      responseType: "blob", signal: controller.signal, skipHrisCache: true,
    }).then(({ data }) => {
      if (!active || !(data instanceof Blob) || !data.size || data.size > 10 * 1024 * 1024) return;
      objectUrl = URL.createObjectURL(new Blob([data], { type: mime }));
      setImage(objectUrl);
    }).catch(() => { /* Unavailable previews retain their file-type icon. */ });
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [canPreview, visible, row.id, row.updated_at, row.filename, mime]);
  return (
    <div ref={host} className={`relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg ${surface}`}>
      {image ? <img src={image} alt="" className="h-full w-full object-contain p-2" onError={() => setImage("")} />
        : <div className={`flex flex-col items-center gap-2 ${tone}`}>
          <Icon className="h-14 w-14" strokeWidth={1.4} />
          <span className="rounded-md bg-white/80 px-2 py-1 text-[10px] font-bold tracking-wide">{label}</span>
        </div>}
    </div>
  );
}

const catalogSettings = {
  "er-templates": {
    kicker: "Workspaces / Employee Relations",
    title: "ER Templates",
    description: "Standardized employee relations forms and blank templates maintained by HR.",
    explanation: "Upload reusable blank ER templates here. Completed employee relations case files belong in their HR-restricted case trackers, not this shared library.",
    section: "Employee Relations Templates"
  },
  "coe-formats": {
    kicker: "Workspaces / Employee Records",
    title: "COE Formats",
    description: "Official Certificate of Employment formats and reusable blank templates.",
    explanation: "Upload approved blank COE formats here. Employee requests and signed or issued COEs belong in the HR-restricted COE Request Tracker.",
    section: "Certificate of Employment Templates"
  }
};

export default function HrMasterFolderPage({ catalog = "" }) {
  const { user } = useUser() || {};
  const sessionKey = `${user?.username || user?.id || ""}:${user?.role || ""}:${user?.adminAccess || ""}`;
  return <MasterFolderContent key={`${sessionKey}:${catalog}`} catalog={catalog} />;
}

function MasterFolderContent({ catalog = "" }) {
  const catalogInfo = catalogSettings[catalog] || null;
  const [view, setView] = useState("gallery");
  const [category, setCategory] = useState(catalogInfo ? catalog : "");
  const [status, setStatus] = useState("active");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [list, setList] = useState(emptyList);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [editor, setEditor] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [downloadId, setDownloadId] = useState("");
  const [previewRow, setPreviewRow] = useState(null);
  const lock = useRef(false);
  const downloadLock = useRef(false);
  const refresh = () => setRevision(n => n + 1);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError("");
    api.get(ENDPOINT, {
      params: { category, status, search, page },
      signal: controller.signal,
      skipHrisCache: true,
    }).then(({ data }) => {
      if (!active) return;
      if (data?.data?.some(row => row.source === "nho-file" || String(row.id || "").startsWith("nho-file:"))) {
        setList(emptyList);
        setLoadError("The Master Folder server must be updated to the shared-document version before these resources can be displayed.");
        return;
      }
      setList({ ...emptyList, ...data });
    }).catch(error => {
      if (!active) return;
      setList(emptyList);
      setLoadError(errorMessage(error));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [category, status, search, page, revision]);

  function openEditor(row = null) {
    setActionError("");
    setMessage("");
    setEditor(row || { id: null });
    setForm(row ? { title: row.title, category: catalogInfo ? catalog : row.category, description: row.description || "" } : {
      ...emptyForm, category: catalogInfo ? catalog : (category || ""),
    });
    setFile(null);
  }
  function closeEditor() {
    if (lock.current) return;
    setEditor(null);
    setFile(null);
    setActionError("");
  }
  async function save(event) {
    event.preventDefault();
    if (lock.current || !editor || !list.canManage) return;
    if (!form.title.trim() || !form.category || (!editor.id && !file)) {
      setActionError("Complete the document title, category and required file.");
      return;
    }
    if (file && (!file.size || file.size > 10 * 1024 * 1024)) {
      setActionError("Select a non-empty file of up to 10 MB.");
      return;
    }
    lock.current = true;
    setBusy(true); setActionError(""); setMessage("");
    try {
      if (editor.id) {
        await api.put(`${ENDPOINT}/${editor.id}`, form, { headers: WRITE_HEADERS });
      } else {
        const body = new FormData();
        Object.entries(form).forEach(([key, value]) => body.append(key, value));
        body.append("file", file);
        await api.post(ENDPOINT, body, { headers: { ...WRITE_HEADERS, "Content-Type": "multipart/form-data" } });
      }
      setMessage(editor.id ? "Document details updated." : "Document uploaded successfully.");
      setEditor(null); setFile(null);
      setStatus("active"); setCategory(catalogInfo ? catalog : form.category);
      setSearch(""); setSearchInput(""); setPage(1); refresh();
    } catch (error) { setActionError(errorMessage(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  async function changeArchive() {
    if (!confirm || lock.current || !list.canManage) return;
    lock.current = true;
    setBusy(true); setActionError(""); setMessage("");
    try {
      await api.post(`${ENDPOINT}/${confirm.row.id}/${confirm.action}`, {}, { headers: WRITE_HEADERS });
      setMessage(confirm.action === "archive" ? "Document archived. It can be restored." : "Document restored to the active library.");
      setConfirm(null); refresh();
    } catch (error) { setActionError(errorMessage(error)); setConfirm(null); }
    finally { lock.current = false; setBusy(false); }
  }
  async function download(row) {
    if (downloadLock.current) return;
    downloadLock.current = true; setDownloadId(row.id); setActionError("");
    try {
      const blob = await getDocumentBlob(row);
      saveDocumentBlob(blob, row.filename);
    } catch { setActionError("Unable to download this document. Refresh the list and try again."); }
    finally { downloadLock.current = false; setDownloadId(""); }
  }

  const pageCount = Math.max(1, Math.ceil(list.total / list.pageSize));
  const categoryOptions = allCategories.map(option => ({
    ...option,
    label: list.categoryCounts && !loading && !loadError
      ? `${option.label} (${option.value ? list.categoryCounts[option.value] ?? 0 : Object.values(list.categoryCounts).reduce((sum, n) => sum + Number(n), 0)})`
      : option.label,
  }));
  return (
    <div className="sibs-dashboard-shell font-jakarta">
      <div className="shrink-0"><Header /></div>
      <main className="sibs-dashboard-main-wide">
        <div className="mx-auto w-full max-w-[1700px] space-y-4 sm:space-y-5">
          <PageHeaderHero kicker={catalogInfo?.kicker || "Administration / HR Resources"}
            title={catalogInfo?.title || "SiBS Master Folder"}
            description={catalogInfo?.description || "Centralized HR forms, standard documents, policies and reusable templates."}
            actions={<div className="flex items-center gap-2">
              <button type="button" className="sibs-btn-icon" onClick={refresh} disabled={loading || busy} title="Refresh documents" aria-label="Refresh documents"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /></button>
              {list.canManage && <button type="button" className="sibs-btn-primary" disabled={busy} onClick={() => openEditor()}><Plus className="h-4 w-4" /> Upload Document</button>}
            </div>}
          />
          <div className="rounded-xl border border-sibs-border bg-white px-4 py-3 text-xs text-sibs-muted">
            <span className="font-bold text-sibs-primary-1">Internal HR resource library.</span>{" "}
            {catalogInfo ? catalogInfo.explanation : "Published orientation files, approved job descriptions and active screening/interview templates are linked automatically from HRIS. Upload blank HR forms, standard templates, policies and reference materials here. Individual candidate submissions and employee documents stay in their original modules."}
            {catalog === "coe-formats" && <a className="ml-2 font-bold text-sibs-navy underline hover:text-sibs-orange" href="/employee-records/coe-requests">Open COE Request Tracker</a>}
          </div>
          {message && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{message}</div>}
          {actionError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{actionError}</div>}
          {editor && <form onSubmit={save} className="space-y-4 rounded-xl border border-sibs-border bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-sibs-primary-1">{editor.id ? "Edit Document Details" : "Upload HR Document"}</h2>
              <button type="button" className="sibs-btn-icon" onClick={closeEditor} disabled={busy} aria-label="Close editor"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block text-xs font-bold text-sibs-primary-1">Document title <span className="text-red-600">*</span>
                <input required maxLength={180} className="sibs-input mt-1 w-full" value={form.title} disabled={busy} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
              </label>
              {catalogInfo
                ? <div className="min-w-0"><span className="block text-xs font-bold text-sibs-primary-1">Category</span>
                    <div className="sibs-input mt-1 flex items-center">{categoryLabel(catalog)}</div></div>
                : <SelectDropdown label="Category" required value={form.category} options={categories} clearable={false}
                    onChange={value => setForm(f => ({ ...f, category: value }))} disabled={busy} placeholder="Select category" />}
            </div>
            <label className="block text-xs font-bold text-sibs-primary-1">Description
              <textarea rows={3} maxLength={1000} className="sibs-input mt-1 w-full resize-y" value={form.description} disabled={busy} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </label>
            {!editor.id && <label className="block rounded-lg border border-dashed border-sibs-border p-4 text-xs font-bold text-sibs-primary-1">
              File <span className="text-red-600">*</span>
              <input type="file" required accept={accept} disabled={busy} className="mt-2 block w-full text-sm" onChange={e => {
                const selected = e.target.files?.[0] || null;
                setFile(selected);
                if (selected) setForm(f => ({ ...f, title: f.title || selected.name.replace(/\.[^.]+$/, "").slice(0, 180) }));
              }} />
              <span className="mt-2 block font-normal text-sibs-muted">PDF, Word (.doc / .docx), Excel, PowerPoint, CSV, TXT and images. Maximum 10 MB. No macro-enabled files.</span>
            </label>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={closeEditor} disabled={busy} className="sibs-btn-secondary">Cancel</button>
              <button type="submit" disabled={busy} className="sibs-btn-primary">{busy ? "Saving..." : editor.id ? "Save Details" : "Upload Document"}</button>
            </div>
          </form>}
          <section className="overflow-hidden rounded-xl border border-sibs-border bg-white shadow-sm">
            <div className="border-b border-sibs-border p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-sibs-primary-1"><FolderOpen className="h-5 w-5 text-sibs-orange" /> {catalogInfo?.section || "HR Documents"}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  {!loading && !loadError && <span className="rounded-full bg-sibs-surface px-3 py-1 text-xs font-semibold text-sibs-primary-1">{list.total} matching documents</span>}
                  <div role="group" aria-label="Document view" className="flex items-center gap-1 rounded-lg border border-sibs-border bg-sibs-surface p-1">
                    {[["gallery", "Gallery View", LayoutGrid], ["list", "List View", List]].map(([value, label, Icon]) =>
                      <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-bold ${view === value ? "bg-sibs-primary-1 text-white" : "text-sibs-primary-1 hover:bg-white"}`}>
                        <Icon className="h-4 w-4" /> {label}
                      </button>)}
                  </div>
                </div>
              </div>
              {list.canManage && <div className="mt-3 flex gap-2">
                {[["active","Active documents"],["archived","Archived documents"]].map(([value,label]) =>
                  <button key={value} type="button" disabled={busy} aria-pressed={status === value}
                    onClick={() => { setStatus(value); setPage(1); }}
                    className={`rounded-lg border px-3 py-2 text-xs font-bold ${status === value ? "bg-sibs-primary-1 text-white" : "border-sibs-border text-sibs-primary-1"}`}>{label}</button>)}
              </div>}
              <div className={`mt-4 grid gap-3 md:items-end ${catalogInfo ? "md:grid-cols-[1fr_auto]" : "md:grid-cols-[2fr_1fr_auto]"}`}>
                <form onSubmit={e => { e.preventDefault(); setPage(1); setSearch(searchInput.trim()); }} className="flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-xs font-bold text-sibs-primary-1">Search
                    <input className="sibs-input mt-1 w-full" maxLength={180} placeholder="Search title, filename or description..." value={searchInput} onChange={e => setSearchInput(e.target.value)} />
                  </label>
                  <button type="submit" className="sibs-btn-secondary" aria-label="Apply search"><Search className="h-4 w-4" /> Search</button>
                </form>
                {!catalogInfo && <SelectDropdown label="Category" value={category} options={categoryOptions} clearable={false} onChange={value => { setCategory(value); setPage(1); }} />}
                <button type="button" className="sibs-btn-secondary" onClick={() => { setCategory(catalogInfo ? catalog : ""); setSearch(""); setSearchInput(""); setPage(1); }}>Clear</button>
              </div>
            </div>
            {!loading && !loadError && list.sourceWarnings?.length > 0 && <div role="status" className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-800">{list.sourceWarnings.map(warning => <p key={warning}>{warning}</p>)}</div>}
            {loading ? <div aria-busy="true" className={view === "gallery" ? galleryGrid : "space-y-3 p-5"}>{Array.from({length: view === "gallery" ? 5 : 4}, (_, i) => <Skeleton key={i} className={view === "gallery" ? "h-64 w-full rounded-lg" : "h-16 w-full rounded-lg"} />)}</div>
              : loadError ? <div role="alert" className="space-y-3 p-8 text-center text-sm text-red-700"><p>{loadError}</p><button type="button" className="sibs-btn-secondary" onClick={refresh}>Retry</button></div>
              : list.data.length === 0 ? <div className="p-12 text-center"><FolderOpen className="mx-auto mb-3 h-10 w-10 text-sibs-orange" /><h3 className="font-bold text-sibs-primary-1">No documents found</h3><p className="mt-1 text-sm text-sibs-muted">{category === "nho" && status === "active" && !search ? "No shared NHO documents are available. Publish an orientation deck or upload blank NHO forms and templates." : "No available HRIS resource or uploaded document matches these filters."}</p></div>
              : <div className={view === "gallery" ? galleryGrid : "divide-y divide-sibs-border"}>
                {list.data.map(row => <article key={row.id} className={view === "gallery"
                  ? "flex min-w-0 flex-col gap-3 rounded-xl border border-sibs-border bg-white p-3 shadow-sm hover:border-sibs-orange/40"
                  : "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5"}>
                  {view === "gallery" && <DocumentThumbnail row={row} />}
                  <div className="flex min-w-0 flex-1 gap-3">
                    {view === "list" && <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sibs-surface text-sibs-orange"><FileText className="h-5 w-5" /></div>}
                    <div className="min-w-0">
                      <h3 className="break-words text-sm font-bold text-sibs-primary-1">{row.title}</h3>
                      <p className="mt-1 break-all text-xs text-sibs-muted">{row.filename ? `${row.filename} · ${readableSize(row.size_bytes)}` : "Digital HRIS record"}</p>
                      {row.description && <p className="mt-1 break-words text-xs text-sibs-muted">{row.description}</p>}
                      <p className="mt-2 text-xs font-semibold text-sibs-primary-1">{categoryLabel(row.category)} {isLinked(row) ? " · Linked from HRIS (read-only)" : " · Uploaded document"}</p>
                      <p className="mt-1 text-[11px] text-sibs-muted">{row.source === "jd" || isTemplate(row) ? "Created" : "Uploaded"} {readableDate(row.created_at)} · SiBS ID: {row.created_by || "—"} {row.archived_at ? `· Archived ${readableDate(row.archived_at)} by SiBS ID: ${row.archived_by}` : ""}</p>
                    </div>
                  </div>
                  <div className={`flex flex-wrap gap-2 ${view === "gallery" ? "mt-auto border-t border-sibs-border pt-3" : ""}`}>
                    {!row.archived_at && row.source !== "jd" && !isTemplate(row) && <button type="button" className="sibs-btn-secondary" disabled={busy} onClick={() => setPreviewRow(row)} aria-label={`View File: ${row.title}`}><Eye className="h-4 w-4" /> View File</button>}
                    {!row.archived_at && row.source !== "jd" && !isTemplate(row) && <button type="button" className="sibs-btn-secondary" disabled={!!downloadId || busy} onClick={() => download(row)}><Download className="h-4 w-4" />{downloadId === row.id ? "Downloading..." : "Download"}</button>}
                    {row.source === "jd" && <a className="sibs-btn-secondary" href={`/recruitment/job-description/view/${row.id.slice("jd:".length)}`} aria-label={`Open Job Description: ${row.title}`}><FileText className="h-4 w-4" /> {view === "gallery" ? "Open JD" : "Open Job Description"}</a>}
                    {isTemplate(row) && (templateHref(row)
                      ? <a className="sibs-btn-secondary" href={templateHref(row)} aria-label={`Open form settings: ${row.title}`}><FileText className="h-4 w-4" /> Open Form Settings</a>
                      : <span className="text-xs text-sibs-muted" role="status">Form link unavailable. Refresh after updating the server.</span>)}
                    {list.canManage && (!row.source || row.source === "uploaded") && !row.archived_at && <button type="button" className="sibs-btn-icon" title="Edit details" aria-label={`Edit ${row.title}`} disabled={busy} onClick={() => openEditor(row)}><Pencil className="h-4 w-4" /></button>}
                    {list.canManage && (!row.source || row.source === "uploaded") && <button type="button" className="sibs-btn-secondary" disabled={busy} onClick={() => { setActionError(""); setConfirm({ row, action: row.archived_at ? "restore" : "archive" }); }}>{row.archived_at ? <><RotateCcw className="h-4 w-4" /> Restore</> : <><Archive className="h-4 w-4" /> Archive</>}</button>}
                  </div>
                </article>)}
              </div>}
            {!loading && !loadError && list.total > 0 && <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-sibs-border p-4 text-xs text-sibs-muted">
              <span>Showing {(list.page - 1) * list.pageSize + 1}–{Math.min(list.page * list.pageSize, list.total)} of {list.total} documents</span>
              <div className="flex items-center gap-2">
                <button type="button" className="sibs-btn-secondary" disabled={list.page <= 1} onClick={() => setPage(list.page - 1)}>Previous</button>
                <span>Page {list.page} of {pageCount}</span>
                <button type="button" className="sibs-btn-secondary" disabled={list.page >= pageCount} onClick={() => setPage(list.page + 1)}>Next</button>
              </div>
            </footer>}
          </section>
        </div>
      </main>
      {previewRow && <MasterDocumentPreview key={previewRow.id} row={previewRow} onClose={() => setPreviewRow(null)} />}
      <ConfirmModal open={!!confirm} title={confirm?.action === "restore" ? "Restore Document?" : "Archive Document?"}
        subtitle="SiBS HRIS · Master Folder" variant={confirm?.action === "restore" ? "primary" : "warning"}
        description={confirm ? `${confirm.action === "restore" ? "Restore" : "Archive"} "${confirm.row.title}"? ${confirm.action === "archive" ? "It will be hidden from the active library, but can be restored by authorized HR staff." : "It will become available in the active library."}` : ""}
        confirmLabel={confirm?.action === "restore" ? "Restore" : "Archive"} loading={busy}
        onClose={() => { if (!lock.current) setConfirm(null); }} onConfirm={changeArchive} />
    </div>
  );
}

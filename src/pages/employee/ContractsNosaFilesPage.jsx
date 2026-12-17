import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive, CheckCircle2, Download, Eye, FileCheck2, FileImage, FileSpreadsheet, FileText,
  FileType, FolderOpen, History, Loader2, Pencil, Plus, Presentation, RefreshCw, UploadCloud,
} from "lucide-react";
import Header from "@/components/layout/Header";
import SiBSDataLoader from "@/components/ui/SiBSDataLoader";
import ContractEmployeeAvatar from "./ContractEmployeeAvatar";
import api from "@/lib/axios/api-template";
import {
  ConfirmModal, DataCard, MetricCard, MetricCardSkeleton, MetricGrid, ModalShell, PageHeaderHero,
  ResponsiveTableShell, SearchInput, SearchSubmitButton, SelectDropdown,
  TableEmptyRow, TablePagination, TableSkeletonRows,
} from "@/components/ui";
import StatusModal from "@/components/modals/StatusModal";

const ENDPOINT = "/api/employee-contract-records/documents";
const HEADERS = { "X-Contract-Request": "1" };
const PAGE_SIZE = 15;
const LABEL = "sibs-text-micro font-extrabold tracking-normal text-sibs-navy";
const TYPES = [
  { value: "", label: "All Document Types" },
  { value: "probationary", label: "Probationary Contract" },
  { value: "regular", label: "Regular Contract" },
  { value: "appointment", label: "Appointment Contract" },
  { value: "nosa", label: "Notice of Salary Adjustment (NOSA)" },
];
const STATUSES = [
  { value: "", label: "All Statuses" },
  { value: "draft", label: "Draft" },
  { value: "for-review", label: "For Review" },
  { value: "approved", label: "Approved" },
  { value: "signed", label: "Signed" },
  { value: "released", label: "Released" },
];
const FILE_CONFIG = {
  pdf: [FileText, "PDF", "border-rose-200 bg-rose-50 text-rose-700"],
  doc: [FileType, "DOC", "border-blue-200 bg-blue-50 text-blue-700"],
  docx: [FileType, "DOCX", "border-blue-200 bg-blue-50 text-blue-700"],
  xlsx: [FileSpreadsheet, "XLSX", "border-emerald-200 bg-emerald-50 text-emerald-700"],
  pptx: [Presentation, "PPTX", "border-orange-200 bg-orange-50 text-orange-700"],
  csv: [FileSpreadsheet, "CSV", "border-teal-200 bg-teal-50 text-teal-700"],
  txt: [FileText, "TXT", "border-slate-200 bg-slate-50 text-slate-700"],
  png: [FileImage, "PNG", "border-violet-200 bg-violet-50 text-violet-700"],
  jpg: [FileImage, "JPG", "border-violet-200 bg-violet-50 text-violet-700"],
  jpeg: [FileImage, "JPEG", "border-violet-200 bg-violet-50 text-violet-700"],
  webp: [FileImage, "WEBP", "border-violet-200 bg-violet-50 text-violet-700"],
};
const maxBytes = 10*1024*1024;
const emptyForm = { sibsId: "", employeeName: "", firstName: "", middleName: "", lastName: "", title: "", type: "probationary", status: "draft", remarks: "", file: null };
const errorText = e => e?.response?.data?.message || e?.message || "Unable to complete this request.";
const extensionOf = name => String(name || "").split(".").pop().toLowerCase();
const showDate = raw => {
  if(!raw) return "—";
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(raw)) ? `${raw}T00:00:00` : String(raw).replace(" ", "T"));
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-US", {year:"numeric",month:"long",day:"numeric"}).format(date);
};
const typeLabel = value => TYPES.find(item => item.value === value)?.label || value;
const statusLabel = value => STATUSES.find(item => item.value === value)?.label || value;
const sizeLabel = value => `${(Number(value||0)/1024).toLocaleString("en-US",{maximumFractionDigits:1})} KB`;
// Audit identifiers remain authoritative; resolve names via the authenticated server.
const displayActor = (id, fullName) => {
  const sibsId = String(id ?? "").trim();
  if (!sibsId) return "—";
  const name = String(fullName ?? "").trim().replace(/\s+/g, " ").toLocaleUpperCase("en-US");
  return `SiBS ID: ${sibsId}${name ? ` - ${name}` : ""}`;
};
function TypeIcon({filename,compact=false}) {
  const [Icon,label,classes] = FILE_CONFIG[extensionOf(filename)] || [FileText,"FILE","border-slate-200 bg-slate-50 text-slate-700"];
  return <span title={`${label} document`} className={`inline-flex shrink-0 flex-col items-center justify-center rounded-lg border ${classes} ${compact?"h-9 w-9":"h-11 w-11"}`}>
    <Icon className="h-4 w-4" aria-hidden="true"/><span className="mt-0.5 text-[9px] font-black">{label}</span>
  </span>;
}
function FileStatus({status}) {
  return status==="saved" ? <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 sibs-text-micro font-bold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5"/>Saved</span>
    : <span className="sibs-badge-warning">File Missing</span>;
}
function StatusBadge({status}) {
  return <span className={["signed","released"].includes(status)?"sibs-badge-success":"sibs-badge-neutral"}>{statusLabel(status)}</span>;
}
function Detail({label,children}) {return <div className="min-w-0"><p className="sibs-text-xs text-sibs-muted">{label}</p><div className="mt-1 break-words sibs-text-xs font-extrabold text-sibs-navy">{children||"—"}</div></div>;}
const todayYear = new Date().getFullYear();
const YEARS = Array.from({length:Math.max(1,todayYear-2025+2)},(_,i)=>({value:String(todayYear+1-i),label:String(todayYear+1-i)}));
const initial = {data:[],page:1,total:0,counts:{},pageSize:PAGE_SIZE,canManage:false};
export default function ContractsNosaFilesPage(){
  const [result,setResult] = useState(initial);
  const [employeeQuery,setEmployeeQuery] = useState("");
  const [employeesFound,setEmployeesFound] = useState([]);
  const [lookingUp,setLookingUp] = useState(false);
  const [selectedEmployee,setSelectedEmployee] = useState(null);
  const [manualEmployee,setManualEmployee] = useState(false);
  const [lookupAttempted,setLookupAttempted] = useState(false);
  const lookupSequence = useRef(0);
  const [year,setYear] = useState(String(todayYear));
  const [page,setPage] = useState(1);
  const [draftSearch,setDraftSearch] = useState("");
  const [search,setSearch] = useState("");
  const [type,setType] = useState("");
  const [status,setStatus] = useState("");
  const [revision,setRevision] = useState(0);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [dialog,setDialog] = useState(null);
  const [form,setForm] = useState(emptyForm);
  const [busy,setBusy] = useState(false);
  const [modalError,setModalError] = useState("");
  const [editingDetails,setEditingDetails] = useState(false);
  const [showArchiveConfirm,setShowArchiveConfirm] = useState(false);
  const [success,setSuccess] = useState(null);
  const [history,setHistory] = useState([]);
  const [historyLoading,setHistoryLoading] = useState(false);
  const [preview,setPreview] = useState({state:"idle"});
  const inputRef = useRef(null);
  const totalPages = Math.max(1,Math.ceil((result.total||0)/PAGE_SIZE));
  const submitSearch = () => {setSearch(draftSearch.trim());setPage(1);};
  useEffect(()=>{
    let alive=true;const controller=new AbortController();setLoading(true);setError("");
    api.get(ENDPOINT,{params:{year,page,search,type,status},signal:controller.signal,skipHrisCache:true})
      .then(({data})=>{if(!alive)return;if(!data?.success||!Array.isArray(data.data))throw new Error("Invalid contract files response.");setResult(data);if(data.page!==page)setPage(data.page);})
      .catch(e=>{if(alive&&e?.code!=="ERR_CANCELED")setError(errorText(e));})
      .finally(()=>{if(alive)setLoading(false);});
    return()=>{alive=false;controller.abort();};
  },[year,page,search,type,status,revision]);
  function openDetails(row){
    setEditingDetails(false);
    setDialog({mode:"details",row});setModalError("");setHistory([]);setHistoryLoading(true);
    setForm({sibsId:row.sibsId,employeeName:row.employeeName,title:row.title,type:row.contractType,status:row.status,remarks:row.remarks||"",file:null});
    api.get(`${ENDPOINT}/${encodeURIComponent(row.id)}/history`,{skipHrisCache:true})
      .then(({data})=>{if(data.success)setHistory(data.data||[]);})
      .catch(()=>setModalError("History could not be loaded."))
      .finally(()=>setHistoryLoading(false));
  }
  function clearEmployeeIdentity() {
    setSelectedEmployee(null);
    setEmployeesFound([]);
    setLookupAttempted(false);
    setForm(f=>({...f,sibsId:"",employeeName:"",firstName:"",middleName:"",lastName:""}));
  }
  function handleEmployeeQuery(value) {
    lookupSequence.current+=1;
    setEmployeeQuery(value);
    setLookingUp(false);
    clearEmployeeIdentity();
  }
  async function searchEmployee() {
    const query=employeeQuery.trim();
    if(query.length<2) {
      setEmployeesFound([]);
      setLookupAttempted(true);
      setModalError("Enter at least two characters of the employee's SiBS ID or name.");
      return;
    }
    const sequence=++lookupSequence.current;
    setLookingUp(true);
    setLookupAttempted(false);
    setModalError("");
    try {
      const {data}=await api.get("/api/employee-contract-records/employees/search",{
        params:{q:query},skipHrisCache:true,
      });
      if(sequence!==lookupSequence.current)return;
      if(!data?.success||!Array.isArray(data.data))throw new Error("Employee search did not return valid results.");
      const found=data.data;
      const exactId=found.find(row=>String(row.sibsId).trim().toLowerCase()===query.toLowerCase());
      if(exactId){selectEmployee(exactId);return;}
      setEmployeesFound(found);
      setLookupAttempted(true);
    }catch(e){
      if(sequence===lookupSequence.current){setModalError(errorText(e));setEmployeesFound([]);setLookupAttempted(true);}
    }finally{if(sequence===lookupSequence.current)setLookingUp(false);}
  }
  function selectEmployee(row) {
    const selected={...row,sibsId:String(row.sibsId||"").trim()};
    setSelectedEmployee(selected);
    setManualEmployee(false);
    setForm(f=>({...f,sibsId:selected.sibsId,employeeName:selected.employeeName||"",
      firstName:selected.firstName||"",middleName:selected.middleName||"",lastName:selected.lastName||""}));
    setEmployeeQuery(selected.sibsId);
    setEmployeesFound([]);
    setLookupAttempted(false);
    setModalError("");
  }
  function toggleHistoricalEmployee() {
    lookupSequence.current+=1;
    setManualEmployee(v=>!v);
    setEmployeeQuery("");
    setLookingUp(false);
    clearEmployeeIdentity();
    setModalError("");
  }
  function openAdd(){
    lookupSequence.current+=1;
    setForm({...emptyForm});setEmployeeQuery("");setEmployeesFound([]);
    setSelectedEmployee(null);setManualEmployee(false);setLookingUp(false);
    setLookupAttempted(false);setModalError("");setDialog({mode:"add"});
  }
  function close(){if(busy)return;setShowArchiveConfirm(false);setEditingDetails(false);setDialog(null);setPreview({state:"idle"});}
  function startEditingDetails(){
    if(busy||dialog?.mode!=="details")return;
    setModalError("");
    setEditingDetails(true);
  }
  function cancelEditingDetails(){
    if(busy||!dialog?.row)return;
    const row=dialog.row;
    setForm({sibsId:row.sibsId,employeeName:row.employeeName,title:row.title,
      type:row.contractType,status:row.status,remarks:row.remarks||"",file:null});
    setModalError("");
    setEditingDetails(false);
  }
  async function upload(){
    if(busy)return;setModalError("");
    const employeeName=manualEmployee
      ? [form.lastName.trim()&&`${form.lastName.trim()},`,form.firstName.trim(),form.middleName.trim()].filter(Boolean).join(" ").trim()
      : form.employeeName.trim();
    if(!manualEmployee && (!selectedEmployee||selectedEmployee.sibsId!==form.sibsId)){
      setModalError("Search and select an employee by SiBS ID before uploading.");return;
    }
    if(!/^[A-Za-z0-9_-]{1,32}$/.test(form.sibsId.trim()) || !form.firstName.trim() || !form.lastName.trim() || !employeeName || !form.title.trim()){
      setModalError("Provide a valid SiBS ID, first name, last name, and document title.");return;
    }
    if (!form.file) {setModalError("Select a contract document to upload.");return;}
    if (form.file.size<=0) {setModalError("The selected file is empty. Choose a non-empty document.");return;}
    if (form.file.size>maxBytes) {setModalError("The selected file exceeds the 10 MB limit.");return;}
    if (!FILE_CONFIG[extensionOf(form.file.name)]) {
      setModalError("Unsupported file type. Choose PDF, DOC, DOCX, XLSX, PPTX, CSV, TXT, or a supported image.");return;
    }
    setBusy(true);
    try {
      const data=new FormData();
      data.append("sibsId",form.sibsId.trim());data.append("employeeName",employeeName);
      data.append("year",year);data.append("type",form.type);data.append("status",form.status);
      data.append("title",form.title.trim());data.append("remarks",form.remarks.trim());data.append("file",form.file);
      const response=await api.post(ENDPOINT,data,{headers:{...HEADERS,"Content-Type":"multipart/form-data"},skipHrisCache:true});
      if(!response.data?.success)throw new Error("File was not saved.");
      setDialog(null);setSuccess({title:form.title,filename:form.file.name});setRevision(n=>n+1);
    }catch(e){setModalError(errorText(e));}finally{setBusy(false);}
  }
  async function saveDetails(){
    if(!editingDetails||dialog?.mode!=="details"||!dialog.row||busy)return;
    const title=form.title.trim();
    if(!title){setModalError("Document Title is required.");return;}
    setModalError("");setBusy(true);
    try{
      const response=await api.put(`${ENDPOINT}/${encodeURIComponent(dialog.row.id)}`,
        {title,status:form.status,remarks:form.remarks},{headers:HEADERS,skipHrisCache:true});
      if(response.data?.success===false)throw new Error(response.data?.message||"Unable to save document changes.");
      setEditingDetails(false);setDialog(null);setSuccess({title,updated:true});setRevision(n=>n+1);
    }catch(e){setModalError(errorText(e));}finally{setBusy(false);}
  }
  async function archive(){
    if(!dialog?.row||busy)return;
    setBusy(true);setModalError("");
    try{await api.post(`${ENDPOINT}/${encodeURIComponent(dialog.row.id)}/archive`,{}, {headers:HEADERS,skipHrisCache:true});setShowArchiveConfirm(false);setDialog(null);setSuccess({title:dialog.row.title,archived:true});setRevision(n=>n+1);}
    catch(e){setModalError(errorText(e));}finally{setBusy(false);}
  }
  async function download(row){
    if(!row||busy)return;setModalError("");
    try{
      const {data}=await api.get(`${ENDPOINT}/${encodeURIComponent(row.id)}/download`,{responseType:"blob",skipHrisCache:true});
      const url=URL.createObjectURL(data);const anchor=document.createElement("a");anchor.href=url;anchor.download=row.filename;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){setModalError(errorText(e));}
  }
  useEffect(()=>{
    if(dialog?.mode!=="preview"||!dialog.row?.id)return;
    const ext=extensionOf(dialog.row.filename);
    if(!["pdf","png","jpg","jpeg","webp","txt","csv"].includes(ext)) {setPreview({state:"unsupported"});return;}
    let active=true;let url=null;const controller=new AbortController();setPreview({state:"loading"});
    api.get(`${ENDPOINT}/${encodeURIComponent(dialog.row.id)}/download`,{responseType:"blob",signal:controller.signal,skipHrisCache:true})
      .then(async({data})=>{
        if(!active)return;
        if(["txt","csv"].includes(ext)){
          if(data.size>1024*1024){setPreview({state:"unsupported"});return;}
          const text=await data.text();if(active)setPreview({state:"ready",kind:"text",text});
        }else {
          const mime={pdf:"application/pdf",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp"}[ext];
          url=URL.createObjectURL(new Blob([data],{type:mime}));setPreview({state:"ready",kind:ext==="pdf"?"pdf":"image",url});
        }
      }).catch(e=>{if(active&&e?.code!=="ERR_CANCELED")setPreview({state:"error",message:errorText(e)});});
    return()=>{active=false;controller.abort();if(url)URL.revokeObjectURL(url);};
  },[dialog?.mode,dialog?.row?.id]);
  return <div className="sibs-dashboard-shell"><div className="shrink-0"><Header/></div>
    <main className="sibs-dashboard-main-wide"><div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-5 sm:gap-6">
      <PageHeaderHero kicker="Workspaces / Employee Records / Contracts" title="Contracts / NOSA Files"
        description="Employee contract and Notice of Salary Adjustment archive from 2025 onward."
        actions={<><button type="button" className="sibs-btn-icon" onClick={()=>setRevision(n=>n+1)} aria-label="Refresh contract files"><RefreshCw className="h-4 w-4"/></button>
          <button type="button" className="sibs-btn-primary" onClick={openAdd}><Plus className="h-4 w-4"/> Add Document</button></>}/>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <MetricGrid columns={4} className="w-full">{[
        ["Documents","total",FolderOpen,"navy","Active contract files"],
        ["Regular Contracts","regular",FileCheck2,"emerald","Regularization documents"],
        ["NOSA Files","nosa",FileText,"navy","Salary adjustment notices"],
        ["Signed / Released","completed",CheckCircle2,"emerald","Completed document records"],
      ].map(([label,key,icon,tone,description])=>loading ? <MetricCardSkeleton key={key} label={label}/>
        : <MetricCard key={key} label={label} value={Number(result.counts?.[key]||0).toLocaleString("en-PH")} icon={icon} tone={tone} description={description}/> )}</MetricGrid>
      <section className="sibs-page-card-in sibs-card flex grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
        <div className="border-b border-sibs-border p-4 sm:p-5 2xl:p-6">
          <h3 className="font-heading text-sm font-bold text-sibs-navy">Employee Contracts & NOSA Archive</h3>
          <p className="mt-1 sibs-text-xs text-sibs-muted">Uploaded documents are stored securely in the SiBS Master Folder. Existing Google Drive archives have not been imported.</p>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr]">
            <SearchInput label="Search" labelClassName={LABEL} value={draftSearch} onChange={setDraftSearch} onSearch={submitSearch}
              placeholder="Search employee, SiBS ID, or file; press Enter" showMobileSearch={false}/>
            <SelectDropdown label="Document Year" labelClassName={LABEL} value={year} options={YEARS} onChange={v=>{setYear(v);setPage(1);}} clearable={false}/>
            <SelectDropdown label="Document Type" labelClassName={LABEL} value={type} options={TYPES} onChange={v=>{setType(v);setPage(1);}} clearable={false}/>
            <SelectDropdown label="Status" labelClassName={LABEL} value={status} options={STATUSES} onChange={v=>{setStatus(v);setPage(1);}} clearable={false}/>
          </div><SearchSubmitButton onSearch={submitSearch} className="mt-4"/>
        </div>
        <div className="min-h-0 flex-1 p-4 sm:p-5 2xl:p-6"><div className="overflow-hidden rounded-xl border border-sibs-border bg-white shadow-xs">
          <ResponsiveTableShell desktopContent={<div className="max-h-[500px] overflow-auto sibs-scrollbar">
            <table className="w-full min-w-[850px] table-fixed border-collapse text-left"><thead className="sticky top-0 z-10 bg-sibs-surface"><tr className="border-b border-sibs-border">
              {[["Document Title","25%"],["Employee / SiBS ID","22%"],["Document Type","17%"],["File","18%"],["Status","10%"],["Updated","8%"]].map(([label,width])=><th key={label} scope="col" style={{width}} className="px-3 py-3 sibs-text-micro font-extrabold uppercase text-sibs-muted">{label}</th>)}
            </tr></thead><tbody className="divide-y divide-sibs-border">
              {loading ? <TableSkeletonRows count={15} columns={6}/>
                : !result.data.length ? <TableEmptyRow colSpan={6} title="No archived contract documents found"/>
                : result.data.map(row=><tr key={row.id} role="button" tabIndex={0} onClick={()=>openDetails(row)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openDetails(row);}}}
                    className="cursor-pointer hover:bg-sibs-cream-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange">
                    <td className="break-words px-3 py-3 sibs-text-xs font-extrabold text-sibs-navy">{row.title}</td>
                    <td className="px-3 py-3 sibs-text-xs"><strong className="block text-sibs-navy">{row.employeeName}</strong><span className="text-sibs-muted">SiBS ID: {row.sibsId}</span></td>
                    <td className="px-3 py-3 sibs-text-xs">{typeLabel(row.contractType)}</td>
                    <td className="px-3 py-3"><div className="flex items-center gap-2"><TypeIcon filename={row.filename} compact/><span className="break-all sibs-text-xs text-sibs-muted">{row.filename}</span></div></td>
                    <td className="px-3 py-3"><StatusBadge status={row.status}/></td>
                    <td className="px-3 py-3 sibs-text-xs text-sibs-navy">{showDate(row.updatedAt)}</td>
                  </tr>)}
            </tbody></table></div>}
            mobileContent={<div className="space-y-3 p-3.5">{loading ? <DataCard.Skeleton count={5} lines={3}/>
              : !result.data.length ? <DataCard.Empty title="No archived contract documents found"/>
              : result.data.map(row=><button key={row.id} type="button" onClick={()=>openDetails(row)} className="block w-full text-left"><DataCard>
                <DataCard.Header avatar={<TypeIcon filename={row.filename} compact/>} title={row.title}
                  subtitle={`${row.employeeName} · SiBS ID: ${row.sibsId}`} badge={<StatusBadge status={row.status}/>}/>
                <DataCard.ContextRow><span>{typeLabel(row.contractType)}</span><span>{showDate(row.updatedAt)}</span></DataCard.ContextRow>
              </DataCard></button>)}</div>}/>
        </div></div>
        <div className="shrink-0 px-4 pb-4 sm:px-5"><TablePagination currentPage={result.page||page} totalPages={totalPages}
          totalRecords={result.total||0} loadedCount={result.data?.length||0} pageSize={PAGE_SIZE} recordLabel="documents" loading={loading} onPageChange={setPage}/></div>
      </section>
    </div></main>
    <ModalShell open={dialog?.mode==="add"} closeOnBackdrop={false} closeDisabled={busy} onClose={close} autoDetectDirty={false}
      title="Add Contract / NOSA Document" subtitle="Archive employee contracts and salary adjustment notices."
      icon={FolderOpen} maxWidth="max-w-2xl" bodyClassName="bg-sibs-surface p-4 sm:p-5"
      footer={<><button type="button" className="sibs-btn-secondary" onClick={close} disabled={busy}>Close</button>
        <button type="button" className="sibs-btn-primary" onClick={upload} disabled={busy}>{busy?<><Loader2 className="h-4 w-4 animate-spin"/>Saving…</>:<><UploadCloud className="h-4 w-4"/>Add Document</>}</button></>}>
      {busy ? <div className="sibs-card flex min-h-[300px] items-center justify-center rounded-2xl border border-sibs-border bg-white p-5" aria-busy="true">
        <SiBSDataLoader title="Saving contract document…" description="Uploading your file to the SiBS Master Folder." note="The window will remain open until the request completes."/>
      </div> : <div className="sibs-card space-y-4 rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
        <div>
          <label className={LABEL} htmlFor="contract-employee-lookup">{manualEmployee?"Historical Employee SiBS ID *":"Search Employee SiBS ID *"}</label>
          {manualEmployee ?
            <input id="contract-employee-lookup" value={form.sibsId} maxLength={32} disabled={busy}
              onChange={e=>setForm(f=>({...f,sibsId:e.target.value}))}
              placeholder="Enter verified former employee SiBS ID"
              className="mt-2 w-full rounded-lg border border-sibs-border bg-sibs-surface p-3 sibs-text-xs"/>:
            <div className="mt-2 flex gap-2">
              <input id="contract-employee-lookup" value={employeeQuery} onChange={e=>handleEmployeeQuery(e.target.value)}
                onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();searchEmployee();}}}
                placeholder="Enter SiBS ID or employee name, then press Enter" disabled={busy} autoComplete="off"
                className="min-w-0 flex-1 rounded-lg border border-sibs-border bg-sibs-surface p-3 sibs-text-xs"/>
              <button type="button" className="sibs-btn-secondary" disabled={lookingUp||busy} onClick={searchEmployee}>
                {lookingUp?<><Loader2 className="h-4 w-4 animate-spin"/>Searching…</>:"Search"}
              </button>
            </div>}
          {!manualEmployee && employeesFound.length>0 && <div className="mt-2 max-h-52 space-y-1 overflow-y-auto rounded-xl border border-sibs-border bg-white p-2" role="group" aria-label="Matching employees">
            {employeesFound.map(row=><button type="button" key={row.sibsId} onClick={()=>selectEmployee(row)}
              className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-sibs-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange">
              <ContractEmployeeAvatar employee={row} allowRowClick/>
              <span className="min-w-0 sibs-text-xs"><strong className="block text-sibs-navy">{row.employeeName}</strong><span className="text-sibs-muted">SiBS ID: {row.sibsId} · {row.accountName}</span></span>
            </button>)}
          </div>}
          {!manualEmployee && lookupAttempted && employeesFound.length===0 && !selectedEmployee && !lookingUp && !modalError &&
            <p role="status" className="mt-2 rounded-lg border border-sibs-border bg-sibs-surface p-3 sibs-text-xs text-sibs-muted">No matching active employee found. Verify the SiBS ID, or use manual entry for a former employee.</p>}
          {selectedEmployee && !manualEmployee && <div className="mt-2 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            <ContractEmployeeAvatar employee={selectedEmployee} allowRowClick/>
            <span className="min-w-0 sibs-text-xs"><strong className="block text-sibs-navy">{selectedEmployee.employeeName}</strong>
              <span className="text-emerald-700">SiBS ID: {selectedEmployee.sibsId} · Employee selected</span></span>
            <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-emerald-700"/>
          </div>}
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="sibs-text-xs text-sibs-muted">{manualEmployee?"Manual entry is for verified former employees only.":"Searching an exact SiBS ID fills the employee's name automatically."}</p>
            <button type="button" disabled={busy} onClick={toggleHistoricalEmployee}
              className="shrink-0 sibs-text-xs font-bold text-sibs-navy underline underline-offset-2 hover:text-sibs-orange">
              {manualEmployee?"Search active employees":"Former employee?"}
            </button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            ["First Name *","firstName","First name"],
            ["Middle Name","middleName","Middle name"],
            ["Last Name *","lastName","Last name"],
          ].map(([label,key,placeholder])=><label key={key} className={LABEL}>{label}
            <input value={form[key]} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))}
              readOnly={!manualEmployee} disabled={busy} maxLength={100} placeholder={placeholder}
              className={`mt-2 w-full rounded-lg border border-sibs-border p-3 sibs-text-xs ${manualEmployee?"bg-sibs-surface":"bg-slate-50 text-sibs-navy"}`}/>
          </label>)}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectDropdown label="Document Type" labelClassName={LABEL} value={form.type} options={TYPES.filter(t=>t.value)} onChange={v=>setForm(f=>({...f,type:v}))} clearable={false}/>
          <SelectDropdown label="Document Status" labelClassName={LABEL} value={form.status} options={STATUSES.filter(s=>s.value)} onChange={v=>setForm(f=>({...f,status:v}))} clearable={false}/>
        </div>
        <label className={`block ${LABEL}`}>Document Title *<input value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))}
          maxLength={180} disabled={busy} placeholder="Enter document title" className="mt-2 w-full rounded-lg border border-sibs-border bg-sibs-surface p-3 sibs-text-xs"/></label>
        <label className={`block ${LABEL}`}>Remarks<textarea value={form.remarks} maxLength={1000} rows={3} disabled={busy}
          onChange={e=>setForm(f=>({...f,remarks:e.target.value}))} placeholder="Approval or signature reference, notes"
          className="mt-2 w-full rounded-lg border border-sibs-border bg-sibs-surface p-3 sibs-text-xs"/></label>
        <div><label className={LABEL}>Select File *</label><input ref={inputRef} type="file" className="sr-only"
          accept=".pdf,.doc,.docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp" disabled={busy}
          onChange={e=>{setForm(f=>({...f,file:e.target.files?.[0]||null}));setModalError("");}}/>
          <button type="button" disabled={busy} onClick={()=>inputRef.current?.click()}
            className="mt-2 flex w-full items-center justify-between rounded-xl border border-sibs-border bg-sibs-surface p-3 text-left">
            <span className="flex min-w-0 items-center gap-3"><TypeIcon filename={form.file?.name}/><span className="min-w-0 break-all sibs-text-xs font-semibold text-sibs-navy">{form.file?.name||"Choose a file"}<span className="block font-normal text-sibs-muted">{form.file?sizeLabel(form.file.size):"PDF, DOC, DOCX, XLSX, PPTX, CSV, TXT, PNG, JPG, WEBP"}</span></span></span>
            <span className="sibs-btn-secondary">Browse</span>
          </button><p className="mt-2 sibs-text-xs text-sibs-muted">Maximum 10 MB. Contract year: {year}. New versions are separate audit records.</p>
        </div>
        {busy && <p className="flex items-center gap-2 sibs-text-xs font-semibold text-sibs-navy"><Loader2 className="h-4 w-4 animate-spin"/>SiBS is saving the document…</p>}
        {modalError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 sibs-text-xs text-red-700">{modalError}</p>}
      </div>}
    </ModalShell>
    <ModalShell open={dialog?.mode==="details"} closeOnBackdrop={false} closeDisabled={busy} onClose={close} autoDetectDirty={false}
      title="Contract Document Details" subtitle="Review contract metadata, secure file, and update history."
      icon={FileText} maxWidth="max-w-5xl" bodyClassName="bg-sibs-surface p-4 sm:p-5"
      footer={<>
        <button type="button" className="sibs-btn-secondary" onClick={close} disabled={busy}>Close</button>
        <button type="button" className="sibs-btn-secondary" disabled={busy||dialog?.row?.fileStatus!=="saved"} onClick={()=>setDialog(d=>({...d,mode:"preview"}))}><Eye className="h-4 w-4"/>View File</button>
        <button type="button" className="sibs-btn-secondary" disabled={busy||dialog?.row?.fileStatus!=="saved"} onClick={()=>download(dialog.row)}><Download className="h-4 w-4"/>Download</button>
        {editingDetails ? <>
          <button type="button" className="sibs-btn-secondary" disabled={busy} onClick={cancelEditingDetails}>Cancel</button>
          <button type="button" className="sibs-btn-primary" disabled={busy} onClick={saveDetails}>
            {busy?<Loader2 className="h-4 w-4 animate-spin"/>:<CheckCircle2 className="h-4 w-4"/>}Save Changes
          </button>
        </> : <button type="button" className="sibs-btn-primary" disabled={busy} onClick={startEditingDetails}>
          <Pencil className="h-4 w-4"/>Edit
        </button>}
      </>}>
      {dialog?.row && <div className="space-y-4">
        <div className="sibs-card flex items-center gap-4 rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
          <TypeIcon filename={dialog.row.filename}/><div className="min-w-0"><h3 className="break-words font-heading text-base font-bold text-sibs-navy">{dialog.row.title}</h3>
            <p className="mt-1 sibs-text-xs text-sibs-muted">{dialog.row.employeeName} · SiBS ID: {dialog.row.sibsId}</p></div>
          <div className="ml-auto"><FileStatus status={dialog.row.fileStatus}/></div>
        </div>
        <div className="sibs-card rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
          <h3 className="font-heading text-sm font-bold text-sibs-navy">Document Information</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Detail label="Document Year">{dialog.row.documentYear}</Detail>
            <Detail label="Document Type">{typeLabel(dialog.row.contractType)}</Detail>
            <Detail label="File Size">{sizeLabel(dialog.row.sizeBytes)}</Detail>
            <Detail label="Filename">{dialog.row.filename}</Detail>
            <Detail label="Uploaded Date">{showDate(dialog.row.createdAt)}</Detail>
            <Detail label="Uploaded By">{displayActor(dialog.row.uploadedBy,dialog.row.uploadedByName)}</Detail>
          </div>
          {editingDetails ? <>
            <div className="mt-4 grid items-start gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="contract-document-details-title" className={`mb-1 block ${LABEL}`}>Document Title</label>
                <input id="contract-document-details-title" value={form.title} maxLength={180}
                  disabled={busy} onChange={e=>setForm(f=>({...f,title:e.target.value}))}
                  className="h-8.5 w-full rounded-[10px] border border-sibs-border bg-sibs-surface px-3 font-jakarta sibs-text-xs font-bold text-sibs-navy outline-none transition-colors focus:border-sibs-orange focus:bg-white focus:ring-4 focus:ring-sibs-orange/10 disabled:opacity-70 sm:h-9 2xl:h-10"/>
              </div>
              <SelectDropdown label="Document Status" labelClassName={LABEL} value={form.status}
                options={STATUSES.filter(s=>s.value)} onChange={v=>setForm(f=>({...f,status:v}))}
                disabled={busy} clearable={false}/>
            </div>
            <label className={`mt-4 block ${LABEL}`}>Remarks
              <textarea value={form.remarks} maxLength={1000} rows={3} disabled={busy}
                onChange={e=>setForm(f=>({...f,remarks:e.target.value}))}
                className="mt-2 w-full rounded-lg border border-sibs-border bg-sibs-surface p-3 sibs-text-xs"/>
            </label>
          </> : <>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Detail label="Document Title">{dialog.row.title}</Detail>
              <Detail label="Document Status"><StatusBadge status={dialog.row.status}/></Detail>
            </div>
            <div className="mt-4">
              <Detail label="Remarks">{dialog.row.remarks?.trim() || "No remarks recorded."}</Detail>
            </div>
          </>}
        </div>
        <div className="sibs-card rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2"><History className="h-4 w-4"/><h3 className="font-heading text-sm font-bold text-sibs-navy">Document Audit History</h3></div>
          <div className="mt-3 space-y-2">{historyLoading?<p className="sibs-text-xs text-sibs-muted">Loading history…</p>:
            !history.length?<p className="sibs-text-xs text-sibs-muted">No document history recorded.</p>:
            history.map((r,i)=><div key={`${r.changedAt}-${i}`} className="rounded-xl border border-sibs-border p-3 sibs-text-xs">
              <strong className="text-sibs-navy">{r.action.toUpperCase()}</strong><p className="mt-1">Updated Date: <strong>{showDate(r.changedAt)}</strong></p><p>Updated By: <strong>{displayActor(r.changedBy,r.changedByName)}</strong></p>
            </div>)}
          </div>
        </div>
        <div className="flex justify-end"><button type="button" disabled={busy||editingDetails} onClick={()=>setShowArchiveConfirm(true)} className="sibs-btn-secondary"><Archive className="h-4 w-4"/>Archive Document</button></div>
        {modalError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 sibs-text-xs text-red-700">{modalError}</p>}
      </div>}
    </ModalShell>
    <ModalShell open={dialog?.mode==="preview"} closeOnBackdrop={false} onClose={()=>setDialog(d=>({...d,mode:"details"}))}
      autoDetectDirty={false} title="View Contract File" icon={Eye} maxWidth="max-w-6xl" bodyClassName="bg-sibs-surface p-3 sm:p-4"
      footer={<><button type="button" className="sibs-btn-secondary" onClick={()=>setDialog(d=>({...d,mode:"details"}))}>Close Preview</button>
        <button type="button" className="sibs-btn-primary" onClick={()=>download(dialog?.row)}><Download className="h-4 w-4"/>Download</button></>}>
      {preview.state==="loading"?<div className="flex min-h-52 items-center justify-center"><Loader2 className="h-7 w-7 animate-spin"/></div>:
        preview.state==="ready"&&preview.kind==="pdf"?<iframe title="Contract document PDF" src={preview.url} className="h-[65dvh] w-full rounded-lg border border-sibs-border bg-white"/>:
        preview.state==="ready"&&preview.kind==="image"?<img src={preview.url} alt="Contract document preview" className="mx-auto max-h-[65dvh] max-w-full object-contain"/>:
        preview.state==="ready"&&preview.kind==="text"?<pre className="max-h-[65dvh] overflow-auto whitespace-pre-wrap break-all rounded-lg bg-white p-4 text-xs">{preview.text}</pre>:
        <p className="rounded-lg bg-white p-5 sibs-text-xs text-sibs-muted">{preview.state==="error"?preview.message:"This document format is not available for browser preview. Use Download to open it in the appropriate application."}</p>}
    </ModalShell>
    <ConfirmModal open={showArchiveConfirm} onClose={()=>!busy && setShowArchiveConfirm(false)}
      onConfirm={archive} loading={busy} variant="warning"
      title="Archive Contract Document?" subtitle="Contracts / NOSA Files"
      description="This document will be removed from the active archive. The file and audit history will be retained."
      confirmLabel="Archive Document" cancelLabel="Cancel"/>
    <StatusModal open={!!success} type="success" title={success?.archived?"Document Archived":success?.updated?"Document Updated Successfully":"Document Saved Successfully"}
      section="Contracts / NOSA Files" message={success?.archived?"The document has been archived.":"The server confirmed your document change."}
      confirmLabel="OK" onConfirm={()=>setSuccess(null)} onClose={()=>setSuccess(null)}>
      {success && <div className="rounded-xl border border-sibs-border bg-sibs-surface p-3 sibs-text-xs"><strong className="text-sibs-navy">{success.title}</strong>
        {success.filename && <p className="mt-2 break-all text-sibs-muted">{success.filename}</p>}</div>}
    </StatusModal>
  </div>;
}

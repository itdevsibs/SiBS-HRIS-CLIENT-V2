import {useEffect,useRef,useState} from "react";
import { createPortal } from "react-dom";
import DirectoryAvatarCircle from "@/components/ui/DirectoryAvatarCircle";
import {FolderLock, Users, CheckCircle, Clock3, Plus, RefreshCw, Search, Loader2, UserRound, Check, MapPin, CalendarDays, Fingerprint, History, Info} from "lucide-react";
import Header from "@/components/layout/Header";
import {PageHeaderHero,MetricGrid,MetricCard,MetricCardSkeleton,SearchInput,SearchSubmitButton,SelectDropdown,ResponsiveTableShell,DataCard,TablePagination,TableSkeletonRows,TableEmptyRow,ModalShell} from "@/components/ui";
import api from "@/lib/axios/api-template";
const endpoint="/api/employee-lockers", headers={"X-Locker-Request":"1"};
const statuses=[{value:"available",label:"Available"},{value:"occupied",label:"Occupied"},{value:"maintenance",label:"Under Maintenance"},{value:"inactive",label:"Inactive"}];
const officeLocations=[{value:"Davao",label:"Davao"},{value:"Tagum",label:"Tagum"},{value:"Mabini",label:"Mabini"}];
const officeLocationFilters=[{value:"all",label:"All Locations"},...officeLocations];
const initial={data:[],total:0,counts:{},locations:[]};
const modalTitles={add:"Add Locker",edit:"Edit Locker",assign:"Assign Locker",release:"Release Locker",details:"Locker Details"};
const label=s=>statuses.find(x=>x.value===s)?.label||s;
// Display dates consistently with other HRIS detail panels.
// Keep audit history time information while using a readable long-form date.
const formatLockerDate = (value, includeTime = false) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const format = { year: "numeric", month: "long", day: "numeric" };
  if (includeTime) Object.assign(format, { hour: "numeric", minute: "2-digit", hour12: true });
  return new Intl.DateTimeFormat("en-US", format).format(date);
};

// Preserve the audit actor's SiBS ID while showing their directory name when available.
const formatLockerAuditActor = (id, fullName) => {
  const actorId = String(id ?? "").trim();
  if (!actorId) return "—";
  if (!/^\d+$/.test(actorId)) return actorId;
  const name = String(fullName ?? "").trim().replace(/\s+/g, " ");
  return `SiBS ID: ${actorId}${name ? ` - ${name}` : ""}`;
};

/**
 * Uses the same avatar circle and image-preview interaction as Employee Directory.
 * A missing image gracefully falls back to the employee's initials.
 */
function LockerEmployeeAvatar({ employee, size = "md", allowRowClick = false }) {
  const employeeName = String(employee?.employeeName || "").trim();
  const profilePictureUrl = String(employee?.profilePictureUrl || "").trim();
  const [failedImageUrl, setFailedImageUrl] = useState("");
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewPosition, setPreviewPosition] = useState(null);
  const avatarRef = useRef(null);

  const [surname, givenName = ""] = employeeName.split(",", 2);
  const firstName = givenName.trim().split(/\s+/).filter(Boolean)[0] || "";
  const initials = `${firstName[0] || surname[0] || "E"}${surname[0] || ""}`.toUpperCase();
  const canShowImage = Boolean(profilePictureUrl) && failedImageUrl !== profilePictureUrl;

  const updatePreviewPosition = () => {
    if (!avatarRef.current || typeof window === "undefined") return;
    const bounds = avatarRef.current.getBoundingClientRect();
    const previewHeight = 176;
    const gap = 12;
    const placeBelow = bounds.top < previewHeight + gap;
    setPreviewPosition({
      left: bounds.left + bounds.width / 2,
      top: placeBelow ? bounds.bottom + gap : bounds.top - gap,
      placeBelow,
    });
  };

  useEffect(() => {
    if (!previewVisible) return undefined;
    window.addEventListener("resize", updatePreviewPosition);
    window.addEventListener("scroll", updatePreviewPosition, true);
    return () => {
      window.removeEventListener("resize", updatePreviewPosition);
      window.removeEventListener("scroll", updatePreviewPosition, true);
    };
  }, [previewVisible]);

  const avatar = (preview = false) => (
    <DirectoryAvatarCircle name={employeeName} initials={initials} size={preview ? "preview" : size}>
      {canShowImage && (
        <img
          src={profilePictureUrl}
          alt=""
          loading={preview ? "eager" : "lazy"}
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedImageUrl(profilePictureUrl)}
        />
      )}
    </DirectoryAvatarCircle>
  );

  return (
    <>
      <span
        ref={avatarRef}
        className="relative inline-flex shrink-0 outline-none"
        tabIndex={allowRowClick ? -1 : 0}
        aria-label={`${employeeName || "Employee"} profile picture`}
        onMouseEnter={() => { updatePreviewPosition(); setPreviewVisible(true); }}
        onMouseLeave={() => setPreviewVisible(false)}
        onFocus={() => { updatePreviewPosition(); setPreviewVisible(true); }}
        onBlur={() => setPreviewVisible(false)}
        onClick={allowRowClick ? undefined : (event) => event.stopPropagation()}
        onKeyDown={allowRowClick ? undefined : (event) => event.stopPropagation()}
      >
        {avatar()}
      </span>
      {previewVisible && previewPosition && typeof document !== "undefined"
        ? createPortal(
            <span
              className="employee-avatar-preview pointer-events-none fixed z-[9999] rounded-2xl border border-sibs-border bg-white p-2 shadow-[0_18px_45px_rgba(4,44,81,0.22)]"
              style={{
                left: previewPosition.left,
                top: previewPosition.top,
                transform: previewPosition.placeBelow ? "translate(-50%, 0)" : "translate(-50%, -100%)",
              }}
              aria-hidden="true"
            >
              {avatar(true)}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}

export default function LockersTrackerPage(){
 const [result,setResult]=useState(initial),[page,setPage]=useState(1),[draft,setDraft]=useState(""),[search,setSearch]=useState(""),[location,setLocation]=useState("all"),[status,setStatus]=useState(""),[revision,refresh]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState(""),[dialog,setDialog]=useState(null),[form,setForm]=useState({}),[busy,setBusy]=useState(false),[searchingEmployees,setSearchingEmployees]=useState(false),[matches,setMatches]=useState([]),[lookup,setLookup]=useState(""),[history,setHistory]=useState([]),[lookupSearched,setLookupSearched]=useState(false),[lookupMessage,setLookupMessage]=useState("");
 const lookupRequestRef=useRef(0);
 const historyRequestRef=useRef(0);
 
 const [historyLoading,setHistoryLoading]=useState(false);
 const [historyError,setHistoryError]=useState("");
 const fail=e=>setError(e?.response?.data?.message||"Unable to complete request.");
 useEffect(()=>{let live=true;const c=new AbortController();setLoading(true);setError("");
 api.get(endpoint,{params:{page,search,location,status},signal:c.signal,skipHrisCache:true}).then(({data})=>{if(live){setResult(data);setPage(data.page);}}).catch(e=>{if(live)fail(e);}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;c.abort();};},[page,search,location,status,revision]);
 const open=(type,row={})=>{setError("");setForm({lockerNumber:row.lockerNumber||"",location:row.location||"",status:row.status||"available",sibsId:""});lookupRequestRef.current+=1;setSearchingEmployees(false);setLookup("");setLookupSearched(false);setLookupMessage("");setMatches([]);historyRequestRef.current+=1;setHistory([]);setHistoryLoading(false);setHistoryError("");setDialog({type,row});};
 const close=()=>{if(!busy){lookupRequestRef.current+=1;setSearchingEmployees(false);historyRequestRef.current+=1;setDialog(null);}};
 const submitSearch=()=>{setSearch(draft);setPage(1);};
 const find=async()=>{
  const term=String(lookup||"").trim();
  if(!term){setMatches([]);setLookupSearched(false);setLookupMessage("Enter an employee name or SiBS ID to search.");return;}
  const requestId=++lookupRequestRef.current;
  setSearchingEmployees(true);setError("");setLookupMessage("");setLookupSearched(false);setMatches([]);field("sibsId","");
  try {
   const {data}=await api.get(`${endpoint}/employees`,{params:{search:term},skipHrisCache:true});
   if(requestId!==lookupRequestRef.current)return;
   if(!data?.success||!Array.isArray(data?.data))throw new Error("The employee directory returned an invalid response.");
   setMatches(data.data);
   setLookupSearched(true);
   if(!data.data.length)setLookupMessage(`No employees found for "${term}". Verify the SiBS ID or try the employee name.`);
  } catch(e) {
   if(requestId!==lookupRequestRef.current)return;
   setLookupSearched(true);
   setLookupMessage(e?.response?.data?.message||e?.message||"Unable to search the employee directory. Please try again.");
  } finally {if(requestId===lookupRequestRef.current)setSearchingEmployees(false);}
 };
 const loadHistory=async row=>{
  const requestId=++historyRequestRef.current;
  setHistoryLoading(true);
  setHistoryError("");
  try{
   const {data}=await api.get(`${endpoint}/${row.id}/history`,{skipHrisCache:true});
   if(requestId===historyRequestRef.current){
    if(!data?.success||!Array.isArray(data?.data))throw new Error("Unable to read locker assignment history.");
    setHistory(data.data);
   }
  }catch(e){
   if(requestId===historyRequestRef.current)setHistoryError(e?.response?.data?.message||e?.message||"Unable to load assignment history.");
  }finally{
   if(requestId===historyRequestRef.current)setHistoryLoading(false);
  }
 };
 const openDetails=row=>{open("details",row);void loadHistory(row);};
 const save=async()=>{if(busy)return;
 if(["add","edit"].includes(dialog?.type)&&!officeLocations.some(v=>v.value===form.location)){setError("Select Davao, Tagum, or Mabini for this locker.");return;}
 setBusy(true);setError("");try{const {type,row}=dialog;
 if(type==="add")await api.post(endpoint,form,{headers});
 else if(type==="edit")await api.patch(`${endpoint}/${row.id}`,form,{headers});
 else await api.post(`${endpoint}/${row.id}/${type}`,form,{headers});
 setDialog(null);refresh(v=>v+1);
 }catch(e){fail(e);}finally{setBusy(false);}};
 const badge=row=><span className={row.status==="available"?"sibs-badge-success":row.status==="occupied"?"sibs-badge-neutral":"sibs-badge-warning"}>{label(row.status)}</span>;
 const field=(key,value)=>setForm(f=>({...f,[key]:value}));
 return <div className="sibs-dashboard-shell"><div className="shrink-0"><Header/></div><main className="sibs-dashboard-main-wide"><div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-5 sm:gap-6">
 <PageHeaderHero kicker="Workspaces / Employee Records" title="Lockers Tracker" description="Manage company lockers and employee assignments." actions={<div className="flex gap-2"><button className="sibs-btn-icon" onClick={()=>refresh(v=>v+1)} aria-label="Refresh"><RefreshCw className="h-4 w-4"/></button><button className="sibs-btn-primary" onClick={()=>open("add")}><Plus className="h-4 w-4"/> Add Locker</button></div>}/>
 {error&&!dialog&&<p role="alert" className="text-red-700">{error}</p>}
 <MetricGrid columns={4} className="w-full">{[["Total Lockers","total",FolderLock,"navy"],["Available","available",CheckCircle,"emerald"],["Occupied","occupied",Users,"navy"],["Under Maintenance","maintenance",Clock3,"amber"]].map(([name,key,icon,tone])=>loading?<MetricCardSkeleton key={key} label={name}/>:<MetricCard key={key} label={name} value={Number(result.counts[key]||0).toLocaleString("en-PH")} description={{total:"Registered company lockers",available:"Ready for assignment",occupied:"Assigned to employees",maintenance:"Temporarily unavailable"}[key]} icon={icon} tone={tone}/>)}</MetricGrid>
 <section className="sibs-page-card-in sibs-card flex shrink-0 grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
 <div className="border-b border-sibs-border p-4 sm:p-5 2xl:p-6 font-jakarta">
 <h3 className="font-heading text-sm 2xl:text-base font-bold text-sibs-navy tracking-tight">Locker Records</h3>
 <div className="mt-4 flex flex-col gap-3 overflow-visible xl:flex-row xl:items-end">
 <div className="relative w-full min-w-0 xl:min-w-[180px] xl:flex-[1_1_220px] 2xl:min-w-[280px] 2xl:flex-[1_1_360px]"><SearchInput label="Search" labelClassName="sibs-text-micro font-extrabold tracking-normal text-sibs-navy" value={draft} onChange={setDraft} onSearch={submitSearch} showMobileSearch={false} placeholder="Search by locker number, employee name or SiBS ID..."/></div>
 <div className="w-full xl:w-[150px] 2xl:w-[210px] xl:flex-none"><SelectDropdown className="sibs-employee-directory-filter" label="Office Location" labelClassName="sibs-text-micro font-extrabold tracking-normal text-sibs-navy" value={location} options={officeLocationFilters} onChange={v=>{setLocation(v);setPage(1);}} clearable={false} searchable/></div>
 <div className="w-full xl:w-[150px] 2xl:w-[210px] xl:flex-none"><SelectDropdown className="sibs-employee-directory-filter" label="Status" labelClassName="sibs-text-micro font-extrabold tracking-normal text-sibs-navy" value={status} options={[{value:"",label:"All Statuses"},...statuses]} onChange={v=>{setStatus(v);setPage(1);}} clearable={false}/></div>
 </div><SearchSubmitButton onSearch={submitSearch} className="mt-4"/></div>
 <div className="min-h-0 flex-1 p-4 sm:p-5 2xl:p-6"><div className="overflow-hidden rounded-xl border border-sibs-border bg-white shadow-xs">
   <ResponsiveTableShell
    mobileContent={
     <div className="space-y-3 p-3.5 sm:p-4">
      {loading?<DataCard.Skeleton count={5} lines={3}/>:!result.data.length?<DataCard.Empty title="No lockers found"/>:
       result.data.map(row=><button
        key={row.id} type="button" onClick={()=>openDetails(row)}
        className="block w-full rounded-xl text-left transition hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sibs-orange"
        aria-label={`View locker ${row.lockerNumber} details and history`}
       >
        <DataCard>
         <DataCard.Header avatar={row.sibsId ? <LockerEmployeeAvatar employee={row}/> : null} title={`Locker ${row.lockerNumber}`} subtitle={row.location} badge={badge(row)}/>
         <DataCard.ContextRow><span>{row.employeeName||"Unassigned"}</span><span>{row.sibsId||"—"}</span></DataCard.ContextRow>

        </DataCard>
       </button>)
      }
     </div>
    }
    desktopContent={
     <div className="max-h-[480px] 2xl:max-h-[640px] overflow-auto sibs-scrollbar">
      <table className="w-full min-w-[720px] table-fixed border-collapse text-left">
       <thead className="sticky top-0 z-10 bg-sibs-surface">
        <tr className="border-b border-sibs-border">{["Locker Number","Employee","SiBS ID","Office Location","Status","Assigned Date"].map((v,i)=><th scope="col" key={v} style={{width:["14%","28%","12%","16%","15%","15%"][i]}} className="px-3 2xl:px-4 py-2.5 2xl:py-3 sibs-text-micro font-extrabold uppercase tracking-wider text-sibs-muted">{v}</th>)}</tr>
       </thead>
       <tbody className="divide-y divide-sibs-border">
        {loading?<TableSkeletonRows count={15} columns={6} cellClassName="px-3 2xl:px-4 py-3 align-middle"/>:!result.data.length?<TableEmptyRow colSpan={6} title="No lockers found"/>:
         result.data.map(row=><tr
          key={row.id}
          role="button"
          tabIndex={0}
          aria-label={`View locker ${row.lockerNumber} details and history`}
          onClick={()=>openDetails(row)}
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openDetails(row);}}}
          className="group cursor-pointer transition-colors hover:bg-sibs-cream-light focus-visible:bg-sibs-cream-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sibs-orange/30"
         >
          <td className="px-3 2xl:px-4 py-3 align-middle sibs-text-xs font-extrabold text-sibs-orange">{row.lockerNumber}</td>
          <td className="px-3 2xl:px-4 py-3 align-middle">
            {row.sibsId ? (
              <div className="flex min-w-0 items-center gap-3">
                <LockerEmployeeAvatar employee={row}/>
                <span className="min-w-0 break-words sibs-text-xs font-extrabold text-sibs-navy">{row.employeeName || "Employee"}</span>
              </div>
            ) : <span className="sibs-text-xs font-bold text-sibs-muted">Unassigned</span>}
          </td>
          <td className="px-3 2xl:px-4 py-3 align-middle break-words sibs-text-xs font-extrabold text-sibs-navy">{row.sibsId || "—"}</td>
          <td className="px-3 2xl:px-4 py-3 align-middle break-words sibs-text-xs font-extrabold text-sibs-navy">{row.location || "—"}</td>
          <td className="px-3 2xl:px-4 py-3 align-middle">{badge(row)}</td>
          <td className="px-3 2xl:px-4 py-3 align-middle sibs-text-xs">{row.assignedAt?formatLockerDate(row.assignedAt):"—"}</td>
         </tr>)
        }
       </tbody>
      </table>
     </div>
    }
   />
  </div></div>
 <div className="shrink-0 px-4 pb-4 sm:px-5 sm:pb-5"><TablePagination currentPage={page} totalPages={Math.max(1,Math.ceil(result.total/15))} totalRecords={result.total} pageSize={15} loadedCount={result.data.length} recordLabel="lockers" onPageChange={setPage} loading={loading}/></div></section></div></main>
 <ModalShell
  open={!!dialog}
  onClose={close}
  closeDisabled={busy}
  autoDetectDirty={false}
  title={modalTitles[dialog?.type]||"Locker"}
  subtitle={dialog?.type==="add"?"Register a locker in the company inventory.":dialog?.type==="edit"?"Update this locker's inventory details.":dialog?.type==="assign"?"Search and select an employee to assign this locker.":dialog?.type==="release"?"Return this locker to available inventory.":"View locker information, assignments, and history."}
  icon={FolderLock}
  maxWidth={dialog?.type==="details"?"max-w-6xl":"max-w-xl"}
  bodyClassName={dialog?.type==="details"?"bg-sibs-surface p-4 sm:p-5 2xl:p-6":"p-5 2xl:p-6"}
  footerMeta={dialog?.type==="details"?<span className="sibs-text-xs text-sibs-muted">Locker {dialog.row.lockerNumber} · {dialog.row.location}</span>:null}
   footer={dialog?.type==="details"?<>
    <button type="button" className="sibs-btn-secondary" onClick={close}>Close</button>
    <div className="flex flex-wrap items-center gap-2">
     {dialog.row.status==="available"&&<button type="button" className="sibs-btn-primary" onClick={()=>open("assign",dialog.row)}>Assign Locker</button>}
     {dialog.row.status!=="occupied"&&<button type="button" className="sibs-btn-secondary" onClick={()=>open("edit",dialog.row)}>Edit Locker</button>}
     {dialog.row.status==="occupied"&&<button type="button" className="sibs-btn-primary" onClick={()=>open("release",dialog.row)}>Release Locker</button>}
    </div>
   </>:<>
    <button type="button" className="sibs-btn-secondary" disabled={busy} onClick={close}>Cancel</button>
    <button type="button" className="sibs-btn-primary" disabled={busy||(dialog?.type==="assign"&&(!form.sibsId||searchingEmployees))} onClick={save}>
     {busy?<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true"/>:null}
     {busy?"Saving…":dialog?.type==="add"?"Add Locker":dialog?.type==="edit"?"Save Changes":dialog?.type==="assign"?"Assign Locker":"Release Locker"}
    </button>
   </>}
 >
  {error&&dialog&&<p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
   {dialog?.type==="details"&&
    <div className="space-y-4">
     <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
      <div className="flex items-center gap-4 rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
       <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-sibs-navy text-white"><FolderLock size={25}/></span>
       <div className="min-w-0"><h3 className="break-words text-lg font-extrabold text-sibs-navy">Locker {dialog.row.lockerNumber}</h3><p className="mt-1 sibs-text-xs text-sibs-muted">{dialog.row.location}</p></div>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
       <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy"><CheckCircle size={20}/></span><div><p className="sibs-text-xs text-sibs-muted">Locker Status</p><p className="mt-1 font-bold text-sibs-navy">{label(dialog.row.status)}</p></div></div>{badge(dialog.row)}
      </div>
     </div>
     <section className="rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
      <div className="flex items-center gap-3 border-b border-sibs-border pb-4"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy"><Info size={18}/></span><div><h3 className="font-heading font-bold text-sibs-navy">Locker Information</h3><p className="sibs-text-xs text-sibs-muted">Inventory details and current employee assignment</p></div></div>
      <dl className="grid gap-x-6 gap-y-6 pt-5 sm:grid-cols-2 lg:grid-cols-3">
       {[[FolderLock,"Locker Number",dialog.row.lockerNumber],[MapPin,"Office Location",dialog.row.location||"—"],[CheckCircle,"Status",label(dialog.row.status)],[UserRound,"Assigned Employee",dialog.row.employeeName||"Unassigned"],[Fingerprint,"SiBS ID",dialog.row.sibsId||"—"],[CalendarDays,"Assigned Date",dialog.row.assignedAt?formatLockerDate(dialog.row.assignedAt):"Not assigned"]].map(([Icon,title,value])=><div key={title} className="flex min-w-0 items-start gap-3">
         {title==="Assigned Employee"&&dialog.row.sibsId
          ? <LockerEmployeeAvatar employee={dialog.row} size="md"/>
          : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy"><Icon size={17}/></span>}
         <div className="min-w-0"><dt className="sibs-text-xs text-sibs-muted">{title}</dt><dd className="mt-1 break-words sibs-text-sm font-extrabold text-sibs-navy">{value}</dd></div>
        </div>)}
      </dl>
     </section>
     <section className="rounded-2xl border border-sibs-border bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-center gap-3 border-b border-sibs-border pb-4"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sibs-surface text-sibs-navy"><History size={18}/></span><div><h3 className="font-heading font-bold text-sibs-navy">Assignment History</h3><p className="sibs-text-xs text-sibs-muted">Current and previous locker occupants</p></div></div>
      <div className="space-y-3">
       {historyLoading?<div className="flex items-center gap-2 rounded-xl bg-sibs-surface p-4 sibs-text-xs text-sibs-muted"><Loader2 className="h-4 w-4 animate-spin"/>Loading assignment history…</div>:
        historyError?<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 sibs-text-xs text-red-700">
         <p>{historyError}</p>
         <button type="button" onClick={()=>loadHistory(dialog.row)} className="mt-2 font-bold underline">Try again</button>
        </div>:
        !history.length?<p className="rounded-xl bg-sibs-surface p-4 sibs-text-xs text-sibs-muted">No assignments have been recorded for this locker.</p>:
        history.map((h,i)=><div key={`${h.sibsId}-${h.assignedAt||i}`} className="rounded-xl border border-sibs-border p-4 sibs-text-xs">
         <div className="flex items-start justify-between gap-3">
          <p className="font-bold text-sibs-navy">{h.employeeName||"Employee"} <span className="font-bold text-sibs-navy">(SiBS ID {h.sibsId})</span></p>
          <span className={h.releasedAt?"sibs-badge-neutral":"sibs-badge-success"}>{h.releasedAt?"Released":"Current"}</span>
         </div>
         <div className="mt-3 space-y-2">
          <p className="break-words text-sibs-muted"><span className="font-semibold">Assigned Date:</span>{" "}<strong className="font-extrabold text-sibs-navy">{h.assignedAt?formatLockerDate(h.assignedAt, true).toLocaleUpperCase("en-PH"):"—"}</strong></p>
          <p className="break-words text-sibs-muted"><span className="font-semibold">Assigned By:</span>{" "}<strong className="font-extrabold text-sibs-navy">{formatLockerAuditActor(h.assignedBy,h.assignedByName).toLocaleUpperCase("en-PH")}</strong></p>
          <p className="break-words text-sibs-muted"><span className="font-semibold">Release:</span>{" "}<strong className="font-extrabold text-sibs-navy">{h.releasedAt?formatLockerDate(h.releasedAt, true).toLocaleUpperCase("en-PH"):"NOT YET RELEASED"}</strong></p>
          {h.releasedAt&&<p className="break-words text-sibs-muted"><span className="font-semibold">Released By:</span>{" "}<strong className="font-extrabold text-sibs-navy">{formatLockerAuditActor(h.releasedBy,h.releasedByName).toLocaleUpperCase("en-PH")}</strong></p>}
         </div>
        </div>)
       }
      </div>
     </section>
    </div>
   }
  {["add","edit"].includes(dialog?.type)&&
   <div className="space-y-5">
    <p className="sibs-text-xs text-sibs-muted">Provide the locker details below. The locker number must be unique within its office location.</p>
    <div>
     <label htmlFor="locker-number-input" className="mb-1 block sibs-text-xs font-bold text-sibs-navy">Locker Number <span className="text-sibs-orange">*</span></label>
     <input id="locker-number-input" className="sibs-dashboard-input h-10 w-full rounded-[10px] px-3 text-xs font-semibold" value={form.lockerNumber||""} maxLength={64} autoComplete="off" placeholder="Enter locker number" onChange={e=>field("lockerNumber",e.target.value)}/>
    </div>
    <SelectDropdown label="Office Location" value={form.location||""} options={officeLocations} placeholder="Select office location" onChange={v=>field("location",v)} clearable={false} required/>
    <SelectDropdown label="Status" value={form.status} options={statuses.filter(s=>s.value!=="occupied")} onChange={v=>field("status",v)} clearable={false} required/>
   </div>}
  {dialog?.type==="assign"&&
   <div className="space-y-4">
    <div className="rounded-xl border border-sibs-border bg-sibs-surface p-3">
     <p className="sibs-text-xs font-bold text-sibs-navy">Locker {dialog.row.lockerNumber}</p>
     <p className="mt-0.5 sibs-text-xs text-sibs-muted">{dialog.row.location} · Available for assignment</p>
    </div>
    <div>
     <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
       <SearchInput label="Find Employee" value={lookup} placeholder="Search employee name or SiBS ID" showMobileSearch={false}
        onChange={v=>{lookupRequestRef.current+=1;setLookup(v);setSearchingEmployees(false);setLookupSearched(false);setLookupMessage("");setMatches([]);field("sibsId","");}}
        onSearch={find} searchDisabled={busy||searchingEmployees} searching={searchingEmployees}/>
      </div>
      <button type="button" className="sibs-btn-secondary flex h-10 shrink-0 items-center justify-center gap-2" disabled={busy||searchingEmployees||!lookup.trim()} onClick={find}>
       {searchingEmployees?<Loader2 className="h-4 w-4 animate-spin"/>:<Search className="h-4 w-4"/>} {searchingEmployees?"Searching…":"Search"}
      </button>
     </div>
     <p className="mt-2 sibs-text-micro text-sibs-muted">Press Enter or select Search to load matching employees.</p>
    </div>
    {lookupMessage&&<p role={lookupSearched?"status":"alert"} className="rounded-lg border border-sibs-border bg-sibs-surface p-3 sibs-text-xs text-sibs-navy">{lookupMessage}</p>}
    {lookupSearched&&matches.length>0&&
     <div className="space-y-2">
      <p className="sibs-text-xs font-bold text-sibs-navy">Matching Employees <span className="font-normal text-sibs-muted">({matches.length}{matches.length===30?"+":""})</span></p>
      <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-sibs-border p-2 sibs-scrollbar" role="group" aria-label="Select an employee">
       {matches.map(m=><button type="button" key={String(m.sibsId)} onClick={()=>field("sibsId",String(m.sibsId))}
        className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition ${String(form.sibsId)===String(m.sibsId)?"border-sibs-orange bg-sibs-cream-light":"border-transparent hover:border-sibs-border hover:bg-sibs-surface"}`}
        aria-pressed={String(form.sibsId)===String(m.sibsId)}>
        <LockerEmployeeAvatar employee={m} allowRowClick />
        <span className="min-w-0 flex-1"><span className="block truncate sibs-text-xs font-bold text-sibs-navy">{m.employeeName}</span><span className="block sibs-text-micro text-sibs-muted">SiBS ID {m.sibsId}{m.accountName?` · ${m.accountName}`:""}</span></span>
        {String(form.sibsId)===String(m.sibsId)?<Check size={17} className="shrink-0 text-sibs-orange"/>:null}
       </button>)}
      </div>
     </div>}
    {!!form.sibsId&&<p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 sibs-text-xs font-semibold text-emerald-800">
     Selected: {matches.find(m=>String(m.sibsId)===String(form.sibsId))?.employeeName||"Employee"} (SiBS ID {form.sibsId})
    </p>}
   </div>}
  {dialog?.type==="release"&&
   <div className="space-y-2">
    <p className="sibs-text-sm text-sibs-navy">Release <strong>Locker {dialog.row.lockerNumber}</strong> from <strong>{dialog.row.employeeName||dialog.row.sibsId}</strong>?</p>
    <p className="sibs-text-xs text-sibs-muted">The locker will become available and the assignment will remain in its history.</p>
   </div>}

 </ModalShell></div>;
}

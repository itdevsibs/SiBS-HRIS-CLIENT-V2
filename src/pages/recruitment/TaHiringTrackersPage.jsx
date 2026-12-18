import {useEffect, useMemo, useState} from "react";
import {NavLink, Navigate, useParams} from "react-router-dom";
import {BriefcaseBusiness, CheckCircle2, ClipboardList, Download, MapPin, Pencil, RefreshCw, Users, XCircle} from "lucide-react";
import Header from "@/components/layout/Header";
import SiBSDataLoader from "@/components/ui/SiBSDataLoader";
import {MetricCard, MetricGrid, ModalShell, PageHeaderHero, SearchInput, SelectDropdown, TablePagination} from "@/components/ui";
import api from "@/lib/axios/api-template";

const ENDPOINT="/api/ta-hiring-trackers";
const WRITE_HEADERS={"X-HRIS-TA-Tracker-Request":"1"};
const PAGE_SIZE=20;
const TABS=[
  {key:"mabini",title:"Mabini Hiring",icon:MapPin,description:"Track Mabini onsite hiring, job fair activities and each applicant’s recruitment progress."},
  {key:"shared-services",title:"Support / Shared Services Applicants",icon:BriefcaseBusiness,description:"Monitor applicants for support functions, internal promotions and external recruitment."}
];
const EVENTS=[{value:"",label:"Not verified"},{value:"onsite",label:"Onsite hiring"},{value:"job_fair",label:"Job fair"},{value:"other",label:"Other Mabini hiring activity"}];
const SUPPORT=[{value:"",label:"Not classified"},{value:"internal_promotion",label:"Internal promotion"},{value:"external",label:"External recruitment"},{value:"support_unclassified",label:"Support applicant · type not recorded"}];
const OUTCOMES=["Hired","In progress","Not hired / closed","Unconfirmed"];
// These exact department names are suggested support functions from the
// implementation brief. A user may select any actual HRIS department instead;
// no job-title inference or automatic internal/external classification.
const SUPPORT_DEPARTMENTS=new Set([
  "it","information technology","it department","web development","software management","software development",
  "talent acquisition","human resources","hr","hr department","human resource","shared services",
  "support services","corporate shared services","administration","administrative services"
]);
const normalize=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
const labelFor=(list,value)=>list.find(item=>item.value===value)?.label||"Not recorded";
const suggestedSupport=row=>SUPPORT_DEPARTMENTS.has(normalize(row.department));
const dateLabel=value=>{
  if(!value)return "—";
  const dt=new Date(`${value.slice(0,10)}T00:00:00Z`);
  return Number.isFinite(+dt)?dt.toLocaleDateString("en-PH",{year:"numeric",month:"short",day:"numeric",timeZone:"UTC"}):"—";
};
const errorText=(error,fallback)=>error?.response?.data?.message||error?.message||fallback;
const selectedDepartmentKey=row=>row.departmentId?`id:${row.departmentId}`:row.department?`name:${row.department}`:"";
const csvCell=value=>{
  let text=String(value??"");
  if(/^[\s]*[=+\-@]|^[\t\r\n]/.test(text))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
};
function exportRows(rows,isMabini){
  const headings=["Lead ID","Candidate ID","Applicant","Department","Role / position","Site preference","Source","Logged / applied date","Application stage","Outcome",
    ...(isMabini?["Verified activity","Event date","Event / batch"]:["Support applicant type"])];
  const fileRows=rows.map(r=>[r.leadId,r.candidateId,r.name,r.department,r.position,r.site,r.source,r.date,r.stage,r.outcome,
    ...(isMabini?[labelFor(EVENTS,r.mabiniEventType),r.eventDate,r.eventBatch]:[labelFor(SUPPORT,r.supportType)])]);
  const blob=new Blob(["\ufeff",[headings,...fileRows].map(row=>row.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);const link=document.createElement("a");
  link.href=url;link.download=isMabini?"SiBS_Mabini_Hiring.csv":"SiBS_Support_Shared_Services_Applicants.csv";
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function Outcome({value}){
  const tone=value==="Hired"?"bg-emerald-50 text-emerald-700 border-emerald-200":value==="Not hired / closed"?"bg-rose-50 text-rose-700 border-rose-200":"bg-amber-50 text-amber-700 border-amber-200";
  return <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold ${tone}`}>{value}</span>;
}

function ClassificationModal({row,isMabini,onClose,onSaved}){
  const [form,setForm]=useState({recordKey:row.key,mabiniEventType:row.mabiniEventType||"",eventDate:row.eventDate||"",
    eventBatch:row.eventBatch||"",supportType:row.supportType||""});
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const change=(key,value)=>setForm(old=>({...old,[key]:value}));
  const initial={recordKey:row.key,mabiniEventType:row.mabiniEventType||"",eventDate:row.eventDate||"",
    eventBatch:row.eventBatch||"",supportType:row.supportType||""};
  async function save(e){
    e.preventDefault();if(busy)return;
    setBusy(true);setError("");
    try{
      const {data}=await api.put(`${ENDPOINT}/classification`,{...form,scope:isMabini?"mabini":"shared-services"},{headers:WRITE_HEADERS,timeout:25000});
      if(data?.success!==true)throw Error(data?.message||"Classification was not saved.");
      onSaved();
    }catch(e){setError(errorText(e,"Unable to save classification."));}
    finally{setBusy(false);}
  }
  return <ModalShell open onClose={onClose} title={isMabini?"Mabini Hiring Activity":"Support Applicant Classification"} subtitle="Update tracking information without changing the applicant’s recruitment stage."
    icon={isMabini?MapPin:BriefcaseBusiness} maxWidth="max-w-xl" closeDisabled={busy}
    isDirty={JSON.stringify(initial)!==JSON.stringify(form)}
    footer={<div className="flex w-full justify-end gap-2">
      <button type="button" disabled={busy} className="sibs-btn-secondary" onClick={onClose}>Cancel</button>
      <button form="ta-tracker-classification" type="submit" disabled={busy} className="sibs-btn-primary">{busy?"Saving…":"Save classification"}</button>
    </div>}>
    <form id="ta-tracker-classification" onSubmit={save} className="space-y-4">
      <div className="rounded-xl border border-sibs-border bg-sibs-surface p-4">
        <p className="text-sm font-extrabold text-sibs-navy">{row.name}</p>
        <p className="mt-1 text-xs text-sibs-muted">{[row.candidateId||row.leadId,row.position,row.department].filter(Boolean).join(" · ")}</p>
        <div className="mt-2"><Outcome value={row.outcome}/></div>
      </div>
      {error&&<p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">{error}</p>}
      {isMabini?<><SelectDropdown label="Verified Mabini hiring activity" value={form.mabiniEventType} options={EVENTS} clearable={false} disabled={busy}
        onChange={value=>setForm(old=>({...old,mabiniEventType:value||"",...(!value?{eventDate:"",eventBatch:""}:{})}))}/>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-bold text-sibs-navy">Activity date
            <input className="sibs-input mt-1 w-full" type="date" disabled={busy||!form.mabiniEventType} value={form.eventDate} onChange={e=>change("eventDate",e.target.value)}/>
          </label>
          <label className="text-xs font-bold text-sibs-navy">Event / batch
            <input className="sibs-input mt-1 w-full" maxLength={120} disabled={busy||!form.mabiniEventType} value={form.eventBatch} onChange={e=>change("eventBatch",e.target.value)} placeholder="Event or batch name"/>
          </label>
        </div>
        <p className="text-xs text-sibs-muted">Select an activity only after confirming the applicant attended a Mabini hiring event. Site preference alone does not establish attendance.</p>
      </>:<><SelectDropdown label="Support / Shared Services type" value={form.supportType} options={SUPPORT} clearable={false} disabled={busy} onChange={v=>change("supportType",v||"")}/>
        <p className="text-xs text-sibs-muted">Confirm internal promotion or external recruitment from the existing application record. Unverified entries remain unclassified.</p></>}
    </form>
  </ModalShell>;
}

function TrackerContent({view}){
  const isMabini=view==="mabini",tab=TABS.find(t=>t.key===view);
  const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [revision,setRevision]=useState(0),[selected,setSelected]=useState(null);
  const [search,setSearch]=useState(""),[scope,setScope]=useState("tracked"),[department,setDepartment]=useState("");
  const [outcome,setOutcome]=useState(""),[classification,setClassification]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState(""),[dateBasis,setDateBasis]=useState("registered");
  const [page,setPage]=useState(1);
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError("");setData(null);
    api.get(`${ENDPOINT}/records`,{signal:controller.signal,timeout:90000}).then(({data:response})=>{
      if(response?.success!==true||!Array.isArray(response.data?.records))throw Error(response?.message||"Invalid recruitment tracker response.");
      if(!controller.signal.aborted)setData(response.data);
    }).catch(e=>{if(!controller.signal.aborted)setError(errorText(e,"Tracker source unavailable."));})
    .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[revision]);
  const records=data?.records||[];
  const departments=useMemo(()=>{
    const options=new Map();
    for(const r of records){const key=selectedDepartmentKey(r);if(key&&r.department)options.set(key,r.department);}
    return [{value:"",label:"All departments"},...[...options].map(([value,label])=>({value,label})).sort((a,b)=>a.label.localeCompare(b.label))];
  },[records]);
  const filtered=useMemo(()=>records.filter(row=>{
    const matchDepartment=!department||selectedDepartmentKey(row)===department;
    if(!matchDepartment)return false;
    if(isMabini){
      if(scope==="tracked"&&!row.siteMabini&&!row.mabiniEventType)return false;
      if(scope==="confirmed"&&!row.mabiniEventType)return false;
    }else{
      if(scope==="tracked"&&!row.supportType&&!suggestedSupport(row)&&!department)return false;
      if(scope==="confirmed"&&!row.supportType)return false;
    }
    const raw=isMabini?row.mabiniEventType:row.supportType;
    if(classification==="unknown"&&raw||classification&&classification!=="unknown"&&classification!==raw)return false;
    if(outcome&&outcome!==row.outcome)return false;
    const filterDate=dateBasis==="event"?row.eventDate:row.date;
    if((from&&(!filterDate||filterDate<from))||(to&&(!filterDate||filterDate>to)))return false;
    if(search&&!normalize([row.name,row.leadId,row.candidateId,row.position,row.department,row.source,row.eventBatch].join(" ")).includes(normalize(search)))return false;
    return true;
  }),[records,isMabini,department,scope,classification,outcome,from,to,search,dateBasis]);
  const totalPages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE)),currentPage=Math.min(page,totalPages);
  const pageRows=filtered.slice((currentPage-1)*PAGE_SIZE,currentPage*PAGE_SIZE);
  const edit=(setter,value)=>{setter(value);setPage(1);};
  const scopeOptions=[
    {value:"tracked",label:isMabini?"Mabini site or confirmed activity":"Support departments or classified applicants"},
    {value:"confirmed",label:isMabini?"Verified Mabini hiring activities":"Classified support applicants"},
    {value:"all",label:"All applicant records"},
  ];
  const activityOptions=[{value:"",label:"All types"},...(isMabini?EVENTS:SUPPORT).map(item=>item.value?item:{...item,value:"unknown"})];
  const columns=isMabini?["Applicant","Site preference","Source","Registered","Hiring activity / batch","Pipeline stage","Outcome",""]:["Applicant","Department / position","Site preference","Registered","Applicant type","Pipeline stage","Outcome",""];
  const dateError=from&&to&&from>to;
  function reset(){setSearch("");setScope("tracked");setDepartment("");setOutcome("");setClassification("");setFrom("");setTo("");setDateBasis("registered");setPage(1);}
  return <div className="sibs-dashboard-shell">
    <div className="shrink-0"><Header/></div>
    <main className="sibs-dashboard-main-wide">
      <div className="mx-auto flex min-h-full w-full max-w-[1700px] flex-col gap-4 sm:gap-5">
        <PageHeaderHero kicker="Recruitment Pipeline" title={tab.title} description={tab.description}
          actions={<div className="flex flex-wrap gap-2">
            <button type="button" className="sibs-btn-icon" aria-label="Refresh tracker" title="Refresh tracker" disabled={loading} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={16} className={loading?"animate-spin":""}/></button>
            <button type="button" className="sibs-btn-secondary" disabled={loading||!filtered.length||Boolean(dateError)} onClick={()=>exportRows(filtered,isMabini)}><Download size={15}/> Export CSV</button>
          </div>}/>
        <nav aria-label="Hiring trackers" className="sibs-card flex flex-wrap gap-1 rounded-xl p-1">
          {TABS.map(item=><NavLink key={item.key} to={`/recruitment/hiring-trackers/${item.key}`} className={({isActive})=>`flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-extrabold transition ${isActive?"bg-sibs-navy text-white":"text-sibs-navy hover:bg-sibs-surface"}`}><item.icon size={15}/>{item.title}</NavLink>)}
        </nav>
        {notice&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">{notice}</p>}
        {error&&<p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-800">{error}</p>}
        {data&&(data.ambiguousLinks>0||!data.departmentSourceAvailable)&&<p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          {data.ambiguousLinks>0?`${data.ambiguousLinks} ambiguous application links require review; these are not merged by name. `:""}
          {!data.departmentSourceAvailable?"Department master is temporarily unavailable; only existing recorded labels and manual classifications are shown.":""}
        </p>}
        {data&&<MetricGrid columns={4}>
          <MetricCard label="Records in filtered scope" value={filtered.length.toLocaleString("en-PH")} icon={Users} tone="navy"/>
          <MetricCard label={isMabini?"Verified Mabini activity":"Classified support applicants"} value={filtered.filter(r=>isMabini?r.mabiniEventType:r.supportType).length.toLocaleString("en-PH")} icon={ClipboardList} tone="indigo"/>
          <MetricCard label="Hired" value={filtered.filter(r=>r.outcome==="Hired").length.toLocaleString("en-PH")} icon={CheckCircle2} tone="emerald"/>
          <MetricCard label="Not hired / closed" value={filtered.filter(r=>r.outcome==="Not hired / closed").length.toLocaleString("en-PH")} icon={XCircle} tone="rose"/>
        </MetricGrid>}
        <section className="sibs-card min-w-0 rounded-2xl border border-sibs-border bg-white">
          <div className="border-b border-sibs-border p-4 sm:p-5">
            <h2 className="font-heading text-sm font-extrabold text-sibs-navy">Applicant records</h2>
            <p className="mt-1 text-xs text-sibs-muted">{isMabini?"Site preferences identify potential Mabini applicants; verified activities are recorded separately.":"Suggested support functions use named HRIS departments. Confirm whether applicants are internal or external."}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <SearchInput label="Search applicants" value={search} onChange={v=>edit(setSearch,v)} placeholder="Name, candidate ID, role, batch…"/>
              <SelectDropdown label="Scope" options={scopeOptions} value={scope} onChange={v=>edit(setScope,v||"tracked")} clearable={false}/>
              <SelectDropdown label="Department" options={departments} value={department} onChange={v=>edit(setDepartment,v||"")} searchable clearable={false}/>
              <SelectDropdown label="Outcome" options={[{value:"",label:"All outcomes"},...OUTCOMES.map(v=>({value:v,label:v}))]} value={outcome} onChange={v=>edit(setOutcome,v||"")} clearable={false}/>
              <SelectDropdown label={isMabini?"Hiring activity":"Applicant type"} options={activityOptions} value={classification} onChange={v=>edit(setClassification,v||"")} clearable={false}/>
              {isMabini&&<SelectDropdown label="Date basis" options={[{value:"registered",label:"Registration / application date"},{value:"event",label:"Hiring activity date"}]} value={dateBasis} clearable={false} onChange={v=>edit(setDateBasis,v||"registered")}/>}
              <label className="text-xs font-bold text-sibs-navy">From date<input type="date" className="sibs-input mt-1 w-full" value={from} max={to||undefined} onChange={e=>edit(setFrom,e.target.value)}/></label>
              <label className="text-xs font-bold text-sibs-navy">To date<input type="date" className="sibs-input mt-1 w-full" value={to} min={from||undefined} onChange={e=>edit(setTo,e.target.value)}/></label>
              <div className="flex items-end"><button type="button" className="sibs-btn-secondary w-full" onClick={reset}>Clear filters</button></div>
            </div>
            {dateError&&<p role="alert" className="mt-2 text-xs text-rose-700">The end date must not precede the start date.</p>}
          </div>
          {loading?<div className="flex min-h-[270px] items-center justify-center"><SiBSDataLoader title="Loading applicant records…" description="Reconciling existing Applicant Leads, Talent Pool and Candidate Pipeline records."/></div>:
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1060px] border-collapse text-left text-xs"><thead className="bg-sibs-surface text-[10px] font-extrabold uppercase tracking-wide text-sibs-navy">
                <tr>{columns.map((c,i)=><th key={i} scope="col" className="px-3 py-3 whitespace-nowrap">{c||"Actions"}</th>)}</tr></thead>
                <tbody>
                  {dateError||!pageRows.length?<tr><td colSpan={columns.length} className="px-4 py-12 text-center text-sibs-muted">{error?"Tracker records unavailable. Refresh to retry.":dateError?"Choose a valid date range.":"No matching applicants. Change the scope or filters to find existing records."}</td></tr>:
                    pageRows.map(row=><tr key={row.key} className="border-b border-sibs-border last:border-0 hover:bg-sibs-surface/50">
                      <td className="min-w-[180px] px-3 py-3"><p className="font-extrabold text-sibs-navy">{row.name}</p><p className="mt-1 text-[11px] text-sibs-muted">{row.candidateId||row.leadId||"No applicant reference recorded"}</p></td>
                      {!isMabini&&<td className="min-w-[150px] px-3 py-3"><p className="font-semibold text-sibs-navy">{row.department||"Not recorded"}</p><p className="mt-1 text-sibs-muted">{row.position||"Position not recorded"}</p></td>}
                      <td className="px-3 py-3">{row.site||"Not recorded"}{isMabini&&row.siteMabini&&<p className="mt-1 text-[11px] text-sibs-muted">{row.mabiniSiteEvidence?.join(", ")}</p>}</td>
                      {isMabini&&<td className="px-3 py-3">{row.source||"Not recorded"}</td>}
                      <td className="whitespace-nowrap px-3 py-3">{dateLabel(row.date)}</td>
                      <td className="min-w-[160px] px-3 py-3">
                        <p className="font-semibold text-sibs-navy">{labelFor(isMabini?EVENTS:SUPPORT,isMabini?row.mabiniEventType:row.supportType)}</p>
                        {isMabini&&row.mabiniEventType&&<p className="mt-1 text-sibs-muted">{[row.eventBatch,row.eventDate?dateLabel(row.eventDate):""].filter(Boolean).join(" · ")||"No event date / batch recorded"}</p>}
                        {!isMabini&&!row.supportType&&suggestedSupport(row)&&<p className="mt-1 text-sibs-muted">Support department match</p>}
                      </td>
                      <td className="px-3 py-3">{row.stage||"Not recorded"}</td><td className="px-3 py-3"><Outcome value={row.outcome}/></td>
                      <td className="px-3 py-3"><button type="button" className="sibs-btn-icon" title="Classify applicant" aria-label={`Classify ${row.name}`} onClick={()=>setSelected(row)}><Pencil size={15}/></button></td>
                    </tr>)}
                </tbody>
              </table>
            </div>}
          {data&&<div className="border-t border-sibs-border px-4 py-3"><TablePagination currentPage={currentPage} totalPages={totalPages} totalRecords={dateError?0:filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} loading={loading} recordLabel="applicants"/></div>}
        </section>
        {data&&<p className="px-1 text-xs text-sibs-muted">Hired status comes from the recorded hiring stage. Closed or dropped-off records remain visible; historical spreadsheet-only records are not imported.</p>}
      </div>
    </main>
    {selected&&<ClassificationModal key={selected.key} row={selected} isMabini={isMabini} onClose={()=>setSelected(null)} onSaved={()=>{setSelected(null);setNotice("Tracker classification saved.");setRevision(v=>v+1);}}/>}
  </div>;
}

export default function TaHiringTrackersPage(){
  const {view}=useParams();
  if(!TABS.some(t=>t.key===view))return <Navigate replace to="/recruitment/hiring-trackers/mabini"/>;
  return <TrackerContent key={view} view={view}/>;
}

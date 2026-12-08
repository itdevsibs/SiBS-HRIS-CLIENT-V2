import SiBSDataLoader from "@/components/ui/SiBSDataLoader";
import {useEffect,useState} from "react";
import {CalendarDays,RefreshCw} from "lucide-react";
import {ModalShell,SearchInput} from "@/components/ui";
import api from "@/lib/axios/api-template";
import {accountAbsenceParams,accountAbsenceReconciliation} from "./hrReportAccountScope";

const dayLabel=value=>new Date(`${value}T00:00:00Z`).toLocaleDateString("en-PH",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
const timeLabel=value=>{
 const m=String(value??"").match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
 return m?`${+m[1]%12||12}:${m[2]}${m[3]?`:${m[3]}`:""} ${+m[1]>=12?"PM":"AM"}`:"—";
};
const cell="px-3 py-2.5 sibs-text-xs align-top";
export default function AccountAbsencesModal({reportQuery,account,window,onClose}){
 const [data,setData]=useState(null),[error,setError]=useState(""),[reload,setReload]=useState(0),[search,setSearch]=useState(""),[page,setPage]=useState(1);
 useEffect(()=>{
  const controller=new AbortController();
  let timer, first=true;
  setData(null);setError("");
  async function load(){
   try{
    const {data:response}=await api.get("/api/insights/hr-reports/account-absences",{params:accountAbsenceParams(reportQuery,account,window,Boolean(first&&reload)),signal:controller.signal,timeout:30000});
    first=false;
    if(response?.success!==true||!response.data)throw Error("Invalid response");
    if(controller.signal.aborted)return;
    setData(response.data);
    if(["queued","loading"].includes(response.data.status))timer=setTimeout(load,3000);
   }catch(e){
    if(controller.signal.aborted)return;
    setError(e?.response?.data?.message||"Absence details unavailable. Please retry.");

   }
  }
  load();
  return ()=>{controller.abort();clearTimeout(timer);};
 },[reportQuery.period,reportQuery.date,reportQuery.half,reportQuery.accountId,reportQuery.departmentId,account.accountId,window.completedThrough,reload]);
 const reconciliation=accountAbsenceReconciliation(data,account);
 const checking=!error&&(!data||["queued","loading"].includes(data.status));
 const stage=data?.phase==="attendance"?`Loading attendance and holiday records${data.datesTotal?` · ${data.datesRead??0} of ${data.datesTotal} dates read`:""}`:
  data?.phase==="employees"?`Checking schedules and leave · ${data.reviewed??0} of ${data.total??0} employees reviewed`:
  data?.phase==="adjustments"?`Verifying published attendance adjustments · ${data.checked??0} of ${data.total??0} employees checked`:
  `Verifying attendance${data?.total!=null?` · ${data.checked} of ${data.total} employees checked`:""}`;
 const loadingDescription=data?.status==="queued"?"Waiting for an available verification slot…":`${stage}…`;
 const words=search.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const rows=(data?.rows??[]).filter(r=>words.every(w=>`${r.name} ${r.sibsId} ${r.department}`.toLowerCase().includes(w)));
 const pages=Math.max(1,Math.ceil(rows.length/8)),current=Math.min(page,pages);
 const from=dayLabel(window.from),to=dayLabel(window.completedThrough);
 return <ModalShell open onClose={onClose} title={`${account.label} · Absenteeism Details`} subtitle={`${from}${from===to?"":` – ${to}`} · Philippine time`} icon={CalendarDays} variant="navy" maxWidth="max-w-5xl 2xl:max-w-6xl" autoDetectDirty={false}
  footerMeta={<span className="sibs-text-xs text-sibs-muted">Read-only Kronos records · Completed dates only</span>}
  footer={<button type="button" className="sibs-modal-btn-primary" onClick={onClose}>Close</button>}>
  <div className="space-y-3 font-jakarta">
   <div className="grid grid-cols-3 gap-2">
    {[["Reported absent days",account.absent??"—"],["Verified absent days",data?.status==="unavailable"||!data||data.status==="queued"||(data.status==="loading"&&!data.checked)?"—":data.verifiedDays??"—"],["Employees identified",data?.status==="unavailable"||!data||data.status==="queued"||(data.status==="loading"&&!data.checked)?"—":data.rows.length]].map(([label,value])=><div key={label} className="rounded-xl border border-sibs-border bg-sibs-surface p-3"><p className="sibs-text-xs text-sibs-muted">{label}</p><strong className="font-heading text-xl text-sibs-navy">{value}</strong></div>)}
   </div>
   <p className="sibs-text-xs text-sibs-muted">The account total is from Kronos workforce metrics. Employee details are independently checked against schedules, attendance, holidays and approved leaves using the current authorized roster and selected report dates. Historical transfers and upstream calculation rules can cause differences.</p>
   <div className="flex items-end gap-2">
    <SearchInput label="Find employee" ariaLabel="Find employee" value={search} onChange={v=>{setSearch(v);setPage(1);}} onClear={()=>{setSearch("");setPage(1);}} placeholder="Search name, SIBS ID or department…" className="min-w-0 flex-1"/>
    <button type="button" className="sibs-btn-secondary" disabled={checking} onClick={()=>{setPage(1);setReload(n=>n+1);}}><RefreshCw size={15}/> Refresh</button>
   </div>
   {checking&&rows.length>0&&<div className="hr-report-absence-status"><SiBSDataLoader variant="inline" title={loadingDescription}/></div>}
   {error&&<div role="alert" className="hr-report-alert">{error}</div>}
   {data&&["partial","unavailable"].includes(data.status)&&<div role="alert" className="hr-report-alert">Some records could not be verified. {data.sources?.join(" · ")}{data.missingDates?.length?` · Missing dates: ${data.missingDates.map(dayLabel).join(", ")}`:""}{data.failed?` · ${data.failed} failed employee checks`:""}{data.unknownDays?` · ${data.unknownDays} unverified scheduled days`:""}. Unverified records are not marked absent.</div>}
   {data?.status==="complete"&&<div className={reconciliation==="match"?"rounded-lg border border-sibs-border p-2 sibs-text-xs text-sibs-navy":"hr-report-alert"}>{reconciliation==="match"?"Verified absent-day count agrees with the aggregate. Matching totals alone do not prove identical source membership.":reconciliation==="unknown"?"The reported account total is incomplete or unavailable; employee counts cannot be reconciled.":"The verified employee-day count does not reconcile with the reported account total. Review the source scope before finalizing."}</div>}
   <div className="overflow-x-auto rounded-xl border border-sibs-border">
    <table className="w-full min-w-[660px] text-left">
     <thead className="bg-sibs-surface text-sibs-muted uppercase"><tr>{["SIBS ID","Employee name","Department","Absent days","Absent dates","Scheduled shifts (PHT)"].map(h=><th key={h} scope="col" className={cell}>{h}</th>)}</tr></thead>
     <tbody>{rows.slice((current-1)*8,current*8).flatMap(emp=>emp.dates.flatMap((d,di)=>d.shifts.map((shift,si)=>{
       const first=di===0&&si===0,span=emp.dates.reduce((n,v)=>n+v.shifts.length,0);
       return <tr key={`${emp.sibsId}:${d.date}:${si}`} className="border-t border-sibs-border">{first&&<><td rowSpan={span} className={`${cell} font-bold text-sibs-orange`}>{emp.sibsId}</td><td rowSpan={span} className={`${cell} font-bold text-sibs-navy`}>{emp.name}</td><td rowSpan={span} className={cell}>{emp.department}</td><td rowSpan={span} className={`${cell} font-bold text-rose-600`}>{emp.absentDays}</td></>}{si===0&&<td rowSpan={d.shifts.length} className={`${cell} font-semibold text-sibs-navy`}>{dayLabel(d.date)}</td>}<td className={cell}>{timeLabel(shift.start)} – {timeLabel(shift.end)}{shift.end<shift.start?" (+1 day)":""}</td></tr>;
     })))}{!rows.length&&<tr><td colSpan={6} className={checking?"p-2":"p-8 text-center sibs-text-xs text-sibs-muted"}>{checking?<SiBSDataLoader variant="compact" title="Verifying absenteeism details…" description={loadingDescription}/>:error||data?.status==="unavailable"?"No verified details available.":data?.status==="partial"?"No matching absences verified in the available records.":"No matching verified absent employees."}</td></tr>}</tbody>
    </table>
   </div>
   <div className="flex items-center justify-between gap-2 sibs-text-xs text-sibs-muted"><span>{rows.length?`${(current-1)*8+1}–${Math.min(current*8,rows.length)} of ${rows.length}`:checking?"—":"0"} employees</span><div className="flex items-center gap-2"><button type="button" className="sibs-btn-secondary" disabled={current<=1} onClick={()=>setPage(current-1)}>Previous</button><span>{current} / {pages}</span><button type="button" className="sibs-btn-secondary" disabled={current>=pages} onClick={()=>setPage(current+1)}>Next</button></div></div>
  </div>
 </ModalShell>;
}

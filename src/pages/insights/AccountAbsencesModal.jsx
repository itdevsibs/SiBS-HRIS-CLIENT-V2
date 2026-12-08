import SiBSDataLoader from "@/components/ui/SiBSDataLoader";
import {useEffect,useRef,useState} from "react";
import {CalendarDays,RefreshCw} from "lucide-react";
import {ModalShell,SearchInput} from "@/components/ui";
import api from "@/lib/axios/api-template";
import {accountAbsenceParams,accountAbsenceReconciliation} from "./hrReportAccountScope";
import {isRecoverableReportSnapshot} from "./hrReportSnapshotRecovery";

const dayLabel=value=>new Date(`${value}T00:00:00Z`).toLocaleDateString("en-PH",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
const timeLabel=value=>{
 const m=String(value??"").match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
 return m?`${+m[1]%12||12}:${m[2]}${m[3]?`:${m[3]}`:""} ${+m[1]>=12?"PM":"AM"}`:"—";
};
const cell="px-3 py-2.5 sibs-text-xs align-top";
export default function AccountAbsencesModal({reportId,reportQuery,account,window,onClose,onVerified,onRecover}){
 const [data,setData]=useState(null),[error,setError]=useState(""),[reload,setReload]=useState(0),[search,setSearch]=useState(""),[page,setPage]=useState(1);
 const recoveryAttempt=useRef(null);
 useEffect(()=>{
  const controller=new AbortController();
  let timer, first=true;
  setData(null);setError("");
  async function load(){
   try{
    const path=reportId?`/api/insights/hr-reports/${encodeURIComponent(reportId)}/account-absences`:"/api/insights/hr-reports/account-absences";
    const {data:response}=await api.get(path,{params:reportId?{accountId:account.accountId}:accountAbsenceParams(reportQuery,account,window,Boolean(first&&reload)),signal:controller.signal,timeout:30000});
    first=false;
    if(response?.success!==true||!response.data)throw Error("Invalid response");
    if(controller.signal.aborted)return;
    setData(response.data);
    if(["complete","partial","unavailable"].includes(response.data.status))onVerified?.(response.data);
    if(["queued","loading"].includes(response.data.status))timer=setTimeout(load,response.data.phase==="adjustments"?5000:3000);
   }catch(e){
    if(controller.signal.aborted)return;
    if(reportId&&onRecover&&isRecoverableReportSnapshot(e)){
     // One automatic recovery per modal opening or explicit Refresh click.
     // The parent replaces the report and this effect resumes with the new ID.
     if(recoveryAttempt.current!==reload){
      recoveryAttempt.current=reload;
      setData({status:"loading",phase:"recovery",rows:[]});
      try{await onRecover();return;}
      catch(recoveryError){
       if(!controller.signal.aborted)setError(recoveryError?.response?.data?.message||recoveryError?.message||"Unable to restore the report. Select Refresh view to retry.");
       return;
      }
     }
     setError("The report is still unavailable. Select Refresh view to retry.");
     return;
    }
    setError(e?.response?.data?.message||"Absence details unavailable. Please retry.");
   }
  }
  load();
  return ()=>{controller.abort();clearTimeout(timer);};
 },[reportId,reportQuery.period,reportQuery.date,reportQuery.half,reportQuery.accountId,reportQuery.departmentId,account.accountId,window.completedThrough,reload,onVerified,onRecover]);
 const reconciliation=accountAbsenceReconciliation(data,account);
 const sameEvidence=Boolean(reportId);
 const verifiedCount=data?.status==="complete"?data.verifiedDays:["partial","loading"].includes(data?.status)&&data.verifiedDays>0?data.verifiedDays:null;
 const checking=!error&&(!data||["queued","loading"].includes(data.status));
 const stage=data?.phase==="recovery"?"Restoring the original report and account verification":data?.phase==="attendance"?`Loading attendance and holiday records${data.datesTotal?` · ${data.datesRead??0} of ${data.datesTotal} dates read`:""}`:
  data?.phase==="employees"?`Checking schedules and leave · ${data.reviewed??0} of ${data.total??0} employees reviewed`:
  data?.phase==="adjustments"?`Verifying published attendance adjustments · ${data.checked??0} of ${data.total??0} employees checked · ${data.pendingAdjustmentDays??0} scheduled day(s) pending`:
  `Verifying attendance${data?.total!=null?` · ${data.checked} of ${data.total} employees checked`:""}`;
 const loadingDescription=data?.status==="queued"?"Waiting for an available verification slot…":`${stage}…`;
 const words=search.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const rows=(data?.rows??[]).filter(r=>words.every(w=>`${r.name} ${r.sibsId} ${r.department}`.toLowerCase().includes(w)));
 const adjustmentRows=(data?.adjustmentReviewRows??[]).filter(r=>words.every(w=>`${r.name} ${r.sibsId} ${r.department}`.toLowerCase().includes(w)));
 const pages=Math.max(1,Math.ceil(rows.length/8)),current=Math.min(page,pages);
 const from=dayLabel(window.from),to=dayLabel(window.completedThrough);
 return <ModalShell open onClose={onClose} title={`${account.label} · Absenteeism Details`} subtitle={`${from}${from===to?"":` – ${to}`} · Philippine time`} icon={CalendarDays} variant="navy" maxWidth="max-w-5xl 2xl:max-w-6xl" autoDetectDirty={false}
  footerMeta={<span className="sibs-text-xs text-sibs-muted">Read-only Kronos records · Completed dates only</span>}
  footer={<button type="button" className="sibs-modal-btn-primary" onClick={onClose}>Close</button>}>
  <div className="space-y-3 font-jakarta">
   <div className="grid grid-cols-3 gap-2">
    {[[data?.status==="partial"||data?.status==="loading"?"Verified absent days (so far)":"HRIS verified absent days",verifiedCount??"—"],["Employees identified",verifiedCount==null?"—":data.rows.length],[sameEvidence?"Verified scheduled duty days":"Kronos source absent days",sameEvidence?(data?.status==="complete"||data?.scheduledDays>0?data.scheduledDays:"—"):account.absent??"—"]].map(([label,value])=><div key={label} className="rounded-xl border border-sibs-border bg-sibs-surface p-3"><p className="sibs-text-xs text-sibs-muted">{label}</p><strong className="font-heading text-xl text-sibs-navy">{value}</strong></div>)}
   </div>
   <p className="sibs-text-xs text-sibs-muted">{sameEvidence?"This account uses the same verified employee-day evidence as the report. Applicable holidays, approved leave, rest days and flexible-hours employees are excluded from the scheduled duty denominator.":"HRIS verified absent days use the selected roster, schedules, attendance, approved leave, holidays and flexible-hours exclusions. The Kronos source total uses its own account-level rules and is shown separately."}</p>
   <div className="flex items-end gap-2">
    <SearchInput label="Find employee" ariaLabel="Find employee" value={search} onChange={v=>{setSearch(v);setPage(1);}} onClear={()=>{setSearch("");setPage(1);}} placeholder="Search name, SIBS ID or department…" className="min-w-0 flex-1"/>
    <button type="button" className="sibs-btn-secondary" disabled={checking} onClick={()=>{onVerified?.({status:"loading"});setPage(1);setReload(n=>n+1);}}><RefreshCw size={15}/> {sameEvidence?"Refresh view":"Refresh"}</button>
   </div>
   {checking&&Number(data?.pendingAdjustmentDays)>0&&<div role="status" className="rounded-lg border border-sibs-border bg-sibs-surface p-3 sibs-text-xs text-sibs-navy">{data.pendingAdjustmentDays} scheduled day(s) for {data.pendingAdjustmentEmployees} employee(s) still require published adjustment verification. The same source check is continuing automatically. These are not confirmed absences.</div>}
   {checking&&rows.length>0&&<div className="hr-report-absence-status"><SiBSDataLoader variant="inline" title={loadingDescription}/></div>}
   {error&&<div role="alert" className="hr-report-alert">{error}</div>}
   {data&&["partial","unavailable"].includes(data.status)&&<div role="alert" className="hr-report-alert">Some records could not be verified. {data.sources?.join(" · ")}{data.missingDates?.length?` · Missing dates: ${data.missingDates.map(dayLabel).join(", ")}`:""}{data.failed?` · ${data.failed} failed employee checks`:""}{data.unknownDays?` · ${data.unknownDays} unverified scheduled days`:""}. Unverified records are not marked absent. {data.sources?.includes("Published attendance adjustments")?"The Kronos adjustment source failed or exceeded its verification deadline. Generate the report again to retry.":""}</div>}
   {data?.status==="complete"&&sameEvidence&&<div className="rounded-lg border border-sibs-border p-2 sibs-text-xs text-sibs-navy">Verification complete. The report and employee details use the same scheduled duty days and absence totals.</div>}
   {data?.status==="complete"&&!sameEvidence&&<div className={reconciliation==="match"?"rounded-lg border border-sibs-border p-2 sibs-text-xs text-sibs-navy":"hr-report-alert"}>{reconciliation==="match"?"Verified absent-day count agrees with the aggregate. Matching totals alone do not prove identical source membership.":reconciliation==="unknown"?"HRIS employee verification is complete. Kronos aggregate coverage is incomplete and is shown separately for reference.":"HRIS and Kronos totals differ. Use the verified HRIS employee-day count for this list; the Kronos aggregate is retained for reconciliation. Account history or upstream attendance rules may differ."}</div>}
   <div className="overflow-x-auto rounded-xl border border-sibs-border">
    <table className="w-full min-w-[660px] text-left">
     <thead className="bg-sibs-surface text-sibs-muted uppercase"><tr>{["SIBS ID","Employee name","Department","Absent days","Absent dates","Scheduled shifts (PHT)"].map(h=><th key={h} scope="col" className={cell}>{h}</th>)}</tr></thead>
     <tbody>{rows.slice((current-1)*8,current*8).flatMap(emp=>emp.dates.flatMap((d,di)=>d.shifts.map((shift,si)=>{
       const first=di===0&&si===0,span=emp.dates.reduce((n,v)=>n+v.shifts.length,0);
       return <tr key={`${emp.sibsId}:${d.date}:${si}`} className="border-t border-sibs-border">{first&&<><td rowSpan={span} className={`${cell} font-bold text-sibs-orange`}>{emp.sibsId}</td><td rowSpan={span} className={`${cell} font-bold text-sibs-navy`}>{emp.name}</td><td rowSpan={span} className={cell}>{emp.department}</td><td rowSpan={span} className={`${cell} font-bold text-rose-600`}>{emp.absentDays}</td></>}{si===0&&<td rowSpan={d.shifts.length} className={`${cell} font-semibold text-sibs-navy`}>{dayLabel(d.date)}</td>}<td className={cell}>{timeLabel(shift.start)} – {timeLabel(shift.end)}{shift.end<shift.start?" (+1 day)":""}</td></tr>;
     })))}{!rows.length&&<tr><td colSpan={6} className={checking?"p-2":"p-8 text-center sibs-text-xs text-sibs-muted"}>{checking?<SiBSDataLoader variant="compact" title="Verifying absenteeism details…" description={loadingDescription}/>:error||data?.status==="unavailable"?"No verified details available.":data?.status==="partial"?"Verification incomplete. No absence can be confirmed from the available evidence yet.":"No matching verified absent employees."}</td></tr>}</tbody>
    </table>
   </div>
   {adjustmentRows.length>0&&<section className="rounded-xl border border-sibs-border bg-sibs-surface p-3" aria-label="Attendance days requiring adjustment verification">
    <h3 className="font-heading text-sm font-bold text-sibs-navy">Attendance records requiring adjustment verification</h3>
    <p className="mt-1 sibs-text-xs text-sibs-muted">No recorded punch or approved leave was found for these scheduled dates. They are not confirmed absences and are excluded from the verified absent-day total.</p>
    <div className="mt-2 max-h-40 overflow-y-auto divide-y divide-sibs-border">{adjustmentRows.map(row=><div key={row.sibsId} className="flex flex-wrap items-start justify-between gap-2 py-2 sibs-text-xs"><div><strong className="text-sibs-navy">{row.name}</strong><span className="ml-2 text-sibs-muted">{row.sibsId}</span><p className="mt-1 text-sibs-muted">{row.dates.map(dayLabel).join(", ")}</p></div><span className="font-semibold text-sibs-muted">{row.status==="pending"?"Checking adjustments":"Unverified"}</span></div>)}</div>
   </section>}
   <div className="flex items-center justify-between gap-2 sibs-text-xs text-sibs-muted"><span>{rows.length?`${(current-1)*8+1}–${Math.min(current*8,rows.length)} of ${rows.length}`:checking||data?.status==="partial"||data?.status==="unavailable"||error?"—":"0"} employees</span><div className="flex items-center gap-2"><button type="button" className="sibs-btn-secondary" disabled={current<=1} onClick={()=>setPage(current-1)}>Previous</button><span>{current} / {pages}</span><button type="button" className="sibs-btn-secondary" disabled={current>=pages} onClick={()=>setPage(current+1)}>Next</button></div></div>
  </div>
 </ModalShell>;
}

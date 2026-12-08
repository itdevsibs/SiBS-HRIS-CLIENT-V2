import SiBSDataLoader from "@/components/ui/SiBSDataLoader";
import {useCallback,useEffect,useRef,useState} from "react";
import AccountAbsencesModal from "./AccountAbsencesModal";
import {createReportRecovery,isRecoverableReportSnapshot,restoredAccount,sameReportCoverage} from "./hrReportSnapshotRecovery";
import {useNavigate} from "react-router-dom";
import {Users,Clock,HeartHandshake,BarChart3,RefreshCw,Download,BrainCircuit,CalendarDays} from "lucide-react";
import Header from "@/components/layout/Header";
import PageHeaderHero from "@/components/ui/PageHeaderHero";
import { DatePicker } from "@/components/ui";
import SelectDropdown from "@/components/ui/SelectDropdown";
import MetricCard, { MetricGrid } from "@/components/ui/MetricCard";
import StatusFilterTabs from "@/components/ui/StatusFilterTabs";
import api from "@/lib/axios/api-template";
import {useUser} from "@/services/context/UserContext";
import {canAccessPath} from "@/config/accessControl";
import "./hr-reports.css";

const periods=[{value:"daily",label:"Daily reports"},{value:"weekly",label:"Weekly reports"},{value:"cutoff",label:"Payroll cutoff"},{value:"monthly",label:"Monthly reports"}];
const tabs=[{key:"general",label:"General Employee Data",icon:Users},{key:"timekeeping",label:"Timekeeping and Leave Data",icon:Clock},{key:"medical",label:"Medical Data (CHWCP)",icon:HeartHandshake},{key:"hr-reports",label:"HR Reports and Automation",icon:BarChart3}];
const fmt=v=>v==null?"Unavailable":Number(v).toLocaleString("en-PH",{maximumFractionDigits:2});
const dateLabel=v=>v?new Date(v+"T00:00:00Z").toLocaleDateString("en-PH",{month:"long",day:"numeric",year:"numeric",timeZone:"UTC"}):"Not started";
const monday=d=>{const date=new Date(d+"T00:00:00Z");date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);return date.toISOString().slice(0,10);};
const initialToday=()=>{const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Manila",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(p=>[p.type,p.value]));return `${parts.year}-${parts.month}-${parts.day}`;};
const statusLabel=s=>({verified:"Source read complete",partial:"Partial - observed values only",unavailable:"Source unavailable",not_started:"No completed reporting day",loading:"Verifying scheduled duty days"})[s]||"Unavailable";
const panel="sibs-card sibs-page-card-in min-w-0 font-jakarta hr-report-panel";
const MIN_DATE="1900-01-01";
const monthOptions=(year,today)=>Array.from({length:12},(_,index)=>({value:String(index+1).padStart(2,"0"),label:new Date(Date.UTC(2000,index,1)).toLocaleDateString("en-US",{month:"long",timeZone:"UTC"})})).filter(m=>`${year}-${m.value}`<=today.slice(0,7));
const MIN_PAYROLL_YEAR=2010;
const yearOptions=(today,minYear=1900)=>Array.from({length:Math.max(0,Number(today.slice(0,4))-minYear+1)},(_,i)=>{const value=String(Number(today.slice(0,4))-i);return {value,label:value};});
const accountsForDepartment=(options,departmentId)=>departmentId?(options?.accountsByDepartment?.[departmentId]||[]):(options?.accounts||[]);
const monthForYear=(year,month,today)=>monthOptions(year,today).some(m=>m.value===month)?month:monthOptions(year,today).at(-1)?.value;
const cutoffOptions=(date,today)=>[{value:"first",label:"1st – 15th"},...(date.slice(0,8)+"16"<=today?[{value:"second",label:"16th – End of month"}]:[])];
function ReportHeader({title,note}){return <div className="hr-report-panel-header border-b border-sibs-border"><h2 className="font-heading text-sm sm:text-base 2xl:text-lg font-bold tracking-tight text-sibs-navy">{title}</h2>{note&&<p className="mt-1 sibs-text-xs font-semibold leading-relaxed text-sibs-muted">{note}</p>}</div>;}
const endpoint="/api/insights/hr-reports";

function Chart({title,note,rows,rate=false,onSelect}){
 const visible=rows.filter(r=>r.value!=null);
 const max=Math.max(1,...visible.map(r=>r.value));
 return <section className={`${panel} hr-report-chart-panel`}><ReportHeader title={title} note={note}/>
  <div className={`hr-report-chart ${!rows.length?"hr-report-chart-empty":""}`}>
   {!rows.length?<div className="hr-report-empty">No verified report data available.</div>:rows.map((r,i)=>{
    const content=<><div className="hr-report-bar-label sibs-text-xs"><span className="font-bold text-sibs-navy">{r.label}</span><strong>{r.value==null?(r.pending?"Verifying…":"Unavailable"):`${fmt(r.value)}${rate?"%":""}`}</strong></div>
    {r.value!=null&&<div className="hr-report-bar-track"><div className="bg-sibs-orange" style={{width:`${Math.min(100,r.value/(rate?100:max)*100)}%`}}/></div>}
    {r.note&&<p className="hr-report-note">{r.note}</p>}</>;
    return onSelect&&r.accountId&&(r.clickable||r.value!=null||r.absent>0)?<button type="button" className="hr-report-bar-row hr-report-account-button" key={r.accountId} onClick={()=>onSelect(r)} aria-label={`View absent employees in ${r.label}`}>{content}<span className="hr-report-account-link">View employees ›</span></button>:<div className="hr-report-bar-row" key={`${r.label}-${i}`}>{content}</div>;
   })}
  </div>
 </section>;
}
function Tile({label,value,note,icon,tone}){
 return <MetricCard label={label} value={value} description={note} icon={icon} tone={tone}/>;
}
function Checklist({period}){
 return <section className={panel}><h2>HR / WFM review checklist</h2><p className="hr-report-note">Items requiring confirmation before the report is finalized or distributed.</p>
  <div className="hr-report-checklist">
   <div><strong>Automated source retrieval</strong><span>Kronos attendance, returned leave records, and workforce absenteeism metrics.</span></div>
   <div><strong>Review attendance exceptions</strong><span>Missing punches, open shifts, schedule changes and adjustments.</span></div>
   <div><strong>{period==="cutoff"?"Reconcile payroll cutoff":"Validate report coverage"}</strong><span>{period==="cutoff"?"Verify final approvals, overtime, leave credits, and payroll-ready totals in the source systems.":"Confirm historical roster changes, scope differences and incomplete source records."}</span></div>
   <div><strong>Finalize and distribute</strong><span>Excel and PDF are generated on demand; automated delivery is not configured. Confirm recipients and timing with HR/WFM.</span></div>
  </div>
 </section>;
}

export default function HrReportsPage(){
 const navigate=useNavigate(),{user}=useUser();
 const [today,setToday]=useState(initialToday),[period,setPeriod]=useState("daily"),[date,setDate]=useState(initialToday),[half,setHalf]=useState("first");
 const [accountId,setAccountId]=useState(""),[departmentId,setDepartmentId]=useState(""),[options,setOptions]=useState(null);
 const [result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[exporting,setExporting]=useState(""),[ai,setAi]=useState(""),[aiBusy,setAiBusy]=useState(false),[aiError,setAiError]=useState("");
 const [selectedAccount,setSelectedAccount]=useState(null),[verifiedAccounts,setVerifiedAccounts]=useState({});
 const active=useRef(null),aux=useRef(null),aiRequest=useRef(null),version=useRef(0);
 const currentReport=useRef(null),recovery=useRef(null),statusRecoveryAttempt=useRef(false),aiRecoveryAttempt=useRef(false);
 if(!recovery.current)recovery.current=createReportRecovery();
 const key=JSON.stringify([period,date,half,accountId,departmentId]);
 const visible=result?.key===key?result:null, r=visible?.data;
 const allowedTabs=tabs.filter(t=>canAccessPath(user,t.key==="hr-reports"?"/insights/timekeeping":`/insights/${t.key}`));
 useEffect(()=>{
  const controller=new AbortController();
  api.get(`${endpoint}/options`,{signal:controller.signal,timeout:30000}).then(({data})=>{
   if(data?.success!==true||!Array.isArray(data.filters?.accounts)||!Array.isArray(data.filters?.departments)||!data.filters.accountsByDepartment||!data.date)throw Error("Invalid response");
   if(!controller.signal.aborted){setOptions(data.filters);setToday(data.date);setDate(data.date);}
  }).catch(()=>{if(!controller.signal.aborted)setError("Organization source unavailable. Reload this tab to retry.");});
  return ()=>{controller.abort();active.current?.abort();aux.current?.abort();aiRequest.current?.abort();aiRequest.current=null;recovery.current.cancel();currentReport.current=null;version.current++;};
 },[]);
 function clearInterpretation(){
  aiRequest.current?.abort();aiRequest.current=null;
  setAi("");setAiBusy(false);setAiError("");
 }
 function invalidateReport(){
  version.current++;recovery.current.cancel();currentReport.current=null;
  statusRecoveryAttempt.current=false;aiRecoveryAttempt.current=false;
  active.current?.abort();aux.current?.abort();
 }
 // Recover the complete report, never an independent account calculation.
 // All consumers share a single regeneration and reject stale filter results.
 const recoverReport=useCallback(async(id,run)=>{
  const original=currentReport.current;
  if(!original||run!==version.current)throw Error("The report selection has changed.");
  if(original.reportId!==id)return original;
  return recovery.current.run(id,async signal=>{
   const {data:restored}=await api.get(endpoint,{params:original.query,signal,timeout:160000});
   if(signal.aborted||run!==version.current||currentReport.current?.reportId!==id)throw Error("The report selection has changed.");
   if(restored?.success!==true||!restored.reportId||restored.reportId===id||!restored.data)throw Error("The report could not be restored. Select Refresh view to retry.");
   if(!sameReportCoverage(original.data.window,restored.data.window)||original.data.workforce?.basis!==restored.data.workforce?.basis)
    throw Error("Reporting coverage has changed. Generate a new report to continue.");
   const next={...original,reportId:restored.reportId,data:restored.data};
   currentReport.current=next;
   // Abort any old description/export; its numbers cannot describe the replacement report.
   aiRequest.current?.abort();aiRequest.current=null;aux.current?.abort();
   setAi("");setAiBusy(false);setAiError("");setExporting("");setError("");
   setVerifiedAccounts({});setResult(next);
   return next;
  });
 },[]);
 function changePeriod(value){
  if(!value||value===period)return;
  invalidateReport();setSelectedAccount(null);setPeriod(value);
  setDate(value==="weekly"?monday(today):["monthly","cutoff"].includes(value)?today.slice(0,8)+"01":today);
  setHalf(+today.slice(8)<=15?"first":"second");
  setError("");clearInterpretation();setResult(null);
 }
 function edit(fn,value){invalidateReport();setSelectedAccount(null);fn(value);setError("");clearInterpretation();setResult(null);}
 const accountOptions=accountsForDepartment(options,departmentId);
 function changeReportMonth(year,month){
  const allowedYears=yearOptions(today,period==="cutoff"?MIN_PAYROLL_YEAR:1900);
  if(!allowedYears.some(y=>y.value===year)||!monthOptions(year,today).some(m=>m.value===month))return;
  const next=`${year}-${month}-01`;
  edit(setDate,next);
  if(period==="cutoff"&&!cutoffOptions(next,today).some(h=>h.value===half))setHalf("first");
 }
 function changeDepartment(value){
  const next=value||"";
  if(next===departmentId)return;
  edit(setDepartmentId,next);
  if(accountId&&!accountsForDepartment(options,next).some(a=>a.value===accountId))setAccountId("");
 }
 function changeAccount(value){
  const next=value||"";
  if(next&&!accountOptions.some(a=>a.value===next))return;
  if(next!==accountId)edit(setAccountId,next);
 }
 async function generate(){
  if(busy||!options||!date)return;
  if(accountId&&!accountOptions.some(a=>a.value===accountId)){setError("Choose an account in the selected department.");return;}
  if(period==="cutoff"&&Number(date.slice(0,4))<MIN_PAYROLL_YEAR){setError("Choose a payroll cutoff in 2010 or later.");return;}
  if(date>today){setError("Choose a current or historical date.");return;}
  if(period==="weekly"&&monday(date)!==date){setError("Choose a Monday for the weekly report.");return;}
  if(period==="cutoff"&&half==="second"&&date.slice(0,8)+"16">today){setError("The second cutoff has not started.");return;}
  invalidateReport();const controller=new AbortController();active.current=controller;
  const run=version.current;
  setSelectedAccount(null);setVerifiedAccounts({});setBusy(true);setError("");clearInterpretation();setExporting("");setResult(null);
  try{
   const {data}=await api.get(endpoint,{params:{period,date,half,accountId,departmentId},signal:controller.signal,timeout:160000});
   if(data?.success!==true||!data.reportId||!data.data)throw Error("Invalid response");
   if(!controller.signal.aborted&&run===version.current){
    const next={key,reportId:data.reportId,data:data.data,query:{period,date,half,accountId,departmentId}};
    currentReport.current=next;setResult(next);
   }
  }catch(e){if(!controller.signal.aborted&&run===version.current)setError(e?.response?.data?.message||"Report generation failed. Please retry.");}
  finally{if(!controller.signal.aborted&&run===version.current)setBusy(false);}
 }
 const pendingWorkforce=r?.workforce?.status==="loading";
 useEffect(()=>{
  if(!visible?.reportId||!pendingWorkforce)return;
  const controller=new AbortController(),run=version.current,id=visible.reportId;let timer,failures=0;
  async function poll(){
   try{
    const {data}=await api.get(`${endpoint}/${encodeURIComponent(id)}/status`,{signal:controller.signal,timeout:30000});
    if(data?.success!==true||!data.data?.workforce)throw Error("Invalid status");
    if(controller.signal.aborted||run!==version.current||currentReport.current?.reportId!==id)return;
    failures=0;
    currentReport.current={...currentReport.current,data:{...currentReport.current.data,workforce:data.data.workforce}};
    setResult(currentReport.current);
    if(data.data.workforce?.status==="loading")timer=setTimeout(poll,3000);
   }catch(e){
    if(controller.signal.aborted||run!==version.current||currentReport.current?.reportId!==id)return;
    if(isRecoverableReportSnapshot(e)&&!statusRecoveryAttempt.current){
     statusRecoveryAttempt.current=true;
     try{await recoverReport(id,run);return;}
     catch(recoveryError){
      if(!controller.signal.aborted&&run===version.current)setError(recoveryError?.response?.data?.message||recoveryError?.message||"Could not restore workforce verification.");
      return;
     }
    }
    if(e?.response?.status!==404&&++failures<3){timer=setTimeout(poll,5000);return;}
    setError("Could not retrieve the latest workforce verification. Generate the report again to resume.");
   }
  }
  timer=setTimeout(poll,1000);return()=>{controller.abort();clearTimeout(timer);};
 },[visible?.reportId,pendingWorkforce,recoverReport]);
 // Start one description for each finished report, including a restored snapshot.
 useEffect(()=>{
  if(visible?.reportId&&!pendingWorkforce)void interpret(visible.reportId);
 },[visible?.reportId,pendingWorkforce]);
 const verifiedAccountId=selectedAccount?.accountId;
 const modalAccount=selectedAccount&&r?(restoredAccount(r,verifiedAccountId)??selectedAccount):null;
 const recoverModal=useCallback(async()=>{
  const next=await recoverReport(visible?.reportId,version.current);
  if(!restoredAccount(next.data,verifiedAccountId))throw Error("The account is no longer available in the restored report. Close this view and review the report filters.");
 },[visible?.reportId,verifiedAccountId,recoverReport]);
 const recordVerifiedAccount=useCallback(data=>{
  if(!verifiedAccountId)return;
  setVerifiedAccounts(prev=>({...prev,[verifiedAccountId]:{status:data.status,verifiedDays:data.verifiedDays}}));
 },[verifiedAccountId]);
 function openAccount(account){setSelectedAccount(current=>current??account);}
 async function download(format){
  if(!visible||exporting||pendingWorkforce)return;
  const controller=new AbortController();aux.current=controller;const run=version.current;
  setExporting(format);setError("");
  try{
   const {data}=await api.get(`${endpoint}/${encodeURIComponent(visible.reportId)}/export`,{params:{format},responseType:"blob",signal:controller.signal,timeout:60000});
   if(controller.signal.aborted||run!==version.current)return;
   const url=URL.createObjectURL(data),link=document.createElement("a");
   link.href=url;link.download=`SiBS-HR-${period}-${r.window.from}.${format}`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch{if(!controller.signal.aborted&&run===version.current)setError("Export failed or report expired. Generate the report again.");}
  finally{if(!controller.signal.aborted&&run===version.current)setExporting("");}
 }
 async function interpret(reportId,run=version.current){
  if(!reportId||run!==version.current||currentReport.current?.reportId!==reportId||aiRequest.current)return;
  const controller=new AbortController();aiRequest.current=controller;
  setAiBusy(true);setAi("");setAiError("");
  try{
   const requestInterpretation=id=>api.post(`${endpoint}/${encodeURIComponent(id)}/interpretation`,{},{signal:controller.signal,timeout:70000});
   let response;
   try{response=await requestInterpretation(reportId);}
   catch(e){
    if(!isRecoverableReportSnapshot(e)||aiRecoveryAttempt.current||controller.signal.aborted||run!==version.current)throw e;
    aiRecoveryAttempt.current=true;
    await recoverReport(reportId,run);
    return; // The replacement report triggers its own description when ready.
   }
   const {data}=response;
   if(data?.success!==true||typeof data.interpretation!=="string"||!data.interpretation.trim())throw Error("Invalid response");
   if(!controller.signal.aborted&&run===version.current&&currentReport.current?.reportId===reportId)setAi(data.interpretation.trim());
  }catch(e){
   if(!controller.signal.aborted&&run===version.current){
    const status=e?.response?.status;
    const code=e?.response?.data?.code;
    const messages={
     HR_REPORT_AI_CONFIGURATION:"SiBS AI report interpretation is not configured or approved. Contact IT support.",
     HR_REPORT_AI_INSUFFICIENT_AGGREGATE:"SiBS AI requires a report covering at least five employees to protect privacy.",
     HR_REPORT_AI_AUTHENTICATION:"SiBS AI service authentication failed. Contact IT support.",
     HR_REPORT_AI_CONNECTION:"SiBS AI could not be reached. Contact IT support if the problem persists.",
     HR_REPORT_AI_TIMEOUT:"SiBS AI did not respond within the report time limit. Retry the description.",
     HR_REPORT_AI_RESPONSE:"SiBS AI did not return a valid description. Retry the description."
    };
    setAiError(Object.hasOwn(messages,code)?messages[code]:status===404?"The report snapshot is still unavailable after automatic recovery. Retry the description or generate the report again.":status===429?"SiBS AI is already analyzing this report. Retry the description shortly.":"SiBS AI could not generate the description. Retry when the AI service is available.");
   }
  }finally{
   if(aiRequest.current===controller){aiRequest.current=null;if(!controller.signal.aborted&&run===version.current)setAiBusy(false);}
  }
 }
 const locked=busy||Boolean(exporting)||!options;
 const attendance=r?.attendance,workforce=r?.workforce,leaves=r?.leaves;
 return <div className="sibs-dashboard-shell">
  <div className="shrink-0"><Header/></div>
  <main className="sibs-dashboard-main-wide insights-main">
   <div className="hr-report-workspace mx-auto flex w-full max-w-[1600px] flex-col">
    <div className="shrink-0"><PageHeaderHero kicker="Insights View" title="HR Reports and Automation" description="Daily, weekly, payroll-cutoff and monthly HR/WFM reporting" actions={<button type="button" className="sibs-btn-icon" onClick={generate} disabled={locked||!options} title="Generate report" aria-label="Generate report"><RefreshCw size={16} className={busy?"animate-spin":""}/></button>}/></div>
    <section className="sibs-card insights-tabs shrink-0"><StatusFilterTabs tabs={allowedTabs} activeValue="hr-reports" onChange={k=>navigate(k==="hr-reports"?"/insights/timekeeping?view=hr-reports":`/insights/${k}`)} layoutId="insightsSectionIndicator"/></section>
    <section className={`${panel} hr-report-controls shrink-0`}>
     <div className="hr-report-filters">
      <SelectDropdown label="Reporting period" value={period} onChange={changePeriod} disabled={locked} options={periods} clearable={false}/>
      {["monthly","cutoff"].includes(period)?<>
        <SelectDropdown label="Month" value={date.slice(5,7)} options={monthOptions(date.slice(0,4),today)} onChange={v=>changeReportMonth(date.slice(0,4),v)} disabled={locked} clearable={false}/>
        <SelectDropdown label="Year" value={date.slice(0,4)} options={yearOptions(today,period==="cutoff"?MIN_PAYROLL_YEAR:1900)} onChange={v=>{const month=monthForYear(v,date.slice(5,7),today);if(month)changeReportMonth(v,month);}} disabled={locked} clearable={false} searchable searchPlaceholder="Search year..."/>
      </>:<DatePicker label={period==="weekly"?"Week starting Monday":"Reporting date"} value={date} displayValue={dateLabel(date)} min={MIN_DATE} max={today}
        disabledDate={period==="weekly"?d=>d.getDay()!==1:undefined}
        onChange={v=>{if(v&&v>=MIN_DATE&&v<=today&&(period!=="weekly"||monday(v)===v))edit(setDate,v);}} disabled={locked} clearable={false} showToday={period!=="weekly"} showCalendarIcon/>}
      {period==="cutoff"&&<SelectDropdown label="Payroll cutoff" value={half} onChange={v=>{if(cutoffOptions(date,today).some(h=>h.value===v))edit(setHalf,v);}} options={cutoffOptions(date,today)} disabled={locked} clearable={false}/>}
      <SelectDropdown label="Department" searchable clearable={false} value={departmentId} onChange={changeDepartment} disabled={locked||!options} options={[{value:"",label:"All departments"},...(options?.departments||[])]}/>
      <SelectDropdown label="Account" searchable clearable={false} value={accountId} onChange={changeAccount} disabled={locked||!options} options={[{value:"",label:"All accounts"},...accountOptions]}/>
      <button type="button" className="sibs-btn-primary inline-flex items-center justify-center gap-2" disabled={locked||!options} onClick={generate}><CalendarDays size={15}/> {busy?"Generating...":"Generate report"}</button>
     </div>
     <p className="hr-report-note">Philippine time · Payroll cutoffs: 1st–15th and 16th–end of month.</p>
    </section>
    {error&&<div role="alert" className="hr-report-alert shrink-0">{error}</div>}
    <div className="hr-report-content">
     {busy?<section className={`${panel} hr-report-loading`}>
      <SiBSDataLoader title="Generating report…" description="Retrieving Kronos records and validating reporting coverage." note="Longer periods may return partial results if an upstream source fails."/>
     </section>:!r?<section className={`${panel} hr-report-empty`}><BarChart3 size={24}/><strong>Generate a report</strong><span>Select a reporting period and organization to view the verified figures.</span></section>:<>
      <section className={`${panel} hr-report-result-heading`}>
       <div><h2>{periods.find(p=>p.value===period)?.label} · {dateLabel(r.window.from)} – {dateLabel(r.window.to)}</h2>
       <p className="hr-report-note">{r.scope.account} · {r.scope.department} · Draft for review · Attendance through {dateLabel(r.window.through)} · Workforce through {dateLabel(r.window.completedThrough)}</p></div>
       <div className="hr-report-actions">
        <button type="button" className="sibs-btn-secondary" disabled={locked||pendingWorkforce} onClick={()=>download("xlsx")}><Download size={14}/> {exporting==="xlsx"?"Exporting...":"Excel"}</button>
        <button type="button" className="sibs-btn-secondary" disabled={locked||pendingWorkforce} onClick={()=>download("pdf")}><Download size={14}/> {exporting==="pdf"?"Exporting...":"PDF"}</button>
        <button type="button" className="sibs-btn-secondary" disabled={locked||pendingWorkforce||aiBusy||Boolean(ai)} onClick={()=>interpret(visible.reportId)}><BrainCircuit size={14}/> {aiBusy?"Analyzing...":ai?"AI description ready":"Retry AI description"}</button>
       </div>
      </section>
      <div className="hr-report-metrics"><MetricGrid columns={4}>
       <Tile icon={Users} tone="navy" label="Current active roster" value={fmt(r.headcount)} note="BOD / test IDs excluded"/>
       <Tile icon={Clock} tone="green" label="Employees with recorded time-in" value={fmt(attendance.summary.loggedIn)} note={statusLabel(attendance.status)}/>
       <Tile icon={CalendarDays} tone="indigo" label="Approved leave records" value={fmt(leaves.approved)} note={statusLabel(leaves.status)}/>
       <Tile icon={BarChart3} tone="amber" label="Workforce absenteeism" value={pendingWorkforce?"Verifying…":workforce.total?.rate==null?"Unavailable":`${fmt(workforce.total.rate)}%`} note={statusLabel(workforce.status)}/>
      </MetricGrid></div>
      <div className="hr-report-grid">
       <Chart title="Recorded time-in trend" note="Distinct employee IDs per tracker date, current roster scope. Counts across dates are not unique people." rows={attendance.trend.map(t=>({label:dateLabel(t.date),value:t.loggedIn,note:t.verified?undefined:"Source unavailable"}))}/>
       <Chart title="Absenteeism by account" note={workforce.basis==="hris"?"HRIS verified scheduled duty days and absences; select an account to view the same evidence.":"Kronos source rates; select an account for HRIS-verified absences."} rate onSelect={openAccount} rows={workforce.accounts.map(a=>({accountId:a.accountId,label:a.label,value:a.rate,absent:a.absent,complete:a.complete,basis:workforce.basis,clickable:workforce.basis==="hris",pending:pendingWorkforce&&!a.complete,note:workforce.basis==="hris"?`${fmt(a.absent)} absent / ${fmt(a.scheduled)} scheduled${a.complete?"":" (verification incomplete)"}`:`${verifiedAccounts[a.accountId]?.status==="complete"?`HRIS verified: ${fmt(verifiedAccounts[a.accountId].verifiedDays)} absent days · `:verifiedAccounts[a.accountId]?.status==="partial"&&verifiedAccounts[a.accountId]?.verifiedDays>0?`HRIS verified so far: ${fmt(verifiedAccounts[a.accountId].verifiedDays)} absent days · `:""}Kronos: ${fmt(a.absent)} absent / ${fmt(a.scheduled)} scheduled${a.complete?"":" (partial)"}`}))}/>
       <Chart title="Workforce trend" note="Weighted absenteeism per returned period. Incomplete account coverage is shown as unavailable, not zero." rate rows={workforce.trend.map(t=>({label:`${dateLabel(t.from)} – ${dateLabel(t.to)}`,value:t.rate,pending:pendingWorkforce&&!t.complete,note:`${fmt(t.absent)} absent / ${fmt(t.scheduled)} scheduled${t.complete?"":" (partial)"}`}))}/>
       <section className={panel}><h2>Attendance and leave review</h2><p className="hr-report-note">Tracker values are not approved payroll amounts.</p><dl className="hr-report-review">
        <dt>Attendance source</dt><dd>{statusLabel(attendance.status)}</dd>
        <dt>Tracker records observed</dt><dd>{fmt(attendance.summary.records)}</dd>
        <dt>Open trackers observed</dt><dd>{fmt(attendance.summary.open)}</dd>
        <dt>Recorded work hours subtotal</dt><dd>{attendance.summary.workHours==null?"Unavailable":`${fmt(attendance.summary.workHours)}h (${fmt(attendance.summary.workHoursRecords)} records)`}</dd>
        <dt>Filed leave records</dt><dd>{fmt(leaves.filed)}</dd>
        <dt>Leave source</dt><dd>{statusLabel(leaves.status)}</dd>
        <dt>Missing attendance dates</dt><dd>{attendance.missing.length?attendance.missing.map(dateLabel).join(", "):"None reported"}</dd>
        <dt>Conflicting / invalid trackers excluded</dt><dd>{fmt(attendance.conflicts+attendance.invalid)}</dd>
       </dl><p className="hr-report-note">Excel includes source tracker IDs, employee details, login/logout, recorded breaks and hours for authorized review. The PDF contains aggregate figures.</p></section>
       <Checklist period={period}/>
       <section className={panel}><h2>SiBS AI interpretation</h2><p className="hr-report-note">Automatically generated by SiBS AI from approved aggregate report data. Review the interpretation against the verified graphs.</p>
        {pendingWorkforce?<SiBSDataLoader variant="compact" title="Verifying workforce data…" description="SiBS AI will analyze the report after verification."/>:aiBusy?<SiBSDataLoader variant="compact" title="SiBS AI is analyzing the report…" description="Preparing your report description."/>:ai?<p className="hr-report-ai whitespace-pre-line" aria-live="polite">{ai}</p>:<div className="flex min-h-[120px] flex-col items-center justify-center gap-2 text-center" role="status">
         <p className="hr-report-note">{aiError||"AI description unavailable."}</p>
         <button type="button" className="sibs-btn-secondary" disabled={locked||pendingWorkforce} onClick={()=>interpret(visible.reportId)}><BrainCircuit size={14}/> Retry description</button>
        </div>}
       </section>
      </div>
      <section className={panel}><h2>Reporting coverage and limitations</h2><ul className="hr-report-notes">{r.notes.map(n=><li key={n}>{n}</li>)}</ul><p className="hr-report-note">Generated {new Date(r.generatedAt).toLocaleString("en-PH",{timeZone:"Asia/Manila"})} PHT. Report snapshots expire after 30 minutes of inactivity (maximum two hours), or when evicted. Scoped account details share the report verification; unfiltered reports use independent account checks.</p></section>
     </>}
    </div>
   </div>
  </main>
  {modalAccount&&visible&&<AccountAbsencesModal reportId={workforce?.basis==="hris"?visible.reportId:undefined} reportQuery={visible.query} account={modalAccount} window={r.window} onVerified={recordVerifiedAccount} onRecover={recoverModal} onClose={()=>setSelectedAccount(null)}/>}
 </div>;
}

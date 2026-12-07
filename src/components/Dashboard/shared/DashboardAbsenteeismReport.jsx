import { useEffect, useState } from "react";
import { BarChart3, BrainCircuit, CalendarDays, Building2, RefreshCw, LoaderCircle } from "lucide-react";
import api from "../../../lib/axios/api-template";

const number = value => Number(value ?? 0).toLocaleString("en-PH");
const dateLabel = value => new Intl.DateTimeFormat("en-PH",{timeZone:"UTC",month:"short",...(value.length===7?{}:{day:"numeric"})}).format(new Date(`${value}${value.length===7?"-01":""}T00:00:00Z`));
function Frame({title,subtitle,icon:Icon,insight,children}){
  return <article className="min-w-0 overflow-hidden rounded-lg border border-sibs-border bg-white">
    <header className="flex items-start gap-2 border-b border-sibs-border bg-sibs-surface/70 px-4 py-3">
      <div className="rounded-md bg-sibs-navy p-2 text-white"><Icon size={16} aria-hidden="true"/></div>
      <div><h4 className="font-extrabold text-sibs-navy sibs-text-sm">{title}</h4><p className="mt-1 sibs-text-xs text-sibs-muted">{subtitle}</p></div>
    </header>
    <div className="p-4">{children}</div>
    {insight&&<div className="border-t border-sibs-border bg-blue-50/45 px-4 py-3 sibs-text-xs leading-relaxed text-sibs-secondary"><span className="font-extrabold text-sibs-navy">SiBS AI insight: </span>{insight}</div>}
  </article>;
}
function Bars({rows}){
  if(!rows.length)return <p className="py-6 text-center sibs-text-xs text-sibs-muted">No verified absence counts to plot.</p>;
  const max=Math.max(1,...rows.map(r=>r.count));
  return <div className="space-y-3">{rows.map((r,i)=><div key={`${r.label}-${i}`}>
    <div className="mb-1 flex items-baseline justify-between gap-2 sibs-text-xs"><span className="font-semibold text-sibs-navy break-words">{r.label}</span><span className="font-extrabold text-sibs-navy tabular-nums">{number(r.count)}</span></div>
    <div className="h-2.5 overflow-hidden rounded-full bg-sibs-surface" aria-label={`${r.label}: ${number(r.count)} absent employee-days`}><div className="h-full rounded-full bg-sibs-orange" style={{width:`${100*r.count/max}%`}}/></div>
  </div>)}</div>;
}
function Trend({rows,period,from,to,complete}){
  const observed=new Map(rows.map(r=>[r.label,r.count]));
  const points=[];
  for(let date=new Date(`${from}T00:00:00Z`);date.toISOString().slice(0,10)<=to;){
    const key=date.toISOString().slice(0,period==="yearly"?7:10);
    points.push({label:key,count:observed.has(key)?observed.get(key):complete?0:null});
    if(period==="yearly"){date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+1);}
    else date.setUTCDate(date.getUTCDate()+1);
  }
  const max=Math.max(1,...points.map(r=>r.count??0));
  return <div className="overflow-x-auto">
    <div className="flex min-w-full gap-1.5" style={{minWidth:Math.max(250,points.length*32)}}>
      {points.map(r=><div key={r.label} className="flex min-w-0 flex-1 flex-col items-center" title={`${dateLabel(r.label)}: ${r.count===null?"No verified count":number(r.count)+" observed absent employee-days"}`}>
        <div className="flex h-32 w-full flex-col items-center justify-end border-b border-sibs-border">
          <span className="mb-1 text-[10px] font-extrabold tabular-nums text-sibs-navy">{r.count===null?"—":number(r.count)}</span>
          <div className={`w-full max-w-10 rounded-t ${r.count===null?"bg-sibs-surface":"bg-sibs-orange"}`} style={{height:r.count===null?3:Math.max(r.count?2:1,100*r.count/max)}}/>
        </div><span className="mt-1 whitespace-nowrap text-[10px] font-semibold text-sibs-muted">{dateLabel(r.label)}</span>
      </div>)}
    </div>
  </div>;
}
export default function DashboardAbsenteeismReport({roster,period,from,to,accountId,departmentId,search}){
  const report=roster?.report;
  const status=roster?.status;
  const eligible=!!report&&["complete","partial"].includes(status)&&!search;
  const [ai,setAi]=useState(null);
  const [retry,setRetry]=useState(0);
  // Request only after verification stops. The server reconstructs the aggregate
  // from its authorized job; no employee rows or user search are sent to Hermes.
  useEffect(()=>{
    setAi(null);
    if(!eligible)return;
    const controller=new AbortController();
    setAi({status:"loading"});
    api.post("/api/dashboard-absenteeism/insights",{period,dateFrom:from,dateTo:to,accountId,departmentId},
      {signal:controller.signal,withCredentials:true,timeout:100000})
      .then(({data})=>{if(!controller.signal.aborted)setAi(data?.success?data:{status:"unavailable"});})
      .catch(()=>{if(!controller.signal.aborted)setAi({status:"unavailable"});});
    return ()=>controller.abort();
  },[eligible,period,from,to,accountId,departmentId,retry,status,report?.absentDays,report?.employees]);
  if(!report)return null;
  const complete=status==="complete";
  const notes=ai?.status==="ready"?ai.insights:null;
  return <section className="space-y-3" aria-label="Absenteeism graphical report">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="sibs-modal-section-title font-extrabold text-sibs-navy">Absenteeism Report</h3>
      <p className="sibs-text-xs text-sibs-muted">{complete?"Verified records":"Provisional · verified records only"} · Count of absent employee-days, not absence rates.</p></div>
      <span className="inline-flex items-center gap-1 rounded-full border border-sibs-border bg-sibs-surface px-3 py-1 sibs-text-xs font-bold text-sibs-navy"><BrainCircuit size={15}/>{notes?"SiBS AI-guided":"Verified data"}</span>
    </div>
    <div className="grid grid-cols-2 gap-3">
      {[["Employees with verified absences",report.employees],["Observed absent days",report.absentDays]].map(([label,value])=><div key={label} className="rounded-lg border border-sibs-border bg-sibs-surface p-3"><p className="sibs-text-xs font-semibold text-sibs-muted">{label}</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-sibs-navy">{number(value)}</p></div>)}
    </div>
    {period!=="daily"&&<Frame title={period==="yearly"?"Monthly absence trend":"Daily absence trend"} subtitle={complete?"Verified absent employee-days in the selected period":"Observed counts only; — indicates no verified count, not zero."} icon={CalendarDays} insight={notes?.trend}><Trend rows={report.trend} period={period} from={from} to={to} complete={complete}/></Frame>}
    <div className="grid gap-3 lg:grid-cols-2">
      <Frame title="Absences by account" subtitle="Absent employee-days · top 10 groups and others" icon={BarChart3} insight={notes?.accounts}><Bars rows={report.accounts}/></Frame>
      <Frame title="Absences by department" subtitle="Absent employee-days · top 10 groups and others" icon={Building2} insight={notes?.departments}><Bars rows={report.departments}/></Frame>
    </div>
    <Frame title="SiBS AI interpretation" subtitle="Hermes interprets verified aggregates; it does not calculate or change attendance." icon={BrainCircuit}>
      {notes?<div className="space-y-2 sibs-text-sm text-sibs-text-secondary"><p>{notes.summary}</p>{period==="daily"&&<p>{notes.trend}</p>}<p className="sibs-text-xs text-sibs-muted"><strong>Coverage and limitations:</strong> {notes.limitations}</p></div>:
        <div className="flex flex-wrap items-center justify-between gap-2 sibs-text-xs text-sibs-muted">
          <p>{search?"AI interpretation is available for group reports without employee search.":!eligible?"AI interpretation will be requested after the attendance check finishes.":ai?.status==="loading"?"Generating SiBS AI interpretation…":ai?.status==="busy"?"SiBS AI is processing another report.":ai?.status==="pending"?"Attendance report is not ready for interpretation.":"AI interpretation is unavailable; verified graphs remain available."}</p>
          {eligible&&ai?.status==="loading"&&<LoaderCircle className="h-4 w-4 animate-spin text-sibs-orange"/>}
          {eligible&&ai&&ai.status!=="loading"&&<button type="button" className="sibs-btn-secondary !px-3" onClick={()=>setRetry(v=>v+1)}><RefreshCw size={14}/> Retry AI</button>}
        </div>}
    </Frame>
  </section>;
}

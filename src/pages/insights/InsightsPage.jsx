import SiBSDataLoader from "@/components/ui/SiBSDataLoader";
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { createLiveRefreshCoordinator } from "./insightsLiveRefresh.js";
import "./insights-viewport.css";
import { Activity, BarChart3, Clock, HeartHandshake, MapPin, RefreshCw, Users, GraduationCap, ChevronLeft, ChevronRight } from "lucide-react";
import Header from "@/components/layout/Header";
import PageHeaderHero from "@/components/ui/PageHeaderHero";
import { MetricGrid } from "@/components/ui/MetricCard";
import { MetricCardSkeleton } from "@/components/ui/MetricCardSkeleton";
import SearchInput from "@/components/ui/SearchInput";
import SelectDropdown from "@/components/ui/SelectDropdown";
import TablePagination from "@/components/ui/TablePagination";
import StatusFilterTabs from "@/components/ui/StatusFilterTabs";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";
import DirectoryAvatarCircle from "@/components/ui/DirectoryAvatarCircle";
import api from "@/lib/axios/api-template";
import { useNavigate, useLocation } from "react-router-dom";
import HrReportsPage from "./HrReportsPage.jsx";
import { useUser } from "@/services/context/UserContext";
import { canAccessPath } from "@/config/accessControl";

const sections={
 general:{title:"General Employee Data",subtitle:"Workforce profile and demographic insights",icon:Users},
 timekeeping:{title:"Timekeeping and Leave Data",subtitle:"Today's attendance, filed leave and available leave credits",icon:Clock},
 medical:{title:"Medical Data (CHWCP)",subtitle:"Aggregated employee health benefit claim trends",icon:HeartHandshake}
};
const panel = "sibs-page-card-in sibs-card min-w-0 overflow-hidden font-jakarta";
const reportPanel = `${panel} insights-report-panel`;
const number=v=>v==null?"—":Number(v).toLocaleString("en-PH",{maximumFractionDigits:2});
function formatDate(value){
 if(!value)return "—";
 const d=new Date(value+"T00:00:00Z");
 return Number.isNaN(+d)?value:d.toLocaleDateString("en-PH",{month:"long",day:"numeric",year:"numeric",timeZone:"UTC"});
}
function formatBirthday(value){
 if(!/^\d{2}-\d{2}$/.test(value||""))return "—";
 return new Date(`2000-${value}T00:00:00Z`).toLocaleDateString("en-US",{month:"long",day:"numeric",timeZone:"UTC"});
}
function ReportHeader({ title, note }) {
  return (
    <div className="insights-report-header border-b border-sibs-border p-4 sm:p-5 2xl:p-6">
      <h2 className="font-heading text-sm sm:text-base 2xl:text-lg font-bold tracking-tight text-sibs-navy">
        {title}
      </h2>
      {note && (
        <p className="mt-1 sibs-text-xs 2xl:text-sm font-semibold leading-relaxed text-sibs-muted">
          {note}
        </p>
      )}
    </div>
  );
}

function Bars({ title, rows, note, icon: Icon = BarChart3, unit = "employees", empty = "No records available for this breakdown." }) {
  const hasRows = Array.isArray(rows) && rows.length > 0;
  const max = Math.max(1, ...(rows || []).map(r => r.value));
  return (
    <section className={reportPanel}>
      <ReportHeader title={title} note={note} />
      <div
        className={hasRows ? "insights-report-scroll p-4 sm:p-5 2xl:p-6" : "insights-chart-empty"}
        tabIndex={hasRows ? 0 : undefined}
        aria-label={`${title} chart`}
      >
        {!hasRows ? (
          <div className="insights-chart-empty-content">
            <span className="insights-chart-empty-icon" aria-hidden="true"><Icon size={18} /></span>
            <p className="insights-chart-empty-title font-heading font-bold text-sibs-navy">
              {rows == null ? "Source unavailable" : "No reportable records"}
            </p>
            <p className="insights-chart-empty-description text-sibs-muted">
              {rows == null ? empty : "No records are available for this breakdown."}
            </p>
          </div>
        ) : (
          <div className="insights-bar-list rounded-xl border border-sibs-border bg-sibs-surface p-3.5 sm:p-4 2xl:p-5 space-y-3.5">
            {rows.map(r => (
              <div key={r.label}>
                <div className="flex items-baseline justify-between gap-3 sibs-text-xs">
                  <span className="min-w-0 break-words font-bold text-sibs-navy">{r.label}</span>
                  <span className="shrink-0 font-extrabold tabular-nums text-sibs-navy">
                    {number(r.value)} <span className="font-semibold text-sibs-muted">{unit}</span>
                  </span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-sibs-border/60">
                  <div className="h-full rounded-full bg-sibs-orange" style={{ width: `${r.value / max * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

const thClass = "px-3 2xl:px-4 py-2.5 2xl:py-3 sibs-text-micro font-extrabold uppercase tracking-wider text-sibs-muted";
const tdClass = "px-3 2xl:px-4 py-2.5 2xl:py-3 align-middle sibs-text-xs";
const initials = name => String(name || "").trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase();

const listSortOptions = [
  {value:"default",label:"Default order"},
  {value:"account",label:"Account (A–Z)"},
  {value:"account_desc",label:"Account (Z–A)"},
  {value:"department",label:"Department (A–Z)"},
  {value:"department_desc",label:"Department (Z–A)"},
  {value:"name",label:"Employee name (A–Z)"}
];
const organizationLabel = value => String(value ?? "").trim();
function listOrganizationOptions(rows, field, allLabel) {
  const labels = [...new Set((rows || []).map(row => organizationLabel(row[field])).filter(Boolean))];
  return [{value:"",label:allLabel}, ...labels.sort((a,b) => a.localeCompare(b)).map(label => ({value:label,label}))];
}
function filterAndSortPeople(rows, {search, account, department, sortBy, extra}) {
  const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return (rows || []).filter(r =>
    (!account || organizationLabel(r.account) === account) &&
    (!department || organizationLabel(r.department) === department) &&
    tokens.every(token => [r.name, r.sibsId, r.account, r.department].join(" ").toLowerCase().includes(token))
  ).sort((a,b) => {
    // Today's birthdays always lead, even when an organization sort is selected.
    if (extra === "birthday" && Boolean(a.isBirthdayToday) !== Boolean(b.isBirthdayToday)) return Number(Boolean(b.isBirthdayToday))-Number(Boolean(a.isBirthdayToday));
    if (sortBy !== "default") {
      const descending = sortBy.endsWith("_desc");
      const field = descending ? sortBy.slice(0,-5) : sortBy;
      const result = String(a[field] || "").localeCompare(String(b[field] || ""));
      if (result) return descending ? -result : result;
      return String(a.name || "").localeCompare(String(b.name || ""));
    }
    if(extra === "birthday")return String(a.birthday||"").localeCompare(String(b.birthday||""))||String(a.name||"").localeCompare(String(b.name||""));
    return 0;
  });
}

function People({ title, rows, note, extra, extraLabel }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [account, setAccount] = useState("");
  const [department, setDepartment] = useState("");
  const [sortBy, setSortBy] = useState("default");
  const accountOptions = listOrganizationOptions(rows, "account", "All accounts");
  const departmentOptions = listOrganizationOptions(rows, "department", "All departments");
  // Keep a selected filter even when the last matching employee clocks in.
  if (account && !accountOptions.some(o=>o.value===account)) accountOptions.push({value:account,label:account});
  if (department && !departmentOptions.some(o=>o.value===department)) departmentOptions.push({value:department,label:department});
  const activeAccount=account, activeDepartment=department;
  const filtered = filterAndSortPeople(rows, {search, account:activeAccount, department:activeDepartment, sortBy, extra});
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const current = Math.min(page, pages);
  useEffect(()=>{setPage(previous=>Math.min(previous,pages));},[pages]);
  const visible = filtered.slice((current - 1) * 10, current * 10);
  return (
    <section className={`${reportPanel} insights-people-panel`}>
      <ReportHeader title={title} note={note} />
      {rows == null ? (
        <div className="insights-report-scroll"><EmptyStatePanel icon={Users} title="Source unavailable" description="Refresh the report to retry." /></div>
      ) : (
        <div className="insights-people-body space-y-4 p-4 sm:p-5 2xl:p-6">
          <SearchInput
            label="Search"
            ariaLabel={`Search ${title}`}
            placeholder="Search name, SIBS ID, account or department..."
            value={search}
            onChange={value => { setSearch(value); setPage(1); }}
          />
          <div className="insights-list-filters" role="group" aria-label={`${title} filters`}>
            <SelectDropdown label="Account" searchable clearable={false} searchPlaceholder="Search account..."
              value={activeAccount} options={accountOptions} onChange={value => {setAccount(value);setPage(1);}}
              triggerClassName="insights-list-filter-trigger h-8 px-2" />
            <SelectDropdown label="Department" searchable clearable={false} searchPlaceholder="Search department..."
              value={activeDepartment} options={departmentOptions} onChange={value => {setDepartment(value);setPage(1);}}
              triggerClassName="insights-list-filter-trigger h-8 px-2" />
            <SelectDropdown label="Sort by" clearable={false} value={sortBy} options={listSortOptions}
              onChange={value => {setSortBy(value);setPage(1);}} triggerClassName="insights-list-filter-trigger h-8 px-2" />
            <button type="button" className="sibs-btn-secondary insights-list-reset" title={`Reset ${title} filters`}
              aria-label={`Reset ${title} filters`}
              onClick={() => {setSearch("");setAccount("");setDepartment("");setSortBy("default");setPage(1);}}>
              Reset
            </button>
          </div>
          <div className="insights-table-frame overflow-hidden rounded-xl border border-sibs-border bg-white">
            <div className="insights-table-scroll overflow-x-auto" tabIndex={0} aria-label={`${title} employee records`}>
              <table className="insights-people-table w-full min-w-[560px] border-collapse text-left">
                <thead className="bg-sibs-surface">
                  <tr className="border-b border-sibs-border">
                    <th scope="col" className={thClass}>SIBS ID</th>
                    <th scope="col" className={thClass}>Employee name</th>
                    <th scope="col" className={thClass}>Account</th>
                    <th scope="col" className={thClass}>Department</th>
                    {extra && <th scope="col" className={thClass}>{extraLabel}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-sibs-border">
                  {visible.map(r => (
                    <tr key={r.sibsId} className={`transition-colors hover:bg-sibs-cream-light ${extra==="birthday"&&r.isBirthdayToday?"bg-sibs-cream-light":""}`}>
                      <td className={`${tdClass} whitespace-nowrap font-extrabold text-sibs-orange`}>{r.sibsId}</td>
                      <td className={`${tdClass} font-extrabold text-sibs-navy`}>
                        <div className="flex min-w-[180px] items-center gap-2.5">
                          <DirectoryAvatarCircle name={String(r.name || "")} initials={initials(r.name)} />
                          <span className="break-words">{r.name || "Not recorded"}</span>
                        </div>
                      </td>
                      <td className={`${tdClass} font-semibold text-sibs-navy`}>{r.account || "—"}</td>
                      <td className={`${tdClass} font-semibold text-sibs-navy`}>{r.department || "—"}</td>
                      {extra && <td className={`${tdClass} font-semibold text-sibs-muted`}>
                        {extra === "birthday" ? <div className="flex flex-wrap items-center gap-2 whitespace-nowrap"><span>{formatBirthday(r.birthday)}</span>{r.isBirthdayToday && <span className="rounded-full border border-sibs-orange/25 bg-sibs-cream-light px-2 py-0.5 font-bold text-sibs-orange">Today</span>}</div> : r[extra] ?? "—"}
                      </td>}
                    </tr>
                  ))}
                  {!visible.length && (
                    <tr><td colSpan={extra ? 5 : 4}><EmptyStatePanel icon={Users} title="No matching records" description="Try a different search or reset the filters." /></td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div className="insights-standard-pagination">
            <TablePagination currentPage={current} totalPages={pages} totalRecords={filtered.length}
              limit={10} loadedCount={visible.length} recordLabel="employees" onPageChange={setPage} />
          </div>
          <div className="insights-compact-pagination" aria-label={`${title} pagination`}>
            <span aria-live="polite">{filtered.length ? `${(current - 1) * 10 + 1}–${Math.min(current * 10, filtered.length)}` : "0"} of {number(filtered.length)}</span>
            <div className="insights-page-controls">
              <button type="button" disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label={`Previous page of ${title}`}><ChevronLeft className="h-3.5 w-3.5" /></button>
              <span>{current} / {pages}</span>
              <button type="button" disabled={current >= pages} onClick={() => setPage(current + 1)} aria-label={`Next page of ${title}`}><ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function General({data:d}){
 const t=d.time;
 return <div className="insights-view insights-general">
  <div className="insights-report-grid insights-general-grid">
   <Bars title="Leave and timekeeping summary" rows={t&&t.present!=null&&t.withoutTimeIn!=null&&t.filedLeave!=null?[{label:"Recorded time-in",value:t.present},{label:"No recorded time-in",value:t.withoutTimeIn},{label:"Filed leave",value:t.filedLeave}]:null} note="Time-in counts cover fixed-duty employees; leave counts include all eligible employees. Categories may overlap."/>
   <Bars title="Employee age range distribution" rows={d.ages} note="Age calculated as of the report date"/>
   <Bars title="Employees per location" rows={d.locations} icon={MapPin} note="Kronos assigned work location"/>
   <Bars title="Educational attainment breakdown" rows={d.education} icon={GraduationCap} note="Highest recorded education level per active employee; not independent verification of graduation."/>
  <People title="Birthdays of the month" rows={d.birthdays} note="Today’s birthdays first, followed by other employees born this month." extra="birthday" extraLabel="Birthday"/>
  <People title="List of retiring employees" rows={d.retirementCandidates} note="Planning list: active employees aged 60 or older; not confirmed retirement dates." extra="age" extraLabel="Age"/>
  </div>
 </div>;
}
function WeeklyHoursAvatar({employee}){
 const url=String(employee.profilePictureUrl||"").trim();
 const [failedUrl,setFailedUrl]=useState("");
 return <div className="flex h-9 w-9 shrink-0 items-center justify-center" aria-hidden="true">
  {url&&failedUrl!==url
   ? <img src={url} alt="" loading="lazy" decoding="async" onError={()=>setFailedUrl(url)} className="h-9 w-9 rounded-full border border-sibs-border object-cover"/>
   : <DirectoryAvatarCircle name={String(employee.name||"")} initials={initials(employee.name)}/>}
 </div>;
}
const weeklyDutyBadges={
 on_duty:{label:"On duty",style:"bg-emerald-50 text-emerald-700",dot:"bg-emerald-500 animate-pulse"},
 on_break:{label:"On break",style:"bg-amber-50 text-amber-700",dot:"bg-amber-500"},
 completed:{label:"Shift completed",style:"bg-blue-50 text-blue-700",dot:"bg-blue-500"},
 no_logs:{label:"No logs",style:"bg-slate-100 text-slate-600",dot:"bg-slate-400"},
 missing_timeout:{label:"Missing time-out",style:"bg-amber-50 text-amber-700",dot:"bg-amber-500"},
 unverified:{label:"Not verified",style:"bg-slate-100 text-slate-600",dot:"bg-slate-400"},
};
function WeeklyDutyBadge({employee,closed,stale}){
 const status=stale?"unverified":employee.dutyStatus;
 const badge=weeklyDutyBadges[status]??weeklyDutyBadges.unverified;
 const label=closed&&status==="completed"?"Completed shift(s)":closed&&status==="no_logs"?"No logs this week":status==="no_logs"?"No logs today":badge.label;
 return <span className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 sibs-text-xs font-semibold ${badge.style}`}><span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${badge.dot}`}/>{label}</span>;
}
const weeklyClock=value=>{
 const date=new Date(value);
 return value&&!Number.isNaN(+date)?date.toLocaleString("en-PH",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit",hour12:true,timeZone:"Asia/Manila"}):"—";
};
function WeeklyHours({liveRevision}){
 const [week,setWeek]=useState("");
 const [data,setData]=useState(null);
 const [error,setError]=useState(false);
 const refreshRef=useRef(null);
 useEffect(()=>{
   const controller=new AbortController();
   const coordinator=createLiveRefreshCoordinator(async()=>{
     if(controller.signal.aborted||document.hidden)return;
     try{
       const {data:r}=await api.get("/api/insights/weekly-hours",{signal:controller.signal,timeout:90000,params:week?{week}:{}});
       if(r?.success!==true||!Array.isArray(r.data?.employees))throw Error("Invalid weekly hours");
       if(!controller.signal.aborted){setData(r.data);setError(false);}
     }catch{if(!controller.signal.aborted)setError(true);}
   });
   const load=()=>{if(!document.hidden)coordinator.request(true);};
   refreshRef.current=load;
   load();
   const timer=window.setInterval(()=>{if(!document.hidden)coordinator.request();},30000);
   window.addEventListener("focus",load);
   return ()=>{refreshRef.current=null;coordinator.stop();controller.abort();window.clearInterval(timer);window.removeEventListener("focus",load);};
 },[week]);
 useEffect(()=>{if(liveRevision>0)refreshRef.current?.();},[liveRevision]);
 const moveWeek=n=>{if(!data)return;const date=new Date(data.from+"T00:00:00Z");date.setUTCDate(date.getUTCDate()+n*7);setData(null);setError(false);setWeek(date.toISOString().slice(0,10));};
 const hours=s=>{const minutes=Math.floor(s/60);return `${Math.floor(minutes/60)}h ${String(minutes%60).padStart(2,"0")}m`;};
 return <section className={reportPanel}>
  <ReportHeader title="Flexible Schedule · Weekly hours" note={data?`${formatDate(data.from)} – ${formatDate(data.to)} · 40 hours, Monday to Sunday · 1h break excluded per shift`:"40 hours, Monday to Sunday · 1h break excluded per shift"}/>
  <div className="insights-report-scroll p-3" tabIndex={0} aria-label="Weekly hours progress">
   <div className="mb-2 flex items-center justify-between gap-1"><button type="button" className="sibs-btn-secondary" disabled={!data} onClick={()=>moveWeek(-1)} aria-label="Previous week"><ChevronLeft size={14}/></button><button type="button" className="sibs-btn-secondary" onClick={()=>{if(week){setData(null);setError(false);setWeek("");}}}>Current week</button><button type="button" className="sibs-btn-secondary" disabled={!data?.closed} onClick={()=>moveWeek(1)} aria-label="Next week"><ChevronRight size={14}/></button></div>
   {error&&<p role="alert" className="sibs-text-xs text-amber-700">Weekly-hours refresh unavailable. {data?"Showing last loaded figures.":""}</p>}
   {!data&&!error&&<SiBSDataLoader variant="compact" title="Loading weekly hours…" description="Verifying Kronos logs, holidays and paid leave."/>}
   {data?.through&&<p className="mb-2 sibs-text-xs text-sibs-muted">Records checked through {formatDate(data.through)}. {data.closed?"Completed week.":"Live hours update automatically and are provisional until time-out."}{data.asOf&&!data.closed&&<> As of {weeklyClock(data.asOf)} PHT.</>}</p>}
   {data&&(data.missingDates.length>0||data.unidentifiedRecords>0)&&<p className="sibs-text-xs text-amber-700">Incomplete log coverage. Verified hours only; target status is provisional.{data.missingDates.length>0&&<> Dates with incomplete employee coverage: {data.missingDates.map(formatDate).join(" · ")}.</>}{data.unidentifiedRecords>0&&<> {data.unidentifiedRecords} unidentified log(s).</>}</p>}
   {data&&!data.holidayCalendarVerified&&<p role="alert" className="sibs-text-xs text-amber-700">Kronos holiday calendar unavailable. Holiday and paid-leave credits are pending verification; the system will retry automatically.</p>}
   {data?.holidayCalendarVerified&&data.holidays?.length>0&&<div className="mb-2 rounded-lg border border-sibs-border p-2 sibs-text-xs text-sibs-muted"><p className="font-bold text-sibs-navy">Holiday credits · 8h per day</p>{data.holidays.map(h=><p key={h.date}>{formatDate(h.date)} · {h.types.map(t=>t==="LH"?"Legal Holiday":"Special Non-Working Day").join(" / ")} · 8h</p>)}</div>}
   {data?.employees.some(e=>e.leaveEvidenceVerified!==true)&&<p role="alert" className="mb-2 sibs-text-xs text-amber-700">Some paid-leave records or historical credit deductions could not be verified. Affected weekly totals are incomplete.</p>}
   {data?.employees.length===0&&<p className="sibs-text-xs text-sibs-muted">No eligible weekly-hours employees found.</p>}
   {data?.employees.map(e=><div key={e.sibsId} className="mb-2 flex items-start gap-2 rounded-lg border border-sibs-border bg-sibs-surface p-2">
    <WeeklyHoursAvatar key={e.profilePictureUrl||"initials"} employee={e}/>
    <div className="min-w-0 flex-1">
    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 sibs-text-xs font-bold text-sibs-navy"><span className="min-w-0 break-words">{e.name}</span><span className="shrink-0 tabular-nums">{e.verifiedTrackerDates?.length===0&&!(e.totalCreditedSeconds>0)?"Not verified":hours(e.totalCreditedSeconds??e.workedSeconds)} / 40h</span></div>
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1"><WeeklyDutyBadge employee={e} closed={data.closed} stale={error}/>{!error&&e.activeShift?.loginAt&&<span className="sibs-text-xs text-sibs-muted">Time-in: {weeklyClock(e.activeShift.loginAt)}</span>}</div>
    <div className="my-1 h-1.5 rounded-full bg-sibs-border"><div className="h-full rounded-full bg-sibs-orange" style={{width:`${Math.min(100,(e.totalCreditedSeconds??e.workedSeconds)/144000*100)}%`}}/></div>
    <div className="sibs-text-xs text-sibs-muted">
     <p><strong className="font-bold text-sibs-navy">Net Work:</strong> {e.verifiedTrackerDates?.length===0?"Not verified":hours(e.workedSeconds)}</p>
     <p><strong className="font-bold text-sibs-navy">Holiday Credit:</strong> {data.holidayCalendarVerified?hours(e.holidayCreditSeconds??0):"Unavailable"}{e.holidayOverlapSeconds?` · Overlap excluded: ${hours(e.holidayOverlapSeconds)}`:""}</p>
     <p><strong className="font-bold text-sibs-navy">Paid Leave Credit:</strong> {!data.holidayCalendarVerified||e.paidLeaveCreditSeconds==null?"Unavailable":e.leaveEvidenceVerified!==true&&e.paidLeaveCreditSeconds===0?"Not verified":hours(e.paidLeaveCreditSeconds)}{e.paidLeaveDays>0?` · ${e.paidLeaveDays} full day(s)`:""}{e.paidLeaveOverlapSeconds?` · Overlap excluded: ${hours(e.paidLeaveOverlapSeconds)}`:""}{e.leaveEvidenceVerified!==true?" · Verification incomplete":""}</p>
     <p><strong className="font-bold text-sibs-navy">{e.status==="In progress"?"In Progress":e.status}:</strong> {e.verifiedTrackerDates?.length===0?"Remaining hours not verified":`${hours(e.remainingSeconds)} ${e.status==="Incomplete"?"remaining based on verified hours":"remaining"}`}{e.unresolvedOpenShifts?` · ${e.unresolvedOpenShifts} unresolved time-out(s) not counted`:""}{e.unverifiedRecords?" · Unverified log(s)":""}</p>
    </div>
    {e.activeShift&&<p className="sibs-text-xs font-semibold text-sibs-navy">{error?"Last loaded active shift":"Active shift"}: {hours(e.liveWorkedSeconds??0)} net · Provisional</p>}
    {e.paidLeaveDates?.length>0&&<p className="sibs-text-xs text-sibs-muted">{e.paidLeaveDates.map(formatDate).join(" · ")}</p>}
    {e.excludedLeaveRecords>0&&<p className="sibs-text-xs text-amber-700">Fractional or insufficient-credit leave not counted.</p>}
    {e.missingTrackerDates?.length>0&&<p className="sibs-text-xs text-amber-700">Unverified tracker dates: {e.missingTrackerDates.map(formatDate).join(" · ")}</p>}
    </div>
   </div>)}
  </div>
 </section>;
}
function Timekeeping({data:d,liveRevision}){
 return <div className="insights-view insights-timekeeping">
  <p className="insights-coverage sibs-text-xs font-semibold text-sibs-muted">Accumulated leave credits: <span className="font-extrabold tabular-nums text-sibs-navy">{number(d.credits?.total)}</span> · Leave credit coverage: {number(d.credits?.verified)} of {number(d.credits?.expected)} balances available; subtotal if incomplete.</p>
  <div className="insights-report-grid insights-timekeeping-grid">
  <div className="insights-weekly-stack"><Bars title="Timekeeping and leave overview" note="Time-in counts cover fixed-duty staff; leave counts include eligible weekly-hours employees." rows={d.present!=null&&d.withoutTimeIn!=null&&d.filedLeave!=null?[{label:"Recorded time-in",value:d.present},{label:"No recorded time-in",value:d.withoutTimeIn.length},{label:"Filed leave",value:d.filedLeave.length},{label:"Approved leave",value:d.approvedLeave}]:null}/><WeeklyHours liveRevision={liveRevision}/></div>
  <People title="Employees without a time-in today" rows={d.withoutTimeIn} note="Fixed-duty employees with no recorded time-in; weekly-hours employees excluded."/>
  <People title="Employees with filed leave for the day" rows={d.filedLeave} note="Employees with leave records covering today" extra="status" extraLabel="Leave status"/>
  </div>
 </div>;
}
function Medical({data:d}){
 return <div className="insights-view insights-medical">
  <div className={`${panel} insights-medical-note p-4 sm:p-5 2xl:p-6 sibs-text-xs font-semibold leading-relaxed text-sibs-muted`}>Approved employee claims from the current CHWCP Form B table (all recorded dates; archive and dependent claims excluded). Counts reflect exact recorded diagnosis labels, not a clinical disease classification. To protect health privacy, categories with fewer than {d.suppressionThreshold} distinct employees are not displayed. No employee names are shown. {d.organizationFiltered && "Organization filters use current active employee assignments, not historical assignments at the time of a claim."}</div>
  <div className="insights-report-grid insights-medical-grid">
   <Bars title="Top 5 medical complaints" rows={d.complaints} note="Structured complaint records" empty="A separate complaint field has not been verified in the existing CHWCP data." unit="claims" icon={Activity}/>
   <Bars title="Top 5 medical diagnoses" rows={d.diagnoses} note="Approved claims grouped by recorded diagnosis" unit="claims" icon={HeartHandshake}/>
   <Bars title="Top 5 diseases reported" rows={d.diseases} note="Structured disease classifications" empty="A verified disease classification field has not been identified. Diagnosis text is not automatically classified as a disease." unit="reports" icon={Activity}/>
   <Bars title="Employees with common health issues" rows={d.commonIssues} note="Distinct employees per reportable diagnosis; aggregated counts only" icon={Users}/>
  </div>
 </div>;
}
export default function InsightsPage({ section }) {
  const location = useLocation();
  const { user } = useUser();
  const reportMode=section==="timekeeping"&&new URLSearchParams(location.search).get("view")==="hr-reports";
  if(reportMode&&canAccessPath(user,"/insights/timekeeping"))return <HrReportsPage/>;
  // A new route must never render the previous section's data or errors.
  return <InsightsSection key={section} section={section} />;
}

function InsightsSection({ section }) {
  const meta = sections[section];
  const { user } = useUser();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true, data: null, date: null, error: null });
  const [refresh, setRefresh] = useState(0);
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveRevision, setLiveRevision] = useState(0);
  const [accountId, setAccountId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [options, setOptions] = useState(null);
  const filterKey = JSON.stringify([accountId, departmentId]);
  const visibleData = state.filterKey === filterKey ? state.data : null;
  const updateAccount = value => { setAccountId(value || ""); };
  const updateDepartment = value => { setDepartmentId(value || ""); };

  useEffect(() => {
    const controller = new AbortController();
    const live = section === "general" || section === "timekeeping";
    setLiveConnected(false);
    setState(old => ({ ...old, loading: true, error: null, data: old.filterKey === filterKey ? old.data : null, filterKey }));

    const coordinator = createLiveRefreshCoordinator(async () => {
      try {
        const {data:r} = await api.get(`/api/insights/${section}`, {
          signal:controller.signal, timeout:60000, params:{accountId,departmentId},
        });
        if(controller.signal.aborted)return;
        if(r?.success!==true || !r.data)throw new Error("Invalid report response");
        setOptions(r.filters||null);
        setState({loading:false,data:r.data,date:r.date,error:null,filterKey});
      } catch {
        if(!controller.signal.aborted)setState(old=>({...old,loading:false,error:live?"Report source unavailable. Automatic refresh will retry.":"Report source unavailable. Please refresh to retry."}));
      }
    });
    coordinator.request();
    if(!live)return ()=>{coordinator.stop();controller.abort();};

    const refreshVisible=(queue=false)=>{
      if(!document.hidden)coordinator.request(queue);
    };
    // Use the same cookie-authenticated Socket.IO server and attendance room
    // already used by HRIS Attendance. A dedicated connection avoids leaving
    // the room for another mounted consumer when this report unmounts.
    let socket;
    try {
      const endpoint = new URL(api.getUri({url:`/api/insights/${section}`}),window.location.href);
      socket=io(endpoint.origin,{withCredentials:true,autoConnect:false,forceNew:true});
      socket.on("connect",()=>{
        socket.emit("attendance:subscribe",ack=>{
          if(controller.signal.aborted)return;
          setLiveConnected(ack?.subscribed===true);
          refreshVisible(true);
        });
      });
      const onAttendanceChange=()=>{
        if(controller.signal.aborted||document.hidden)return;
        refreshVisible(true);
        if(section==="timekeeping")setLiveRevision(value=>value+1);
      };
      socket.on("attendance:changed",onAttendanceChange);
      socket.on("attendance-updated",onAttendanceChange);
      socket.on("disconnect",()=>{if(!controller.signal.aborted)setLiveConnected(false);});
      socket.on("connect_error",()=>{if(!controller.signal.aborted)setLiveConnected(false);});
      socket.connect();
    } catch {
      // The timed fallback still works when Socket.IO is unavailable.
    }
    // Covers missed events, older tracker edits, reconnects, and PHT midnight.
    const timer=window.setInterval(()=>refreshVisible(),15000);
    const onVisible=()=>refreshVisible(true);
    window.addEventListener("focus",onVisible);
    document.addEventListener("visibilitychange",onVisible);
    return ()=>{
      controller.abort();
      coordinator.stop();
      window.clearInterval(timer);
      window.removeEventListener("focus",onVisible);
      document.removeEventListener("visibilitychange",onVisible);
      if(socket){
        if(socket.connected)socket.emit("attendance:unsubscribe");
        socket.removeAllListeners();
        socket.disconnect();
      }
    };
  }, [section, refresh, accountId, departmentId, filterKey]);

  const View = section === "general" ? General : section === "timekeeping" ? Timekeeping : Medical;
  const liveSection = section !== "medical";
  const attendanceAsOf = section === "general" ? visibleData?.time?.attendanceAsOf : visibleData?.attendanceAsOf;
  const liveStamp = attendanceAsOf ? new Date(attendanceAsOf).toLocaleTimeString("en-PH",{timeZone:"Asia/Manila",hour:"numeric",minute:"2-digit",second:"2-digit",hour12:true}) : null;
  const tabs = Object.entries(sections)
    .filter(([key]) => canAccessPath(user, `/insights/${key}`))
    .map(([key, item]) => ({ key, label: item.title, icon: item.icon }));

  if(canAccessPath(user,"/insights/timekeeping"))tabs.push({key:"hr-reports",label:"HR Reports and Automation",icon:BarChart3});

  return (
    <div className="sibs-dashboard-shell">
      <div className="shrink-0"><Header /></div>
      <main className="sibs-dashboard-main-wide insights-main">
        <div className="insights-workspace mx-auto flex w-full max-w-[1600px] flex-col gap-5 sm:gap-6">
          <div className="insights-hero"><PageHeaderHero
            kicker="Insights View"
            title={meta.title}
            description={meta.subtitle}
            actions={
              <>
                {liveSection && <span className="inline-flex items-center gap-1.5 sibs-text-xs font-semibold text-sibs-muted" title={liveConnected?"Kronos attendance observer connected":"Automatic refresh every 15 seconds"}>
                  <span className={`h-2 w-2 rounded-full ${liveConnected&&!state.error&&liveStamp?"bg-emerald-500":"bg-amber-500"}`} />
                  {state.error?"Sync delayed":!liveStamp?"Attendance awaiting verification":liveConnected?"Live updates":"Auto-refresh"}{liveStamp&&` · ${liveStamp}`}
                </span>}
                {state.date && <span className="sibs-text-xs font-semibold text-sibs-muted">{formatDate(state.date)} · PHT</span>}
                <button type="button" className="sibs-btn-icon" title="Refresh report" aria-label="Refresh report"
                  disabled={state.loading} onClick={() => setRefresh(x => x + 1)}>
                  <RefreshCw className={`h-3.5 w-3.5 2xl:h-4 2xl:w-4 ${state.loading ? "animate-spin text-sibs-orange" : ""}`} />
                </button>
              </>
            }
          /></div>
          <section className={`${panel} insights-tabs`}>
            <StatusFilterTabs tabs={tabs} activeValue={section}
              onChange={key => navigate(key==="hr-reports"?"/insights/timekeeping?view=hr-reports":`/insights/${key}`)} layoutId="insightsSectionIndicator" />
          </section>
          {section === "medical" && <section className={`${panel} insights-filters p-4 sm:p-5 2xl:p-6`}>
            <div className="insights-filter-grid grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_auto]">
              <SelectDropdown label="Account" searchable clearable={false} searchPlaceholder="Search account..."
                value={accountId} onChange={updateAccount} disabled={!options}
                options={[{value:"",label:"All accounts"},...(options?.accounts||[])]} />
              <SelectDropdown label="Department" searchable clearable={false} searchPlaceholder="Search department..."
                value={departmentId} onChange={updateDepartment} disabled={!options}
                options={[{value:"",label:"All departments"},...(options?.departments||[])]} />
              <button type="button" className="sibs-btn-secondary" onClick={()=>{setAccountId("");setDepartmentId("");}}>Reset filters</button>
            </div>
          </section>}
          {state.error && state.filterKey === filterKey && (
            <div role="alert" className="insights-message rounded-xl border border-amber-200 bg-amber-50 p-4 sibs-text-xs font-semibold text-amber-800">
              {state.error}{state.data ? " Previously loaded records remain visible." : ""}
            </div>
          )}
          {(state.loading || state.filterKey !== filterKey) && !visibleData && (
            section === "medical" ? (
              <div role="status" aria-label="Loading verified report data" className="space-y-4">
                <MetricGrid columns={4}>
                  {Array.from({ length: 4 }, (_, i) => <MetricCardSkeleton key={i} delay={i * 60} />)}
                </MetricGrid>
                <p className="sibs-text-xs font-semibold text-sibs-muted">Loading verified report data…</p>
              </div>
            ) : <SiBSDataLoader title="Loading verified report data…"/>
          )}
          {state.loading && visibleData && <div className="insights-message"><SiBSDataLoader variant="inline" title="Refreshing verified report data…"/></div>}
          {visibleData && <View data={visibleData} liveRevision={liveRevision} />}
        </div>
      </main>
    </div>
  );
}

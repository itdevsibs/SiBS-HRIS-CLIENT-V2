import { useEffect, useRef, useState } from "react";
import { AlertCircle, CalendarDays, ChevronLeft, ChevronRight, LoaderCircle, RefreshCw, Search } from "lucide-react";
import { DataCard, DatePicker, ModalShell, ResponsiveTableShell, SearchInput, SelectDropdown, TablePagination } from "@/components/ui";
import api from "../../../lib/axios/api-template";

import DashboardAbsenteeismReport from "./DashboardAbsenteeismReport.jsx";
import { FIRST_REPORT_DATE, periodRange, movePeriod, yearChoices, monthChoices } from "./absencePeriodSelection.js";
const dayLabel = day => new Intl.DateTimeFormat("en-PH",{timeZone:"UTC",month:"short",day:"numeric",year:"numeric"}).format(new Date(`${day}T00:00:00Z`));
const timeLabel = value => {
  const match = String(value || "").match(/^(?:\d{4}-\d{2}-\d{2}[ T])?(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match || +match[1]>23 || +match[2]>59) return "—";
  return `${+match[1]%12 || 12}:${match[2]}${match[3] ? `:${match[3]}` : ""} ${+match[1]>=12?"PM":"AM"}`;
};
const get = async (path, params, signal) => {
  const {data} = await api.get(`/api/dashboard-absenteeism/${path}`, {params, signal, withCredentials:true, timeout:35000});
  if (!data?.success) throw new Error(data?.message || "Data unavailable.");
  return data;
};
const button = "sibs-btn-secondary !px-3";
const rangeLabel = (from, to) => from === to ? dayLabel(from) : `${dayLabel(from)} – ${dayLabel(to)}`;
const sourceLabels = { employees:"Employee roster",users:"User roster",account_scope:"Account scope",organization:"Organization",attendance:"Kronos attendance",holidays:"Holiday calendar",escalations:"Published attendance adjustments",schedules:"Employee schedules",approved_leaves:"Approved leave",schedule_or_leave:"Schedule or leave verification",validation:"Evidence validation" };
const cell = "px-3.5 py-2.5 2xl:px-4 2xl:py-3 sibs-text-xs";
const orderedSchedules = employee => [...employee.schedules].sort((a,b)=>a.date.localeCompare(b.date)||String(a.start).localeCompare(String(b.start)));
function ScheduleDetails({ employee, column }) {
  return <div className="space-y-2">{orderedSchedules(employee).map((row,i) => (
    <div key={`${row.date}-${i}`} className={`flex min-h-6 items-center gap-x-2 whitespace-nowrap ${column?"":"flex-wrap"}`}>
      {column!=="shift"&&<span className="font-bold text-sibs-navy">{dayLabel(row.date)}</span>}
      {column!=="shift"&&<span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold uppercase text-rose-700">Absent</span>}
      {column!=="date"&&<span className="tabular-nums font-semibold text-sibs-text-secondary">{timeLabel(row.start)} – {timeLabel(row.end)}{row.end < row.start ? " (+1 day)" : ""}</span>}
    </div>
  ))}</div>;
}
export default function DashboardAbsenteeismDetailsModal({ selection, onClose }) {
  const { config, period } = selection;
  // All dashboard cards are anchored to the same completed-day cutoff.
  const cutoff = period.dateTo;
  const [start,setStart] = useState(period.dateFrom);
  const { dateTo:end } = periodRange(config.key,start,cutoff);
  const previous = movePeriod(config.key,start,-1);
  const next = movePeriod(config.key,start,1);
  const year = start.slice(0,4);
  const month = start.slice(5,7);
  const selectYear = value => {
    if (!value) return;
    const nextMonth = config.key==="monthly" ? `${value}-${month}-01` : `${value}-01-01`;
    navigate(nextMonth > cutoff && config.key==="monthly" ? `${cutoff.slice(0,7)}-01` : nextMonth);
  };
  const [view,setView] = useState("graphs");
  const [input,setInput] = useState("");
  const [search,setSearch] = useState("");
  const [page,setPage] = useState(1);
  const [accountId,setAccountId] = useState("");
  const [departmentId,setDepartmentId] = useState("");
  const [sort,setSort] = useState("absent_desc");
  const [organization,setOrganization] = useState(null);
  const filtered = Boolean(accountId || departmentId || search);
  const changeFilter = setter => value => {setPage(1);setter(value ?? "");};
  const clearFilters = () => {setPage(1);setAccountId("");setDepartmentId("");setSort("absent_desc");setInput("");setSearch("");};
  const [reload,setReload] = useState(0);
  const refreshRef = useRef(0);
  const [roster,setRoster] = useState(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    let timer, first = true;
    setBusy(true); setError(""); setRoster(null);
    async function load() {
      try {
        const refresh = first && reload > 0 && refreshRef.current !== reload;
        if (refresh) refreshRef.current = reload;
        first = false;
        const data = await get("absent-employees",{period:config.key,selection:"calendar",dateFrom:start,dateTo:end,page,search,accountId,departmentId,sort,...(refresh?{refresh:1}:{})},controller.signal);
        if(controller.signal.aborted) return;
        setRoster(data);if(data.filters)setOrganization(data.filters);setBusy(false);
        if (["loading","queued"].includes(data.status)) timer=setTimeout(load,2500);
      } catch(e) {
        if(!controller.signal.aborted){setError(e?.response?.data?.message || "Absence details unavailable.");setBusy(false);}
      }
    }
    void load();
    return ()=>{controller.abort();clearTimeout(timer);};
  },[page,search,accountId,departmentId,sort,reload,start,end,config.key]);
  const navigate = date => {if(date!==start && periodRange(config.key,date,cutoff)){setBusy(true);setRoster(null);setError("");setPage(1);setStart(date);}};
  const submit = event => {event.preventDefault();setPage(1);setSearch(input.trim());};
  const checking = busy || ["loading","queued"].includes(roster?.status);
  const noResults = roster?.status === "loading" || roster?.status === "queued" ? "Checking attendance; results will appear as records are verified." : roster?.status === "partial" ? "No matching absences verified yet. Some records could not be checked; refresh to retry." : roster?.status === "unavailable" ? "Absence details unavailable. Please refresh." : "No absent employees match this selection.";
  return (
    <ModalShell
      open
      onClose={onClose}
      title={`${config.title} Absenteeism Details`}
      subtitle={`${rangeLabel(start,end)} · Philippine time`}
      icon={CalendarDays}
      variant="navy"
      maxWidth="max-w-6xl 2xl:max-w-7xl"
      autoDetectDirty={false}
      footerMeta={<span className="font-jakarta text-[8.5px] 2xl:text-[9px] font-extrabold uppercase tracking-wide text-sibs-faint">Kronos attendance & schedules · Philippine time</span>}
      footer={<button type="button" className="sibs-modal-btn-primary" onClick={onClose}>Close</button>}
    >
      <div className="space-y-4 font-jakarta">
        <section className="space-y-3" aria-label={`${config.title} absenteeism details`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="sibs-modal-section-title font-extrabold text-sibs-navy">Absenteeism Overview</h3>
              <p className="mt-1 sibs-text-xs font-semibold text-sibs-muted" aria-live="polite">{rangeLabel(start,end)}{roster?.status === "complete" ? ` · ${roster.total.toLocaleString("en-PH")} absent employees found` : roster?.status === "unavailable" ? " · Absence details unavailable" : roster ? ` · ${roster.total.toLocaleString("en-PH")} matching absences verified so far` : ""}</p>
            </div>
            <button type="button" className={button} onClick={() => setReload(v=>v+1)} disabled={checking}><RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />Refresh</button>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-sibs-border bg-sibs-surface p-3">
            <form onSubmit={submit} className="flex min-w-0 flex-1 basis-[360px] items-end gap-2">
              <SearchInput label="Find employee" ariaLabel="Find employee" placeholder="Name, SIBS ID, account or department" value={input} onChange={setInput} onClear={() => {setInput("");setPage(1);setSearch("");}} maxLength={100} className="min-w-0 flex-1" />
              <button type="submit" className={`${button} shrink-0`}><Search className="h-4 w-4" />Search</button>
            </form>
            <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
              <button type="button" className={button} aria-label={`Previous ${config.key} period`} disabled={!periodRange(config.key,previous,cutoff)} onClick={()=>navigate(previous)}><ChevronLeft className="h-4 w-4" /></button>
              {["daily","weekly"].includes(config.key) ? (
                <div className="min-w-0 flex-1 sm:w-52">
                  <DatePicker label={config.key==="weekly"?"Week starting Monday":"Select date"} value={start} displayValue={dayLabel(start)} min={FIRST_REPORT_DATE} max={cutoff}
                    disabledDate={config.key==="weekly" ? date=>date.getDay()!==1 : undefined}
                    onChange={navigate} clearable={false} showToday={false} showCalendarIcon portalClassName="!z-[10001]" />
                </div>
              ) : <>
                {config.key==="monthly" && <div className="min-w-[120px] flex-1 sm:w-36">
                  <SelectDropdown label="Month" value={month} options={monthChoices(year,cutoff)} onChange={value=>navigate(`${year}-${value}-01`)} clearable={false} menuClassName="!z-[10001]" />
                </div>}
                <div className="min-w-[100px] flex-1 sm:w-32">
                  <SelectDropdown label="Year" value={year} options={yearChoices(cutoff)} onChange={selectYear} clearable={false} searchable searchPlaceholder="Search year..." menuClassName="!z-[10001]" />
                </div>
              </>}
              <button type="button" className={button} aria-label={`Next ${config.key} period`} disabled={!periodRange(config.key,next,cutoff)} onClick={()=>navigate(next)}><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="grid grid-cols-1 items-end gap-3 rounded-xl border border-sibs-border bg-sibs-surface p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
            <SelectDropdown label="Account" value={accountId} options={[{value:"",label:"All accounts"},...(organization?.accounts ?? [])]} onChange={changeFilter(setAccountId)} clearable={false} searchable searchPlaceholder="Search account..." menuClassName="!z-[10001]" />
            <SelectDropdown label="Department" value={departmentId} options={[{value:"",label:"All departments"},...(organization?.departments ?? [])]} onChange={changeFilter(setDepartmentId)} clearable={false} searchable searchPlaceholder="Search department..." menuClassName="!z-[10001]" />
            <SelectDropdown label="Sort by" value={sort} options={[
              {value:"absent_desc",label:"Most absent days"},
              {value:"name_asc",label:"Employee name (A–Z)"},
              {value:"account_asc",label:"Account (A–Z)"},
              {value:"account_desc",label:"Account (Z–A)"},
              {value:"department_asc",label:"Department (A–Z)"},
              {value:"department_desc",label:"Department (Z–A)"},
            ]} onChange={changeFilter(setSort)} clearable={false} menuClassName="!z-[10001]" />
            <button type="button" className={button} onClick={clearFilters} disabled={!filtered && sort==="absent_desc"}>Reset filters</button>
          </div>
          {!organization && <p className="sibs-text-xs text-sibs-muted">Account and department options appear when the workforce roster is available.</p>}
          <p className="sibs-text-xs text-sibs-muted">Select a reporting period through {dayLabel(cutoff)} (last completed day, PHT).{config.key==="weekly"?" Only Mondays can be selected.":""}{["monthly","yearly"].includes(config.key)?" All dates in the selected period are checked; longer periods may take more time.":""} Based on the current active roster; totals may differ from the dashboard card.</p>
          {busy ? (
            <div role="status" className="flex min-h-56 flex-col items-center justify-center text-center">
              <LoaderCircle className="h-8 w-8 animate-spin text-sibs-orange" />
              <p className="mt-3 text-sm font-extrabold text-sibs-navy">Checking Kronos attendance...</p>
            </div>
          ) : error ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-8 text-center">
              <AlertCircle className="mx-auto h-7 w-7 text-rose-500" />
              <p className="mt-2 text-sm font-extrabold text-rose-700">Unable to load absence details</p>
              <p className="mt-1 sibs-text-xs font-semibold text-rose-600">{error}</p>
            </div>
          ) : roster && <>
            {roster.holidays?.length > 0 && <div className="rounded-xl border border-sibs-border bg-sibs-surface p-3 sibs-text-xs">
              <p className="font-extrabold text-sibs-navy">Holidays in selected dates</p>
              <div className="mt-2 flex flex-wrap gap-2">{roster.holidays.map(h => <span key={h.date} className="rounded-md border border-sibs-border bg-white px-2 py-1 text-sibs-navy">{dayLabel(h.date)} · {h.types.map(t=>t==="LH"?"Legal Holiday":t==="SH"?"Special Non-Working Day":t).join(" / ")}</span>)}</div>
              <p className="mt-2 text-sibs-muted">LH: all employees excluded. SH: Managers and SOMs excluded; other employees remain on duty if scheduled.</p>
            </div>}
            <div role="status" aria-live="polite" className={`rounded-xl border p-3 sibs-text-xs ${["partial","unavailable"].includes(roster.status)?"border-amber-200 bg-amber-50 text-amber-800":"border-sibs-border bg-sibs-surface text-sibs-navy"}`}>
              {checking && <LoaderCircle className="mr-2 inline h-4 w-4 animate-spin text-sibs-orange" />}
              {roster.status==="queued"?"Waiting for an available attendance check.":roster.status==="unavailable"?"A required source could not be verified. No complete list can be reported. Use Refresh to retry.":`${roster.checked ?? 0} of ${roster.rosterTotal ?? "—"} ${roster.searchScoped?"matching employees":"employees"} processed · ${roster.absentDays ?? 0} observed absent days${checking?" · provisional results":""}`}
              {roster.sourceFailures?.length>0 && <div className="mt-2 space-y-1">{roster.sourceFailures.map((f,i)=><p key={`${f.source}-${f.date??""}-${i}`}><span className="font-bold">{sourceLabels[f.source]??"Data source"}</span>{f.date?` · ${dayLabel(f.date)}`:""}{f.status?` · HTTP ${f.status}`:""}{f.count?` · ${f.count} failed lookups`:""}{f.code&&f.code!=="Error"?` · ${f.code}`:""}</p>)}</div>}
              {roster.status==="partial" && <p className="mt-1">Incomplete evidence: {roster.failed} employee lookups not verified; {roster.unknownDays} scheduled days unverified. Unverified records are not labeled absent.</p>}
            </div>
            {filtered && roster.status!=="unavailable" && <p className="sibs-text-xs font-semibold text-sibs-navy" aria-live="polite">Filtered results: {roster.total.toLocaleString("en-PH")} absent employees · {(roster.matchingAbsentDays ?? 0).toLocaleString("en-PH")} absent days{checking || roster.status==="partial"?" (verified so far)":""}. Verification progress above applies to the checked roster.</p>}
            <div className="flex flex-wrap gap-2" role="group" aria-label="Report view">
              {[[ "graphs","Graphical report" ],["employees","Employee details"]].map(([key,label])=><button key={key} type="button" aria-pressed={view===key} className={view===key?"sibs-modal-btn-primary":button} onClick={()=>setView(key)}>{label}</button>)}
            </div>
            {view==="graphs"&&<DashboardAbsenteeismReport roster={roster} period={config.key} from={start} to={end} accountId={accountId} departmentId={departmentId} search={search}/>}
            {view==="graphs"&&!roster.report&&<p className="py-6 text-center sibs-text-xs text-sibs-muted">{noResults}</p>}
            {view==="employees"&&<><ResponsiveTableShell
              desktopContent={
                <div className="sibs-data-table-shell font-jakarta !overflow-x-auto">
                  <table className="min-w-[1050px] w-full border-collapse text-left">
                    <thead className="sibs-data-table-head">
                      <tr className="sibs-data-table-head-row">
                        {["SIBS ID","Employee name","Account","Department","Absent days","Absent dates","Scheduled shifts (PHT)"].map(label=> <th key={label} scope="col" className="sibs-data-table-th !px-3.5 !py-2.5 2xl:!px-4 2xl:!py-3">{label}</th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sibs-border">
                      {roster.employees.length===0 ? <tr><td colSpan={7} className="px-4 py-10 text-center sibs-text-sm font-semibold text-sibs-muted">{noResults}</td></tr> :
                        roster.employees.map(employee=>(
                          <tr key={employee.code} className="align-top transition hover:bg-sibs-cream-light">
                            <td className={`${cell} whitespace-nowrap tabular-nums font-bold text-sibs-muted`}>{employee.code}</td>
                            <td className={`${cell} font-extrabold text-sibs-navy`}>{employee.name}</td>
                            <td className={`${cell} text-sibs-text-secondary`}>{employee.account}</td>
                            <td className={`${cell} text-sibs-text-secondary`}>{employee.department || "Unassigned department"}</td>
                            <td className={`${cell} font-extrabold text-rose-700`}>{employee.absentDays}</td>
                            <td className={cell}><ScheduleDetails employee={employee} column="date" /></td>
                            <td className={cell}><ScheduleDetails employee={employee} column="shift" /></td>
                          </tr>
                        ))
                      }
                    </tbody>
                  </table>
                </div>
              }
              mobileContent={
                roster.employees.length===0 ? <DataCard.Empty title="No absent employees listed" description={noResults} /> :
                <div className="space-y-3">{roster.employees.map((employee,index)=>(
                  <DataCard key={employee.code} index={index}>
                    <DataCard.Header title={employee.name} kicker={`SIBS ID · ${employee.code}`} subtitle={`${employee.account} · ${employee.department || "Unassigned department"}`} />
                    <DataCard.Section label={`${employee.absentDays} absent days`} contentClassName="sibs-text-xs">
                      <div className="overflow-x-auto"><div className="grid min-w-[310px] grid-cols-[auto_1fr] gap-x-3">
                        <p className="mb-2 font-bold text-sibs-muted">Absent dates</p><p className="mb-2 font-bold text-sibs-muted">Scheduled shifts (PHT)</p>
                        <ScheduleDetails employee={employee} column="date"/><ScheduleDetails employee={employee} column="shift"/>
                      </div></div>
                    </DataCard.Section>
                  </DataCard>
                ))}</div>
              }
            />
            {roster.status!=="unavailable" && <TablePagination currentPage={roster.page} totalPages={roster.totalPages} totalRecords={roster.total} pageSize={8} loadedCount={roster.employees.length} recordLabel="absent employees" onPageChange={setPage} />}</>}
          </>}
        </section>
      </div>
    </ModalShell>
  );
}

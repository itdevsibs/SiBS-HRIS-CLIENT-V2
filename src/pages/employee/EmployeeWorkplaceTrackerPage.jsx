import { useEffect, useRef, useState } from 'react';
import { Activity, CalendarDays, CheckCircle2, ClipboardList, Clock3, HeartHandshake, Plus, RefreshCw, Search, ShieldAlert, Save, Pencil, Users, FileCheck2 } from 'lucide-react';
import api from '@/lib/axios/api-template';
import SiBSDataLoader from '@/components/ui/SiBSDataLoader';
import StatusModal from '@/components/modals/StatusModal';
import { PageHeaderHero, MetricGrid, MetricCard, MetricCardSkeleton, ModalShell, SelectDropdown, SearchInput, SearchSubmitButton, DatePicker, MonthYearPicker, TablePagination, ResponsiveTableShell, DataCard, TableEmptyRow, TableSkeletonRows } from '@/components/ui';
import ContractEmployeeAvatar from './ContractEmployeeAvatar';
import { Page, LABEL, Field, Detail, Section, Badge, dateLabel, timestampLabel, actorLabel, titleCase, errorText } from './OffboardingShared';

const ENDPOINT='/api/employee-workplace-trackers';
const WRITE_HEADERS={'X-HRIS-Workplace-Request':'1'};
const PAGE_SIZE=15;
const choices = values => values.map(value=>({value,label:titleCase(value)}));
const fields = {
 retention:[
  ['title','Event / Activity Name','text',true],['eventType','Activity Type','select',true,choices(['recognition','team-building','wellness','engagement','other'])],
  ['eventDate','Activity Date','date',true],['location','Location / Venue','text',true],
  ['status','Activity Status','select',true,choices(['planned','in-progress','completed','cancelled'])],
  ['organizer','Organized By','text',false],['targetParticipants','Target Participants','number'],['actualParticipants','Actual Participants','number'],
  ['objectives','Objectives / Purpose','textarea'],['remarks','Event Notes / Follow-up','textarea']
 ],
 er:[
  ['caseReference','Case / Reference Number','text'],['incidentDate','Incident Date','date',true],['violationType','Violation / Concern Type','text',true],
  ['severity','Severity','select',true,choices(['unassessed','low','moderate','high','critical'])],
  ['status','Case Status','select',true,choices(['reported','under-review','action-required','resolved','closed'])],
  ['incidentDetails','Incident Details / Findings','textarea',true],['intervention','HR Intervention / Investigation','textarea'],
  ['actionTaken','Management / Disciplinary Action','textarea'],['followUpDate','Next Follow-up','date'],
  ['resolutionDate','Resolution Date','date'],['remarks','Remarks / References','textarea']
 ],
 forced:[
  ['caseReference','Case / Reference Number','text'],['effectiveFrom','Effective Start Date','date',true],
  ['effectiveTo','Effective End Date','date'],['grounds','Grounds for Forced Leave','textarea',true],
  ['contactInformation','Contact Information (HR only)','text'],
  ['status','Forced Leave Status','select',true,choices(['pending-review','active','reinstated','terminated','closed'])],
  ['actionPlan','Proposed Management Action','select',true,choices(['under-review','reinstatement','termination','other'])],
  ['managementAction','Management Action / Approval Details','textarea'],
  ['followUpDate','Next Follow-up','date'],['resolutionDate','Resolution Date','date'],
  ['remarks','HR Notes / References','textarea']
 ]
};
const config={
 retention:{name:'Employee Retention Program',description:'Plan company activities, record participation, and monitor engagement initiatives.',kicker:'Workspaces / Employee Engagement',
  singular:'Activity',plural:'activities',icon:HeartHandshake,statusOptions:choices(['planned','in-progress','completed','cancelled']),
  defaultValues:{eventType:'engagement',status:'planned'},
  metrics:[['Activities','total',CalendarDays,'navy'],['Planned','planned',Clock3,'amber'],['In Progress','in-progress',Activity,'navy'],['Completed','completed',CheckCircle2,'emerald']]},
 er:{name:'Employee Relations (ER) Violation Tracker',description:'Confidential employee relations records, HR interventions, and case follow-ups.',kicker:'Workspaces / Employee Relations',
  singular:'ER Case',plural:'cases',icon:ShieldAlert,statusOptions:choices(['reported','under-review','action-required','resolved','closed']),
  defaultValues:{severity:'unassessed',status:'reported'},
  metrics:[['ER Cases','total',Users,'navy'],['Reported','reported',Clock3,'amber'],['Under Review','under-review',Activity,'navy'],['Resolved','resolved',CheckCircle2,'emerald']]},
 forced:{name:'Forced Leave Tracker',description:'Track HR-confirmed forced leave dates, management decisions, and employee follow-ups.',kicker:'Workspaces / Employee Relations',
  singular:'Forced Leave Case',plural:'cases',icon:ClipboardList,statusOptions:choices(['pending-review','active','reinstated','terminated','closed']),
  defaultValues:{status:'pending-review',actionPlan:'under-review'},
  metrics:[['Cases','total',Users,'navy'],['Pending Review','pending-review',Clock3,'amber'],['Active','active',Activity,'navy'],['Reinstated','reinstated',CheckCircle2,'emerald']]}
};
const isEmployeeKind = kind => kind!=='retention';
const formTemplate = kind => Object.fromEntries([...(isEmployeeKind(kind)?[['sibsId',''],['employeeName',''],['departmentName',''],['accountName','']]:[]),
 ...fields[kind].map(([key,,, ,options])=>[key,options?.[0]?.value??'']),...Object.entries(config[kind].defaultValues)]);
const labelOf = (kind,key)=>fields[kind].find(f=>f[0]===key)?.[1]||key;
const fieldString = (kind,key,value)=>{
 if(value==null||value==='')return '—';
 const field=fields[kind].find(f=>f[0]===key);
 if(field?.[2]==='date')return dateLabel(value);
 if(field?.[2]==='select')return titleCase(value);
 if(field?.[2]==='number')return Number(value).toLocaleString('en-US');
 return String(value);
};
const humanStatus=value=>titleCase(value||'not-recorded');


// Uses the same profile/hover-preview component as Employee Directory. Search is
// explicit (Enter or Search) and selections are derived from verified employees.
function EmployeeLookupPicker({label,multiple=false,selected=[],onChange,disabled=false,help='',autoSelectExactId=false}){
 const [query,setQuery]=useState(''),[results,setResults]=useState([]),[loading,setLoading]=useState(false),
  [searched,setSearched]=useState(false),[error,setError]=useState('');
 const generation=useRef(0);
 useEffect(()=>()=>{generation.current+=1;},[]);
 const clearResults=()=>{generation.current+=1;setResults([]);setSearched(false);setLoading(false);setError('');};
 const searchEmployees=async()=>{
  const term=query.trim();
  if(term.length<2){setError('Enter an employee name or SiBS ID (at least 2 characters).');return;}
  const requestId=++generation.current;
  setLoading(true);setResults([]);setSearched(false);setError('');
  try{
   const {data:r}=await api.get(`${ENDPOINT}/employees/search`,{params:{q:term},skipHrisCache:true});
   if(!r?.success||!Array.isArray(r.data))throw Error('Employee search is unavailable.');
   if(requestId===generation.current){
    const exact=autoSelectExactId&&/^\d+$/.test(term)
     ? r.data.find(employee=>String(employee.sibsId).trim()===term)
     : null;
    if(exact){select(exact);}else{setResults(r.data);setSearched(true);}
   }
  }catch(err){if(requestId===generation.current)setError(errorText(err));}
  finally{if(requestId===generation.current)setLoading(false);}
 };
 const select=employee=>{
  const next=multiple?[...selected.filter(p=>String(p.sibsId)!==String(employee.sibsId)),employee]:[employee];
  onChange(next);setQuery('');clearResults();
 };
 return <div className="min-w-0 rounded-xl border border-sibs-border bg-white p-3 sm:p-4">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <label className={LABEL}>{label}</label>
   {(multiple||selected.length>0)&&<span className="rounded-full border border-sibs-border bg-sibs-surface px-2 py-1 text-[10px] font-bold text-sibs-navy">{multiple?`${selected.length} selected`:'Employee selected'}</span>}
  </div>
  <div className="mt-2 flex min-w-0 items-stretch gap-2">
   <div className="relative min-w-0 flex-1">
    <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sibs-muted"/>
    <input type="search" value={query} disabled={disabled} autoComplete="off" name={`retention-${label.toLowerCase().replace(/\s+/g,'-')}-lookup`}
     aria-label={`Find ${label.toLowerCase()} employee`} placeholder="Search name or SiBS ID, then press Enter"
     className="block h-10 w-full min-w-0 rounded-xl border border-sibs-border bg-sibs-surface pl-9 pr-3 text-xs text-sibs-navy outline-none placeholder:text-sibs-muted focus:border-sibs-orange"
     onChange={event=>{setQuery(event.target.value);clearResults();}}
     onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();searchEmployees();}}}/>
   </div>
   <button type="button" disabled={disabled||loading} className="sibs-btn-secondary !h-10 shrink-0" onClick={searchEmployees}>
    <Search className="h-4 w-4"/>{loading?'Searching…':'Search'}
   </button>
  </div>
  {error&&<p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
  {searched&&!results.length&&<p className="mt-2 text-xs text-sibs-muted">No matching employees found.</p>}
  {!!results.length&&<div className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-xl border border-sibs-border bg-sibs-surface p-1.5 sibs-scrollbar" aria-label={`${label} search results`}>
   {results.map(employee=>{
    const already=selected.some(item=>String(item.sibsId)===String(employee.sibsId));
    return <button type="button" key={employee.sibsId} disabled={disabled} onClick={()=>select(employee)}
      className={`flex w-full items-center gap-2 rounded-lg border p-2 text-left transition-colors hover:border-sibs-orange hover:bg-sibs-cream-light ${already?'border-sibs-orange bg-sibs-cream-light':'border-transparent bg-white'}`}>
     <ContractEmployeeAvatar employee={employee} size="sm" allowRowClick/>
     <span className="min-w-0 flex-1"><strong className="block break-words text-xs text-sibs-navy">{employee.employeeName}</strong>
      <span className="block text-xs text-sibs-muted">SiBS ID: {employee.sibsId} · {employee.departmentName||'—'} / {employee.accountName||'—'}</span></span>
     {already&&<CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700"/>}
    </button>;
   })}
  </div>}
  {!!selected.length&&<div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1 sibs-scrollbar" aria-label={multiple?`Selected ${label.toLowerCase()}`:'Selected employee'}>
   {selected.map(employee=><div key={employee.sibsId} className="flex min-w-0 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5">
    <ContractEmployeeAvatar employee={employee} size="sm" allowRowClick/>
    <span className="min-w-0 flex-1"><strong className="block truncate text-xs text-sibs-navy" title={employee.employeeName}>{employee.employeeName}</strong>
     <span className="block text-[11px] text-sibs-muted">SiBS ID: {employee.sibsId}</span></span>
    <button type="button" disabled={disabled} onClick={()=>onChange(selected.filter(item=>String(item.sibsId)!==String(employee.sibsId)))}
     aria-label={`Remove ${employee.employeeName} from ${label}`} className="rounded-lg border border-sibs-border bg-white px-2 py-1 text-xs font-semibold text-sibs-navy hover:border-sibs-orange">Remove</button>
   </div>)}
  </div>}
  {help&&<p className="mt-2 text-xs text-sibs-muted">{help}</p>}
 </div>;
}
function parseOrganizer(value){
 const match=/^SiBS ID:\s*([^\s]+)\s*-\s*(.+)$/i.exec(String(value||'').trim());
 return match?{sibsId:match[1],employeeName:match[2],departmentName:'',accountName:''}:null;
}
function RetentionMemberSummary({label,employees,legacyCount=0,loading=false}){
 return <div className="min-w-0 rounded-xl border border-sibs-border bg-sibs-surface p-3">
  <div className="mb-2 flex items-center justify-between gap-2"><strong className="text-xs text-sibs-navy">{label}</strong>
   <span className="text-xs font-bold text-sibs-navy">{employees.length||Number(legacyCount)||0}</span></div>
  {loading?<p className="text-xs text-sibs-muted">Loading employees…</p>:
   employees.length?<div className="max-h-56 space-y-1.5 overflow-y-auto sibs-scrollbar">{employees.map(employee=><div key={employee.sibsId} className="flex items-center gap-2 rounded-lg border border-sibs-border bg-white p-2">
    <ContractEmployeeAvatar employee={employee} size="sm" allowRowClick/>
    <span className="min-w-0"><strong className="block truncate text-xs text-sibs-navy">{employee.employeeName}</strong>
    <span className="text-xs text-sibs-muted">SiBS ID: {employee.sibsId}</span></span></div>)}</div>:
   <p className="text-xs text-sibs-muted">{Number(legacyCount)>0?'Only the previous total was recorded; employee names have not been added.':'No employees selected.'}</p>}
 </div>;
}
export default function EmployeeWorkplaceTrackerPage({kind}){
 const settings=config[kind];
 const [items,setItems]=useState({data:[],total:0,page:1,counts:{}}),[page,setPage]=useState(1),
  [searchDraft,setSearchDraft]=useState(''),[search,setSearch]=useState(''),[status,setStatus]=useState(''),[month,setMonth]=useState(''),
  [loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const [dialog,setDialog]=useState(null),[editing,setEditing]=useState(false),[form,setForm]=useState(()=>formTemplate(kind)),
  [history,setHistory]=useState([]),[modalError,setModalError]=useState(''),[busy,setBusy]=useState(false),[success,setSuccess]=useState('');
 const [loadingHistory,setLoadingHistory]=useState(false);
 const [organizerSelected,setOrganizerSelected]=useState(null);
 const [targetPeople,setTargetPeople]=useState([]),[actualPeople,setActualPeople]=useState([]);
 const [savedMembers,setSavedMembers]=useState({target:[],actual:[]});
 const [participantChanges,setParticipantChanges]=useState({target:false,actual:false});
 const participantsTouched=participantChanges.target||participantChanges.actual;
 const [participantLoading,setParticipantLoading]=useState(false),[participantError,setParticipantError]=useState('');
 const participantRequestSeq=useRef(0);
 useEffect(()=>{
  let alive=true;const ctrl=new AbortController();setLoading(true);setError('');
  api.get(`${ENDPOINT}/${kind}`,{params:{page,search,status,...(kind==='retention'&&month?{month}:{})},signal:ctrl.signal,skipHrisCache:true})
   .then(({data:r})=>{if(!alive)return;if(!r?.success||!Array.isArray(r.data))throw Error('Invalid tracker response.');setItems(r);if(r.page!==page)setPage(r.page);})
   .catch(e=>{if(alive&&e.code!=='ERR_CANCELED')setError(errorText(e));})
   .finally(()=>{if(alive)setLoading(false);});
  return()=>{alive=false;ctrl.abort();};
 },[kind,page,search,status,month,revision]);
 const set=(key,value)=>setForm(f=>({...f,[key]:value}));
 const resetOrganizerLookup=()=>setOrganizerSelected(null);
 const chooseOrganizer=people=>{
  const chosen=people[0]||null;
  if(chosen&&`SiBS ID: ${chosen.sibsId} - ${chosen.employeeName}`.length>160){
   setModalError('The selected organizer name exceeds the allowed field length.');return;
  }
  setOrganizerSelected(chosen);
  set('organizer',chosen?`SiBS ID: ${chosen.sibsId} - ${chosen.employeeName}`:'');
 };
 const updateMembers=(type,people)=>{
  if(type==='target')setTargetPeople(people);else setActualPeople(people);
  setParticipantChanges(prev=>({...prev,[type]:true}));
  setForm(current=>({...current,[type==='target'?'targetParticipants':'actualParticipants']:people.length}));
 };
 const openAdd=()=>{participantRequestSeq.current+=1;resetOrganizerLookup();
  setTargetPeople([]);setActualPeople([]);setSavedMembers({target:[],actual:[]});
  setParticipantChanges({target:false,actual:false});setParticipantLoading(false);setParticipantError('');
  setForm(formTemplate(kind));setDialog({mode:'add'});setEditing(true);setModalError('');setHistory([]);};
 const openDetails=row=>{
  resetOrganizerLookup();setOrganizerSelected(parseOrganizer(row.organizer));
  setDialog({mode:'details',row});setForm({...formTemplate(kind),...row});setEditing(false);setModalError('');setHistory([]);setLoadingHistory(true);
  setTargetPeople([]);setActualPeople([]);setSavedMembers({target:[],actual:[]});setParticipantChanges({target:false,actual:false});
  const requestId=++participantRequestSeq.current;
  setParticipantLoading(kind==='retention');setParticipantError('');
  if(kind==='retention')api.get(`${ENDPOINT}/retention/${row.id}/participants`,{skipHrisCache:true})
   .then(({data:r})=>{
    if(requestId!==participantRequestSeq.current)return;
    if(!r?.success||!Array.isArray(r.data?.target)||!Array.isArray(r.data?.actual))throw Error('Invalid participant list.');
    const members={target:r.data.target,actual:r.data.actual};
    setTargetPeople(members.target);setActualPeople(members.actual);setSavedMembers(members);
    if(r.data.organizer)setOrganizerSelected(r.data.organizer);
   }).catch(e=>{if(requestId===participantRequestSeq.current)setParticipantError(errorText(e));})
   .finally(()=>{if(requestId===participantRequestSeq.current)setParticipantLoading(false);});
  api.get(`${ENDPOINT}/${kind}/${row.id}/history`,{skipHrisCache:true})
   .then(({data:r})=>{if(requestId!==participantRequestSeq.current)return;
    if(r?.success)setHistory(r.data||[]);else setModalError('Unable to load history.');})
   .catch(e=>{if(requestId===participantRequestSeq.current)setModalError(errorText(e));})
   .finally(()=>{if(requestId===participantRequestSeq.current)setLoadingHistory(false);});
 };
 const close=()=>{if(!busy){participantRequestSeq.current+=1;resetOrganizerLookup();setDialog(null);setEditing(false);setModalError('');}};
 const save=async()=>{
  if(kind==='retention'&&participantError){setModalError('Participant lists could not be loaded. Reopen the activity after the server update.');return;}
  if(kind==='retention'&&participantLoading){setModalError('Employee lists are still loading.');return;}
  if(isEmployeeKind(kind)&&!form.sibsId){setModalError('Search and select an employee before saving.');return;}
  for(const [key,label,,required] of fields[kind])if(required&&!String(form[key]??'').trim()){setModalError(`${label} is required.`);return;}
  setBusy(true);setModalError('');
  try{
   const payload=Object.fromEntries([...fields[kind].map(([key])=>[key,form[key]??'']),...(isEmployeeKind(kind)?[['sibsId',form.sibsId]]:[])]);
   if(kind==='retention'){
    if(dialog.mode==='add'||participantChanges.target)payload.targetEmployeeIds=targetPeople.map(person=>String(person.sibsId));
    if(dialog.mode==='add'||participantChanges.actual)payload.actualEmployeeIds=actualPeople.map(person=>String(person.sibsId));
   }
   const response=dialog.mode==='add'?await api.post(`${ENDPOINT}/${kind}`,payload,{headers:WRITE_HEADERS,skipHrisCache:true}):
    await api.put(`${ENDPOINT}/${kind}/${dialog.row.id}`,payload,{headers:WRITE_HEADERS,skipHrisCache:true});
   if(!response.data?.success)throw Error('The server did not confirm the update.');
   setDialog(null);setEditing(false);setSuccess(`${settings.singular} ${dialog.mode==='add'?'Created':'Updated'}`);setRevision(n=>n+1);
  }catch(e){setModalError(errorText(e));}finally{setBusy(false);}
 };
 const employeeSearch=<Section title="Employee Selection" description="Search by employee name or SiBS ID; selecting a result fills the read-only identity fields.">
  <EmployeeLookupPicker key={`${kind}-${dialog?.mode}-${dialog?.row?.id||'new'}`} label="Find Employee" autoSelectExactId
   selected={form.sibsId?[{sibsId:form.sibsId,employeeName:form.employeeName,departmentName:form.departmentName,accountName:form.accountName,profilePictureUrl:form.profilePictureUrl}]:[]}
   disabled={busy}
   onChange={employees=>{
    const person=employees[0];
    setForm(previous=>({...previous,sibsId:person?.sibsId||'',employeeName:person?.employeeName||'',
     departmentName:person?.departmentName||'',accountName:person?.accountName||'',profilePictureUrl:person?.profilePictureUrl||''}));
    setModalError('');
   }}
   help="Select the correct employee from the results. The identity fields cannot be edited manually."/>
  {form.sibsId&&<div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
   <div className="min-w-0"><div className={LABEL}>Employee SiBS ID</div><div className="mt-1 flex h-10 items-center rounded-xl border border-sibs-border bg-sibs-surface px-3 text-xs font-semibold text-sibs-navy">{form.sibsId}</div></div>
   <div className="min-w-0"><div className={LABEL}>Employee Full Name</div><div className="mt-1 flex min-h-10 items-center rounded-xl border border-sibs-border bg-sibs-surface px-3 py-2 text-xs font-semibold text-sibs-navy">{form.employeeName}</div></div>
  </div>}
 </Section>;
 // Keep activity form labels, dropdowns, dates, and text boxes on one control grid.
 // The previous shared text Field used mt-2/p-3, while the date/select controls
 // used mb-1 and shorter responsive heights, causing mismatched rows.
 const activityControlClass='block h-10 w-full min-w-0 rounded-xl border border-sibs-border bg-sibs-surface px-3 text-xs font-semibold text-sibs-navy outline-none transition-colors placeholder:font-normal placeholder:text-sibs-muted focus:border-sibs-orange';
 const activityLabelClass=`mb-1 block ${LABEL}`;
 const editFields=<div className="grid min-w-0 grid-cols-1 items-start gap-x-3 gap-y-4 sm:grid-cols-2">{fields[kind].map(([key,label,type,required,options])=>{
  const val=form[key]??'';
  if(kind==='retention'&&['organizer','targetParticipants','actualParticipants'].includes(key))return null;
  if(type==='select')return <div key={key} className={`min-w-0 ${kind==='er'&&key==='status'?'sm:col-span-2':''}`}>
   <SelectDropdown label={label} labelClassName={LABEL} value={val} options={options} onChange={v=>set(key,v)} clearable={false}
    required={(kind==='er'||kind==='forced')&&Boolean(required)}
    {...(kind==='retention'||kind==='er'||kind==='forced'?{buttonClassName:'h-10 rounded-xl'}:{})}/>
  </div>;
  if(type==='date')return <div key={key} className="min-w-0">
   <DatePicker label={label} labelClassName={LABEL} value={val} onChange={v=>set(key,v||'')} clearable={!required} required={Boolean(required)} showCalendarIcon
    {...(kind==='retention'||kind==='er'||kind==='forced'?{buttonClassName:'h-10 rounded-xl'}:{})}/>
  </div>;
  if(type==='textarea')return <div key={key} className="min-w-0 sm:col-span-2">
   {(kind==='er'||kind==='forced')?<div className="min-w-0">
    <label htmlFor={`workplace-${key}`} className={activityLabelClass}>{label}{required&&<span className="text-sibs-orange"> *</span>}</label>
    <textarea id={`workplace-${key}`} rows={3} value={val} maxLength={4000} placeholder={`Enter ${label.toLowerCase()}`}
     onChange={e=>set(key,e.target.value)}
     className="block min-h-24 w-full min-w-0 resize-y rounded-xl border border-sibs-border bg-sibs-surface px-3 py-2.5 text-xs font-semibold text-sibs-navy outline-none placeholder:font-normal placeholder:text-sibs-muted focus:border-sibs-orange"/>
   </div>:<Field label={`${label}${required?' *':''}`} value={val} onChange={v=>set(key,v)} maxLength={key==='objectives'?2000:4000} rows={3} placeholder={`Enter ${label.toLowerCase()}`}/>}
  </div>;
  if(type==='number')return <div key={key} className="min-w-0"><label htmlFor={`workplace-${key}`} className={activityLabelClass}>{label}</label>
   <input id={`workplace-${key}`} value={val} type="text" inputMode="numeric" pattern="[0-9]*" maxLength={6}
    onChange={e=>set(key,e.target.value.replace(/\D/g,'').slice(0,6))}
    className={activityControlClass} placeholder="Optional"/></div>;
  if(kind==='retention'||kind==='er'||kind==='forced')return <div key={key} className={`min-w-0 ${kind==='forced'&&key==='caseReference'?'sm:col-span-2':''}`}>
   <label htmlFor={`workplace-${key}`} className={activityLabelClass}>
    {label}{required&&<span className="text-sibs-orange"> *</span>}</label>
   <input id={`workplace-${key}`} value={val} type="text" required={Boolean(required)}
    onChange={e=>set(key,e.target.value)} maxLength={key==='title'?180:key==='location'?160:200}
    className={activityControlClass}/>
  </div>;
  return <Field key={key} label={`${label}${required?' *':''}`} value={val} onChange={v=>set(key,v)} maxLength={key==='title'?180:key==='location'?160:key==='contactInformation'?500:200}/>;
 })}</div>;
 const summaryName=isEmployeeKind(kind)?form.employeeName:form.title;
 const columns=kind==='retention'?['Activity / Event','Date / Location','Type','Organizer','Status']:
  kind==='er'?['Employee','Incident Date','Concern / Violation','Severity','Status']:['Employee','Leave Period','Grounds','Action Plan','Status'];
 const searchAction=()=>{setSearch(searchDraft.trim());setPage(1);};
 const listRow=row=>{
  const date=kind==='retention'?dateLabel(row.eventDate):kind==='er'?dateLabel(row.incidentDate):dateLabel(row.effectiveFrom);
  const detail=kind==='retention'?`${row.location||'—'}`:kind==='er'?row.violationType:row.grounds;
  const activity=kind==='retention'?row.title:row.employeeName;
  return [<div className="flex items-center gap-2" key="name">
   {isEmployeeKind(kind)?<ContractEmployeeAvatar employee={row} size="sm" allowRowClick/>:<span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sibs-surface"><CalendarDays className="h-4 w-4 text-sibs-navy"/></span>}
   <div><strong className="block text-xs text-sibs-navy">{activity}</strong><span className="block text-xs text-sibs-muted">{kind==='retention'?row.location:`SiBS ID: ${row.sibsId}`}</span></div></div>,
   <span key="date" className="text-xs">{date}{kind==='forced'&&row.effectiveTo?<span className="block text-sibs-muted">to {dateLabel(row.effectiveTo)}</span>:null}{kind==='retention'?<span className="block text-sibs-muted">{row.location}</span>:null}</span>,
   <span key="type" className="text-xs break-words">{kind==='retention'?titleCase(row.eventType):kind==='er'?detail:String(detail).slice(0,90)}</span>,
   <span key="metric" className="text-xs">{kind==='retention'?row.organizer||'—':kind==='er'?titleCase(row.severity):titleCase(row.actionPlan)}</span>,
   <Badge key="status" value={row.status}/>];
 };
 return <><Page>
  <PageHeaderHero kicker={settings.kicker} title={settings.name} description={settings.description}
   actions={<><button type="button" className="sibs-btn-icon" aria-label="Refresh" onClick={()=>setRevision(v=>v+1)}><RefreshCw className="h-4 w-4"/></button>
   <button type="button" className="sibs-btn-primary" onClick={openAdd}><Plus className="h-4 w-4"/>Add {settings.singular}</button></>}/>
  {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
  <MetricGrid columns={4}>{settings.metrics.map(([name,key,Icon,tone])=>loading?<MetricCardSkeleton key={key} label={name}/>:<MetricCard key={key} label={name} value={key==='total'?Object.values(items.counts||{}).reduce((a,b)=>a+Number(b||0),0):Number(items.counts?.[key]||0)} icon={Icon} tone={tone}/>)}</MetricGrid>
  <section className="sibs-page-card-in sibs-card flex grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
   <div className="border-b border-sibs-border p-4 sm:p-5"><h3 className="font-heading text-sm font-bold text-sibs-navy">{kind==='retention'?'Retention Activities':kind==='er'?'ER Case Records':'Forced Leave Cases'}</h3>
    <p className="mt-1 text-xs text-sibs-muted">{kind==='retention'?'Company event plans and activity monitoring.':'Confidential HR-managed records; details are available only to authorized HR users.'}</p>
    <div className={`mt-4 grid grid-cols-1 gap-3 ${kind==='retention'?'md:grid-cols-[2fr_1fr_1fr]':'md:grid-cols-[2fr_1fr]'}`}>
     <SearchInput label="Search" labelClassName={LABEL} value={searchDraft} onChange={setSearchDraft} onSearch={searchAction} placeholder={kind==='retention'?'Search activity name, organizer, or location':'Search employee name, SiBS ID, or case reference'}/>
     {kind==='retention'&&<MonthYearPicker label="Activity Month" labelClassName={LABEL} value={month} onChange={v=>{setMonth(v||'');setPage(1);}} clearable showThisMonth/>}
     <SelectDropdown label="Status" labelClassName={LABEL} value={status} options={[{value:'',label:'All Statuses'},...settings.statusOptions]} onChange={v=>{setStatus(v);setPage(1);}} clearable={false}/>
    </div><SearchSubmitButton onSearch={searchAction} className="mt-3"/>
   </div>
   <div className="min-h-0 flex-1 p-4 sm:p-5"><div className="overflow-hidden rounded-xl border border-sibs-border"><ResponsiveTableShell desktopContent={<div className="max-h-[520px] overflow-auto sibs-scrollbar">
    <table className="w-full min-w-[900px] text-left"><thead className="sticky top-0 z-10 bg-sibs-surface"><tr>{columns.map(c=><th key={c} className="border-b border-sibs-border px-3 py-3 sibs-text-micro font-extrabold uppercase text-sibs-muted">{c}</th>)}</tr></thead>
     <tbody className="divide-y divide-sibs-border">{loading?<TableSkeletonRows count={15} columns={5}/>:!items.data.length?<TableEmptyRow colSpan={5} title="No records found"/>:
      items.data.map(row=><tr key={row.id} tabIndex={0} role="button" onClick={()=>openDetails(row)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openDetails(row);}}}
       className="cursor-pointer hover:bg-sibs-cream-light focus-visible:outline focus-visible:outline-sibs-orange">{listRow(row).map((cell,i)=><td key={i} className="px-3 py-3 align-middle">{cell}</td>)}</tr>)}
     </tbody></table></div>} mobileContent={<div className="space-y-3 p-3">
      {loading?<DataCard.Skeleton count={3} lines={3}/>:!items.data.length?<DataCard.Empty title="No records found"/>:items.data.map(row=><button key={row.id} type="button" className="w-full text-left" onClick={()=>openDetails(row)}><DataCard>
       <DataCard.Header title={kind==='retention'?row.title:row.employeeName} subtitle={kind==='retention'?dateLabel(row.eventDate):`SiBS ID: ${row.sibsId}`} badge={<Badge value={row.status}/>}/>
       <DataCard.ContextRow><span>{kind==='retention'?titleCase(row.eventType):kind==='er'?row.violationType:dateLabel(row.effectiveFrom)}</span><span>{kind==='retention'?row.location:kind==='er'?dateLabel(row.incidentDate):titleCase(row.actionPlan)}</span></DataCard.ContextRow>
      </DataCard></button>)}
     </div>}/></div></div>
   <div className="px-4 pb-4"><TablePagination currentPage={items.page||page} totalPages={Math.max(1,Math.ceil(items.total/PAGE_SIZE))} totalRecords={items.total} loadedCount={items.data.length} pageSize={PAGE_SIZE} recordLabel={settings.plural} loading={loading} onPageChange={setPage}/></div>
  </section>
 </Page>
 <ModalShell open={!!dialog} closeOnBackdrop={false} closeDisabled={busy} autoDetectDirty={false} onClose={close}
  title={dialog?.mode==='add'?`Add ${settings.singular}`:`${settings.singular} Details`} subtitle={settings.description} icon={settings.icon} maxWidth="max-w-5xl" bodyClassName="bg-sibs-surface p-4 sm:p-5"
  footer={<><button type="button" className="sibs-btn-secondary" disabled={busy} onClick={()=>{
   if(editing&&dialog?.mode==='details'){setOrganizerSelected(parseOrganizer(dialog.row.organizer));setTargetPeople(savedMembers.target);setActualPeople(savedMembers.actual);
    setParticipantChanges({target:false,actual:false});setEditing(false);setForm({...formTemplate(kind),...dialog.row});setModalError('');}else close();}}>{editing&&dialog?.mode==='details'?'Cancel':'Close'}</button>
   {dialog?.mode==='details'&&!editing&&<button type="button" className="sibs-btn-primary" disabled={kind==='retention'&&(participantLoading||Boolean(participantError))} onClick={()=>setEditing(true)}><Pencil className="h-4 w-4"/>Edit</button>}
   {editing&&<button type="button" className="sibs-btn-primary" disabled={busy} onClick={save}><Save className="h-4 w-4"/>{busy?'Saving…':dialog?.mode==='add'?`Create ${settings.singular}`:'Save Changes'}</button>}
  </>}>
  {busy?<SiBSDataLoader title="Saving HR tracker record…" description="Recording your changes securely."/>:<div className="space-y-4">
   {dialog?.mode==='add'&&isEmployeeKind(kind)?employeeSearch:dialog?.mode==='details'?<div className="sibs-card flex items-center justify-between gap-4 rounded-2xl border border-sibs-border bg-white p-4">
    <div className="flex min-w-0 items-center gap-3">{isEmployeeKind(kind)?<ContractEmployeeAvatar employee={dialog.row} allowRowClick/>:<settings.icon className="h-8 w-8 text-sibs-navy"/>}
     <div className="min-w-0"><h3 className="font-heading text-base font-bold text-sibs-navy">{summaryName}</h3><p className="text-xs text-sibs-muted">{isEmployeeKind(kind)?`SiBS ID: ${form.sibsId} · ${form.departmentName||'—'} / ${form.accountName||'—'}`:dateLabel(form.eventDate)}</p></div></div>
    <Badge value={dialog.row.status}/></div>:null}
   <Section title={editing&&dialog?.mode==='details'?`Update ${settings.singular}`:`${settings.singular} Information`} description={kind==='retention'?'Activity planning and completion details':'HR-reviewed case information and management follow-ups'}>
    {editing?editFields:<div className="grid gap-4 sm:grid-cols-3">{fields[kind].filter(([key])=>kind!=='retention'||!['organizer','targetParticipants','actualParticipants'].includes(key)).map(([key,label])=><Detail key={key} label={label}>{fieldString(kind,key,form[key])}</Detail>)}</div>}
   </Section>
   {kind==='retention'&&<Section title="Organizer & Participants" description="Search verified employees, select the organizer, and record who was invited and who actually participated.">
    {editing?<div className="space-y-4">
      <EmployeeLookupPicker key={`organizer-${dialog?.mode}-${dialog?.row?.id||'new'}`} label="Organized By" selected={organizerSelected?[organizerSelected]:[]}
       onChange={chooseOrganizer} disabled={busy} help="Choose one employee as the activity organizer."/>
      {form.organizer&&!organizerSelected&&<p className="text-xs text-sibs-muted">Previously recorded organizer: {form.organizer}. Select a verified employee to replace it.</p>}
      <div className="grid items-start gap-3 md:grid-cols-2">
       <EmployeeLookupPicker key={`target-${dialog?.mode}-${dialog?.row?.id||'new'}`} label="Target Participants" multiple selected={targetPeople}
        onChange={people=>updateMembers('target',people)} disabled={busy} help="Employees expected or invited to attend."/>
       <EmployeeLookupPicker key={`actual-${dialog?.mode}-${dialog?.row?.id||'new'}`} label="Actual Participants" multiple selected={actualPeople}
        onChange={people=>updateMembers('actual',people)} disabled={busy} help="Employees confirmed to have participated."/>
      </div>
      {dialog?.mode==='details'&&((!participantChanges.target&&Number(form.targetParticipants)>targetPeople.length)||(!participantChanges.actual&&Number(form.actualParticipants)>actualPeople.length))&&
       <p className="text-xs text-sibs-muted">This record also contains historical numeric totals. Each historical count remains unchanged until you update that participant list.</p>}
     </div>:<div className="space-y-3">
      <div className="flex items-center gap-2 rounded-xl border border-sibs-border bg-sibs-surface p-3">
       {organizerSelected&&<ContractEmployeeAvatar employee={organizerSelected} size="sm" allowRowClick/>}
       <Detail label="Organized By">{form.organizer||'—'}</Detail>
      </div>
      <div className="grid items-start gap-3 md:grid-cols-2">
       <RetentionMemberSummary label="Target Participants" employees={targetPeople} loading={participantLoading} legacyCount={form.targetParticipants}/>
       <RetentionMemberSummary label="Actual Participants" employees={actualPeople} loading={participantLoading} legacyCount={form.actualParticipants}/>
      </div>
     </div>}
    {participantError&&<p role="alert" className="mt-2 text-xs text-red-700">Unable to load participant lists: {participantError}</p>}
   </Section>}
   {dialog?.mode==='details'&&<Section title="Record History" description="Recorded changes and responsible HR personnel">
    {loadingHistory?<SiBSDataLoader title="Loading history…"/>:history.length?<div className="space-y-2">{history.map((h,index)=><div key={`${h.changedAt}-${index}`} className="rounded-xl border border-sibs-border bg-white p-3 text-xs">
     <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sibs-navy">{humanStatus(h.action)}</strong><span className="text-sibs-muted">{timestampLabel(h.changedAt)}</span></div>
     <p className="mt-1">Updated By: <strong>{actorLabel(h.changedBy,h.changedByName)}</strong></p>
     <p className="mt-1 text-sibs-muted">Status: {humanStatus(h.nextState?.status)}</p>
    </div>)}</div>:<p className="text-xs text-sibs-muted">No recorded changes.</p>}
   </Section>}
   {modalError&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{modalError}</div>}
  </div>}
 </ModalShell>
 <StatusModal open={!!success} type="success" title={success} section={settings.name} message="The server confirmed that your record was saved." confirmLabel="OK" onClose={()=>setSuccess('')} onConfirm={()=>setSuccess('')}/>
 </>;
}

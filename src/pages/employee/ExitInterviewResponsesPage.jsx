import { useEffect,useState } from 'react';
import { MessageSquareText,RefreshCw,ClipboardCheck,Pencil,Save,Clock3,Users,CheckCircle2,History } from 'lucide-react';
import api from '@/lib/axios/api-template';
import SiBSDataLoader from '@/components/ui/SiBSDataLoader';
import StatusModal from '@/components/modals/StatusModal';
import ContractEmployeeAvatar from './ContractEmployeeAvatar';
import { PageHeaderHero,ModalShell,SearchInput,SearchSubmitButton,SelectDropdown,DatePicker,TablePagination,ResponsiveTableShell,TableSkeletonRows,TableEmptyRow,DataCard,MetricGrid,MetricCard,MetricCardSkeleton } from '@/components/ui';
import {Page,ENDPOINT,WRITE_HEADERS,LABEL,PAGE_SIZE,errorText,dateLabel,timestampLabel,titleCase,actorLabel,Field,Detail,Section,Badge} from './OffboardingShared';
const STATUSES=['not-scheduled','scheduled','completed','declined'].map(value=>({value,label:titleCase(value)}));
const empty={interviewStatus:'not-scheduled',interviewDate:'',conductedBy:'',exitReason:'',employeeFeedback:'',workplaceConcerns:'',recommendedActions:''};
export default function ExitInterviewResponsesPage(){
 const [result,setResult]=useState({data:[],total:0,page:1}),[page,setPage]=useState(1),[draftSearch,setDraftSearch]=useState(''),[search,setSearch]=useState(''),[status,setStatus]=useState('');
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const [dialog,setDialog]=useState(null),[form,setForm]=useState(empty),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[modalError,setModalError]=useState(''),[success,setSuccess]=useState(false),[history,setHistory]=useState([]);
 useEffect(()=>{let alive=true;const controller=new AbortController();setLoading(true);setError('');api.get(`${ENDPOINT}/interviews`,{params:{page,search,status},signal:controller.signal,skipHrisCache:true})
  .then(({data:r})=>{if(alive){if(!r?.success||!Array.isArray(r.data))throw Error('Invalid exit interview list.');setResult(r);if(page!==r.page)setPage(r.page);}})
  .catch(e=>{if(alive&&e.code!=='ERR_CANCELED')setError(errorText(e));}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;controller.abort();};
 },[page,search,status,revision]);
 const set=(key,value)=>setForm(f=>({...f,[key]:value}));
 const open=row=>{setDialog(row);setForm({...empty,...Object.fromEntries(Object.keys(empty).map(k=>[k,row[k]??empty[k]]))});setEditing(false);setModalError('');setHistory([]);
  api.get(`${ENDPOINT}/interviews/${row.caseId}/history`,{skipHrisCache:true}).then(({data:r})=>{if(r?.success)setHistory(r.data||[]);}).catch(()=>setModalError('Unable to load interview history.'));};
 const close=()=>{if(!busy){setDialog(null);setEditing(false);}};
 const save=async()=>{setBusy(true);setModalError('');try{const {data:r}=await api.put(`${ENDPOINT}/interviews/${dialog.caseId}`,form,{headers:WRITE_HEADERS,skipHrisCache:true});
  if(!r?.success)throw Error('Save was not confirmed.');setDialog(null);setSuccess(true);setRevision(x=>x+1);
 }catch(e){setModalError(errorText(e));}finally{setBusy(false);}};
 const fields=<div className="space-y-4"><div className="grid gap-3 sm:grid-cols-2">
  <SelectDropdown label="Interview Status" labelClassName={LABEL} options={STATUSES} value={form.interviewStatus} onChange={v=>set('interviewStatus',v)} clearable={false}/>
  <DatePicker label="Interview Date" labelClassName={LABEL} value={form.interviewDate} onChange={v=>set('interviewDate',v||'')} clearable showCalendarIcon/>
  <Field label="Conducted By" value={form.conductedBy} onChange={v=>set('conductedBy',v)} maxLength={120} placeholder="Authorized HR interviewer"/>
  <Field label="Employee-Reported Exit Reason" value={form.exitReason} onChange={v=>set('exitReason',v)} maxLength={80} placeholder="State only verified employee-reported information"/>
 </div><Field label="Employee Feedback" rows={4} maxLength={5000} value={form.employeeFeedback} onChange={v=>set('employeeFeedback',v)}/>
 <Field label="Workplace Concerns" rows={4} maxLength={5000} value={form.workplaceConcerns} onChange={v=>set('workplaceConcerns',v)}/>
 <Field label="HR Follow-up / Recommended Actions" rows={3} maxLength={5000} value={form.recommendedActions} onChange={v=>set('recommendedActions',v)}/>
 <p className="sibs-text-xs text-sibs-muted">Restricted HR documentation. Avoid recording unnecessary personal or sensitive information.</p></div>;
 return <><Page>
 <PageHeaderHero kicker="Workspaces / Employee Records / Offboarding" title="Exit Interview Responses" description="Record employee exit feedback and HR follow-up securely."
  actions={<button type="button" className="sibs-btn-icon" aria-label="Refresh" onClick={()=>setRevision(n=>n+1)}><RefreshCw className="h-4 w-4"/></button>}/>
 {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
 <MetricGrid columns={3}>{[['Offboarding Cases',result.total,Users,'navy','Cases in the selected scope'],['Interviews Recorded',result.data.filter(row=>row.id).length,ClipboardCheck,'navy','Recorded on the current page'],['Completed Interviews',result.data.filter(row=>row.interviewStatus==='completed').length,CheckCircle2,'emerald','Completed on the current page']].map(([label,value,icon,tone,description])=>loading?<MetricCardSkeleton key={label} label={label}/>:<MetricCard key={label} label={label} value={value} icon={icon} tone={tone} description={description}/>)}</MetricGrid>
 <section className="sibs-page-card-in sibs-card flex grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
  <div className="border-b border-sibs-border p-4 sm:p-5"><h3 className="font-heading text-sm font-bold text-sibs-navy">Employee Exit Interviews</h3>
   <p className="mt-1 sibs-text-xs text-sibs-muted">Open an employee to record feedback. Cases are created in Offboarding Tracker GST.</p>
   <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[2fr_1fr]"><SearchInput label="Search" labelClassName={LABEL} value={draftSearch} onChange={setDraftSearch}
    onSearch={()=>{setSearch(draftSearch.trim());setPage(1);}} placeholder="Search employee name or SiBS ID; press Enter"/>
   <SelectDropdown label="Interview Status" labelClassName={LABEL} value={status} onChange={v=>{setStatus(v);setPage(1);}} clearable={false} options={[{value:'',label:'All Statuses'},...STATUSES]}/></div>
   <SearchSubmitButton onSearch={()=>{setSearch(draftSearch.trim());setPage(1);}} className="mt-3"/>
  </div><div className="min-h-0 flex-1 p-4 sm:p-5"><div className="overflow-hidden rounded-xl border border-sibs-border">
   <ResponsiveTableShell desktopContent={<div className="max-h-[510px] overflow-auto sibs-scrollbar"><table className="w-full min-w-[850px] text-left"><thead className="sticky top-0 z-10 bg-sibs-surface"><tr className="border-b border-sibs-border">
   {['Employee','Department / Account','Interview Date','Interviewer','Status','Updated Date'].map(t=><th key={t} className="px-3 py-3 sibs-text-micro font-extrabold uppercase text-sibs-muted">{t}</th>)}</tr></thead>
   <tbody className="divide-y divide-sibs-border">{loading?<TableSkeletonRows count={15} columns={6}/>:!result.data.length?<TableEmptyRow colSpan={6} title="No offboarding cases found"/>:result.data.map(row=><tr key={row.caseId} tabIndex={0} role="button" onClick={()=>open(row)} onKeyDown={e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();open(row);}}} className="cursor-pointer hover:bg-sibs-cream-light focus-visible:outline focus-visible:outline-sibs-orange">
    <td className="px-3 py-3"><div className="flex items-center gap-2"><ContractEmployeeAvatar employee={row} size="sm" allowRowClick/><span><strong className="block text-xs text-sibs-navy">{row.employeeName}</strong><span className="sibs-text-xs text-sibs-muted">SiBS ID: {row.sibsId}</span></span></div></td>
    <td className="px-3 py-3 sibs-text-xs">{row.departmentName||'—'}<span className="block text-sibs-muted">{row.accountName}</span></td>
    <td className="px-3 py-3 sibs-text-xs">{dateLabel(row.interviewDate)}</td><td className="px-3 py-3 sibs-text-xs">{row.conductedBy||'—'}</td>
    <td className="px-3 py-3"><Badge value={row.interviewStatus}/></td><td className="px-3 py-3 sibs-text-xs">{dateLabel(row.updatedAt)}</td></tr>)}</tbody></table></div>}
    mobileContent={<div className="space-y-3 p-3">{loading?<DataCard.Skeleton count={4} lines={3}/>:!result.data.length?<DataCard.Empty title="No offboarding cases found"/>:result.data.map(row=><button key={row.caseId} className="w-full text-left" type="button" onClick={()=>open(row)}><DataCard>
     <DataCard.Header title={row.employeeName} subtitle={`SiBS ID: ${row.sibsId}`} avatar={<ContractEmployeeAvatar employee={row} size="sm" allowRowClick/>} badge={<Badge value={row.interviewStatus}/>}/><DataCard.ContextRow><span>{dateLabel(row.interviewDate)}</span><span>{row.conductedBy||'Not assigned'}</span></DataCard.ContextRow>
    </DataCard></button>)}</div>}/></div></div>
    <div className="px-4 pb-4"><TablePagination currentPage={result.page||page} totalPages={Math.max(1,Math.ceil(result.total/PAGE_SIZE))} totalRecords={result.total} loadedCount={result.data.length} pageSize={PAGE_SIZE} recordLabel="employees" loading={loading} onPageChange={setPage}/></div>
 </section>
 </Page>
 <ModalShell open={!!dialog} closeOnBackdrop={false} closeDisabled={busy} autoDetectDirty={false} onClose={close} title="Exit Interview Details" subtitle="HR-restricted employee feedback and follow-up" icon={MessageSquareText} maxWidth="max-w-5xl" bodyClassName="bg-sibs-surface p-4 sm:p-5"
  footer={<><button type="button" className="sibs-btn-secondary" disabled={busy} onClick={()=>{if(editing){setEditing(false);setForm(Object.fromEntries(Object.keys(empty).map(k=>[k,dialog?.[k]??empty[k]])));}else close();}}>{editing?'Cancel':'Close'}</button>
   {!editing?<button type="button" className="sibs-btn-primary" onClick={()=>setEditing(true)}><Pencil className="h-4 w-4"/>Edit</button>:<button type="button" disabled={busy} className="sibs-btn-primary" onClick={save}><Save className="h-4 w-4"/>{busy?'Saving…':'Save Changes'}</button>}</>}>
  {dialog&&(busy?<SiBSDataLoader title="Saving exit interview…" description="Protecting the interview record and audit history."/>:<div className="space-y-4">
   <div className="sibs-card flex items-center justify-between gap-3 rounded-2xl border border-sibs-border bg-white p-4"><div className="flex min-w-0 items-center gap-3"><ContractEmployeeAvatar employee={dialog}/><div><h3 className="font-heading text-base font-bold text-sibs-navy">{dialog.employeeName}</h3>
    <p className="sibs-text-xs text-sibs-muted">SiBS ID: {dialog.sibsId} · {dialog.departmentName} · {dialog.accountName}</p></div></div><Badge value={dialog.interviewStatus}/></div>
   <Section title={editing?'Update Exit Interview':'Interview Information'} description="Employee feedback and management follow-up">
    {editing?fields:<div className="grid gap-4 sm:grid-cols-2"><Detail label="Interview Status"><Badge value={form.interviewStatus}/></Detail>
     <Detail label="Interview Date">{dateLabel(form.interviewDate)}</Detail><Detail label="Interviewer">{form.conductedBy}</Detail><Detail label="Employee-Reported Reason">{form.exitReason}</Detail>
     <div className="sm:col-span-2"><Detail label="Employee Feedback">{form.employeeFeedback||'No response recorded.'}</Detail></div>
     <div className="sm:col-span-2"><Detail label="Workplace Concerns">{form.workplaceConcerns||'No concerns recorded.'}</Detail></div>
     <div className="sm:col-span-2"><Detail label="HR Follow-up">{form.recommendedActions||'No follow-up recorded.'}</Detail></div></div>}
   </Section>
   <Section title="Interview Audit History" description="Review changes and responsible personnel">
    {history.length?history.map((h,i)=><div key={i} className="mb-2 rounded-xl border border-sibs-border p-3 sibs-text-xs"><strong className="text-sibs-navy">{titleCase(h.action)}</strong>
     <p className="mt-1">Updated Date: <strong>{timestampLabel(h.changedAt)}</strong></p><p>Updated By: <strong>{actorLabel(h.changedBy,h.changedByName)}</strong></p></div>)
      :<p className="sibs-text-xs text-sibs-muted">No interview history recorded yet.</p>}
   </Section>
   {modalError&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{modalError}</p>}
  </div>)}
 </ModalShell>
 <StatusModal open={success} type="success" title="Exit Interview Saved" section="Exit Interview Responses" message="The server confirmed the interview update." confirmLabel="OK" onConfirm={()=>setSuccess(false)} onClose={()=>setSuccess(false)}/>
 </>;
}

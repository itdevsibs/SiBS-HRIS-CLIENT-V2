import { useEffect,useState } from 'react';
import { ClipboardList,RefreshCw,Plus,History,Search,Save,Pencil,Users,CheckCircle2,Clock3,Activity } from 'lucide-react';
import api from '@/lib/axios/api-template';
import SiBSDataLoader from '@/components/ui/SiBSDataLoader';
import StatusModal from '@/components/modals/StatusModal';
import { PageHeaderHero,MetricGrid,MetricCard,MetricCardSkeleton,ModalShell,SelectDropdown,SearchInput,SearchSubmitButton,DatePicker,TablePagination,ResponsiveTableShell,DataCard,TableEmptyRow,TableSkeletonRows } from '@/components/ui';
import {Page,ENDPOINT,WRITE_HEADERS,LABEL,PAGE_SIZE,errorText,dateLabel,timestampLabel,actorLabel,titleCase,Field,Detail,Section,Badge} from './OffboardingShared';
import ContractEmployeeAvatar from './ContractEmployeeAvatar';
const CASE_STATUSES=['pending','in-progress','completed','on-hold'].map(value=>({value,label:titleCase(value)}));
const TASK_STATUSES=['pending','in-progress','completed','not-applicable'].map(value=>({value,label:titleCase(value)}));
const TYPES=['unverified','resignation','end-of-contract','termination','retirement','other'].map(value=>({value,label:titleCase(value)}));
const initialForm={sibsId:'',employeeName:'',separationType:'unverified',lastWorkingDate:'',caseStatus:'pending',clearanceStatus:'pending',assetsStatus:'pending',finalPayStatus:'pending',remarks:''};
const tableHeaders=['Employee','Department / Account','Separation','Clearance','Assets','Final Pay','Case Status'];
export default function OffboardingTrackerPage(){
 const [data,setData]=useState({data:[],total:0,page:1,counts:{}}),[page,setPage]=useState(1),[searchDraft,setSearchDraft]=useState(''),[search,setSearch]=useState(''),[status,setStatus]=useState('');
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const [dialog,setDialog]=useState(null),[editing,setEditing]=useState(false),[form,setForm]=useState(initialForm),[history,setHistory]=useState([]),[busy,setBusy]=useState(false),[modalError,setModalError]=useState(''),[success,setSuccess]=useState('');
 const [personQuery,setPersonQuery]=useState(''),[candidates,setCandidates]=useState([]),[searchingPerson,setSearchingPerson]=useState(false),[inactiveUnavailable,setInactiveUnavailable]=useState(false);
 useEffect(()=>{let alive=true;const ctl=new AbortController();setLoading(true);setError('');api.get(`${ENDPOINT}/cases`,{params:{page,search,status},signal:ctl.signal,skipHrisCache:true})
  .then(({data:r})=>{if(alive){if(!r?.success||!Array.isArray(r.data))throw Error('Invalid case list.');setData(r);if(r.page!==page)setPage(r.page);}})
  .catch(e=>{if(alive&&e.code!=='ERR_CANCELED')setError(errorText(e));}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;ctl.abort();};
 },[page,search,status,revision]);
 const set = (key,value)=>setForm(f=>({...f,[key]:value}));
 const openAdd=()=>{setDialog({mode:'add'});setEditing(true);setForm(initialForm);setCandidates([]);setPersonQuery('');setModalError('');setInactiveUnavailable(false);setHistory([]);};
 const openDetails=row=>{setDialog({mode:'details',row});setEditing(false);setModalError('');setForm({...initialForm,...row,lastWorkingDate:row.lastWorkingDate||''});setHistory([]);
  api.get(`${ENDPOINT}/cases/${row.id}/history`,{skipHrisCache:true}).then(({data:r})=>{if(r?.success)setHistory(r.data||[]);}).catch(()=>setModalError('Unable to retrieve case history.'));};
 const close=()=>{if(!busy){setDialog(null);setEditing(false);}};
 const lookup=async()=>{if(personQuery.trim().length<2)return;setSearchingPerson(true);setModalError('');try{const {data:r}=await api.get(`${ENDPOINT}/employees/search`,{params:{q:personQuery.trim()},skipHrisCache:true});setCandidates(r.data||[]);setInactiveUnavailable(Boolean(r.inactiveUnavailable));}
  catch(e){setCandidates([]);setModalError(errorText(e));}finally{setSearchingPerson(false);}};
 const pickPerson=row=>{setForm(f=>({...f,sibsId:row.sibsId,employeeName:row.employeeName,lastWorkingDate:row.lastWorkingDate?.slice(0,10)||f.lastWorkingDate}));setPersonQuery(row.employeeName);setCandidates([]);};
 const save=async()=>{if(!form.sibsId?.trim()||!form.employeeName?.trim()){setModalError('Search for and select an employee before creating an offboarding case.');return;}
  setBusy(true);setModalError('');try{const body={...form};const response=dialog?.mode==='add'
   ?await api.post(`${ENDPOINT}/cases`,body,{headers:WRITE_HEADERS,skipHrisCache:true})
   :await api.put(`${ENDPOINT}/cases/${dialog.row.id}`,body,{headers:WRITE_HEADERS,skipHrisCache:true});
   if(!response.data?.success)throw Error('Update was not confirmed.');setDialog(null);setSuccess(dialog?.mode==='add'?'Offboarding Case Created':'Offboarding Case Updated');setRevision(r=>r+1);
  }catch(e){setModalError(errorText(e));}finally{setBusy(false);}};
 const selection=<div className="space-y-3"><div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
  <label className={LABEL}>Find Employee<input type="search" value={personQuery} onChange={e=>{setPersonQuery(e.target.value);setCandidates([]);setInactiveUnavailable(false);setForm(f=>f.sibsId||f.employeeName?{...f,sibsId:'',employeeName:''}:f);}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();lookup();}}}
   placeholder="Employee name or SiBS ID" className="mt-2 w-full rounded-xl border border-sibs-border bg-sibs-surface p-3 text-xs"/></label>
  <button type="button" disabled={searchingPerson} onClick={lookup} className="sibs-btn-secondary self-end"><Search className="h-4 w-4"/>{searchingPerson?'Searching…':'Search'}</button></div>
  {inactiveUnavailable&&<p className="sibs-text-xs text-amber-700">Kronos inactive-employee search is unavailable. Active directory matches are shown.</p>}
  {candidates.length>0&&<div className="max-h-56 space-y-2 overflow-auto rounded-xl border border-sibs-border p-2">{candidates.map(row=><button type="button" key={row.sibsId} onClick={()=>pickPerson(row)}
   className="flex w-full items-center gap-3 rounded-lg border border-sibs-border p-2 text-left hover:border-sibs-orange">
   <ContractEmployeeAvatar employee={row} size="sm" allowRowClick/>
   <span className="min-w-0 flex-1"><strong className="block truncate text-xs text-sibs-navy">{row.employeeName}</strong><span className="sibs-text-xs text-sibs-muted">SiBS ID: {row.sibsId} · {row.source==='kronos-inactive'?'Kronos inactive':'Active directory'}</span></span></button>)}</div>}
  <div className="grid gap-3 sm:grid-cols-2">
   <label className={`block ${LABEL}`}>Employee SiBS ID *
    <input type="text" value={form.sibsId||''} readOnly aria-readonly="true" placeholder="Select an employee above" autoComplete="off"
     className="mt-2 w-full cursor-default rounded-xl border border-sibs-border bg-sibs-surface p-3 text-xs text-sibs-navy"/>
   </label>
   <label className={`block ${LABEL}`}>Employee Full Name *
    <input type="text" value={form.employeeName||''} readOnly aria-readonly="true" placeholder="Filled automatically after selection" autoComplete="off"
     className="mt-2 w-full cursor-default rounded-xl border border-sibs-border bg-sibs-surface p-3 text-xs text-sibs-navy"/>
   </label>
  </div>
  <p className="sibs-text-xs text-sibs-muted">Select an employee from the search results. Employee SiBS ID and Full Name are automatically filled and cannot be edited here.</p>
 </div>;
 const editFields=<div className="space-y-4"><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
  <SelectDropdown label="Separation Type" labelClassName={LABEL} value={form.separationType} options={TYPES} onChange={v=>set('separationType',v)} clearable={false}/>
  <DatePicker label="Last Working Date" labelClassName={LABEL} value={form.lastWorkingDate||''} onChange={v=>set('lastWorkingDate',v||'')} clearable showCalendarIcon/>
  <SelectDropdown label="Case Status" labelClassName={LABEL} value={form.caseStatus} options={CASE_STATUSES} onChange={v=>set('caseStatus',v)} clearable={false}/>
  <SelectDropdown label="Clearance" labelClassName={LABEL} value={form.clearanceStatus} options={TASK_STATUSES} onChange={v=>set('clearanceStatus',v)} clearable={false}/>
  <SelectDropdown label="Asset Returns" labelClassName={LABEL} value={form.assetsStatus} options={TASK_STATUSES} onChange={v=>set('assetsStatus',v)} clearable={false}/>
  <SelectDropdown label="Final Pay" labelClassName={LABEL} value={form.finalPayStatus} options={TASK_STATUSES} onChange={v=>set('finalPayStatus',v)} clearable={false}/>
  </div><Field label="HR Remarks / Follow-up" rows={3} maxLength={4000} value={form.remarks} onChange={v=>set('remarks',v)} placeholder="Record verified clearance, property returns, payroll follow-up, and references"/>
  <p className="sibs-text-xs text-sibs-muted">These are HR-recorded follow-up statuses; they do not automatically certify clearance or payroll completion.</p></div>;
 return <><Page>
  <PageHeaderHero kicker="Workspaces / Employee Records / Offboarding" title="Offboarding Tracker GST" description="Track HR-verified separation, clearance, asset returns, and final pay follow-ups."
   actions={<><button type="button" className="sibs-btn-icon" onClick={()=>setRevision(r=>r+1)} aria-label="Refresh"><RefreshCw className="h-4 w-4"/></button><button type="button" className="sibs-btn-primary" onClick={openAdd}><Plus className="h-4 w-4"/>Add Case</button></>}/>
  {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  <MetricGrid columns={4}>{[['Cases','total',Users,'navy','Tracked offboarding cases'],['Pending','pending',Clock3,'amber','Pending HR review'],['In Progress','inProgress',Activity,'navy','Active clearance work'],['Completed','completed',CheckCircle2,'emerald','HR-confirmed completion']].map(([label,k,icon,tone,description])=>loading?<MetricCardSkeleton key={k} label={label}/>:<MetricCard key={k} label={label} value={Number(data.counts?.[k]||0)} icon={icon} tone={tone} description={description}/>)}</MetricGrid>
  <section className="sibs-page-card-in sibs-card flex grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
   <div className="border-b border-sibs-border p-4 sm:p-5"><h3 className="font-heading text-sm font-bold text-sibs-navy">Employee Offboarding Records</h3>
    <p className="mt-1 sibs-text-xs text-sibs-muted">HR-tracked cases only. Existing resignation and Kronos records remain in their original systems.</p>
    <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[2fr_1fr]"><SearchInput label="Search" labelClassName={LABEL} value={searchDraft} onChange={setSearchDraft}
      onSearch={()=>{setSearch(searchDraft.trim());setPage(1);}} placeholder="Search employee name or SiBS ID, then press Enter"/>
     <SelectDropdown label="Case Status" labelClassName={LABEL} options={[{value:'',label:'All Statuses'},...CASE_STATUSES]} value={status} clearable={false} onChange={v=>{setStatus(v);setPage(1);}}/></div>
    <SearchSubmitButton onSearch={()=>{setSearch(searchDraft.trim());setPage(1);}} className="mt-3"/>
   </div><div className="min-h-0 flex-1 p-4 sm:p-5"><div className="overflow-hidden rounded-xl border border-sibs-border">
    <ResponsiveTableShell desktopContent={<div className="max-h-[510px] overflow-auto sibs-scrollbar"><table className="w-full min-w-[1000px] text-left"><thead className="sticky top-0 z-10 bg-sibs-surface"><tr className="border-b border-sibs-border">
     {tableHeaders.map(header=><th key={header} className="px-3 py-3 sibs-text-micro font-extrabold uppercase text-sibs-muted">{header}</th>)}</tr></thead>
     <tbody className="divide-y divide-sibs-border">{loading?<TableSkeletonRows count={15} columns={7}/>:!data.data.length?<TableEmptyRow colSpan={7} title="No offboarding cases recorded"/>:data.data.map(row=><tr key={row.id} tabIndex={0} role="button" onClick={()=>openDetails(row)} onKeyDown={e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();openDetails(row);}}} className="cursor-pointer hover:bg-sibs-cream-light focus-visible:outline focus-visible:outline-sibs-orange">
      <td className="px-3 py-3"><div className="flex items-center gap-2"><ContractEmployeeAvatar employee={row} size="sm" allowRowClick/><span><strong className="block text-xs text-sibs-navy">{row.employeeName}</strong><span className="sibs-text-xs text-sibs-muted">SiBS ID: {row.sibsId}</span></span></div></td>
      <td className="px-3 py-3 sibs-text-xs">{row.departmentName||'—'}<span className="block text-sibs-muted">{row.accountName}</span></td>
      <td className="px-3 py-3 sibs-text-xs">{titleCase(row.separationType)}<span className="block text-sibs-muted">{dateLabel(row.lastWorkingDate)}</span></td>
      {[row.clearanceStatus,row.assetsStatus,row.finalPayStatus,row.caseStatus].map((item,i)=><td key={i} className="px-3 py-3"><Badge value={item}/></td>)}</tr>)}</tbody></table></div>}
     mobileContent={<div className="space-y-3 p-3">{loading?<DataCard.Skeleton count={4} lines={3}/>:!data.data.length?<DataCard.Empty title="No offboarding cases recorded"/>:data.data.map(row=><button key={row.id} type="button" onClick={()=>openDetails(row)} className="w-full text-left"><DataCard>
      <DataCard.Header title={row.employeeName} subtitle={`SiBS ID: ${row.sibsId}`} avatar={<ContractEmployeeAvatar employee={row} size="sm" allowRowClick/>} badge={<Badge value={row.caseStatus}/>}/>
      <DataCard.ContextRow><span>{titleCase(row.separationType)}</span><span>{dateLabel(row.lastWorkingDate)}</span></DataCard.ContextRow>
     </DataCard></button>)}</div>}/></div></div>
   <div className="px-4 pb-4"><TablePagination currentPage={data.page||page} totalPages={Math.max(1,Math.ceil(data.total/PAGE_SIZE))} totalRecords={data.total} loadedCount={data.data.length} pageSize={PAGE_SIZE} recordLabel="cases" loading={loading} onPageChange={setPage}/></div>
  </section>
 </Page>
 <ModalShell open={!!dialog} closeOnBackdrop={false} closeDisabled={busy} autoDetectDirty={false} onClose={close} title={dialog?.mode==='add'?'Add Offboarding Case':'Offboarding Case Details'}
  subtitle="Employee separation, clearance and asset return follow-up" icon={ClipboardList} maxWidth="max-w-5xl" bodyClassName="bg-sibs-surface p-4 sm:p-5"
  footer={<><button type="button" className="sibs-btn-secondary" onClick={()=>{if(editing&&dialog.mode==='details'){setEditing(false);setForm({...initialForm,...dialog.row});}else close();}} disabled={busy}>{editing&&dialog?.mode==='details'?'Cancel':'Close'}</button>
   {dialog?.mode==='details'&&!editing&&<button type="button" className="sibs-btn-primary" onClick={()=>setEditing(true)}><Pencil className="h-4 w-4"/>Edit</button>}
   {editing&&<button type="button" className="sibs-btn-primary" disabled={busy} onClick={save}><Save className="h-4 w-4"/>{busy?'Saving…':dialog?.mode==='add'?'Create Case':'Save Changes'}</button>}</>}>
  {busy?<SiBSDataLoader title="Saving offboarding record…" description="Recording HR follow-up details securely."/>:<div className="space-y-4">
    {dialog?.mode==='add'?<Section title="Employee Selection" description="Select an employee from the directory to populate the read-only identity fields.">{selection}</Section>:
     <div className="sibs-card flex items-center justify-between gap-4 rounded-2xl border border-sibs-border bg-white p-4"><div className="flex min-w-0 items-center gap-3"><ContractEmployeeAvatar employee={dialog?.row} allowRowClick/><div className="min-w-0"><h3 className="font-heading text-base font-bold text-sibs-navy">{dialog?.row?.employeeName}</h3><p className="sibs-text-xs text-sibs-muted">SiBS ID: {dialog?.row?.sibsId} · {dialog?.row?.departmentName} · {dialog?.row?.accountName}</p></div></div><Badge value={dialog?.row?.caseStatus}/></div>}
    <Section title={editing?'Update Offboarding':'Offboarding Information'} description="Separation and follow-up information confirmed by HR">
     {editing?editFields:<div className="grid gap-4 sm:grid-cols-3"><Detail label="Separation Type">{titleCase(form.separationType)}</Detail><Detail label="Last Working Date">{dateLabel(form.lastWorkingDate)}</Detail><Detail label="Current Status"><Badge value={form.caseStatus}/></Detail>
      <Detail label="Clearance"><Badge value={form.clearanceStatus}/></Detail><Detail label="Asset Return"><Badge value={form.assetsStatus}/></Detail><Detail label="Final Pay"><Badge value={form.finalPayStatus}/></Detail><div className="sm:col-span-3"><Detail label="HR Remarks">{form.remarks||'No remarks recorded.'}</Detail></div></div>}
    </Section>
    {dialog?.mode==='details'&&<Section title="Offboarding History" description="Who updated the case, when, and its recorded changes">
     {history.length?<div className="space-y-2">{history.map((h,i)=><div key={i} className="rounded-xl border border-sibs-border p-3 sibs-text-xs"><strong className="text-sibs-navy">{titleCase(h.action)}</strong>
      <p className="mt-1">Updated Date: <strong>{timestampLabel(h.changedAt)}</strong></p><p>Updated By: <strong>{actorLabel(h.changedBy,h.changedByName)}</strong></p>
      <p className="mt-1 text-sibs-muted">Status: {titleCase(h.nextState?.caseStatus||'pending')} · Clearance: {titleCase(h.nextState?.clearanceStatus||'pending')}</p></div>)}</div>:<p className="sibs-text-xs text-sibs-muted">No recorded updates.</p>}
    </Section>}
    {modalError&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{modalError}</p>}
  </div>}
 </ModalShell>
 <StatusModal open={!!success} type="success" title={success} section="Offboarding Tracker GST" message="The server confirmed this change." confirmLabel="OK" onClose={()=>setSuccess('')} onConfirm={()=>setSuccess('')}/>
 </>;
}

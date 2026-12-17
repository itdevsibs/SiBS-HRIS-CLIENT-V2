import {useEffect,useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {FolderOpen,RefreshCw,Plus,Eye,Download,Archive,Search,UploadCloud,History,FileCheck2} from 'lucide-react';
import api from '@/lib/axios/api-template';
import SiBSDataLoader from '@/components/ui/SiBSDataLoader';
import StatusModal from '@/components/modals/StatusModal';
import {PageHeaderHero,ModalShell,SearchInput,SearchSubmitButton,SelectDropdown,TablePagination,ResponsiveTableShell,TableSkeletonRows,TableEmptyRow,DataCard,MetricGrid,MetricCard,MetricCardSkeleton,ConfirmModal} from '@/components/ui';
import {Page,ENDPOINT,WRITE_HEADERS,LABEL,PAGE_SIZE,errorText,dateLabel,timestampLabel,actorLabel,titleCase,FileIcon,fileExt,Field,Detail,Section,Badge} from './OffboardingShared';
import ContractEmployeeAvatar from './ContractEmployeeAvatar';
const DOCUMENT_TYPES=['resignation-letter','clearance','asset-return','final-pay','exit-interview','other'].map(value=>({value,label:titleCase(value)}));
const allowed=['pdf','doc','docx','xlsx','pptx','csv','txt','png','jpg','jpeg','webp'];
const initialForm={caseId:'',type:'resignation-letter',title:'',remarks:'',file:null};
const sizeLabel=size=>`${(Number(size||0)/1024).toLocaleString('en-US',{maximumFractionDigits:1})} KB`;
export default function OffboardingFilesPage(){
 const navigate=useNavigate();
 const [result,setResult]=useState({data:[],page:1,total:0}),[page,setPage]=useState(1),[draftSearch,setDraftSearch]=useState(''),[search,setSearch]=useState(''),[type,setType]=useState('');
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const [dialog,setDialog]=useState(null),[form,setForm]=useState(initialForm),[busy,setBusy]=useState(false),[modalError,setModalError]=useState(''),[success,setSuccess]=useState(''),[history,setHistory]=useState([]),[archiveConfirm,setArchiveConfirm]=useState(false);
 const [caseSearch,setCaseSearch]=useState(''),[foundCases,setFoundCases]=useState([]),[foundEmployees,setFoundEmployees]=useState([]),[finding,setFinding]=useState(false),[selectedCase,setSelectedCase]=useState(null);
 const [caseLookupDone,setCaseLookupDone]=useState(false),[caseLookupNotice,setCaseLookupNotice]=useState(''),[casesVerified,setCasesVerified]=useState(false);
 const caseLookupSeq=useRef(0);
 const [preview,setPreview]=useState({state:'idle'});
 const fileRef=useRef(null),previewUrl=useRef(null);
 useEffect(()=>{let alive=true;const ctl=new AbortController();setLoading(true);setError('');api.get(`${ENDPOINT}/documents`,{params:{page,search,type},signal:ctl.signal,skipHrisCache:true})
  .then(({data:r})=>{if(alive){if(!r?.success||!Array.isArray(r.data))throw Error('Invalid offboarding document list.');setResult(r);if(r.page!==page)setPage(r.page);}})
  .catch(e=>{if(alive&&e.code!=='ERR_CANCELED')setError(errorText(e));}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;ctl.abort();};},[page,search,type,revision]);
 useEffect(()=>()=>{if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);},[]);
 const set=(key,value)=>setForm(f=>({...f,[key]:value}));
 const openAdd=()=>{caseLookupSeq.current+=1;setDialog({mode:'add'});setForm(initialForm);setCaseSearch('');setSelectedCase(null);setFoundCases([]);setFoundEmployees([]);setCaseLookupDone(false);setCaseLookupNotice('');setCasesVerified(false);setFinding(false);setModalError('');};
 const openDetails=row=>{setDialog({mode:'details',row});setHistory([]);setModalError('');api.get(`${ENDPOINT}/documents/${row.id}/history`,{skipHrisCache:true})
  .then(({data:r})=>{if(r?.success)setHistory(r.data||[]);}).catch(()=>setModalError('Unable to load document history.'));};
 const close=()=>{if(busy)return;caseLookupSeq.current+=1;setDialog(null);setPreview({state:'idle'});if(previewUrl.current){URL.revokeObjectURL(previewUrl.current);previewUrl.current=null;}};
 const changeCaseSearch=value=>{caseLookupSeq.current+=1;setCaseSearch(value);setFoundCases([]);setFoundEmployees([]);setCaseLookupDone(false);setCaseLookupNotice('');setCasesVerified(false);setSelectedCase(null);setForm(current=>({...current,caseId:''}));setFinding(false);setModalError('');};
 const selectOffboardingCase=row=>{caseLookupSeq.current+=1;setForm(current=>({...current,caseId:String(row.id)}));setSelectedCase(row);setFoundCases([]);setFoundEmployees([]);setCaseLookupDone(false);setCaseLookupNotice('');setCasesVerified(true);setFinding(false);setCaseSearch(String(row.sibsId));setModalError('');};
 const lookupCases=async()=>{
  const query=caseSearch.trim();const requestId=++caseLookupSeq.current;
  setFoundCases([]);setFoundEmployees([]);setSelectedCase(null);setForm(current=>({...current,caseId:''}));setCaseLookupDone(false);setCaseLookupNotice('');setCasesVerified(false);setModalError('');
  if(query.length<2){setFinding(false);setModalError('Enter at least two characters of an employee name or SiBS ID.');return;}
  setFinding(true);
  try{
   const [caseResult,employeeResult]=await Promise.allSettled([
    api.get(`${ENDPOINT}/cases`,{params:{page:1,search:query},skipHrisCache:true}),
    api.get(`${ENDPOINT}/employees/search`,{params:{q:query},skipHrisCache:true}),
   ]);
   if(requestId!==caseLookupSeq.current)return;
   const caseOk=caseResult.status==='fulfilled'&&caseResult.value.data?.success&&Array.isArray(caseResult.value.data.data);
   const employeeOk=employeeResult.status==='fulfilled'&&employeeResult.value.data?.success&&Array.isArray(employeeResult.value.data.data);
   if(!caseOk&&!employeeOk){setModalError(caseResult.status==='rejected'?errorText(caseResult.reason):'Employee and offboarding case searches are unavailable.');return;}
   const employees=employeeOk?employeeResult.value.data.data:[];
   const employeePhotos=new Map(employees.filter(row=>row.profilePictureUrl).map(row=>[String(row.sibsId),row.profilePictureUrl]));
   const cases=(caseOk?caseResult.value.data.data:[]).map(row=>({
    ...row,profilePictureUrl:row.profilePictureUrl||employeePhotos.get(String(row.sibsId))||''
   }));
   setFoundCases(cases);setFoundEmployees(employees);
   setCaseLookupDone(true);setCasesVerified(caseOk);
   if(!caseOk)setCaseLookupNotice('Offboarding cases could not be verified. Please retry before attaching a file.');
   else if(!employeeOk)setCaseLookupNotice('Employee directory search is unavailable. Existing offboarding cases are shown.');
   else if(employeeResult.value.data.inactiveUnavailable)setCaseLookupNotice('Inactive-employee lookup is unavailable. Active employees and existing cases are shown.');
   // An exact SiBS ID with a single existing case can be selected immediately.
   const exactCases=cases.filter(row=>String(row.sibsId).toLowerCase()===query.toLowerCase());
   if(exactCases.length===1){selectOffboardingCase(exactCases[0]);}
  }catch(e){if(requestId===caseLookupSeq.current)setModalError(errorText(e));}
  finally{if(requestId===caseLookupSeq.current)setFinding(false);}
 };
 const upload=async()=>{if(!form.caseId||!form.title.trim()){setModalError('Select an offboarding case and enter a document title.');return;}
  if(!form.file||form.file.size<=0||form.file.size>10*1024*1024||!allowed.includes(fileExt(form.file.name))){setModalError('Choose a supported non-empty file up to 10 MB.');return;}
  setBusy(true);setModalError('');try{const body=new FormData();body.append('caseId',form.caseId);body.append('type',form.type);body.append('title',form.title.trim());body.append('remarks',form.remarks.trim());body.append('file',form.file);
   const {data:r}=await api.post(`${ENDPOINT}/documents`,body,{headers:{...WRITE_HEADERS,'Content-Type':'multipart/form-data'},skipHrisCache:true});
   if(!r?.success)throw Error('Upload was not confirmed.');setDialog(null);setSuccess('Document Saved Successfully');setRevision(n=>n+1);
  }catch(e){setModalError(errorText(e));}finally{setBusy(false);}};
 const download=async row=>{if(!row||row.fileStatus!=='saved')return;setModalError('');try{const {data:blob}=await api.get(`${ENDPOINT}/documents/${row.id}/download`,{responseType:'blob',skipHrisCache:true});
   const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=row.filename;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setModalError(errorText(e));}};
 const showPreview=async row=>{if(!row||row.fileStatus!=='saved')return;setDialog({mode:'preview',row});setPreview({state:'loading'});
  const ext=fileExt(row.filename);if(!['pdf','png','jpg','jpeg','webp','txt','csv'].includes(ext)){setPreview({state:'unsupported'});return;}
  try{const {data:blob}=await api.get(`${ENDPOINT}/documents/${row.id}/download`,{responseType:'blob',skipHrisCache:true});
   if(['txt','csv'].includes(ext)){const txt=await blob.text();if(txt.length>500000){setPreview({state:'unsupported'});return;}setPreview({state:'ready',kind:'text',text:txt});return;}
   if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);previewUrl.current=URL.createObjectURL(blob);
   setPreview({state:'ready',kind:ext==='pdf'?'pdf':'image',url:previewUrl.current});
  }catch(e){setPreview({state:'error',message:errorText(e)});}};
 const archive=async()=>{if(!dialog?.row)return;setBusy(true);setModalError('');try{const {data:r}=await api.post(`${ENDPOINT}/documents/${dialog.row.id}/archive`,{}, {headers:WRITE_HEADERS,skipHrisCache:true});
   if(!r?.success)throw Error('Archive was not confirmed.');setArchiveConfirm(false);setDialog(null);setSuccess('Document Archived');setRevision(n=>n+1);
  }catch(e){setArchiveConfirm(false);setModalError(errorText(e));}finally{setBusy(false);}};
 return <><Page><PageHeaderHero kicker="Workspaces / Employee Records / Offboarding" title="Offboarding Files" description="Secure employee separation letters, clearance documents, and offboarding records."
  actions={<><button type="button" className="sibs-btn-icon" aria-label="Refresh" onClick={()=>setRevision(n=>n+1)}><RefreshCw className="h-4 w-4"/></button><button type="button" className="sibs-btn-primary" onClick={openAdd}><Plus className="h-4 w-4"/>Add Document</button></>}/>
  {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  <MetricGrid columns={3}>{loading?<><MetricCardSkeleton label="Documents"/><MetricCardSkeleton label="Saved"/><MetricCardSkeleton label="Storage"/></>:<>
   <MetricCard label="Documents" value={result.total} icon={FolderOpen} tone="navy" description="Matching archived files"/>
   <MetricCard label="Saved in Current Page" value={result.data.filter(x=>x.fileStatus==='saved').length} icon={FileCheck2} tone="emerald" description="File bytes present for displayed records"/>
   <MetricCard label="Secure Storage" value="SiBS Master Folder" icon={FolderOpen} tone="navy" description="Integrity verified on download"/>
  </>}</MetricGrid>
  <section className="sibs-page-card-in sibs-card flex grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
   <div className="border-b border-sibs-border p-4 sm:p-5"><h3 className="font-heading text-sm font-bold text-sibs-navy">Offboarding Document Archive</h3>
    <p className="mt-1 sibs-text-xs text-sibs-muted">Original Google Drive files are not imported. Uploaded files are associated with an offboarding case.</p>
    <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[2fr_1fr]"><SearchInput label="Search" labelClassName={LABEL} value={draftSearch} onChange={setDraftSearch}
     onSearch={()=>{setSearch(draftSearch.trim());setPage(1);}} placeholder="Employee, SiBS ID, title or filename; press Enter"/>
     <SelectDropdown label="Document Type" labelClassName={LABEL} value={type} options={[{value:'',label:'All Document Types'},...DOCUMENT_TYPES]} onChange={v=>{setType(v);setPage(1);}} clearable={false}/></div>
    <SearchSubmitButton onSearch={()=>{setSearch(draftSearch.trim());setPage(1);}} className="mt-3"/>
   </div><div className="min-h-0 flex-1 p-4 sm:p-5"><div className="overflow-hidden rounded-xl border border-sibs-border">
    <ResponsiveTableShell desktopContent={<div className="max-h-[510px] overflow-auto sibs-scrollbar"><table className="w-full min-w-[880px] text-left"><thead className="sticky top-0 z-10 bg-sibs-surface"><tr className="border-b border-sibs-border">
     {['Document Title','Employee / SiBS ID','Document Type','File','File Status','Uploaded Date'].map(label=><th key={label} className="px-3 py-3 sibs-text-micro font-extrabold uppercase text-sibs-muted">{label}</th>)}</tr></thead><tbody className="divide-y divide-sibs-border">
      {loading?<TableSkeletonRows count={15} columns={6}/>:!result.data.length?<TableEmptyRow colSpan={6} title="No offboarding documents recorded"/>:result.data.map(row=><tr key={row.id} tabIndex={0} role="button" onClick={()=>openDetails(row)} onKeyDown={e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();openDetails(row);}}} className="cursor-pointer hover:bg-sibs-cream-light focus-visible:outline focus-visible:outline-sibs-orange">
       <td className="px-3 py-3 text-xs font-bold text-sibs-navy">{row.title}</td>
       <td className="px-3 py-3 text-xs"><strong className="block text-sibs-navy">{row.employeeName}</strong><span className="text-sibs-muted">SiBS ID: {row.sibsId}</span></td>
       <td className="px-3 py-3 text-xs">{titleCase(row.documentType)}</td><td className="px-3 py-3"><span className="flex items-center gap-2"><FileIcon filename={row.filename}/><span className="max-w-48 break-all text-xs text-sibs-muted">{row.filename}</span></span></td>
       <td className="px-3 py-3"><Badge value={row.fileStatus}/></td><td className="px-3 py-3 text-xs">{dateLabel(row.createdAt)}</td></tr>)}</tbody></table></div>}
    mobileContent={<div className="space-y-3 p-3">{loading?<DataCard.Skeleton count={4} lines={3}/>:!result.data.length?<DataCard.Empty title="No offboarding documents recorded"/>:result.data.map(row=><button key={row.id} className="w-full text-left" type="button" onClick={()=>openDetails(row)}><DataCard>
     <DataCard.Header avatar={<FileIcon filename={row.filename}/>} title={row.title} subtitle={`${row.employeeName} · SiBS ID: ${row.sibsId}`} badge={<Badge value={row.fileStatus}/>}/>
     <DataCard.ContextRow><span>{titleCase(row.documentType)}</span><span>{dateLabel(row.createdAt)}</span></DataCard.ContextRow>
    </DataCard></button>)}</div>}/></div></div>
   <div className="px-4 pb-4"><TablePagination currentPage={result.page||page} totalPages={Math.max(1,Math.ceil(result.total/PAGE_SIZE))} totalRecords={result.total} loadedCount={result.data.length} pageSize={PAGE_SIZE} recordLabel="documents" loading={loading} onPageChange={setPage}/></div>
  </section></Page>
 <ModalShell open={dialog?.mode==='add'} closeOnBackdrop={false} closeDisabled={busy} autoDetectDirty={false} onClose={close}
   title="Add Offboarding Document" subtitle="Archive separation records and forms securely" icon={FolderOpen} maxWidth="max-w-2xl" bodyClassName="bg-sibs-surface p-4 sm:p-5"
   footer={<><button type="button" className="sibs-btn-secondary" disabled={busy} onClick={close}>Close</button><button className="sibs-btn-primary" type="button" disabled={busy} onClick={upload}><UploadCloud className="h-4 w-4"/>{busy?'Saving…':'Add Document'}</button></>}>
   {busy?<SiBSDataLoader title="Saving offboarding document…" description="Uploading to the secure SiBS Master Folder."/>:<Section title="Document Information" description="Select an existing offboarding case and attach the document.">
    <div className="space-y-4"><div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
     <label className={LABEL}>Find Employee or Offboarding Case<input type="search" autoComplete="off" value={caseSearch} onChange={e=>changeCaseSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();lookupCases();}}} placeholder="Search by employee name or SiBS ID, then press Enter" className="mt-2 w-full rounded-xl border border-sibs-border bg-sibs-surface p-3 text-xs"/></label>
     <button type="button" className="sibs-btn-secondary self-end" disabled={finding||busy} onClick={lookupCases}><Search className="h-4 w-4"/>{finding?'Searching…':'Search'}</button></div>
     {finding&&<p role="status" className="text-xs text-sibs-muted">Searching offboarding cases and employee records…</p>}
     {caseLookupNotice&&<p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{caseLookupNotice}</p>}
     {foundCases.length>0&&<div><p className="mb-2 text-xs font-bold text-sibs-navy">Existing Offboarding Cases ({foundCases.length})</p><div className="max-h-48 space-y-2 overflow-auto rounded-xl border border-sibs-border p-2">{foundCases.map(row=><button type="button" key={row.id} onClick={()=>selectOffboardingCase(row)} className="flex w-full items-center gap-3 rounded-lg border border-sibs-border p-3 text-left hover:border-sibs-orange focus-visible:outline focus-visible:outline-sibs-orange">
      <ContractEmployeeAvatar employee={row} size="sm" allowRowClick/><span className="min-w-0 flex-1"><strong className="block text-xs text-sibs-navy">{row.employeeName}</strong><span className="text-xs text-sibs-muted">SiBS ID: {row.sibsId} · Last Working Date: {dateLabel(row.lastWorkingDate)} · {titleCase(row.caseStatus)}</span></span><span className="text-xs font-bold text-sibs-orange">Select</span></button>)}</div></div>}
     {caseLookupDone&&foundEmployees.filter(row=>!foundCases.some(c=>String(c.sibsId)===String(row.sibsId))).length>0&&<div><p className="mb-2 text-xs font-bold text-sibs-navy">Employees Without a Matching Case</p><div className="max-h-48 space-y-2 overflow-auto rounded-xl border border-sibs-border p-2">{foundEmployees.filter(row=>!foundCases.some(c=>String(c.sibsId)===String(row.sibsId))).map(row=><div key={row.sibsId} className="flex items-center gap-3 rounded-lg border border-sibs-border p-3">
      <ContractEmployeeAvatar employee={row} size="sm" allowRowClick/><span className="min-w-0 flex-1"><strong className="block text-xs text-sibs-navy">{row.employeeName}</strong><span className="block text-xs text-sibs-muted">SiBS ID: {row.sibsId} · {row.departmentName||'Employee Directory'}</span><span className="block text-xs text-amber-700">{casesVerified?'No offboarding case found; create one before uploading a document.':'Offboarding case availability could not be verified. Retry the search.'}</span></span></div>)}</div>
      {casesVerified&&<button type="button" className="sibs-btn-secondary mt-2" onClick={()=>{close();navigate('/employee-records/offboarding/tracker');}}>Open Offboarding Tracker to Create Case</button>}</div>}
     {caseLookupDone&&casesVerified&&!foundCases.length&&!foundEmployees.length&&<p role="status" className="rounded-xl border border-sibs-border bg-white p-3 text-xs text-sibs-muted">No existing offboarding cases match this search. Check the SiBS ID or employee name, or create a case in Offboarding Tracker.</p>}
     {selectedCase&&<div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3"><ContractEmployeeAvatar employee={selectedCase} size="sm" allowRowClick/><div className="min-w-0 flex-1"><strong className="block text-xs text-emerald-800">Selected Offboarding Case</strong><p className="text-xs font-semibold text-emerald-700">{selectedCase.employeeName} (SiBS ID: {selectedCase.sibsId})</p></div><button type="button" className="text-xs font-semibold text-sibs-navy underline" onClick={()=>changeCaseSearch('')}>Change</button></div>}
     <SelectDropdown label="Document Type" labelClassName={LABEL} value={form.type} options={DOCUMENT_TYPES} clearable={false} onChange={v=>set('type',v)}/>
     <Field label="Document Title" value={form.title} onChange={v=>set('title',v)} maxLength={180} required/>
     <Field label="Remarks" rows={3} value={form.remarks} onChange={v=>set('remarks',v)} maxLength={1000}/>
     <div><label className={LABEL}>Select File *</label><input ref={fileRef} type="file" className="sr-only" accept=".pdf,.doc,.docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp" onChange={e=>set('file',e.target.files?.[0]||null)}/>
      <button type="button" onClick={()=>fileRef.current?.click()} className="mt-2 flex w-full items-center justify-between gap-3 rounded-xl border border-sibs-border bg-sibs-surface p-3 text-left">
       <span className="flex min-w-0 items-center gap-3"><FileIcon filename={form.file?.name}/><span className="min-w-0 break-all text-xs font-semibold text-sibs-navy">{form.file?.name||'Choose a file'}<span className="block font-normal text-sibs-muted">{form.file?sizeLabel(form.file.size):'PDF, DOC, DOCX, XLSX, PPTX, CSV, TXT, images'}</span></span></span><span className="sibs-btn-secondary">Browse</span></button>
      <p className="mt-1 text-xs text-sibs-muted">10 MB maximum. Uploaded documents are retained in the SiBS Master Folder.</p></div>
    {modalError&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{modalError}</p>}
    </div></Section>}
 </ModalShell>
 <ModalShell open={dialog?.mode==='details'} closeOnBackdrop={false} closeDisabled={busy} autoDetectDirty={false} onClose={close} title="Offboarding Document Details" subtitle="Review stored files and audit history" icon={FolderOpen} maxWidth="max-w-5xl" bodyClassName="bg-sibs-surface p-4 sm:p-5"
  footer={<><button type="button" className="sibs-btn-secondary" onClick={close} disabled={busy}>Close</button>
   <button type="button" className="sibs-btn-secondary" disabled={dialog?.row?.fileStatus!=='saved'||busy} onClick={()=>showPreview(dialog.row)}><Eye className="h-4 w-4"/>View File</button>
   <button type="button" className="sibs-btn-primary" disabled={dialog?.row?.fileStatus!=='saved'||busy} onClick={()=>download(dialog.row)}><Download className="h-4 w-4"/>Download</button></>}>
  {dialog?.row&&<div className="space-y-4">
    <div className="sibs-card flex items-center gap-3 rounded-2xl border border-sibs-border bg-white p-4"><FileIcon filename={dialog.row.filename}/><div className="min-w-0 flex-1"><h3 className="font-heading text-base font-bold text-sibs-navy">{dialog.row.title}</h3><p className="text-xs text-sibs-muted">{dialog.row.employeeName} · SiBS ID: {dialog.row.sibsId}</p></div><Badge value={dialog.row.fileStatus}/></div>
    <Section title="Document Information" description="File metadata and storage status"><div className="grid gap-4 sm:grid-cols-3"><Detail label="Document Type">{titleCase(dialog.row.documentType)}</Detail><Detail label="File Name">{dialog.row.filename}</Detail>
     <Detail label="File Size">{sizeLabel(dialog.row.sizeBytes)}</Detail><Detail label="Uploaded Date">{dateLabel(dialog.row.createdAt)}</Detail>
     <Detail label="Uploaded By">{actorLabel(dialog.row.uploadedBy,dialog.row.uploadedByName)}</Detail><Detail label="File Status"><Badge value={dialog.row.fileStatus}/></Detail>
     <div className="sm:col-span-3"><Detail label="Remarks">{dialog.row.remarks||'No remarks recorded.'}</Detail></div></div>
     <p className="mt-3 text-xs text-sibs-muted">File integrity is checked when downloaded or viewed.</p>
    </Section>
    <Section title="Document Audit History" description="Upload and archive activity">{history.length?history.map((h,i)=><div key={i} className="mb-2 rounded-xl border border-sibs-border p-3 text-xs"><strong className="text-sibs-navy">{titleCase(h.action)}</strong>
     <p className="mt-1">Updated Date: <strong>{timestampLabel(h.changedAt)}</strong></p><p>Updated By: <strong>{actorLabel(h.changedBy,h.changedByName)}</strong></p></div>):<p className="text-xs text-sibs-muted">No history recorded.</p>}</Section>
    <div className="flex justify-end"><button type="button" onClick={()=>setArchiveConfirm(true)} className="sibs-btn-secondary"><Archive className="h-4 w-4"/>Archive Document</button></div>
    {modalError&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{modalError}</p>}
  </div>}
 </ModalShell>
 <ModalShell open={dialog?.mode==='preview'} closeOnBackdrop={false} autoDetectDirty={false} onClose={()=>setDialog(d=>({...d,mode:'details'}))} title="View Offboarding Document" subtitle="Secure file preview" icon={Eye} maxWidth="max-w-6xl" bodyClassName="bg-sibs-surface p-3 sm:p-4"
  footer={<><button type="button" className="sibs-btn-secondary" onClick={()=>setDialog(d=>({...d,mode:'details'}))}>Close Preview</button><button type="button" className="sibs-btn-primary" onClick={()=>download(dialog?.row)}><Download className="h-4 w-4"/>Download</button></>}>
  {preview.state==='loading'?<SiBSDataLoader title="Loading document preview…"/>:preview.state==='ready'&&preview.kind==='pdf'?<iframe title="Offboarding PDF preview" src={preview.url} className="h-[65dvh] w-full rounded-lg border bg-white"/>:
    preview.state==='ready'&&preview.kind==='image'?<img src={preview.url} alt="Offboarding document preview" className="mx-auto max-h-[65dvh] max-w-full object-contain"/>:
    preview.state==='ready'&&preview.kind==='text'?<pre className="max-h-[65dvh] overflow-auto whitespace-pre-wrap break-all rounded-lg bg-white p-4 text-xs">{preview.text}</pre>:
    <p className="rounded-xl bg-white p-4 text-xs text-sibs-muted">{preview.state==='error'?preview.message:'This file type cannot be reliably previewed in the browser. Use Download.'}</p>}
 </ModalShell>
 <ConfirmModal open={archiveConfirm} onClose={()=>!busy&&setArchiveConfirm(false)} onConfirm={archive} loading={busy} variant="warning" title="Archive Offboarding Document?" subtitle="Offboarding Files" description="The file and history will be retained, but the record will disappear from the active list." confirmLabel="Archive Document" cancelLabel="Cancel"/>
 <StatusModal open={!!success} type="success" title={success} section="Offboarding Files" message="The server confirmed the document change." confirmLabel="OK" onClose={()=>setSuccess('')} onConfirm={()=>setSuccess('')}/>
 </>;
}

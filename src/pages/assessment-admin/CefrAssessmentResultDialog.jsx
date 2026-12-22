import { useEffect, useState } from 'react';
import { AlertCircle, ClipboardCheck, Loader2 } from 'lucide-react';
import ModalShell from '../../components/ui/ModalShell';
import portalApi from '../../lib/assessment-admin/portalApi';
const API='/api/assessment-portal/cefr/applicants';
const dateFormatter=new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',month:'long',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
const date=ms=>ms?dateFormatter.format(new Date(ms)):'—';
const statusLabel={NOT_STARTED:'Not started',IN_PROGRESS:'In progress',SUBMITTED:'Submitted',TIMED_OUT:'Timed out',VOID:'Void',EXPIRED:'Expired'};
const colors={SUBMITTED:'bg-emerald-50 text-emerald-700',IN_PROGRESS:'bg-blue-50 text-blue-700',VOID:'bg-red-50 text-red-700',EXPIRED:'bg-slate-100 text-slate-700',TIMED_OUT:'bg-amber-50 text-amber-700',NOT_STARTED:'bg-slate-100 text-slate-700'};
const errorText=e=>e?.response?.data?.message||e?.message||'Unable to load CEFR assessment results.';
// Match PUBLIC_VIOLATION_TYPES in the server's csrFitActivityLog.js.
// Recovery and lifecycle events do not count as violations.
const violationTypes = new Set([
  'PAGE_DEPARTURE', 'PAGE_RELOADED', 'TAB_HIDDEN', 'WINDOW_BLUR',
  'FULLSCREEN_EXIT', 'ESCAPE_BLOCKED', 'BROWSER_SHORTCUT_BLOCKED',
  'COPY_BLOCKED', 'PASTE_BLOCKED', 'CONTEXT_MENU_BLOCKED',
]);

function ActivityRow({event}) {
  const violation = violationTypes.has(event.type);
  const voided = event.type === 'ASSESSMENT_VOIDED';
  const flagged = violation || voided;
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs ${flagged ? 'bg-red-50 text-red-700' : 'text-sibs-navy'}`}>
      <span className={`inline-flex min-w-0 flex-wrap items-center gap-2 ${flagged ? 'font-bold' : ''}`}>
        {flagged && <AlertCircle size={14} className="shrink-0 text-red-600" aria-hidden="true" />}
        <span>{event.type.replaceAll('_', ' ')}</span>
        {violation && <span className="rounded border border-red-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-red-700">Violation</span>}
      </span>
      <span className={flagged ? 'font-semibold text-red-700' : ''}>{date(event.atMs)}</span>
    </div>
  );
}

function Status({value}){return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${colors[value]||colors.NOT_STARTED}`}>{statusLabel[value]||value}</span>;}
function Loader(){return <div role="status" className="flex min-h-[180px] flex-col items-center justify-center gap-2 text-xs font-bold text-sibs-muted"><Loader2 size={26} className="animate-spin text-sibs-orange"/> Loading CEFR assessment…</div>;}
function Breakdown({rows,label}){return <div className="overflow-x-auto rounded-lg border border-sibs-border bg-white"><table className="w-full text-left text-xs">
  <thead className="bg-sibs-surface text-sibs-navy"><tr>{[label,'Correct','Answered','Total','Percentage'].map(v=><th key={v} className="px-3 py-2.5 font-bold">{v}</th>)}</tr></thead>
  <tbody>{rows.map(r=><tr key={r.id||r.level}><td className="border-t border-sibs-border px-3 py-2.5 font-bold">{r.title||r.level}</td><td className="border-t border-sibs-border px-3 py-2.5">{r.correct}</td><td className="border-t border-sibs-border px-3 py-2.5">{r.answered}</td><td className="border-t border-sibs-border px-3 py-2.5">{r.total}</td><td className="border-t border-sibs-border px-3 py-2.5 font-bold">{r.percentage==null?'—':r.percentage+'%'}</td></tr>)}</tbody>
</table></div>;}
export function CefrAssessmentResultDialog({id,onClose,onUnauthorized,assessmentApi=portalApi,portalMode=true}){
  const [result,setResult]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
  useEffect(()=>{
    const ctrl=new AbortController();setLoading(true);setError('');
    assessmentApi.get((portalMode?API:'/api/assessment/public-applicants/cefr')+'/'+encodeURIComponent(id)+'/result',{signal:ctrl.signal}).then(({data})=>{if(!ctrl.signal.aborted)setResult(data.data);}).catch(e=>{
      if(ctrl.signal.aborted)return;if(portalMode&&[401,403].includes(e.response?.status))onUnauthorized?.();setError(errorText(e));
    }).finally(()=>{if(!ctrl.signal.aborted)setLoading(false);});
    return()=>ctrl.abort();
  },[id,retry,onUnauthorized,assessmentApi,portalMode]);
  return <ModalShell
    open={true}
    onClose={onClose}
    title="CEFR Assessment Results"
    subtitle={`Attempt CEFR-${id}`}
    icon={ClipboardCheck}
    maxWidth="max-w-[1050px]"
    zIndex="z-[15000]"
    closeOnBackdrop={false}
    autoDetectDirty={false}
    className="text-sibs-navy"
    bodyClassName="bg-sibs-surface px-4 py-4 sm:px-6"
    footer={<button type="button" onClick={onClose} className="sibs-modal-btn-secondary">Close</button>}
  >
    {loading?<Loader/>:error?<div role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}<button type="button" className="sibs-modal-btn-secondary ml-3" onClick={()=>setRetry(v=>v+1)}>Retry</button></div>:result?<div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-lg font-extrabold">{result.name}</h3><p className="text-sm text-sibs-muted">{result.email}</p><p className="mt-2 text-xs">Started: {date(result.startedAtMs)} · Submitted: {date(result.submittedAtMs)}</p></div><Status value={result.status}/></div>
        {result.result?<><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[['Raw score',result.result.correct+' / '+result.result.total],['Percentage',result.result.percentage+'%'],['Answered',result.result.answered+' / '+result.result.total]].map(([label,value])=><div key={label} className="rounded-xl border border-sibs-border bg-white p-4"><p className="text-xs font-bold text-sibs-muted">{label}</p><p className="mt-2 text-2xl font-extrabold">{value}</p></div>)}</div>
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">Raw score using the supplied answer key. The difficulty breakdown is not a certified CEFR proficiency level; no approved conversion or passing threshold is configured. Items flagged below require HR review before recruitment decisions.</p>
          <h4 className="font-extrabold">Module results</h4><Breakdown rows={result.result.modules} label="Module"/>
          <h4 className="font-extrabold">Question difficulty breakdown</h4><Breakdown rows={result.result.levels} label="Difficulty"/>
        </>:<div className="rounded-lg border border-sibs-border bg-white p-4 text-sm">No completed score. Saved answers: {result.answered}/100.</div>}
        <p className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-bold ${result.violationCount>0?'border border-red-200 bg-red-50 text-red-700':'text-sibs-navy'}`}>
          {result.violationCount>0 && <AlertCircle size={14} aria-hidden="true"/>}
          Activity violations: {result.violationCount}/5
        </p>
        {!!result.questions?.length&&<details className="rounded-lg border border-sibs-border bg-white"><summary className="cursor-pointer px-4 py-3 text-sm font-bold">Question and answer review ({result.questions.length})</summary><div className="space-y-3 border-t border-sibs-border p-4">{result.questions.map(q=><article key={q.id} className="rounded-lg border border-sibs-border p-3 text-xs"><p className="font-bold text-sibs-muted">Item {q.id} · Module {q.module} · {q.level}</p><p className="mt-1 font-bold leading-relaxed">{q.stem}</p><div className="mt-2 grid gap-1 sm:grid-cols-2">{q.options.map(o=><div key={o.key} className={`rounded px-2 py-1.5 ${q.correct===o.key?'bg-emerald-50 text-emerald-800':q.selected===o.key?'bg-red-50 text-red-800':'bg-sibs-surface'}`}>{o.key}. {o.text}{q.correct===o.key?' (Key)':''}{q.selected===o.key?' (Selected)':''}</div>)}</div><p className="mt-2">Selected: {q.selected||'Unanswered'} · Supplied key: {q.correct}</p>{q.reviewNote&&<p className="mt-2 rounded bg-amber-50 p-2 font-semibold text-amber-900">HR review: {q.reviewNote}</p>}</article>)}</div></details>}
        <details className="rounded-lg border border-sibs-border bg-white"><summary className="cursor-pointer px-4 py-3 text-sm font-bold">Assessment activity ({result.activity?.length||0})</summary><div className="divide-y divide-sibs-border border-t border-sibs-border">{(result.activity||[]).map((e,i)=><ActivityRow key={i} event={e}/>)}</div></details>
      </div>:null}
  </ModalShell>;
}

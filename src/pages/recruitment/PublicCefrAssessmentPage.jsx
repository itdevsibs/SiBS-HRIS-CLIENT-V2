import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Check, CheckCircle2, Clock3, Loader2, LockKeyhole, ShieldCheck } from 'lucide-react';
import PublicAssessmentDesktopOnly from '../../components/assessment/PublicAssessmentDesktopOnly';
import CsrFitCompletionCloseButton from '../../components/assessment/CsrFitCompletionCloseButton';
import { useCsrFitExamProtection, CsrFitExamProtectionOverlay } from '../../components/assessment/CsrFitExamProtection';
import { cefrRead, cefrWrite, cefrKeepaliveActivity } from '../../lib/axios/cefrAssessmentClient';

import { rememberPublicCsrFitSession } from '../../utils/assessment/csrFitResumeStorageClient';
import CsrFitModuleJourney from '../../components/assessment/CsrFitModuleJourney';
const STORAGE='sibs-cefr-attempt-id';
const btn='inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-sibs-orange px-5 py-2 text-sm font-extrabold text-white hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50';
const errorText=e=>e?.response?.data?.message||e?.message||'Unable to load the CEFR assessment. Please retry.';
const storedId=()=>{try {const id=Number(sessionStorage.getItem(STORAGE));return Number.isSafeInteger(id)&&id>0?id:null;}catch{return null;}};
const saveId=id=>{try{id?sessionStorage.setItem(STORAGE,String(id)):sessionStorage.removeItem(STORAGE);}catch{/* cookie remains authoritative */}};
const timeLabel=ms=>{
  const s=Math.max(0,Math.floor(ms/1000)),h=Math.floor(s/3600);
  return (h?String(h).padStart(2,'0')+':':'')+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
};
function Header(){
  return <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#082e53] px-5 py-4 text-white shadow-sm">
    <div className="flex items-center gap-4">
      <img src={`${import.meta.env.BASE_URL}SiBSLogoNavy.png`} className="h-14 w-32 rounded-lg bg-white object-contain p-2" alt="SiBS"/>
      <div><h1 className="text-lg font-extrabold sm:text-xl">SiBS CSR-Fit Public Assessment</h1><p className="mt-1 text-xs text-white/75">Step 1 of 8 · CEFR English Assessment</p></div>
    </div>
    <span className="flex items-center gap-2 text-xs font-bold"><ShieldCheck size={16}/> Secure assessment</span>
  </header>;
}
function ErrorNotice({message}){return message?<div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle size={16} className="mt-0.5 shrink-0"/>{message}</div>:null;}
function PageContent(){
  const navigate=useNavigate(),[params]=useSearchParams();
  const urlId=Number(params.get('attempt')), attemptId=Number.isSafeInteger(urlId)&&urlId>0?urlId:storedId();
  const [data,setData]=useState(null),[loading,setLoading]=useState(()=>Boolean(attemptId)),[busy,setBusy]=useState(false),
    [error,setError]=useState(''),[selected,setSelected]=useState(''),[now,setNow]=useState(Date.now()),[reload,setReload]=useState(0),[confirm,setConfirm]=useState(false);
  const latest=useRef(null),inFlight=useRef(false),events=useRef(Promise.resolve()),anchor=useRef(null),deadlineFetching=useRef(false),lastDeadlineRead=useRef(0);
  const accept=useCallback(next=>{
    if(!next?.id||!Number.isFinite(Number(next.revision)))throw new Error('Invalid CEFR session response.');
    const prior=latest.current;
    if(prior?.id===next.id&&Number(prior.revision)>Number(next.revision))return;
    // A stale activity response must never restore an older question or reopen
    // an already submitted/void attempt.
    latest.current=next; anchor.current={server:Number(next.serverNowMs),local:performance.now()};
    setData(next);setNow(Number(next.serverNowMs)||Date.now());
    if(prior?.question?.id!==next.question?.id)setSelected('');
    saveId(next.id);
  },[]);
  useEffect(()=>{
    let active=true;const id=attemptId;
    if(!id){setLoading(false);return;}
    setLoading(true);setError('');
    cefrRead(id).then(next=>{if(active)accept(next);}).catch(e=>{
      if(!active)return;
      if(e.response?.status===404){saveId(null);latest.current=null;setData(null);}
      setError(errorText(e));
    }).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[accept,reload,attemptId]);
  useEffect(()=>{
    if(data?.status!=='IN_PROGRESS')return;
    const id=window.setInterval(()=>{const a=anchor.current;if(a)setNow(a.server+performance.now()-a.local);},250);
    return()=>clearInterval(id);
  },[data?.status]);
  const record=useCallback((type,options={})=>{
    const state=latest.current;
    if(state?.status!=='IN_PROGRESS')return;
    if(options.keepalive){void cefrKeepaliveActivity(state.id,type);return;}
    events.current=events.current.then(async()=>{
      if(latest.current?.id!==state.id||latest.current?.status!=='IN_PROGRESS')return;
      const next=await cefrWrite(state.id,'activity',{type});accept(next);
    }).catch(e=>setError(errorText(e)));
  },[accept]);
  const running=data?.status==='IN_PROGRESS', module=data?.question?.module||2;
  const protection=useCsrFitExamProtection({active:running,moduleNumber:module,record});
  useEffect(()=>{
    if(!running) return;
    const cutoff=Math.min(data.deadlineAtMs||Infinity,data.expiresAtMs||Infinity);
    if(!cutoff||now<cutoff||deadlineFetching.current||performance.now()-lastDeadlineRead.current<1500)return;
    deadlineFetching.current=true;lastDeadlineRead.current=performance.now();
    const pendingId=data.id;cefrRead(pendingId).then(next=>{if(latest.current?.id===pendingId)accept(next);}).catch(e=>setError(errorText(e))).finally(()=>{deadlineFetching.current=false;});
  },[running,data?.deadlineAtMs,data?.expiresAtMs,data?.id,now,accept]);
  const continueToCsrFit=async()=>{
    if(inFlight.current||!['SUBMITTED','TIMED_OUT'].includes(latest.current?.status))return;
    inFlight.current=true;setBusy(true);setError('');
    try{
      const next=await cefrWrite(latest.current.id,'continue');
      if(!/^[a-f0-9]{64}$/.test(String(next?.token||'')))throw new Error('Unable to open the CSR-Fit assessment.');
      rememberPublicCsrFitSession(next.token,next.candidate);
      saveId(null);
      navigate('/public-assessment/session?token='+encodeURIComponent(next.token),{replace:true});
    }catch(e){setError(errorText(e));}
    finally{inFlight.current=false;setBusy(false);}
  };
  const start=async()=>{
    if(inFlight.current)return;
    inFlight.current=true;setBusy(true);setError('');
    try{if(!(await protection.enterFullscreen())){setError('Fullscreen is required. Allow fullscreen and try again.');return;}
      accept(await cefrWrite(data.id,'start'));
    }catch(e){protection.leaveFullscreen();setError(errorText(e));}
    finally{inFlight.current=false;setBusy(false);}
  };
  const commit=async(action,body={})=>{
    if(inFlight.current||!protection.checkAccess())return;
    inFlight.current=true;setBusy(true);setError('');
    try{
      await events.current;
      if(latest.current?.status!=='IN_PROGRESS'||!protection.checkAccess())return;
      if(action==='answer'&&latest.current?.question?.id!==body.questionId)return;
      accept(await cefrWrite(data.id,action,body));
      if(action==='submit')setConfirm(false);
    }catch(e){setError(errorText(e));}
    finally{inFlight.current=false;setBusy(false);}
  };
  const section=data?.modules?.find(m=>m.id===module);
  const terminal=data&&['SUBMITTED','TIMED_OUT','VOID','EXPIRED'].includes(data.status);
  const expired=running&&now>=Math.min(data.deadlineAtMs||Infinity,data.expiresAtMs||Infinity);
  const savedSession=attemptId;
  return <main className="min-h-[100dvh] bg-[#f3f7fb] px-4 py-4 font-jakarta text-sibs-navy lg:px-6">
    <div className="mx-auto w-full space-y-4">
      <Header/>
      <ErrorNotice message={error}/>
      {loading?<section role="status" className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-xl border border-sibs-border bg-white text-sm font-bold"><Loader2 className="animate-spin text-sibs-orange" size={32}/>Loading assessment…</section>:
      !data&&savedSession?<section className="rounded-xl border border-sibs-border bg-white p-8 text-center"><p className="font-bold">Unable to load your saved assessment.</p><div className="mt-4 flex flex-wrap justify-center gap-3"><button type="button" className={btn} onClick={()=>setReload(v=>v+1)}>Retry</button><Link to="/public-assessment" className="inline-flex items-center rounded-lg border border-sibs-border px-4 text-sm font-bold">Return to registration</Link></div></section>:
      !data?<section className="rounded-xl border border-sibs-border bg-white p-8 text-center"><h2 className="text-xl font-extrabold">Start your CSR-Fit assessment</h2><p className="mt-2 text-sm text-sibs-muted">Register once from the public assessment page to begin Step 1 (CEFR), followed by Step 2.</p><Link to="/public-assessment" className={btn+' mt-5'}>Go to public assessment <ArrowRight size={16}/></Link></section>:
      terminal?<section className="rounded-xl border border-sibs-border bg-white p-12 text-center shadow-sm">
        {data.status==='SUBMITTED'||data.status==='TIMED_OUT'?<CheckCircle2 size={48} className="mx-auto text-emerald-600"/>:<LockKeyhole size={48} className="mx-auto text-sibs-orange"/>}
        <h2 className="mt-4 text-2xl font-extrabold">{{SUBMITTED:'CEFR assessment completed',TIMED_OUT:'CEFR assessment time ended',VOID:'Assessment void',EXPIRED:'Assessment session expired'}[data.status]}</h2>
        <p className="mt-2 text-sm text-sibs-secondary">{data.status==='VOID'?'Five activity violations were recorded. Your attempt is locked. Contact SiBS Recruitment.':data.status==='EXPIRED'?'This session has expired. Please contact SiBS Recruitment.':'Your CEFR responses are saved. Continue to Step 2 — Cognitive & Logic Abilities.'}</p>
        {['SUBMITTED','TIMED_OUT'].includes(data.status)?<button type="button" className={btn+' mt-6'} disabled={busy} onClick={()=>void continueToCsrFit()}>{busy?<Loader2 size={16} className="animate-spin"/>:<ArrowRight size={16}/>} {busy?'Preparing Step 2…':'Continue to Step 2'}</button>:data.status==='EXPIRED'?<Link to="/public-assessment" className={btn+' mt-6'}>Return to assessment portal</Link>:<CsrFitCompletionCloseButton status="VOID"/>}
      </section>:
      data.status==='NOT_STARTED'?<><CsrFitModuleJourney preview cefrStage="pending" showDetails compact/><section className="rounded-xl border border-sibs-border bg-white p-8 shadow-sm"><h2 className="text-xl font-extrabold">Welcome, {data.candidate.firstName}</h2><p className="mt-3 text-sm leading-6">You will complete two 50-item modules. Select one answer per question and click Next to save it. You cannot return to a saved question. Stay in fullscreen and work independently.</p><p className="mt-3 text-sm font-bold">{data.durationMs?`Time limit: ${data.durationMs/60000} minutes`:'Elapsed time is recorded. No fixed time limit has been configured.'}</p><p className="mt-2 text-xs text-sibs-muted">You may resume in the same browser before the session expires. Activity violations are recorded.</p><button type="button" disabled={busy} onClick={()=>void start()} className={btn+' mt-5'}>Enter fullscreen and begin CEFR <ArrowRight size={16}/></button></section></>:
      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="space-y-3 rounded-xl border border-sibs-border bg-white p-4">
          <div className="rounded-lg bg-sibs-surface p-3"><div className="flex items-center gap-2 text-xs font-bold text-sibs-muted"><Clock3 size={16}/>{data.deadlineAtMs?'Time remaining':'Elapsed time'}</div><p className="mt-2 text-2xl font-extrabold tabular-nums">{timeLabel(data.deadlineAtMs?Math.min(data.deadlineAtMs,data.expiresAtMs)-now:now-data.startedAtMs)}</p></div>
          <div className="text-sm font-extrabold">{data.answered} / {data.total} saved</div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-sibs-orange" style={{width:(data.answered/data.total*100)+'%'}}/></div>
          {data.modules.map(m=><div key={m.id} className={`rounded-lg border p-3 ${m.id===module?'border-sibs-orange bg-orange-50':'border-sibs-border'}`}><p className="text-[11px] font-bold text-sibs-muted">Module {m.id}</p><p className="mt-1 text-xs font-extrabold">{m.title}</p><p className="mt-2 text-xs">{m.answered}/50 saved</p></div>)}
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700" role="status">Activity violations: {data.violationCount}/{data.violationLimit}</div>
        </aside>
        <section className="min-h-[440px] rounded-xl border border-sibs-border bg-white p-6 shadow-sm">
          {data.question?<><p className="text-xs font-bold uppercase text-sibs-muted">Module {module} · {section?.title}</p><h2 className="mt-3 text-lg font-extrabold">Question {data.answered+1} of {data.total}</h2><p className="mt-5 text-base font-semibold leading-7">{data.question.stem}</p>
            <div className="mt-6 grid gap-3" role="group" aria-label="Response options">{data.question.options.map(option=><button key={option.key} type="button" disabled={busy||expired||protection.locked} aria-pressed={selected===option.key} onClick={()=>setSelected(option.key)} className={`flex items-start gap-4 rounded-lg border p-4 text-left text-sm ${selected===option.key?'border-sibs-navy bg-blue-50':'border-sibs-border hover:bg-sibs-surface'} disabled:opacity-60`}><span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-bold ${selected===option.key?'bg-sibs-navy text-white':'bg-white'}`}>{selected===option.key?<Check size={14}/>:option.key}</span><span className="leading-relaxed">{option.text}</span></button>)}</div>
            <div className="mt-6 flex justify-end"><button type="button" className={btn} disabled={!selected||busy||expired||protection.locked} onClick={()=>void commit('answer',{questionId:data.question.id,choice:selected})}>{busy?'Saving…':'Save and next'}<ArrowRight size={16}/></button></div></>:
          <div className="flex min-h-[350px] flex-col items-center justify-center text-center"><CheckCircle2 size={44} className="text-emerald-600"/><h2 className="mt-4 text-xl font-extrabold">All 100 answers saved</h2><p className="mt-2 text-sm text-sibs-muted">Submit your CEFR responses before continuing to Step 2.</p>{confirm?<div className="mt-4 flex gap-3"><button type="button" className="rounded-lg border border-sibs-border px-4 font-bold" onClick={()=>setConfirm(false)}>Cancel</button><button type="button" className={btn} disabled={busy||expired||protection.locked} onClick={()=>void commit('submit')}>{busy?'Submitting…':'Confirm submission'}</button></div>:<button type="button" disabled={busy||expired||protection.locked} className={btn+' mt-5'} onClick={()=>setConfirm(true)}>Submit CEFR</button>}</div>}
          {expired&&<p role="status" className="mt-4 rounded bg-amber-50 p-3 text-sm text-amber-800">Your assessment time has ended. Confirming your saved attempt with the server…</p>}
        </section>
      </div>}
    </div>
    <CsrFitExamProtectionOverlay protection={protection}/>
  </main>;
}
export default function PublicCefrAssessmentPage(){
  return <PublicAssessmentDesktopOnly assessmentName="SiBS CSR-Fit Assessment" assessmentDescription="The public assessment, including CEFR, requires a desktop or laptop computer."><PageContent/></PublicAssessmentDesktopOnly>;
}

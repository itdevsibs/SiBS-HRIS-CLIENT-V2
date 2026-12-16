import { useEffect, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Download, CheckCircle2, LoaderCircle } from "lucide-react";
import { loadOrientation, loadCandidateSession, submitOrientationCheckpoint, downloadCandidateDeck, downloadStaffDeck, orientationError } from "@/lib/axios/nhoOrientation";

const button="inline-flex items-center justify-center gap-2 rounded-xl border border-sibs-border bg-white px-4 py-2 text-xs font-bold text-sibs-navy disabled:opacity-40";
const primary="inline-flex items-center justify-center gap-2 rounded-xl bg-sibs-orange px-4 py-2 text-xs font-bold text-white disabled:opacity-40";
export function OrientationScore({attempt}){
  if(!attempt)return <p className="text-xs text-sibs-muted">No candidate quiz attempt has been recorded.</p>;
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-3"><span className={`rounded-lg px-3 py-2 text-xs font-bold ${attempt.passed===true?'bg-emerald-50 text-emerald-800':attempt.passed===false?'bg-rose-50 text-rose-800':'bg-sibs-surface text-sibs-navy'}`}>{attempt.status}</span><span className="text-sm font-bold text-sibs-navy">{attempt.score}/{attempt.total} correct{attempt.percentage!==null?` · ${attempt.percentage}%`:''}</span><span className="text-xs text-sibs-muted">Version {attempt.version} · Revision {attempt.versionId}</span></div>
    {attempt.stages?.length>0&&<div className="grid grid-cols-2 gap-2 md:grid-cols-4">{attempt.stages.map(s=><div key={s.stageId} className="rounded-lg border border-sibs-border bg-white p-3 text-xs"><span className="block font-bold text-sibs-navy">Part {s.stageId}</span><span>{s.score}/{s.total} correct</span></div>)}</div>}
  </div>;
}
function Slide({slide}){return <div className="min-h-[240px] rounded-xl border border-sibs-border bg-white p-6 sm:p-8"><p className="text-xs font-bold uppercase text-sibs-orange">{slide.kicker||'Orientation material'}</p><h2 className="mt-3 text-xl font-extrabold text-sibs-navy">{slide.title}</h2><p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-sibs-muted">{slide.body}</p></div>;}
export default function NHORecordedOrientation({token='',preview=false}){
  const [session,setSession]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0),[index,setIndex]=useState(0),[showQuiz,setShowQuiz]=useState(false),[answers,setAnswers]=useState({});
  useEffect(()=>{
    const controller=new AbortController();setLoading(true);setError('');setSession(null);setAnswers({});setShowQuiz(false);
    const request=preview?loadOrientation(controller.signal):loadCandidateSession(token,controller.signal);
    request.then(record=>{
      if(controller.signal.aborted)return;
      if(!record)throw new Error('No orientation deck has been published.');
      setSession(record);
      const stage=record.attempt?.nextStage||1;
      setIndex(stage>1?record.config.quizStages[stage-2]?.triggerAfterSlide||0:0);
    }).catch(e=>{if(!controller.signal.aborted)setError(orientationError(e));}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[token,preview,revision]);
  const cfg=session?.config;const attempt=session?.attempt;const complete=!!attempt?.completedAt;
  const stage=cfg?.quizStages?.find(s=>s.id===(attempt?.nextStage||1));
  const start=preview?0:(cfg?.quizStages?.[(stage?.id||1)-2]?.triggerAfterSlide||0);
  const end=preview?(cfg?.slides?.length||1):(stage?.triggerAfterSlide||1);
  const questions=cfg?.quizQuestions?.filter(q=>q.stageId===stage?.id)||[];
  const submit=async()=>{
    if(busy||!stage||questions.some(q=>!Number.isInteger(answers[q.id])))return;
    setBusy(true);setError('');
    try{const saved=await submitOrientationCheckpoint(token,stage.id,answers);setSession(s=>({...s,attempt:saved}));setIndex(cfg.quizStages[saved.nextStage-2]?.triggerAfterSlide||end);setAnswers({});setShowQuiz(false);}
    catch(e){setError(orientationError(e));}finally{setBusy(false);}
  };
  const download=async()=>{setBusy(true);setError('');try{if(preview)await downloadStaffDeck(cfg.deckFileName,session.id);else await downloadCandidateDeck(token);}catch(e){setError(orientationError(e));}finally{setBusy(false);}};
  return <main className="min-h-screen bg-sibs-canvas p-4 font-jakarta text-sibs-navy sm:p-8"><div className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-sm">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-sibs-orange bg-sibs-navy p-5 text-white sm:p-7"><div className="flex items-center gap-3"><BookOpen className="text-sibs-orange" size={28}/><div><h1 className="text-lg font-extrabold">SiBS Orientation &amp; Knowledge Check</h1><p className="mt-1 text-xs text-white/80">{preview?'Staff preview · no candidate scores recorded':'Candidate orientation · recorded checkpoints'}</p></div></div>{cfg&&<span className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold">{cfg.version}</span>}</header>
    <div className="space-y-5 p-5 sm:p-7">
      {loading&&<p role="status" className="flex items-center gap-2 text-sm"><LoaderCircle className="animate-spin"/> Loading orientation…</p>}
      {error&&<div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}{!session&&<button type="button" className="ml-3 underline" onClick={()=>setRevision(r=>r+1)}>Retry</button>}</div>}
      {cfg&&<><div className="flex flex-wrap items-center justify-between gap-3 text-xs"><p>Passing benchmark: <strong>{cfg.passingScorePct}%</strong>{!preview&&stage&&!complete?` · Part ${stage.id} of ${cfg.quizStages.length}`:''}</p>{session.hasFile&&<button type="button" className={button} disabled={busy} onClick={download}><Download size={15}/> Download presentation</button>}</div>
      {complete?<div className="rounded-xl border border-sibs-border bg-sibs-surface p-5 space-y-4"><h2 className="flex items-center gap-2 text-lg font-extrabold"><CheckCircle2 size={20}/> Knowledge check submitted</h2><OrientationScore attempt={attempt}/><p className="text-sm text-sibs-muted">{attempt.passed?'Your quiz result is saved. Contact Talent Acquisition for the next onboarding steps.':'Your result is saved. Contact Talent Acquisition to arrange a new attempt if appropriate.'}</p></div>:
      showQuiz&&!preview?<section className="space-y-4"><h2 className="text-lg font-extrabold">{stage.title}</h2><p className="text-xs text-sibs-muted">Answer all questions before submitting. Submitted checkpoints cannot be changed.</p>{questions.map(q=><fieldset key={q.id} disabled={busy} className="space-y-2 rounded-xl border border-sibs-border p-4"><legend className="px-2 text-sm font-bold">{q.question}</legend>{q.options.map((option,i)=><label key={i} className="flex cursor-pointer items-start gap-3 rounded-lg border border-sibs-border p-3 text-sm"><input className="mt-1 accent-sibs-navy" type="radio" name={`orientation-question-${q.id}`} checked={answers[q.id]===i} onChange={()=>setAnswers(a=>({...a,[q.id]:i}))}/><span>{option}</span></label>)}</fieldset>)}<div className="flex justify-between gap-3"><button type="button" className={button} disabled={busy} onClick={()=>setShowQuiz(false)}><ChevronLeft size={15}/> Review slides</button><button type="button" className={primary} disabled={busy||questions.some(q=>!Number.isInteger(answers[q.id]))} onClick={submit}>{busy?'Submitting…':'Submit checkpoint'}</button></div></section>:
      <><Slide slide={cfg.slides[Math.min(index,cfg.slides.length-1)]}/><div className="flex flex-wrap items-center justify-between gap-2"><button type="button" className={button} disabled={index<=start||busy} onClick={()=>setIndex(i=>i-1)}><ChevronLeft size={15}/> Previous</button><span className="text-xs font-bold">Slide {Math.min(index+1,cfg.slides.length)} of {cfg.slides.length}</span>{index+1<end?<button type="button" className={primary} onClick={()=>setIndex(i=>i+1)}>Next <ChevronRight size={15}/></button>:!preview?<button type="button" className={primary} onClick={()=>setShowQuiz(true)}>Take checkpoint <ChevronRight size={15}/></button>:<span className="text-xs text-sibs-muted">End of deck</span>}</div></>}
      {preview&&<div className="rounded-xl border border-sibs-border p-4 space-y-3"><h3 className="font-bold">Published quiz checkpoints (preview only)</h3>{cfg.quizStages.map(s=><details key={s.id} className="rounded-lg border border-sibs-border p-3"><summary className="cursor-pointer text-sm font-bold">{s.title} · after slide {s.triggerAfterSlide}</summary>{cfg.quizQuestions.filter(q=>q.stageId===s.id).map(q=><div key={q.id} className="mt-3 text-xs"><p className="font-semibold">{q.question}</p><ul className="list-disc pl-5 mt-1">{q.options.map((o,i)=><li key={i}>{o}</li>)}</ul></div>)}</details>)}</div>}
      {!preview&&!complete&&attempt&&<OrientationScore attempt={attempt}/>}</>}
    </div></div></main>;
}

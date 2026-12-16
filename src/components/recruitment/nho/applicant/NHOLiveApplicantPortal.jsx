import { formatNhoDate } from "@/components/recruitment/nho/nhoDateDisplay";
import SelectDropdown from "@/components/ui/SelectDropdown";
import React, { useMemo, useState, useEffect } from "react";
import { CheckCircle, Eye, FileText, ChevronRight, ChevronLeft, UserRound, Lock, BookOpen, Upload, ShieldCheck, KeyRound } from "lucide-react";
import { NhoRequirementFileViewer } from "../../../modals/candidatePipeline/NhoUploadModal";

// The same official categories used by candidate-pipeline.js and NhoUploadModal.
// Keep uploaded categories independent of physical verification and agreements.
import { loadOrientation, loadCandidateOrientation, issueOrientationAccess, revokeOrientationAccess, downloadStaffDeck, orientationError, candidateOrientationLink } from "@/lib/axios/nhoOrientation";
import { OrientationScore } from "./NHORecordedOrientation";
import { useUser } from "@/services/context/UserContext";

const GROUPS = [
  { title: "Mandatory pre-employment documents", tab: "majors", items: [
    ["Medical Records", "Medical Records / Fit to Work Certificate"],
    ["NBI Clearance", "NBI Clearance (Original / Valid)"],
    ["Birth Certificate", "PSA Birth Certificate"],
    ["Valid ID", "Valid Government ID"],
  ] },
  { title: "Other Requirements", tab: "requirements", items: [
    ["Transcript of Records and/or Diploma"],
    ["ID picture (2 pcs passport size)"],
    ["Urinalysis, Fecalysis, Pregnancy Test, Drug Test, Chest X-ray"],
    ["TIN Verification Slip"],
    ["SSS E1 Form"],
    ["PhilHealth MDR"],
    ["Pag-IBIG MDF"],
    ["Vaccination Card"],
  ] },
  { title: "Previous Employment", tab: "requirements", items: [
    ["BIR 2316 Form"],
    ["Employment Certificate"],
  ] },
];
const AGREEMENTS = [
  "Acceptance to Company Policy",
  "Memo 01.2022 and Training Bond (NHO)",
  "New NDA (Non-Disclosure Agreement)",
];
const clean = (value) => String(value ?? "").trim();
const key = (value) => clean(value).toLowerCase().replace(/\s+/g, " ");
const idOf = (candidate) => clean(candidate?.dbId || candidate?.id);
function scheduleLabel(schedule = {}) {
  const date = clean(schedule.startDate || schedule.start_date || schedule.date);
  const time = clean(schedule.startTime || schedule.start_time || schedule.time);
  if (!date) return "Not scheduled";
  return /^\d{2}:\d{2}(:\d{2})?$/.test(time) ? formatNhoDate(`${date} ${time}`) : formatNhoDate(date);
}
const fileName = (file) => clean(file.savedFileName || file.saved_file_name || file.filename || file.fileName || file.name || file.originalName) || "Uploaded document";

export function buildLiveRequirementGroups(files) {
  const known = Array.isArray(files);
  return GROUPS.map((group) => ({
    ...group,
    known,
    items: group.items.map(([requirement, label]) => {
      const matching = known ? files.filter((file) => file && typeof file === "object" && key(file.requirement) === key(requirement)) : [];
      return { requirement, label: label || requirement, files: matching, uploaded: known ? matching.length > 0 : null };
    }),
  }));
}


const panelClass = "relative overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs";
const btn = "inline-flex items-center justify-center gap-2 rounded-lg border border-sibs-border bg-white px-3.5 py-2 text-xs font-bold text-sibs-navy hover:border-sibs-orange focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange";
const primary = "inline-flex items-center justify-center gap-2 rounded-xl bg-sibs-orange px-5 py-3 text-xs font-bold text-white hover:bg-sibs-button-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sibs-orange";
function Panel({ title, description, summary, children, accent = true, action }) {
  return <section className={panelClass}>
    {accent && <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-sibs-navy via-sibs-tertiary-2 to-sibs-orange"/>}
    <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-5 sm:px-6">
      <div className="min-w-0">
        <h2 className="text-[15px] font-extrabold text-sibs-navy">{title}</h2>
        {description && <p className="mt-1 text-xs leading-relaxed text-sibs-muted">{description}</p>}
        {summary && <p className="mt-3 text-[11px] font-bold text-sibs-muted">{summary}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>;
}
function UploadRows({ group, onReview, candidateId, compact = false }) {
  const [expanded, setExpanded] = useState(null);
  const [viewRequirement, setViewRequirement] = useState(null);
  const viewing = group.items.find(item => item.requirement === viewRequirement);
  return <div className="divide-y divide-sibs-border">
    {group.items.map((item, index) => {
      const open = expanded === item.requirement;
      const status = item.uploaded ? "Uploaded" : item.uploaded === false ? "Not Submitted" : "Unavailable";
      return <div key={item.requirement} className={`px-5 ${compact ? "py-3" : "py-4"} sm:px-6`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <button type="button" aria-expanded={open} onClick={() => setExpanded(open ? null : item.requirement)} className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange">
            {!compact && <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${item.uploaded ? "bg-emerald-50 text-emerald-700" : "bg-sibs-surface text-sibs-muted"}`}>{item.uploaded ? <CheckCircle size={17}/> : index+1}</span>}
            <span className="min-w-0 space-y-1">
              <span className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-sibs-navy">{item.label}{compact && <span className={`rounded px-2 py-0.5 text-[10px] ${item.uploaded ? "bg-emerald-50 text-emerald-700" : "bg-sibs-surface text-sibs-muted"}`}>{status}</span>}</span>
              {!compact && <span className={`block text-[11px] font-bold ${item.uploaded ? "text-emerald-700" : "text-sibs-muted"}`}>{status}</span>}
              {item.files.length ? item.files.map((file, i) => <span key={`${fileName(file)}-${i}`} className="block break-all text-[11px] text-sibs-muted">{fileName(file)}</span>) : <span className="block text-[11px] text-sibs-muted">{item.uploaded === false ? "No file has been submitted yet." : "Upload records unavailable."}</span>}
            </span>
            <ChevronRight size={15} className={`mt-1.5 shrink-0 text-sibs-muted transition-transform ${open ? "rotate-90" : ""}`}/>
          </button>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {item.uploaded && <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-700"><CheckCircle size={14}/> Uploaded</span>}
            <button type="button" onClick={() => item.uploaded ? setViewRequirement(item.requirement) : onReview()} className={btn}>{item.uploaded ? <Eye size={14}/> : <Upload size={14}/>} {item.uploaded ? "View File" : "Open requirements"}</button>
          </div>
        </div>
        {open && <div className={`${compact ? "" : "ml-11"} mt-3 space-y-1.5 rounded-xl bg-sibs-surface px-4 py-3 text-xs leading-relaxed text-sibs-muted`}>
          <p>{item.uploaded ? `${item.files.length} ${item.files.length === 1 ? "file" : "files"} recorded. Physical clearance is not verified.` : item.uploaded === false ? "Use the candidate record to manage requirement submissions." : "Refresh to retrieve the upload records."}</p>
          {item.files.map((file, i) => <p key={i} className="break-all">{fileName(file)}{file.uploadedAt || file.uploaded_at ? ` · ${formatNhoDate(file.uploadedAt || file.uploaded_at)}` : ""}</p>)}
        </div>}
      </div>;
    })}
    {viewing?.files.length > 0 && <NhoRequirementFileViewer key={viewing.requirement} candidateId={candidateId} files={viewing.files} onClose={() => setViewRequirement(null)}/>}
  </div>;
}
function InfoGrid({ items }) {
  return <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3 sm:px-6">
    {items.map(([label, value]) => <div key={label} className="min-w-0 rounded-xl border border-sibs-border bg-sibs-surface p-3">
      <p className="text-[10px] font-extrabold uppercase tracking-wide text-sibs-muted">{label}</p>
      <p className="mt-1 break-words text-xs font-bold text-sibs-navy">{clean(value) || "Not recorded"}</p>
    </div>)}
  </div>;
}
function Overview({ candidate, groups, onTabChange }) {
  const missing = (tab) => {
    const relevant = groups.filter((g) => g.tab === tab);
    return relevant.every((g) => g.known) ? relevant.flatMap((g) => g.items).filter((i) => i.uploaded === false).length : null;
  };
  const major = missing("majors"), other = missing("requirements");
  const tasks = [
    ["majors", "Major document requirements", major === null ? "Upload status unavailable" : `${4-major} of 4 uploaded`],
    ["orientation", "Orientation & knowledge check quiz", "Not verified"],
    ["agreements", "Essential employment agreements", "Not verified"],
    ["requirements", "Additional documents", other === null ? "Upload status unavailable" : `${10-other} of 10 uploaded`],
  ];
  const next = major !== 0 ? tasks[0] : other !== 0 ? tasks[3] : tasks[1];
  const schedule = candidate.nhoSchedule || {};
  return <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
    <section className={`${panelClass} p-6 sm:p-7`}>
      <div className="absolute inset-x-0 top-0 h-[3px] bg-sibs-orange"/>
      <p className="text-[11px] font-extrabold uppercase tracking-widest text-sibs-orange">Your next action</p>
      <h2 className="mt-3 text-xl font-extrabold text-sibs-navy">{next[1]}</h2>
      <p className="mt-2 max-w-xl text-xs leading-relaxed text-sibs-muted">{next[0] === "orientation" ? "All recorded requirement categories have at least one upload. Orientation, agreement completion and document clearance still need live verification." : "Review outstanding uploads for the selected candidate. Uploaded documents still require Talent Acquisition verification."}</p>
      <div className="mt-5 flex flex-wrap items-center gap-3"><button type="button" className={primary} onClick={() => onTabChange(next[0])}>{next[0] === "orientation" ? "Review orientation" : "Open requirements"}<ChevronRight size={15}/></button><span className="text-xs font-semibold text-sibs-muted">{next[2]}</span></div>
      <div className="mt-6 border-t border-sibs-border pt-4 text-xs text-sibs-muted"><span className="font-bold text-sibs-navy">{candidate.name || candidate.candidateName}</span><p className="mt-1">{[candidate.roleTitle, candidate.account].filter(Boolean).join(" · ")}</p></div>
    </section>
    <div className="space-y-4">
      <section className={`${panelClass} p-5`}>
        <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-sibs-navy via-sibs-tertiary-2 to-sibs-orange"/>
        <h3 className="text-sm font-extrabold text-sibs-navy">Important information</h3>
        <dl className="mt-4 divide-y divide-sibs-border text-xs">
          {[
            ["NHO attendance","Not verified"],["NHO schedule",scheduleLabel(schedule)],
            ["Schedule response",schedule.responseStatus || schedule.response_status || "Not recorded"],
            ["Additional document deadline","Awaiting physical NHO verification"],
            ["Pending additional uploads",other === null ? "Unavailable" : other],
          ].map(([label,value]) => <div key={label} className="flex items-start justify-between gap-3 py-2.5 first:pt-0"><dt className="text-sibs-muted">{label}</dt><dd className="text-right font-bold text-sibs-navy">{value}</dd></div>)}
        </dl>
      </section>
      <section className={`${panelClass} p-5`}>
        <h3 className="text-sm font-extrabold text-sibs-navy">Already completed</h3>
        <p className="mt-2 text-xs text-sibs-muted">No verified milestones are available from the live source.</p>
        <div className="mt-3 space-y-2">{tasks.map(([tab,label,status]) => <button key={tab} type="button" onClick={() => onTabChange(tab)} className="flex w-full items-center gap-2 rounded-lg py-1 text-left text-xs font-semibold text-sibs-muted hover:text-sibs-navy"><FileText size={15} className="shrink-0"/><span className="flex-1">{label}<span className="block text-[10px] font-normal">{status}</span></span><ChevronRight size={14}/></button>)}</div>
      </section>
    </div>
  </div>;
}
function Orientation({ candidate }) {
  const candidateId = idOf(candidate);
  const {user} = useUser() || {};
  const canManage = [1,2,3,7].includes(Number(user?.adminAccess ?? user?.admin_access));
  const [published,setPublished]=useState(null),[attempt,setAttempt]=useState(null),[slideIndex,setSlideIndex]=useState(null);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[loadError,setLoadError]=useState(''),[link,setLink]=useState(''),[copied,setCopied]=useState(false),[revision,setRevision]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();setLoading(true);setLoadError('');setSlideIndex(null);
    Promise.all([loadOrientation(controller.signal),loadCandidateOrientation(candidateId,controller.signal)]).then(([deck,result])=>{
      if(!controller.signal.aborted){setPublished(deck);setAttempt(result);}
    }).catch(e=>{if(!controller.signal.aborted)setLoadError(orientationError(e));}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[candidateId,revision]);
  useEffect(()=>{if(candidate.orientationResult!==undefined)setAttempt(candidate.orientationResult);},[candidate.orientationResult]);
  const cfg=published?.config;const slides=cfg?.slides||[];const slide=slideIndex===null?null:slides[slideIndex];
  const hasActiveAttempt=attempt && ['Not Started','In Progress'].includes(attempt.status);
  const passedCurrent=attempt?.passed===true && attempt.versionId===published?.id;
  const issue=async()=>{
    const replace=!!hasActiveAttempt;
    if(replace&&!window.confirm('Replace the current access link? Unfinished progress will be reset and the old link will stop working.'))return;
    setBusy(true);setError('');setCopied(false);setLink('');
    try{candidateOrientationLink('');const result=await issueOrientationAccess(candidateId,replace);setAttempt(result.attempt);setLink(candidateOrientationLink(result.token));window.dispatchEvent(new Event('nho-orientation-results-updated'));}
    catch(e){setError(orientationError(e));}finally{setBusy(false);}
  };
  const revoke=async()=>{
    if(!window.confirm('Revoke this candidate’s unfinished orientation access?'))return;
    setBusy(true);setError('');try{setAttempt(await revokeOrientationAccess(candidateId));setLink('');window.dispatchEvent(new Event('nho-orientation-results-updated'));}catch(e){setError(orientationError(e));}finally{setBusy(false);}
  };
  return <section className={panelClass}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-sibs-orange bg-sibs-navy px-5 py-5 text-white"><div className="flex items-center gap-3"><span className="rounded-xl bg-white/10 p-3"><BookOpen size={20} className="text-sibs-orange"/></span><div><h2 className="text-sm font-extrabold">Interactive SiBS Orientation &amp; Interspersed Quizzes</h2><p className="mt-1 text-xs text-white/80">Published material and recorded candidate checkpoint results</p></div></div><span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold">{loading?'Loading…':attempt?.status||'No recorded attempt'}</span></div>
    <div className="space-y-5 p-6 sm:p-8">
      {loading?<p role="status" className="text-xs text-sibs-muted">Loading orientation deck and results…</p>:loadError?<div role="alert" className="text-sm text-rose-700">{loadError} <button className="underline font-bold" type="button" onClick={()=>setRevision(r=>r+1)}>Retry</button></div>:<>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-extrabold text-sibs-navy">Published orientation deck</h3><p className="mt-1 text-xs text-sibs-muted">{cfg?`Version ${cfg.version} · Revision ${published.id} · ${cfg.passingScorePct}% benchmark`:'No orientation deck has been published. Configure it in Recruitment Settings.'}</p></div><div className="flex flex-wrap gap-2">{published?.hasFile&&<button type="button" className={btn} onClick={()=>downloadStaffDeck(cfg.deckFileName,published.id).catch(e=>setError(orientationError(e)))}>Download deck</button>}<button type="button" disabled={!slides.length} onClick={()=>setSlideIndex(slide?null:0)} className={`${btn} disabled:opacity-50`}>{slide?'Close slide deck':'Review Slide Deck'}</button></div></div>
      {slide&&<div className="rounded-xl border border-sibs-border bg-sibs-surface p-5"><p className="text-xs font-bold text-sibs-orange">{slide.kicker}</p><h4 className="mt-2 text-lg font-extrabold text-sibs-navy">{slide.title}</h4><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-sibs-muted">{slide.body}</p><div className="mt-5 flex items-center justify-between gap-2"><button type="button" className={`${btn} disabled:opacity-40`} disabled={slideIndex===0} onClick={()=>setSlideIndex(i=>i-1)}><ChevronLeft size={14}/> Previous</button><span className="text-xs font-bold">{slideIndex+1} / {slides.length}</span><button type="button" className={`${btn} disabled:opacity-40`} disabled={slideIndex===slides.length-1} onClick={()=>setSlideIndex(i=>i+1)}>Next <ChevronRight size={14}/></button></div></div>}
      <div className="rounded-xl border border-sibs-border bg-sibs-surface p-5 space-y-3"><div className="flex items-center justify-between gap-3"><h4 className="text-sm font-extrabold text-sibs-navy">Recorded quiz results</h4><button type="button" className={btn} disabled={busy} onClick={()=>setRevision(r=>r+1)}>Refresh</button></div><OrientationScore attempt={attempt}/>{attempt?.completedAt&&<p className="text-xs text-sibs-muted">Completed: {formatSystemDateTime(attempt.completedAt)}</p>}<p className="text-xs text-sibs-muted">Quiz results do not verify attendance, document clearance, or signed agreements.</p></div>
      {canManage&&<div className="rounded-xl border border-sibs-border p-5 space-y-3"><h4 className="flex items-center gap-2 text-sm font-bold text-sibs-navy"><KeyRound size={16}/> Candidate orientation access</h4><p className="text-xs text-sibs-muted">Generate a private 24-hour link for this candidate. Share it only with the intended candidate. The link is tied to the published version; it allows resuming until expiration or revocation.</p><div className="flex flex-wrap gap-2"><button type="button" className={`${btn} disabled:opacity-40`} disabled={busy||!published||passedCurrent} onClick={issue}>{busy?'Processing…':hasActiveAttempt?'Replace access link':attempt?'Create new attempt':'Generate access link'}</button>{hasActiveAttempt&&<button type="button" className={`${btn} text-rose-700 disabled:opacity-40`} disabled={busy} onClick={revoke}>Revoke access</button>}</div>{link&&<div className="rounded-xl bg-sibs-surface p-3 space-y-2"><label className="text-xs font-bold text-sibs-navy" htmlFor="candidate-orientation-link">Private candidate link · copy before leaving</label><div className="flex flex-wrap gap-2"><input id="candidate-orientation-link" readOnly value={link} onFocus={e=>e.target.select()} className="min-w-0 flex-1 rounded-lg border border-sibs-border px-3 py-2 text-xs"/><button type="button" className={btn} onClick={async()=>{try{await navigator.clipboard.writeText(link);setCopied(true);}catch{setError('Select and copy the link manually.');}}}>{copied?'Copied':'Copy link'}</button></div><p className="text-[11px] text-sibs-muted">Expires: {formatSystemDateTime(attempt?.expiresAt)}</p></div>}{passedCurrent&&<p className="text-xs text-emerald-700 font-bold">Candidate already passed the active version.</p>}</div>}
      </>}
      {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
    </div></section>;
}
function Agreements() {
  const [expanded,setExpanded] = useState(null);
  return <Panel title="Essential employment agreements" description="Talent Acquisition must verify signed agreements before IT endorsement." summary="Verification unavailable">
    <div className="divide-y divide-sibs-border border-t border-sibs-border">{AGREEMENTS.map((name,index) => <div key={name} className="px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><button type="button" aria-expanded={expanded===name} onClick={() => setExpanded(expanded===name ? null : name)} className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sibs-surface text-xs font-extrabold text-sibs-muted">{index+1}</span><span className="min-w-0"><span className="block text-[13px] font-bold text-sibs-navy">{name}</span><span className="mt-1 block text-[11px] text-sibs-muted">Signature record unavailable</span></span><ChevronRight size={15} className={`mt-2 shrink-0 text-sibs-muted ${expanded===name ? "rotate-90" : ""}`}/></button><span className="rounded-lg border border-sibs-border bg-sibs-surface px-3 py-2 text-[11px] font-bold text-sibs-muted">Not verified</span></div>
      {expanded===name && <p className="ml-11 mt-3 rounded-xl bg-sibs-surface p-3 text-xs text-sibs-muted">Live agreement signing and document verification are not connected. No sample signatures are associated with this candidate.</p>}
    </div>)}</div>
  </Panel>;
}
function TemporaryAccess({onOpenPreview}) {
  return <Panel title="Temporary Account & Authentication Lifecycle" description="Temporary access is not connected to live candidate authentication. The original simulation is available separately." accent={false}>
    <div className="grid gap-4 border-t border-sibs-border p-5 sm:grid-cols-2 xl:grid-cols-4">
      {[
        ["1. One-Time Retrieval Link","24-hour one-time retrieval link after recorded Show attendance."],
        ["2. First-Login Password Change","Temporary password must be replaced with a secure personal password."],
        ["3. Corporate SSO Transition","Regular HRIS access replaces temporary access after provisioning."],
        ["Access Parameters","Token, expiration and recovery status are unavailable from the live source."],
      ].map(([title,desc]) => <div key={title} className="rounded-xl border border-sibs-border bg-sibs-surface p-4"><h3 className="text-xs font-extrabold text-sibs-navy">{title}</h3><p className="mt-2 text-xs leading-relaxed text-sibs-muted">{desc}</p><span className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-bold text-sibs-muted"><Lock size={14}/> Not connected</span></div>)}
      <div className="rounded-xl border border-sibs-border bg-sibs-surface p-4 sm:col-span-2 xl:col-span-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-extrabold text-sibs-navy">Current Temporary Access State</p><p className="mt-1 text-xs text-sibs-muted">Unavailable · No credentials generated or displayed.</p></div><button type="button" onClick={onOpenPreview} className={btn}><KeyRound size={15}/> Open isolated workflow demo</button></div>
    </div>
  </Panel>;
}
export default function NHOLiveApplicantPortal({ candidates, selectedId, onSelect, tab, onTabChange, onReviewCandidate, onOpenPreview, loading, error }) {
  const candidate = candidates.find((row) => idOf(row) === selectedId) || (!selectedId && candidates.length === 1 ? candidates[0] : null);
  const groups = useMemo(() => buildLiveRequirementGroups(candidate?.nhoFiles), [candidate?.nhoFiles]);
  const review = () => { if (candidate) onReviewCandidate(candidate); };
  return <div className="space-y-4 font-jakarta">
    <section className="rounded-xl border border-sibs-border bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex items-center gap-2 text-xs font-extrabold text-sibs-navy"><UserRound size={15}/> Select NHO Candidate</div>
          <div className="w-full max-w-xl">
            <SelectDropdown
              label="Select NHO Candidate"
              hideLabel
              value={candidate ? idOf(candidate) : ""}
              options={candidates.map((row) => ({ value: idOf(row), label: `${row.name || row.candidateName} — ${row.candidateId || idOf(row)}` }))}
              onChange={onSelect}
              clearable={candidates.length !== 1}
              placeholder="Select candidate"
              searchable
              searchPlaceholder="Search by candidate name or ID..."
              emptyMessage="No matching candidates found."
              disabled={Boolean(error) || !candidates.length}
            />
          </div>
          <p className="mt-2 text-[11px] text-sibs-muted">Internal staff view · Live Candidate Pipeline records. Uploads are not automatically verified.</p>
        </div>
        {candidate && <button type="button" onClick={review} className={btn}>Open Candidate Record <ChevronRight size={14}/></button>}
      </div>
    </section>
    {error ? <Panel title="Candidate records unavailable" description="Retry loading the live NHO cohort before reviewing requirements."/> :
     !candidate ? <Panel title={loading ? "Loading NHO candidates…" : candidates.length ? "Select a candidate to continue" : "No active NHO candidates"} description="The selected candidate's actual records will appear in the corresponding tabs."/> :
     <React.Fragment key={idOf(candidate)}>
      {tab === "overview" && <Overview candidate={candidate} groups={groups} onTabChange={onTabChange}/>}
      {tab === "majors" && <Panel title="Mandatory pre-employment documents" description="Submit each document individually. Talent Acquisition reviews uploaded files before IT endorsement." summary={groups[0].known ? `${groups[0].items.filter(i => i.uploaded).length} of 4 uploaded · Physical clearance not verified` : "Upload status unavailable"}><div className="border-t border-sibs-border"><UploadRows group={groups[0]} onReview={review} candidateId={idOf(candidate)}/></div></Panel>}
      {tab === "requirements" && <div className="space-y-4">
        <Panel title="Other Pre-Employment Requirements & NHO Templates" description="The original workflow uses a 14-calendar-day window after physical NHO clearance. Live clearance and deadlines are not yet verified." accent={false} action={<div className="text-right text-xs"><p className="text-[10px] font-bold uppercase text-sibs-muted">Deadline</p><p className="font-bold text-sibs-navy">Not verified</p></div>}/>
        {groups.filter(g => g.tab === "requirements").map(group => <Panel key={group.title} title={group.title} summary={group.known ? `${group.items.filter(i => i.uploaded).length} of ${group.items.length} uploaded` : "Upload status unavailable"} accent={false}><div className="border-t border-sibs-border"><UploadRows group={group} onReview={review} candidateId={idOf(candidate)} compact/></div></Panel>)}
      </div>}
      {tab === "orientation" && <Orientation candidate={candidate}/>}
      {tab === "agreements" && <Agreements/>}
      {tab === "profile" && <Panel title="Candidate Personal Information" description="Read-only information from the linked Candidate Pipeline record." accent={false}>
        <InfoGrid items={[["Legal Name",candidate.name || candidate.candidateName],["Applicant ID",candidate.candidateId],["Official Position",candidate.roleTitle],["Department & Account",[candidate.department || candidate.departmentName,candidate.account].filter(Boolean).join(" — ")],["Work Location",candidate.applyingLocation],["Kronos ID","Not verified"],["Email",candidate.email],["Contact Number",candidate.phone || candidate.contactNumber]]}/>
      </Panel>}
      {tab === "login-sim" && <TemporaryAccess onOpenPreview={onOpenPreview}/>}
    </React.Fragment>}
  </div>;
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Header from "@/components/layout/Header";
import SiBSDataLoader from "@/components/ui/SiBSDataLoader";
import { NHOContext, NHOProvider } from "@/components/recruitment/nho/NHOContext";
import NHORoleHeader from "@/components/recruitment/nho/NHORoleHeader";
import NHOLiveApplicantPortal from "@/components/recruitment/nho/applicant/NHOLiveApplicantPortal";
import NHOTADashboard from "@/components/recruitment/nho/ta/NHOTADashboard";
import NHOAttendanceView from "@/components/recruitment/nho/ta/NHOAttendanceView";
import NHOHandoffsView from "@/components/recruitment/nho/ta/NHOHandoffsView";
import { useHrisModuleNavigation } from "@/lib/utils/journey/hrisRoleAdapter";
import api from "@/lib/axios/api-template";
import { loadOrientationResults } from "@/lib/axios/nhoOrientation";
import { socket } from "@/lib/axios/socket";
import { formatNhoDate } from "@/components/recruitment/nho/nhoDateDisplay";
import { useCandidatePipeline } from "@/services/context/CandidatePipelineContext";

const OriginalNHO = React.lazy(() => import("@/components/recruitment/nho/NHOMainModule"));
const CandidatePipelineModal = React.lazy(() => import("@/components/modals/candidatePipeline/CandidatePipelineModal"));
const DropOffModal = React.lazy(() => import("@/components/modals/candidatePipeline/DropOffModal"));
const clean = (value) => String(value ?? "").trim();
const rowId = (candidate) => clean(candidate?.dbId || candidate?.id);
const NHO_COHORT_STAGES = new Set([
  "for nho",
  "for onboarding - incomplete requirements",
  "incomplete requirements",
  "for onboarding incomplete requirements",
  "for_onboarding_incomplete_requirements",
]);
const isInNhoCohort = (candidate) => NHO_COHORT_STAGES.has(clean(candidate?.currentStage || candidate?.stage).toLowerCase());

function manilaDate(value) {
  const input = clean(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) return input;
  if (!input) return "";
  // SQL wall-clock timestamps are already in Manila time. Convert explicitly zoned instants only.
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(input) && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(input)) return input.slice(0, 10);
  const date = new Date(input);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value).join("-");
}

function getSchedule(candidate) {
  const schedule = candidate.nhoSchedule || {};
  const date = clean(schedule.startDate || schedule.start_date || schedule.date);
  const time = clean(schedule.startTime || schedule.start_time || schedule.time);
  const response = clean(schedule.responseStatus || schedule.response_status);
  const reschedule = clean(schedule.rescheduleApprovalStatus || schedule.reschedule_approval_status);
  const responseKey = response.toLowerCase();
  const pendingReschedule = ["pending", "pending approval", "for review"].includes(reschedule.toLowerCase());
  return {
    date,
    dateLabel: date ? (/^\d{2}:\d{2}(:\d{2})?$/.test(time) ? formatNhoDate(`${date} ${time}`) : formatNhoDate(date)) : "Not scheduled",
    response: pendingReschedule ? "Reschedule awaiting approval" : response || "Not recorded",
    confirmed: Boolean(date) && !pendingReschedule && (
      ["accepted", "confirmed"].includes(responseKey) ||
      (responseKey === "rescheduled" && reschedule.toLowerCase() === "accepted")
    ),
    majorProgress: candidate.majorNhoUploadProgress,
  };
}

function normalizeUploadProgress(progress) {
  if (!progress || !Number.isInteger(progress.completed) || !Number.isInteger(progress.total) ||
      progress.total <= 0 || progress.completed < 0 || progress.completed > progress.total) return null;
  return progress;
}

function toLiveApplicant(candidate) {
    const schedule = getSchedule(candidate);
    return {
      id: rowId(candidate),
      fullName: clean(candidate.name || candidate.candidateName) || "—",
      applicantNumber: clean(candidate.candidateId || candidate.candidateApplicationId) || "—",
      position: clean(candidate.roleTitle) || "—",
      account: clean(candidate.account) || "—",
      cluster: "",
      scheduleLabel: schedule.dateLabel,
      scheduleResponse: schedule.response,
      pipelineStage: clean(candidate.currentStage || candidate.stage).toLowerCase() === "for nho" ? "For NHO" : "Incomplete Requirements",
      scheduledNhoDate: manilaDate(schedule.date),
      invitationSentDate: manilaDate(candidate.nhoSchedule?.emailSentAt || candidate.nhoSchedule?.sentAt),
      majorUploadProgress: normalizeUploadProgress(schedule.majorProgress),
      overallUploadProgress: normalizeUploadProgress(candidate.nhoUploadProgress),
      majorRequirements: Array.isArray(candidate.majorNhoRequirements) ? candidate.majorNhoRequirements : [],
      // Never convert an uploaded file, accepted schedule, or missing source to a verified milestone.
      attendance: "Not verified", documents: [], physicalClearance: "Not verified",
      orientationStatus: candidate.orientationResult?.status === "Passed" ? "Completed" : candidate.orientationResult?.status || (candidate.orientationResultsAvailable ? "Not Started" : "Not verified"),
      orientationQuizScore: candidate.orientationResult?.score, orientationQuizTotal: candidate.orientationResult?.total, orientationQuizPercentage: candidate.orientationResult?.percentage,
      orientationResult: candidate.orientationResult, itEndorsed: false, itRequestStatus: "Not verified",
      handoffStatus: "Not Ready", officialKronosId: "",
    };
}

// Read both active NHO stages with full pagination. Reject a partial/changed cohort instead
// of silently reporting an incomplete count. The next refresh reconciles mutations.
async function fetchNhoCandidates(signal) {
  const rows = new Map();
  let expectedTotal = null;
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page += 1) {
    const { data: result } = await api.get("/api/candidate-pipeline/nho-management", {
      params: { page }, withCredentials: true, signal,
    });
    const pagination = result?.pagination;
    if (!result?.success || !Array.isArray(result.data) || !pagination ||
        !Number.isSafeInteger(pagination.total) || pagination.total < 0 ||
        !Number.isSafeInteger(pagination.totalPages) || pagination.totalPages < 1 || pagination.page !== page) {
      throw new Error(result?.message || "NHO candidate coverage could not be verified.");
    }
    if (expectedTotal !== null && (expectedTotal !== pagination.total || totalPages !== pagination.totalPages)) {
      throw new Error("The NHO cohort changed during retrieval. Please refresh to reconcile the latest records.");
    }
    expectedTotal = pagination.total;
    totalPages = pagination.totalPages;
    for (const candidate of result.data) {
      const id = rowId(candidate);
      if (!/^\d+$/.test(id) || !isInNhoCohort(candidate) || rows.has(id)) {
        throw new Error("NHO candidate coverage changed during retrieval. Please refresh.");
      }
      rows.set(id, candidate);
    }
  }
  if (rows.size !== expectedTotal) throw new Error("The NHO cohort is incomplete. Please refresh.");
  return [...rows.values()];
}

export default function NewHireOrientationPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user, selectedCandidate, setSelectedCandidate,
    dropOffCandidate, setDropOffCandidate, dropOffForm, setDropOffForm,
    handleOpenDropOffModal, handleCloseDropOffModal, handleSubmitDropOff,
  } = useCandidatePipeline();
  const sessionKey = [user?.sibsId || user?.sibs_id || user?.id || user?.gy_emp_code || user?.username, user?.adminAccess ?? user?.admin_access, user?.role].map(clean).join("|");
  const [rows, setRows] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [linkMessage, setLinkMessage] = useState("");
  const [role, setRole] = useState("TA");
  const [tabs, setTabs] = useState({ TA: "dashboard", Applicant: "overview", IT: "queue", WFM: "queue", HR: "handoffs" });
  const [selectedApplicantId, setSelectedApplicantId] = useState("");
  const [preview, setPreview] = useState(false);
  const switchModule = useHrisModuleNavigation();
  const [openedId, setOpenedId] = useState("");
  const refreshRef = useRef(null);
  const consumedLink = useRef("");

  useEffect(() => {
    setRows(null);
    setError("");
    setLinkMessage("");
    setOpenedId("");
    setPreview(false);
    setRole("TA");
    setSelectedApplicantId("");
    consumedLink.current = "";
    let disposed = false;
    let inFlight = false;
    let pending = false;
    let controller;
    let eventTimer;
    const refresh = async () => {
      if (disposed) return;
      if (inFlight) { pending = true; return; }
      inFlight = true;
      controller = new AbortController();
      setLoading(true);
      try {
        const [result, orientationResults] = await Promise.all([
          fetchNhoCandidates(controller.signal),
          loadOrientationResults(controller.signal).catch(() => null),
        ]);
        if (!disposed) { setRows(result.map(row => ({...row, orientationResultsAvailable: orientationResults !== null, orientationResult: orientationResults ? orientationResults[rowId(row)] || null : undefined}))); setError(""); }
      } catch (err) {
        if (!disposed) {
          const status = err?.response?.status;
          if (status === 401 || status === 403) { setPreview(false); setRows(null); setOpenedId(""); setSelectedCandidate(null); setDropOffCandidate(null); }
          setError(err?.response?.data?.message || err?.message || "Unable to load the NHO candidate queue.");
        }
      } finally {
        inFlight = false;
        if (!disposed) {
          setLoading(false);
          if (pending) { pending = false; void refresh(); }
        }
      }
    };
    refreshRef.current = refresh;
    const scheduleRefresh = () => {
      if (document.visibilityState === "hidden") return;
      window.clearTimeout(eventTimer);
      eventTimer = window.setTimeout(() => { void refresh(); }, 200);
    };
    void refresh();
    socket.on("candidate-pipeline:changed", scheduleRefresh);
    socket.on("candidate-pipeline:stage-committed", scheduleRefresh);
    window.addEventListener("ta-pipeline-candidates-updated", scheduleRefresh);
    window.addEventListener("ta-talent-pool-updated", scheduleRefresh);
    window.addEventListener("focus", scheduleRefresh);
    window.addEventListener("nho-orientation-results-updated", scheduleRefresh);
    document.addEventListener("visibilitychange", scheduleRefresh);
    const pollId = window.setInterval(scheduleRefresh, 15000);
    return () => {
      disposed = true;
      controller?.abort();
      refreshRef.current = null;
      window.clearTimeout(eventTimer);
      window.clearInterval(pollId);
      socket.off("candidate-pipeline:changed", scheduleRefresh);
      socket.off("candidate-pipeline:stage-committed", scheduleRefresh);
      window.removeEventListener("ta-pipeline-candidates-updated", scheduleRefresh);
      window.removeEventListener("ta-talent-pool-updated", scheduleRefresh);
      window.removeEventListener("focus", scheduleRefresh);
      window.removeEventListener("nho-orientation-results-updated", scheduleRefresh);
      document.removeEventListener("visibilitychange", scheduleRefresh);
      setSelectedCandidate(null);
      setDropOffCandidate(null);
    };
  }, [sessionKey, setSelectedCandidate, setDropOffCandidate]);

  const openRecord = useCallback((candidate) => {
    if (!isInNhoCohort(candidate) || !/^\d+$/.test(rowId(candidate))) return;
    setLinkMessage("");
    setOpenedId(rowId(candidate));
    setSelectedCandidate(candidate);
  }, [setSelectedCandidate]);

  useEffect(() => {
    const id = new URLSearchParams(location.search).get("pipelineId");
    if (!id || !rows || consumedLink.current === id) return;
    consumedLink.current = id;
    const candidate = rows.find((row) => rowId(row) === id);
    if (candidate) openRecord(candidate);
    else setLinkMessage("The linked candidate is no longer in the active NHO cohort, or is unavailable.");
  }, [location.search, rows, openRecord]);

  const closeRecord = () => {
    setOpenedId("");
    setSelectedCandidate(null);
    setDropOffCandidate(null);
    const params = new URLSearchParams(location.search);
    if (params.has("pipelineId")) {
      params.delete("pipelineId");
      navigate({ pathname: location.pathname, search: params.size ? `?${params}` : "" }, { replace: true });
      consumedLink.current = "";
    }
    void refreshRef.current?.();
  };
  useEffect(() => {
    if (role === "Applicant" && !error && rows?.length === 1 && !selectedApplicantId) {
      setSelectedApplicantId(rowId(rows[0]));
    }
  }, [role, rows, error, selectedApplicantId]);
  const applicants = useMemo(() => (error ? [] : (rows || [])).map(toLiveApplicant), [rows, error]);
  const manilaToday = manilaDate(new Date().toISOString());
  const activeTab = tabs[role] || "dashboard";
  const sections = {
    TA: { dashboard: ["NHO Management", "Manage New Hire Orientation schedules, candidate progress, attendance, document clearance, and handoffs."], attendance: ["NHO Attendance (Today)", "Review candidates scheduled for today's NHO."], handoffs: ["NHO Handoffs", "Track completed IT requests and downstream handoff packages."] },
    Applicant: { overview: ["My NHO Overview", "Review the selected candidate’s live NHO schedule and requirement progress."], majors: ["Major Requirements", "Track the four mandatory pre-employment documents."], orientation: ["SiBS Orientation", "Review the published orientation deck and recorded candidate quiz results."], agreements: ["Essential Agreements", "Review the required employment agreements and their verification availability."], requirements: ["Non-Major Requirements", "Track additional documents and previous employment requirements."], profile: ["Personal Information", "Review information from the linked Candidate Pipeline record."], "login-sim": ["Temporary Access Demo", "Review the isolated temporary-access workflow."] },
    IT: { queue: ["ID Creation Requests"], details: ["Request Details & Editing"], provisioning: ["Manual Kronos Provisioning"] },
    WFM: { queue: ["Production Seating Queue"], assignment: ["Seat Assignment Form"] },
    HR: { handoffs: ["NHO Handoffs"], review: ["Handoff Review & Acceptance"], "pending-reqs": ["Pending Requirements (14-Day)"] },
  };
  const [title, description] = sections[role]?.[activeTab] || ["NHO Management"];
  const openApplicant = (app) => {
    if (error || !rows) return;
    const candidate = rows.find((row) => rowId(row) === app.id);
    if (candidate) openRecord(candidate);
  };
  const openPreview = () => {
    if (!rows || error) return;
    setOpenedId("");
    setSelectedCandidate(null);
    setDropOffCandidate(null);
    setPreview(true);
  };
  const modalCandidate = openedId && rowId(selectedCandidate) === openedId && !error && !preview && rows?.some((row) => rowId(row) === openedId) ? selectedCandidate : null;
  const liveValue = {
    role, setRole, applicants, selectedApplicantId, setSelectedApplicantId,
    activeApplicant: applicants.find((app) => app.id === selectedApplicantId) || applicants[0] || null,
    liveMode: true, liveReady: rows !== null && !error, toast: null, simulatedCurrentDate: manilaToday,
    checkITEndorsementEligibility: () => ({ isEligible: false }),
    taResubmitHandoff: () => ({ success: false, error: "Live handoffs are not connected." }),
  };
  return (
    <div className="sibs-dashboard-shell">
      <div className="shrink-0"><Header /></div>
      <main className="sibs-dashboard-main-wide">
        <div className="mx-auto w-full max-w-[1700px] space-y-3.5 sm:space-y-4 2xl:space-y-5 font-jakarta text-sibs-navy">
          {preview ? <>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 flex flex-wrap items-center justify-between gap-2"><span><strong>Original workflow preview</strong> — sample records only. Changes are simulated and do not affect live candidates.</span><button className="sibs-btn-secondary px-3 py-2" type="button" onClick={() => setPreview(false)}>Return to live NHO</button></div>
            <React.Suspense fallback={<SiBSDataLoader title="Loading workflow preview…" />}><NHOProvider initialRole={role}><OriginalNHO onSwitchModule={switchModule} /></NHOProvider></React.Suspense>
          </> : <NHOContext.Provider value={liveValue}>
            <div className="sibs-page-header-in">
              <NHORoleHeader subTab={activeTab} onSubTabChange={(tab) => setTabs((prev) => ({ ...prev, [role]: tab }))} sectionHeader={{ badge: { TA: "Recruitment Operations", Applicant: "Applicant Portal", IT: "IT Operations", WFM: "Workforce Planning", HR: "HR Operations" }[role], title, description: description || "Existing NHO workflow · live integration pending." }} onOpenStandalonePortal={() => switchModule("Employee Public Portal")} onRefresh={() => void refreshRef.current?.()} refreshing={loading} />
            </div>
            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error} <button type="button" className="underline font-bold" onClick={() => void refreshRef.current?.()}>Retry</button></div>}
            {linkMessage && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{linkMessage}</p>}
            {loading && rows === null && <SiBSDataLoader variant="inline" title="Loading live For NHO candidates…" />}
            {rows !== null && !error && <div className="rounded-xl border border-sibs-border bg-white px-4 py-2 text-xs text-sibs-muted">Live NHO records · Upload progress is based on recorded requirement categories. Orientation quiz results are retrieved separately when available. Attendance, physical document clearance, agreements, IT and HR handoffs are not yet connected to live verification. Uploaded documents are not automatically cleared. <button type="button" className="font-bold text-sibs-orange underline" onClick={openPreview}>Original workflow preview</button></div>}
            {role === "TA" && activeTab === "dashboard" && <NHOTADashboard onOpenDetails={openApplicant} onOpenAttendanceModal={() => {}} onOpenEndorsement={() => {}} />}
            {role === "TA" && activeTab === "attendance" && <NHOAttendanceView onOpenDetails={openApplicant} onOpenAttendanceModal={() => {}} />}
            {((role === "TA" && activeTab === "handoffs") || (role === "HR" && activeTab === "handoffs")) && <NHOHandoffsView onOpenApplicantDetails={openApplicant} />}
            {role === "Applicant" && <NHOLiveApplicantPortal candidates={error ? [] : (rows || [])} selectedId={selectedApplicantId} onSelect={setSelectedApplicantId} tab={activeTab} onTabChange={(tab) => setTabs((prev) => ({ ...prev, Applicant: tab }))} onReviewCandidate={openRecord} onOpenPreview={openPreview} loading={loading} error={error} />}
            {role !== "TA" && role !== "Applicant" && !(role === "HR" && activeTab === "handoffs") && <section className="rounded-2xl border border-sibs-border bg-white p-5 shadow-xs space-y-2"><h2 className="sibs-card-title">{title}</h2><p className="sibs-card-subtitle">This portal's live workflow is not connected yet. No sample information is associated with actual candidates.</p><button type="button" className="sibs-btn-secondary px-3 py-2" disabled={!rows || Boolean(error)} onClick={openPreview}>Open original workflow preview</button></section>}
          </NHOContext.Provider>}
        </div>
      </main>
      <React.Suspense fallback={null}>
        {modalCandidate && <CandidatePipelineModal open candidate={modalCandidate} onClose={closeRecord} onOpenDropOffModal={handleOpenDropOffModal} />}
        {!preview && !error && modalCandidate && rowId(dropOffCandidate) === openedId && <DropOffModal open candidate={dropOffCandidate} form={dropOffForm} setForm={setDropOffForm} onClose={handleCloseDropOffModal} onSubmit={handleSubmitDropOff} />}
      </React.Suspense>
    </div>
  );
}

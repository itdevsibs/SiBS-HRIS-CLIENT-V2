import { formatNhoDate } from "@/components/recruitment/nho/nhoDateDisplay";
import PaginationTable from "@/services/pagination/PaginationTable";
import { useState, useMemo } from "react";
import { useNHO } from "../NHOContext";
import {
  Users,
  CheckCircle,
  AlertCircle,
  Clock,

  FileCheck,
  Server,
  ShieldCheck,
  Mail,
} from "lucide-react";
import { MetricCard, MetricGrid, SearchInput, SelectDropdown } from "@/components/ui";
import NHOSendCredentialsModal from "./NHOSendCredentialsModal";

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "ready_it", label: "Ready for IT Endorsement" },
  { value: "pending_attendance", label: "Pending Attendance" },
  { value: "pending_majors", label: "Pending Majors" },
  { value: "no_show", label: "No Show" },
  { value: "awaiting_hr", label: "Awaiting HR Acceptance" },
];

const LIVE_STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "for_nho", label: "For NHO" },
  { value: "incomplete_requirements", label: "Incomplete Requirements" },
  { value: "missing_major_uploads", label: "Missing Major Uploads" },
  { value: "major_uploads_complete", label: "Major Uploads Complete" },
];

function NHOTADashboard({
  onOpenAttendanceModal,
  onOpenDetails,
  onOpenEndorsement,
}) {
  const { applicants, setSelectedApplicantId, checkITEndorsementEligibility, liveMode, liveReady } = useNHO();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sendCredentialsApplicant, setSendCredentialsApplicant] = useState(null);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const metrics = useMemo(() => {
    const totalScheduled = liveMode ? applicants.filter((a) => Boolean(a.scheduledNhoDate)).length : applicants.length;
    const pendingAttendance = applicants.filter((a) => a.attendance === "Pending").length;
    const pendingMajorVerification = applicants.filter(
      (a) => a.attendance === "Show" && a.documents.filter((d) => d.isMajor && d.status === "Verified").length < 4
    ).length;
    const pendingOrientationOrAgreements = applicants.filter(
      (a) =>
        a.attendance === "Show" &&
        (a.orientationStatus !== "Completed" ||
          a.documents.filter((d) => d.isEssentialAgreement && d.status === "Verified").length < 3)
    ).length;
    const readyForIT = applicants.filter((a) => !a.itEndorsed && checkITEndorsementEligibility(a).isEligible).length;
    const awaitingIT = applicants.filter((a) => a.itEndorsed && a.itRequestStatus !== "Completed").length;
    const pendingHRAcceptance = applicants.filter(
      (a) => a.handoffStatus === "Pending HR Acceptance" || a.handoffStatus === "Resubmitted"
    ).length;

    return {
      totalScheduled,
      pendingAttendance,
      pendingMajorVerification,
      pendingOrientationOrAgreements,
      readyForIT,
      awaitingIT,
      pendingHRAcceptance,
    };
  }, [applicants, checkITEndorsementEligibility, liveMode]);

  const filteredApplicants = useMemo(() => {
    return applicants.filter((app) => {
      const matchesSearch =
        app.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        app.applicantNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        app.position.toLowerCase().includes(searchQuery.toLowerCase()) ||
        app.account.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;

      if (liveMode) {
        if (statusFilter === "for_nho") return app.pipelineStage === "For NHO";
        if (statusFilter === "incomplete_requirements") return app.pipelineStage === "Incomplete Requirements";
        if (statusFilter === "missing_major_uploads") return Boolean(app.majorUploadProgress && app.majorUploadProgress.completed < app.majorUploadProgress.total);
        if (statusFilter === "major_uploads_complete") return Boolean(app.majorUploadProgress && app.majorUploadProgress.completed === app.majorUploadProgress.total);
        return true;
      }
      if (statusFilter === "ready_it") {
        return !app.itEndorsed && checkITEndorsementEligibility(app).isEligible;
      }
      if (statusFilter === "pending_attendance") {
        return app.attendance === "Pending";
      }
      if (statusFilter === "pending_majors") {
        return app.attendance === "Show" && app.documents.filter((d) => d.isMajor && d.status === "Verified").length < 4;
      }
      if (statusFilter === "no_show") {
        return app.attendance === "No Show";
      }
      if (statusFilter === "awaiting_hr") {
        return app.handoffStatus === "Pending HR Acceptance" || app.handoffStatus === "Resubmitted";
      }
      return true;
    });
  }, [applicants, searchQuery, statusFilter, checkITEndorsementEligibility, liveMode]);

  const pageCount = Math.max(1, Math.ceil(filteredApplicants.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleApplicants = liveMode ? filteredApplicants.slice((currentPage - 1) * pageSize, currentPage * pageSize) : filteredApplicants;
  return (
    <div className="min-w-0 space-y-3.5 sm:space-y-4 2xl:space-y-5 font-jakarta">
      {/* 7 Responsive High-Density KPI Cards */}
      <MetricGrid columns={7}>
        <MetricCard
          label="Scheduled"
          value={liveMode && !liveReady ? "—" : metrics.totalScheduled}
          description="Active orientation cohort"
          tone="navy"
          icon={Users}
          delay={0}
        />
        <MetricCard
          label="Pending Attendance"
          value={liveMode ? "—" : metrics.pendingAttendance}
          description="Awaiting attendance tagging"
          tone="amber"
          icon={Clock}
          delay={50}
        />
        <MetricCard
          label={liveMode ? "Missing Major Uploads" : "Pending Majors"}
          value={liveMode ? (!liveReady || applicants.some((app) => !app.majorUploadProgress) ? "—" : applicants.filter((app) => app.majorUploadProgress.completed < app.majorUploadProgress.total).length) : metrics.pendingMajorVerification}
          description={liveMode ? "Candidates with missing major uploads" : "Physical document clearance"}
          tone="orange"
          icon={FileCheck}
          delay={100}
        />
        <MetricCard
          label="Pending Orientation"
          value={liveMode ? "—" : metrics.pendingOrientationOrAgreements}
          description="Quiz & essential agreements"
          tone="amber"
          icon={AlertCircle}
          delay={150}
        />
        <MetricCard
          label="Ready for IT"
          value={liveMode ? "—" : metrics.readyForIT}
          description="Eligibility criteria completed"
          tone="green"
          icon={CheckCircle}
          delay={200}
        />
        <MetricCard
          label="Awaiting IT"
          value={liveMode ? "—" : metrics.awaitingIT}
          description="Kronos ID provisioning"
          tone="indigo"
          icon={Server}
          delay={250}
        />
        <MetricCard
          label="Awaiting HR"
          value={liveMode ? "—" : metrics.pendingHRAcceptance}
          description="Final handoff review"
          tone="purple"
          icon={ShieldCheck}
          delay={300}
        />
      </MetricGrid>

      {/* Main NHO Candidate Records Section */}
      <section
        className="sibs-page-card-in min-w-0 space-y-4 rounded-2xl border border-sibs-border bg-white p-4 sm:p-5 shadow-xs"
        style={{ animationDelay: "360ms", animationFillMode: "both" }}
      >
        <div>
          <h2 className="sibs-card-title">
            NHO Candidate Records
          </h2>
          <p className="sibs-card-subtitle mt-1">
            Manage candidates scheduled for New Hire Orientation, their attendance, document clearance, and handoff progress.
          </p>
        </div>

        {/* Global Standard Filter Bar */}
        <div className="relative z-[90] overflow-visible">
          <PaginationTable
            filterLayout="ta-inline"
            showFilterPanel={false}
            showFilterHeader={false}
            showPagination={false}
            searchValue={searchQuery}
            onSearchChange={(value) => { setSearchQuery(value); setPage(1); }}
            searchPlaceholder="Search by candidate name, applicant ID, position, or account..."
            className="border-0 bg-transparent p-0 shadow-none"
            clearFilterLabel="Clear"
            hasActiveFilters={searchQuery.trim() !== "" || statusFilter !== "all"}
            onClearFilters={() => {
              setSearchQuery("");
              setStatusFilter("all");
              setPage(1);
            }}
            dropdownFilters={[{
              key: "status",
              label: "Status",
              value: statusFilter,
              onChange: (value) => { setStatusFilter(value || "all"); setPage(1); },
              options: liveMode ? LIVE_STATUS_FILTER_OPTIONS : STATUS_FILTER_OPTIONS,
              disabled: liveMode && !liveReady,
              includeAll: false,
              placeholder: "All Statuses",
              searchable: false,
            }]}
          />
        </div>

        {/* Dense Table Shell */}
        <div className="min-w-0 overflow-hidden rounded-xl border border-sibs-border bg-white">
          <div className="flex items-center justify-between gap-2 border-b border-sibs-border px-4 py-2.5 bg-sibs-surface">
            <div className="flex items-center gap-2 sibs-text-xs font-bold text-sibs-navy">
              <Users className="h-4 w-4 text-sibs-orange" />
              <span>NHO Cohort</span>
              <span className="rounded-full bg-sibs-navy px-2 py-0.5 text-[10px] font-extrabold text-white">
                {liveMode && !liveReady ? "—" : filteredApplicants.length}
              </span>
            </div>
            <span className="sibs-text-micro font-semibold text-sibs-muted">
              {liveMode && !liveReady ? "Coverage unavailable" : `${filteredApplicants.length} of ${applicants.length} records`}
            </span>
          </div>

          <div className="min-w-0 overflow-x-auto thin-scroll">
            <table className={`w-full ${liveMode ? "min-w-[1400px]" : "min-w-[1240px]"} table-fixed border-collapse text-left sibs-text-xs [&_td]:break-words`}>
              <colgroup>{(liveMode ? [14, 10, 11, 9, 8, 11, 8, 5, 7, 5, 12] : [15, 12, 10, 9, 12, 9, 6, 8, 5, 14]).map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>
              <thead className="sibs-data-table-head sticky top-0 z-10 bg-sibs-surface">
                <tr className="sibs-data-table-head-row">
                  <th className="sibs-data-table-th !whitespace-normal py-3 px-3">NHO Candidate</th>
                  {liveMode && <th className="sibs-data-table-th !whitespace-normal py-3 px-3">Status</th>}
                  <th className="sibs-data-table-th !whitespace-normal py-3 px-3">Position &amp; Account</th>
                  <th className="sibs-data-table-th !whitespace-normal py-3 px-3">NHO Date</th>
                  <th className="sibs-data-table-th !whitespace-normal py-3 px-3">Attendance</th>
                  <th className="sibs-data-table-th !whitespace-normal py-3 px-3">Requirements</th>
                  <th className="sibs-data-table-th !whitespace-normal py-3 px-3">Orientation &amp; Quiz</th>
                  <th className="sibs-data-table-th !whitespace-normal py-3 px-3">3 Agreements</th>
                  <th className="sibs-data-table-th !whitespace-normal py-3 px-3">IT Endorsement</th>
                  <th className="sibs-data-table-th !whitespace-normal py-3 px-3">Handoff</th>
                  <th className="sibs-data-table-th !whitespace-normal py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sibs-border sibs-text-xs font-semibold text-sibs-navy">
                {visibleApplicants.map((app) => {
                  const verifiedMajorsCount = app.documents.filter(
                    (d) => d.isMajor && d.status === "Verified"
                  ).length;
                  const verifiedAgreementsCount = app.documents.filter(
                    (d) => d.isEssentialAgreement && d.status === "Verified"
                  ).length;
                  const { isEligible } = checkITEndorsementEligibility(app);

                  return (
                    <tr
                      key={app.id}
                      className="sibs-data-table-row" tabIndex={0} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setSelectedApplicantId(app.id); onOpenDetails(app); } }}
                      onClick={() => {
                        setSelectedApplicantId(app.id);
                        onOpenDetails(app);
                      }}
                    >
                      {/* Candidate Identity */}
                      <td className="py-3 px-3">
                        <div className="font-bold text-sibs-navy">
                          {app.fullName}
                        </div>
                        <div className="sibs-text-micro text-sibs-muted font-medium">
                          {app.applicantNumber}{app.cluster ? ` • ${app.cluster}` : ""}
                        </div>
                      </td>

                      {/* Candidate Pipeline Status */}
                      {liveMode && (
                        <td className="py-3 px-3 align-middle">
                          <span className={`${app.pipelineStage === "Incomplete Requirements" ? "sibs-badge-warning" : "sibs-badge-info"} inline-flex max-w-full !whitespace-normal leading-snug`}>
                            {app.pipelineStage || "—"}
                          </span>
                        </td>
                      )}

                      {/* Position & Account */}
                      <td className="py-3 px-2">
                        <div className="font-semibold text-slate-800">{app.position}</div>
                        <div className="sibs-text-micro text-sibs-muted">{app.account}</div>
                      </td>

                      {/* NHO Date */}
                      <td className="py-3 px-2">
                        <div className="font-bold text-slate-800 tabular-nums">{liveMode ? app.scheduleLabel : formatNhoDate(app.scheduledNhoDate)}</div>
                        <div className="sibs-text-micro text-sibs-muted">
                          Notice: {formatNhoDate(app.invitationSentDate, "Not recorded")}
                        </div>
                        {liveMode && <div className="sibs-text-micro text-sibs-muted">{app.scheduleResponse}</div>}
                      </td>

                      {/* Attendance */}
                      <td className="py-3 px-2" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-col items-start gap-1.5 min-w-0">
                          <span
                            className={
                              app.attendance === "Show"
                                ? "sibs-badge-success"
                                : app.attendance === "No Show"
                                ? "sibs-badge-danger"
                                : "sibs-badge-warning"
                            }
                          >
                            {app.attendance}
                          </span>
                          <button
                            type="button"
                            disabled={liveMode}
                            onClick={() => {
                              setSelectedApplicantId(app.id);
                              onOpenAttendanceModal(app);
                            }}
                            className={
                              liveMode ? "sibs-btn-secondary h-6.5 px-2 text-[10px] font-bold opacity-50 cursor-not-allowed" : app.attendance === "Pending"
                                ? "sibs-btn-primary h-6.5 px-2 text-[10px] font-bold"
                                : "sibs-btn-secondary h-6.5 px-2 text-[10px] font-bold"
                            }
                            aria-label={`${app.attendance === "Pending" ? "Tag" : "Edit"} NHO attendance for ${app.fullName}`}
                            title={liveMode ? "Attendance is not connected to a persistent source" : app.attendance === "Pending" ? "Record Show or No Show" : "Update attendance"}
                          >
                            {liveMode || app.attendance === "Pending" ? "Tag Attendance" : "Edit Attendance"}
                          </button>
                        </div>
                      </td>

                      {/* Distinguish submitted requirement categories from physical clearance. */}
                      <td className="py-3 px-2 align-middle">
                        {liveMode ? (
                          <div className="flex min-w-0 flex-col items-start gap-1">
                            <div className="flex flex-wrap items-baseline gap-x-1">
                              <span className="font-bold text-sibs-navy tabular-nums">
                                {app.majorUploadProgress ? `${app.majorUploadProgress.completed}/${app.majorUploadProgress.total}` : "—"}
                              </span>
                              <span className="sibs-text-micro text-sibs-muted">major uploads</span>
                            </div>
                            <div className="flex flex-wrap items-baseline gap-x-1">
                              <span className="font-bold text-sibs-navy tabular-nums">
                                {app.overallUploadProgress ? `${app.overallUploadProgress.completed}/${app.overallUploadProgress.total}` : "—"}
                              </span>
                              <span className="sibs-text-micro text-sibs-muted">all requirements</span>
                            </div>
                            {app.majorUploadProgress && (
                              <div role="progressbar" aria-label="Major requirements uploaded" aria-valuemin={0}
                                aria-valuemax={app.majorUploadProgress.total} aria-valuenow={app.majorUploadProgress.completed}
                                className="h-1.5 w-full max-w-[120px] overflow-hidden rounded-full bg-slate-200">
                                <div className={`h-full rounded-full ${app.majorUploadProgress.completed === app.majorUploadProgress.total ? "bg-emerald-500" : "bg-sibs-orange"}`}
                                  style={{ width: `${app.majorUploadProgress.completed / app.majorUploadProgress.total * 100}%` }} />
                              </div>
                            )}
                            <span className="sibs-text-micro text-sibs-muted leading-snug">Clearance not verified</span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-start gap-1">
                            <span className="font-bold text-sibs-navy tabular-nums">{verifiedMajorsCount}/4 verified</span>
                            <span className="sibs-text-micro text-sibs-muted">{app.physicalClearance}</span>
                          </div>
                        )}
                      </td>

                      {/* Orientation & Quiz */}
                      <td className="py-3 px-2">
                        <div className="flex flex-col gap-1 items-start">
                          <span
                            className={
                              app.orientationStatus === "Completed"
                                ? "sibs-badge-success"
                                : app.orientationStatus === "In Progress"
                                ? "sibs-badge-info"
                                : "sibs-badge-neutral"
                            }
                          >
                            {app.orientationStatus}
                          </span>
                          {(liveMode ? app.orientationResult?.completedAt : app.orientationStatus === "Completed") && (
                            <span className="sibs-text-micro font-bold text-sibs-muted bg-sibs-surface px-1.5 py-0.5 rounded border border-sibs-border tabular-nums">
                              Score: {app.orientationQuizScore ?? (liveMode ? "—" : 6)}/{app.orientationQuizTotal ?? (liveMode ? "—" : 6)} ({app.orientationQuizPercentage ?? (liveMode ? "—" : 100)}%)
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 3 Essential Agreements */}
                      <td className="py-3 px-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              verifiedAgreementsCount === 3 ? "bg-emerald-500" : "bg-amber-500"
                            }`}
                          />
                          <span className="font-bold text-sibs-navy tabular-nums">
                            {liveMode ? "—" : `${verifiedAgreementsCount}/3`}
                          </span>
                        </div>
                      </td>

                      {/* IT Endorsement */}
                      <td className="py-3 px-2">
                        {app.itEndorsed ? (
                          <span
                            className={
                              app.itRequestStatus === "Completed"
                                ? "sibs-badge-success"
                                : "sibs-badge-info"
                            }
                          >
                            {app.itRequestStatus === "Completed"
                              ? `Kronos: ${app.officialKronosId}`
                              : "Endorsed (IT Queue)"}
                          </span>
                        ) : isEligible ? (
                          <span className="sibs-badge-success max-w-full whitespace-normal">Ready to Endorse</span>
                        ) : (
                          <span className="sibs-text-micro text-sibs-muted font-medium">{liveMode ? "Not verified" : "Incomplete"}</span>
                        )}
                      </td>

                      {/* Handoff Status */}
                      <td className="py-3 px-2">
                        <span
                          className={
                            app.handoffStatus === "Accepted"
                              ? "sibs-badge-success"
                              : app.handoffStatus === "Returned for Correction"
                              ? "sibs-badge-danger"
                              : app.handoffStatus === "Pending HR Acceptance" ||
                                app.handoffStatus === "Resubmitted"
                              ? "sibs-badge-info"
                              : "text-sibs-faint sibs-text-micro"
                          }
                        >
                          {liveMode || app.handoffStatus === "Not Ready" ? "—" : app.handoffStatus}
                        </span>
                      </td>

                      {/* Row Actions */}
                      <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {(liveMode || (app.attendance === "Show" && !isEligible)) && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedApplicantId(app.id);
                                onOpenDetails(app, "majors");
                              }}
                              className="sibs-btn-secondary whitespace-nowrap shrink-0 h-7.5 px-2.5 text-xs font-bold cursor-pointer"
                              title={liveMode ? (app.majorRequirements || []).map((item) => `${item.requirement}: ${item.uploaded === true ? "Uploaded" : item.uploaded === false ? "Missing" : "Unknown"}`).join("\\n") || "Review uploaded requirements" : undefined}
                            >
                              {liveMode ? "Review Docs" : `Review Docs (${verifiedMajorsCount}/4)`}
                            </button>
                          )}

                          {app.attendance === "No Show" && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedApplicantId(app.id);
                                onOpenAttendanceModal(app);
                              }}
                              className="sibs-btn-danger whitespace-nowrap shrink-0 h-7.5 px-2.5 text-xs font-bold cursor-pointer"
                            >
                              Follow-Up / Reschedule
                            </button>
                          )}

                          {!app.itEndorsed && isEligible && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedApplicantId(app.id);
                                onOpenEndorsement(app);
                              }}
                              className="sibs-btn-primary whitespace-nowrap shrink-0 h-7.5 px-2.5 text-xs font-bold cursor-pointer !bg-emerald-600 hover:!bg-emerald-700"
                            >
                              Endorse to IT
                            </button>
                          )}

                          {(liveMode || app.attendance === "Show") && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedApplicantId(app.id);
                                setSendCredentialsApplicant(app);
                              }}
                              className="sibs-btn-secondary whitespace-nowrap shrink-0 h-7.5 px-2.5 text-xs font-bold gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              disabled={liveMode}
                              title={liveMode ? "Temporary NHO access is not connected" : "Re-send Temporary Access Link & Credentials (Show only)"}
                            >
                              <Mail className="w-3.5 h-3.5 text-sibs-orange" />
                              <span>Access Link</span>
                            </button>
                          )}

                          
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredApplicants.length === 0 && (
                  <tr>
                    <td colSpan={liveMode ? 11 : 10} className="py-12 text-center text-xs font-medium text-sibs-muted">
                      {liveMode && !liveReady ? "NHO candidate records are not yet verified." : "No NHO records match the selected filters."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {liveMode && <div className="flex items-center justify-between gap-2 border-t border-sibs-border px-4 py-3 text-xs font-semibold text-sibs-muted">
            <span>{filteredApplicants.length ? `Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filteredApplicants.length)} of ${filteredApplicants.length}` : liveReady ? "0 records" : "Coverage unavailable"}</span>
            <div className="flex items-center gap-2"><button type="button" className="sibs-btn-secondary px-3 py-1" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button><span>{currentPage} / {pageCount}</span><button type="button" className="sibs-btn-secondary px-3 py-1" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></div>
          </div>}
        </div>
      </section>

      {/* Send Credentials Modal */}
      {sendCredentialsApplicant && (
        <NHOSendCredentialsModal
          applicant={sendCredentialsApplicant}
          isOpen={Boolean(sendCredentialsApplicant)}
          onClose={() => setSendCredentialsApplicant(null)}
        />
      )}
    </div>
  );
}

export default NHOTADashboard;

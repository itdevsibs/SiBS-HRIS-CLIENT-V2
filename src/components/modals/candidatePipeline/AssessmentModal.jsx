import { useAnsweredAssessmentAttachment } from "../../../lib/utils/candidatePipeline/useAnsweredAssessmentAttachment";
import AnsweredAssessmentAttachment, { SavedAssessmentAttachment } from "./AnsweredAssessmentAttachment";
import { useCurrentAssessmentRecord } from "../../../lib/utils/candidatePipeline/useCurrentAssessmentRecord";
import { getRecordedAssessmentScore, getRecordedAssessmentReviewDecision, getSuggestedAssessmentResult, getInitialAssessmentResult, isSubmittedOnlineAssessment } from "../../../lib/utils/candidatePipeline/submittedAssessmentScore";
import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardCheck, Loader2, UploadCloud } from "lucide-react";
import api from "../../../lib/axios/api-template";

import CandidatePipelineModalShell, {
  CandidateModalPrimaryButton,
  CandidateModalSecondaryButton,
  CandidateModalSection,
} from "../../recruitment/candidatePipeline/CandidatePipelineModalShell";
import DropdownField from "../../recruitment/availablePositions/DropdownField";
import CandidateModalSummary from "../../recruitment/candidatePipeline/CandidateModalSummary";

const ASSESSMENT_STATUS_OPTIONS = ["Pending", "Taken"];

const ASSESSMENT_RESULT_OPTIONS = [
  "Assessment Fit",
  "Assessment Not Fit",
  "For Reassessment",
];

const INPUT_CLASS =
  "h-8.5 2xl:h-10 w-full rounded-[10px] border border-sibs-border bg-sibs-surface px-3 font-jakarta sibs-text-xs font-semibold text-sibs-navy outline-none transition placeholder:text-sibs-muted hover:border-sibs-orange/40 hover:bg-white focus:border-sibs-orange focus:bg-white focus:ring-4 focus:ring-sibs-orange/10 disabled:cursor-not-allowed disabled:border-sibs-border disabled:bg-slate-100 disabled:text-sibs-muted disabled:hover:border-sibs-border disabled:hover:bg-slate-100 disabled:focus:ring-0";

const TEXTAREA_CLASS =
  "min-h-18 2xl:min-h-24 w-full resize-none rounded-[10px] border border-sibs-border bg-sibs-surface px-3 py-2 font-jakarta sibs-text-xs font-semibold leading-5 text-sibs-navy outline-none transition placeholder:text-sibs-muted hover:border-sibs-orange/40 hover:bg-white focus:border-sibs-orange focus:bg-white focus:ring-4 focus:ring-sibs-orange/10 disabled:cursor-not-allowed disabled:border-sibs-border disabled:bg-slate-100 disabled:text-sibs-muted";

function cleanText(value) {
  return String(value ?? "").trim();
}

function getCandidateId(candidate = {}) {
  return (
    candidate.id ||
    candidate.dbId ||
    candidate.candidateId ||
    candidate.candidate_id ||
    candidate.candidateApplicationId ||
    candidate.candidate_application_id ||
    ""
  );
}

function getExistingAttachmentName(candidate = {}) {
  return (
    cleanText(candidate.assessmentFileName) ||
    cleanText(candidate.assessment_file_name) ||
    cleanText(candidate.assessmentAttachmentName) ||
    cleanText(candidate.assessment_attachment_name) ||
    ""
  );
}

function ModalFieldLabel({ children, required = false }) {
  return (
    <label className="mb-1.5 block font-jakarta text-[8.5px] 2xl:text-[9px] font-extrabold uppercase tracking-wide text-sibs-muted">
      {children}
      {required ? <span className="text-sibs-orange"> *</span> : null}
    </label>
  );
}

export default function AssessmentModal({
  open,
  candidate,
  selectedCandidate,
  onClose,
  onSaved,
  onSuccess,
}) {
  const activeCandidate = useMemo(
    () => candidate || selectedCandidate || {},
    [candidate, selectedCandidate],
  );

  const fileInputRef = useRef(null);

  const [assessmentStatus, setAssessmentStatus] = useState("Pending");
  const [assessmentResult, setAssessmentResult] = useState("");
  const [assessmentScore, setAssessmentScore] = useState("");
  const [assessmentRemarks, setAssessmentRemarks] = useState("");
  const [assessmentFile, setAssessmentFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const candidateId = getCandidateId(activeCandidate);
  const { record: currentRecord, loading: assessmentLoading, error: assessmentLoadError } = useCurrentAssessmentRecord(open, candidateId);
  const existingAttachmentName = getExistingAttachmentName(currentRecord || activeCandidate);
  const isSubmittedAssessment = isSubmittedOnlineAssessment(currentRecord || {});
  const answeredAttachment = useAnsweredAssessmentAttachment(open, candidateId, currentRecord, isSubmittedAssessment);
  const attachmentPending = answeredAttachment.required && !answeredAttachment.file;
  const recordedScore = getRecordedAssessmentScore(currentRecord || {});
  const recordedDecision = getRecordedAssessmentReviewDecision(currentRecord || {});
  const initialResult = getInitialAssessmentResult(currentRecord || {});
  const scoreReadOnly = isSubmittedAssessment || recordedScore !== "";

  useEffect(() => {
    if (!open || !currentRecord) return;

    const existingStatus =
      cleanText(currentRecord.assessmentStatus) ||
      cleanText(currentRecord.assessment_status);

    const initialStatus =
      existingStatus.toLowerCase() === "taken" ? "Taken" : "Pending";

    const initialRemarks =
      cleanText(currentRecord.assessmentRemarks) ||
      cleanText(currentRecord.assessment_remarks) ||
      "";

    setAssessmentStatus(initialStatus);
    setAssessmentResult(initialResult);
    setAssessmentScore(recordedScore);
    setAssessmentRemarks(initialRemarks);
    setAssessmentFile(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [open, currentRecord, recordedScore, initialResult]);

  if (!open) return null;

  const isTaken = assessmentStatus === "Taken";
  const assessmentScoreNumber = Number(assessmentScore);
  const hasValidAssessmentScore = Boolean(
    isTaken &&
      assessmentScore !== "" &&
      Number.isFinite(assessmentScoreNumber) &&
      assessmentScoreNumber >= 0 &&
      assessmentScoreNumber <= 100,
  );

  function handleStatusChange(value) {
    setAssessmentStatus(value);

    if (value !== "Taken") {
      setAssessmentResult("");
      setAssessmentScore("");
      setAssessmentFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } else if (scoreReadOnly || initialResult) {
      setAssessmentScore(recordedScore);
      setAssessmentResult(initialResult);
    }
  }

  function handleScoreChange(value) {
    if (scoreReadOnly) return;
    const rawValue = cleanText(value);

    if (rawValue === "") {
      setAssessmentScore("");
      setAssessmentResult("");
      return;
    }

    const numberValue = Number(rawValue);

    if (!Number.isFinite(numberValue)) return;
    if (numberValue < 0) return;
    if (numberValue > 100) return;

    setAssessmentScore(rawValue);

    setAssessmentResult(getSuggestedAssessmentResult(rawValue));
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0] || null;
    setAssessmentFile(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!currentRecord || assessmentLoading || assessmentLoadError || !isTaken || attachmentPending || saving) return;

    if (!candidateId) {
      window.alert("Candidate ID is missing.");
      return;
    }

    if (assessmentStatus === "Taken" && !assessmentResult) {
      window.alert("Assessment result is required when status is Taken.");
      return;
    }

    if (assessmentScore !== "") {
      const scoreValue = Number(assessmentScore);

      if (!Number.isFinite(scoreValue) || scoreValue < 0 || scoreValue > 100) {
        window.alert("Assessment score must be from 0 to 100.");
        return;
      }
    }

    try {
      setSaving(true);

      const formData = new FormData();

      formData.append("assessmentStatus", assessmentStatus);
      formData.append("assessmentResult", isTaken ? assessmentResult : "");
      formData.append("assessmentScore", isTaken ? assessmentScore : "");
      formData.append("assessmentRemarks", assessmentRemarks || "");

      const fileToSave = answeredAttachment.required ? answeredAttachment.file : assessmentFile;
      if (fileToSave) formData.append("assessmentFile", fileToSave, fileToSave.name);

      const res = await api.post(
        `/api/candidate-pipeline/${candidateId}/assessment`,
        formData,
        {
          withCredentials: true,
          headers: {
            "Content-Type": "multipart/form-data",
          },
        },
      );

      const updatedCandidate = res.data?.candidate || res.data?.data || null;

      if (updatedCandidate && typeof updatedCandidate === "object") {
        window.dispatchEvent(
          new CustomEvent("ta-pipeline-candidates-updated", {
            detail: updatedCandidate,
          }),
        );
      }

      onSaved?.(updatedCandidate);
      onSuccess?.(updatedCandidate);
      onClose?.();
    } catch (error) {
      console.error("SAVE ASSESSMENT ERROR:", error);

      window.alert(
        error?.response?.data?.message ||
          error?.response?.data?.error ||
          error?.message ||
          "Failed to save assessment.",
      );
    } finally {
      setSaving(false);
    }
  }

  const footer = (
    <div className="flex flex-col-reverse justify-end gap-2.5 sm:flex-row">
      <CandidateModalSecondaryButton
        type="button"
        onClick={onClose}
        disabled={saving}
      >
        Cancel
      </CandidateModalSecondaryButton>
      {currentRecord && hasValidAssessmentScore ? (
        <CandidateModalPrimaryButton
          type="submit"
          form="candidate-assessment-form"
          disabled={saving || !assessmentResult || attachmentPending}
          className="min-w-[150px]"
        >
          {saving ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <ClipboardCheck size={15} />
          )}
          {saving ? "Saving..." : "Save Assessment"}
        </CandidateModalPrimaryButton>
      ) : null}
    </div>
  );

  return (
    <CandidatePipelineModalShell
      open={open}
      title="Update Assessment"
      subtitle="Save the candidate's online assessment status, result, score, and attachment."
      icon={ClipboardCheck}
      onClose={onClose}
      closeDisabled={saving}
      maxWidth="max-w-xl"
      zIndex="z-[10001]"
      footer={footer}
    >
      {saving && (
        <div
          className="fixed inset-0 z-[24000] cursor-wait bg-transparent"
          aria-hidden="true"
        />
      )}

      <form
        id="candidate-assessment-form"
        onSubmit={handleSubmit}
        className={`space-y-4 font-jakarta ${saving ? "pointer-events-none opacity-70" : ""}`}
      >
        <CandidateModalSummary
          candidate={activeCandidate}
          stage={activeCandidate.currentStage || activeCandidate.currentPipelineStage || "Online Assessment"}
        />

        <CandidateModalSection
          title="Assessment Details"
          subtitle={isSubmittedAssessment ? "Review the submitted online assessment and confirm the assessment result." : "Enter a fresh assessment result for this assessment attempt."}
        >
          {assessmentLoading ? (
            <div role="status" className="flex items-center gap-2 py-4 text-sm text-sibs-muted"><Loader2 size={16} className="animate-spin" /> Loading current assessment result...</div>
          ) : assessmentLoadError ? (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{assessmentLoadError}</p>
          ) : currentRecord ? (
          <div className="space-y-4">
            <DropdownField
              label="Assessment Status"
              required
              value={assessmentStatus}
              onChange={(val) => handleStatusChange(val)}
              options={ASSESSMENT_STATUS_OPTIONS}
              placeholder="Select status"
              searchable={false}
              disabled={saving}
              zIndex="z-[300]"
            />

            {isTaken ? (<>
            <div>
              <ModalFieldLabel>Assessment Score</ModalFieldLabel>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={assessmentScore}
                  readOnly={scoreReadOnly}
                  aria-readonly={scoreReadOnly}
                  onChange={(e) => handleScoreChange(e.target.value)}
                  placeholder="Enter score from 0 to 100"
                  disabled={saving || !isTaken}
                  className={`${INPUT_CLASS} pr-16 tabular-nums read-only:bg-sibs-canvas read-only:cursor-default`}
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center sibs-text-xs font-extrabold text-sibs-muted">
                  / 100
                </span>
              </div>
              <p className="mt-1.5 sibs-text-xs font-semibold leading-5 text-sibs-navy">
                {isSubmittedAssessment
                  ? recordedScore !== ""
                    ? "Recorded provisional behavioral score from the completed assessment (read-only). HR review is required."
                    : "No valid score was recorded for this submission. Review the source assessment; the score is read-only."
                  : scoreReadOnly
                    ? "Recorded assessment score (read-only)."
                    : "Enter the score first. The suggested result is selected automatically."}
              </p>
            </div>

            {(hasValidAssessmentScore || isSubmittedAssessment) ? (
              <DropdownField
                label="Assessment Result"
                required
                value={assessmentResult}
                onChange={(val) => setAssessmentResult(val)}
                options={ASSESSMENT_RESULT_OPTIONS}
                placeholder="Select assessment result"
                searchable={false}
                disabled={saving || !hasValidAssessmentScore}
                zIndex="z-[200]"
              />
            ) : null}

            {isSubmittedAssessment && !recordedDecision && hasValidAssessmentScore && (
              <p className="text-xs text-sibs-muted">Suggested from the recorded score using the existing assessment rules. Review and confirm before saving.</p>
            )}

            {hasValidAssessmentScore && assessmentScoreNumber < 30 && (
              <p className="rounded-[10px] border border-red-100 bg-red-50 p-3 text-xs font-semibold text-red-700">
                Under the existing assessment rules, saving a score below 30 will mark the candidate as Drop-off automatically and attempt to send a notification email.
              </p>
            )}

            <div>
              <ModalFieldLabel>Remarks</ModalFieldLabel>
              <textarea
                value={assessmentRemarks}
                onChange={(e) => setAssessmentRemarks(e.target.value)}
                placeholder="Add assessment remarks..."
                disabled={saving}
                className={TEXTAREA_CLASS}
              />
            </div>

            <div>
              <ModalFieldLabel>Assessment Attachment</ModalFieldLabel>
              {answeredAttachment.required ? <AnsweredAssessmentAttachment attachment={answeredAttachment} disabled={saving} /> : <div className="rounded-[10px] border border-dashed border-sibs-border bg-sibs-surface p-3 transition hover:border-sibs-orange/35 hover:bg-white">
                {recordedDecision && <SavedAssessmentAttachment key={candidateId} record={currentRecord} candidateId={candidateId} disabled={saving} />}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={saving || !isTaken}
                    className="inline-flex h-8.5 2xl:h-9 w-fit shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-sibs-border bg-white px-3 sibs-text-micro font-extrabold text-sibs-navy transition hover:border-sibs-orange/35 hover:bg-sibs-cream-light hover:text-sibs-orange focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sibs-orange/15 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <UploadCloud size={14} />
                    Choose File
                  </button>
                  <p className="min-w-0 flex-1 truncate sibs-text-xs font-extrabold text-sibs-navy">
                    {assessmentFile?.name || (recordedDecision ? "No replacement selected" : existingAttachmentName || "No file chosen")}
                  </p>
                </div>
                <p className="mt-2.5 sibs-text-xs font-semibold leading-5 text-sibs-navy">
                  Allowed: PDF, DOC, DOCX, XLS, XLSX, CSV, JPG, PNG, WEBP, HEIC.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.jpg,.jpeg,.png,.webp,.heic,.heif"
                  onChange={handleFileChange}
                  disabled={saving || !isTaken}
                />
              </div>}
            </div>
            </>) : null}
          </div>
          ) : null}
        </CandidateModalSection>
      </form>
    </CandidatePipelineModalShell>
  );
}

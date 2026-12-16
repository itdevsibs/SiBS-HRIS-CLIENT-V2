// Only use values belonging to the current completed attempt. New invitations
// reset status/result; the database may still hold a previous numeric score.
const text = (value) => String(value ?? "").trim().toLowerCase();
const REVIEW_RESULTS = ["Assessment Fit", "Assessment Not Fit", "For Reassessment"];

export function getRecordedAssessmentResult(candidate = {}) {
  if (text(candidate.assessmentStatus || candidate.assessment_status) !== "taken") return "";
  const result = text(candidate.assessmentResult || candidate.assessment_result);
  if (result === "submitted") return "Submitted";
  return REVIEW_RESULTS.find((option) => text(option) === result) || "";
}

export function isSubmittedOnlineAssessment(candidate = {}) {
  return getRecordedAssessmentResult(candidate) === "Submitted";
}

export function getRecordedAssessmentScore(candidate = {}) {
  if (!getRecordedAssessmentResult(candidate)) return "";
  for (const raw of [candidate.assessmentScore, candidate.assessment_score]) {
    if (typeof raw !== "number" && typeof raw !== "string") continue;
    const value = String(raw).trim();
    if (!value || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) continue;
    const number = Number(value);
    if (Number.isFinite(number) && number >= 0 && number <= 100) return value;
  }
  return "";
}

// Keep the previously exported helper compatible with other callers.
export function getSubmittedAssessmentScore(candidate = {}) {
  return isSubmittedOnlineAssessment(candidate) ? getRecordedAssessmentScore(candidate) : "";
}

export function getRecordedAssessmentReviewDecision(candidate = {}) {
  const result = getRecordedAssessmentResult(candidate);
  return REVIEW_RESULTS.includes(result) ? result : "";
}

// Original standalone Update Assessment modal's three-way score suggestion.
// A suggestion is not a saved HR review decision.
export function getSuggestedAssessmentResult(raw) {
  if (typeof raw !== "string" && typeof raw !== "number") return "";
  const value = String(raw).trim();
  if (!value || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return "";
  const score = Number(value);
  if (!Number.isFinite(score) || score < 0 || score > 100) return "";
  if (score >= 80) return "Assessment Fit";
  if (score >= 50) return "For Reassessment";
  return "Assessment Not Fit";
}

export function getInitialAssessmentResult(candidate = {}) {
  return getRecordedAssessmentReviewDecision(candidate) ||
    getSuggestedAssessmentResult(getRecordedAssessmentScore(candidate));
}

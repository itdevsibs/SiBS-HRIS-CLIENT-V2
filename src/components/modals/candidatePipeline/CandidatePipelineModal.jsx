import { useAnsweredAssessmentAttachment } from "../../../lib/utils/candidatePipeline/useAnsweredAssessmentAttachment";
import AnsweredAssessmentAttachment, { SavedAssessmentAttachment } from "./AnsweredAssessmentAttachment";
import { useCurrentAssessmentRecord } from "../../../lib/utils/candidatePipeline/useCurrentAssessmentRecord";
import { getRecordedAssessmentScore, getRecordedAssessmentReviewDecision, getSuggestedAssessmentResult, getInitialAssessmentResult, isSubmittedOnlineAssessment } from "../../../lib/utils/candidatePipeline/submittedAssessmentScore";
import {
  requiresManualNhoEmploymentStartDate,
  minimumManualNhoEmploymentStartDate,
  isValidManualNhoEmploymentStartDate,
} from "@/lib/utils/candidatePipeline/nhoEmploymentStartPolicy";
import DatePicker from "@/components/ui/DatePicker";
import CsrFitActivityLog from '../../assessment/CsrFitActivityLog';
import { CSR_FIT_MODULE_NAMES, CSR_FIT_MODULE_LIMITS } from '../../assessment/csrFitModuleGuides';
import { createSystemDateTimeFormatter, formatHrisDateLocalized, formatHrisDateTimeLocalized } from "@/lib/axios/dateFormatter";
import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Award,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  UserX,
  Eye,
  ClipboardCheck,
  Clock3,
  Mail,
  CirclePlay,
  CheckCircle2,
  Database,
  DollarSign,
  IdCard,
  Link2,
  MapPin,
  MessageSquareText,
  Phone,
  Users,
  UploadCloud,
  FileText,
  FileImage,
  FileSpreadsheet,
  Trash2,
  Check,
  Loader2,
  RefreshCcw,
  Route,
  ShieldCheck,
  UserCheck,
} from "lucide-react";

import DetailRow from "../../layout/common/DetailRow";
import { useConfirmDialog } from "../../layout/common/ConfirmationModal";
import CandidatePipelineModalShell, {
  CandidateModalPrimaryButton,
  CandidateModalSecondaryButton,
  CandidateModalSection,
} from "../../recruitment/candidatePipeline/CandidatePipelineModalShell";
import CandidateModalSummary from "../../recruitment/candidatePipeline/CandidateModalSummary";
import CandidateTalentPoolDetailsPanel from "../../recruitment/candidatePipeline/CandidateTalentPoolDetailsPanel";
import ExpandableCandidateRemark from "../../recruitment/candidatePipeline/ExpandableCandidateRemark";
import NhoUploadModal from "./NhoUploadModal";
import NhoGoogleCalendarMonth from "./NhoGoogleCalendarMonth";
import PublicCsrFitAssessmentResultModal from "../publicAssessment/PublicCsrFitAssessmentResultModal";

import {
  offerApprovers,
  offerDecisionOptions,
  pipelineStages,
} from "../../../lib/utils/candidatePipeline/candidatePipelineConstants";

import {
  formatDateTime,
  formatCurrency,
} from "../../../lib/utils/candidatePipeline/candidatePipelineFormatters";

import {
  getNextStage,
  hasInterviewSchedule,
  getAssessmentResult,
  getDisplayInterviewStatus,
  getDisplayInterviewType,
  canScheduleInterview,
  getStageClass,
  getInterviewStatusClass,
  getAssessmentResultClass,
  getOfferApprovalClass,
  getOfferDecisionClass,
  getOfferApprovalSummary,
  isOfferApproved,
  buildOfferContractLink,
} from "../../../lib/utils/candidatePipeline/candidatePipelineHelpers";

import {
  getVisibleCandidateTimeline,
  getVisibleMovementReason,
  isPipelineStageAtOrAfter,
  normalizePipelineStageForVisibility,
  shouldShowAssessmentArtifactsForTimelineEntry,
} from "../../../lib/utils/candidatePipeline/candidatePipelineStageVisibility";

import {
  getNhoSaveResultAction,
} from "../../../lib/utils/candidatePipeline/nhoRequirementRouting";

import {
  getCandidatePipelineIdentityKey,
  getCandidatePipelineRecordId,
  isSameCandidatePipelineRecord,
  mergeCandidatePipelineRecord,
} from "../../../lib/utils/candidatePipeline/candidatePipelineIdentity";

import { useLocation, useNavigate } from "react-router-dom";
import { useCandidatePipeline } from "../../../services/context/CandidatePipelineContext";
import { useUser } from "../../../services/context/UserContext";
import GetAssessmentTimelineFiles from "../../../lib/utils/candidatePipeline/react-utils/GetAssessmentTimelineFiles";
import StatusModal from "../StatusModal";
import RevisedOfferModal from "./RevisedOfferModal";
import EmploymentOfferPdfPreviewModal from "../common/EmploymentOfferPdfPreviewModal";
import api from "../../../lib/axios/api-template";
import { getFinalInterviewForms } from "../../../lib/axios/getRecruitmentSettings";
import {
  findMatchingFinalInterviewForm,
  getCandidateAppliedPositionId,
  getCandidateAppliedPositionTitle,
  getFinalInterviewFormId,
  getFinalInterviewFormPositionId,
  getFinalInterviewFormPositionTitle,
} from "../../../lib/utils/recruitment/finalInterviewFormMatching";

const INCOMPLETE_ONBOARDING_STAGE = "For Onboarding - Incomplete Requirements";
const ONBOARDING_STAGE = "Onboarding";

const ACCEPTED_FILE_TYPES =
  ".pdf,.doc,.docx,.xls,.xlsx,.csv,.jpg,.jpeg,.png,.gif,.webp,.heic,.heif,.txt";

const SIBS_ASSESSMENT_LOGO_PREVIEW_URL = "/SiBSLogoNavy.png";
const EMPTY_DISPLAY_VALUE = "N/A";

function displayValueOrNA(value) {
  if (value === null || value === undefined) return EMPTY_DISPLAY_VALUE;

  const text = String(value).trim();
  if (!text || text === "—" || text === "-") return EMPTY_DISPLAY_VALUE;

  return value;
}

function formatCandidateDateOnly(value) {
  const text = String(value || "").trim();
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!match) return displayValueOrNA(formatDateTime(value));

  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );

  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function getCandidateCompactProfileSources(candidate = {}) {
  const metadata =
    (candidate.metadata && typeof candidate.metadata === "object"
      ? candidate.metadata
      : safeJsonParseValue(
          candidate.metadataJson || candidate.metadata_json,
          {},
        )) || {};

  const candidateSnapshot =
    candidate.candidateSnapshot ||
    candidate.candidate_snapshot ||
    metadata.candidateSnapshot ||
    metadata.candidate_snapshot ||
    metadata.candidate ||
    {};

  const talentPoolProfile =
    candidate.talentPoolProfile ||
    candidate.talent_pool_profile ||
    candidate.talentPoolApplication ||
    candidate.talent_pool_application ||
    metadata.talentPoolProfile ||
    metadata.talent_pool_profile ||
    metadata.talentPoolApplication ||
    metadata.talent_pool_application ||
    metadata.talentPool ||
    {};

  return [candidate, candidateSnapshot, talentPoolProfile, metadata].filter(
    Boolean,
  );
}

function pickCandidateCompactProfileValue(candidate = {}, keys = []) {
  const sources = getCandidateCompactProfileSources(candidate);

  for (const key of keys) {
    for (const source of sources) {
      const value = source?.[key];

      if (value !== null && value !== undefined && cleanText(value) !== "") {
        return value;
      }
    }
  }

  return "";
}

function getCandidateCompactProfileSummary(candidate = {}) {
  return {
    highestEducation: pickCandidateCompactProfileValue(candidate, [
      "education",
      "educationalAttainment",
      "educational_attainment",
      "highestEducationalAttainment",
      "highest_educational_attainment",
    ]),
    relevantExperience: pickCandidateCompactProfileValue(candidate, [
      "experienceYears",
      "experience_years",
      "relevantExperience",
      "relevant_experience",
      "industryRelevantExperience",
      "industry_relevant_experience",
      "lengthOfWorkExperience",
      "length_of_work_experience",
      "experienceLength",
      "experience_length",
    ]),
    expectedSalary: pickCandidateCompactProfileValue(candidate, [
      "expectedSalary",
      "expected_salary",
      "desiredSalary",
      "desired_salary",
      "salaryExpectation",
      "salary_expectation",
    ]),
    currentLocation: pickCandidateCompactProfileValue(candidate, [
      "currentLocation",
      "current_location",
      "applyingLocation",
      "applying_location",
      "applicationLocation",
      "application_location",
      "location",
      "site",
    ]),
  };
}

function activeCandidateRoleFallback(candidate = {}) {
  return cleanText(
    candidate.roleTitle ||
      candidate.roleAccount ||
      candidate.openPosition ||
      "",
  );
}

function isEmptyCandidateProfileValue(value) {
  if (value === null || value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value).length === 0;
  return cleanText(value) === "";
}

function safeCandidateProfileArray(value) {
  if (Array.isArray(value)) {
    return value.filter((item) => !isEmptyCandidateProfileValue(item));
  }

  if (typeof value === "string") {
    const parsed = safeJsonParseValue(value, null);

    if (Array.isArray(parsed)) {
      return parsed.filter((item) => !isEmptyCandidateProfileValue(item));
    }

    return value
      .split(",")
      .map((item) => cleanText(item))
      .filter(Boolean);
  }

  return [];
}

function displayCandidateProfileValue(value) {
  const list = safeCandidateProfileArray(value);

  if (list.length) {
    return list
      .map((item) => {
        if (typeof item === "object") {
          return (
            item.label ||
            item.value ||
            item.name ||
            item.title ||
            Object.values(item).filter(Boolean).join(" / ")
          );
        }

        return item;
      })
      .map((item) => cleanText(item))
      .filter(Boolean)
      .join(", ");
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  return displayValueOrNA(value);
}

function splitCandidateProfileFullName(fullName = "") {
  const parts = cleanText(fullName).split(/\s+/).filter(Boolean);

  if (!parts.length) {
    return {
      firstName: "",
      middleName: "",
      lastName: "",
    };
  }

  if (parts.length === 1) {
    return {
      firstName: parts[0],
      middleName: "",
      lastName: "",
    };
  }

  return {
    firstName: parts[0],
    middleName: parts.length > 2 ? parts.slice(1, -1).join(" ") : "",
    lastName: parts[parts.length - 1],
  };
}

function pickCandidateProfileArrayValue(candidate = {}, keys = []) {
  for (const key of keys) {
    const value = pickCandidateCompactProfileValue(candidate, [key]);
    const arrayValue = safeCandidateProfileArray(value);

    if (arrayValue.length) return arrayValue;
  }

  return [];
}

function buildCandidateProfileWorkExperiences(candidate = {}) {
  const workExperiences =
    pickCandidateProfileArrayValue(candidate, [
      "workExperiences",
      "work_experiences_json",
      "workExperiencesJson",
    ]) || [];

  if (workExperiences.length > 0) return workExperiences;

  const otherExperiences = pickCandidateProfileArrayValue(candidate, [
    "otherExperiences",
    "other_experiences_json",
    "otherExperiencesJson",
  ]);

  if (otherExperiences.length > 0) return otherExperiences;

  const primaryExperience = {
    industry: pickCandidateCompactProfileValue(candidate, [
      "industry",
      "industryRelevantExperience",
      "industry_relevant_experience",
      "industryExperience",
      "relevantExperience",
      "skillsLanguage",
      "skills_language",
    ]),
    lengthOfWorkExperience: pickCandidateCompactProfileValue(candidate, [
      "lengthOfWorkExperience",
      "length_of_work_experience",
      "experienceLength",
      "length",
    ]),
    years: pickCandidateCompactProfileValue(candidate, ["years"]),
    role: pickCandidateCompactProfileValue(candidate, [
      "experienceRole",
      "previousRole",
      "role",
    ]),
    company: pickCandidateCompactProfileValue(candidate, ["company"]),
    monthlyCompensation: pickCandidateCompactProfileValue(candidate, [
      "monthlyCompensation",
      "monthly_compensation",
    ]),
    reasonForLeaving: pickCandidateCompactProfileValue(candidate, [
      "reasonForLeaving",
      "reason_for_leaving",
    ]),
  };

  return Object.values(primaryExperience).some(
    (value) => !isEmptyCandidateProfileValue(value),
  )
    ? [primaryExperience]
    : [];
}

function buildCandidateProfileReferences(candidate = {}) {
  const references = pickCandidateProfileArrayValue(candidate, [
    "references",
    "references_json",
    "referencesJson",
  ]);

  if (references.length > 0) return references;

  return [
    {
      name: pickCandidateCompactProfileValue(candidate, [
        "reference1",
        "referenceName1",
        "reference1Name",
        "reference1_name",
      ]),
      phone: pickCandidateCompactProfileValue(candidate, [
        "reference1Phone",
        "referencePhone1",
        "reference1_phone",
      ]),
    },
    {
      name: pickCandidateCompactProfileValue(candidate, [
        "reference2",
        "referenceName2",
        "reference2Name",
        "reference2_name",
      ]),
      phone: pickCandidateCompactProfileValue(candidate, [
        "reference2Phone",
        "referencePhone2",
        "reference2_phone",
      ]),
    },
    {
      name: pickCandidateCompactProfileValue(candidate, [
        "reference3",
        "referenceName3",
        "reference3Name",
        "reference3_name",
      ]),
      phone: pickCandidateCompactProfileValue(candidate, [
        "reference3Phone",
        "referencePhone3",
        "reference3_phone",
      ]),
    },
  ].filter((reference) => reference.name || reference.phone);
}

function getCandidateExpandedProfileDetails(candidate = {}) {
  const fullName =
    pickCandidateCompactProfileValue(candidate, [
      "fullName",
      "full_name",
      "name",
      "candidateName",
    ]) || "";

  const splitName = splitCandidateProfileFullName(fullName);

  const workExperiences = buildCandidateProfileWorkExperiences(candidate);
  const primaryExperience = workExperiences[0] || {};
  const references = buildCandidateProfileReferences(candidate);
  const consentValue = pickCandidateCompactProfileValue(candidate, [
    "consentAccepted",
    "consent_accepted",
    "consent",
    "termsAccepted",
  ]);

  return {
    heardFrom: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "hearAboutUs",
        "hear_about_us",
        "heardFrom",
        "howHeard",
        "howDidYouHearAboutUs",
        "sources",
        "source",
      ]),
    ),
    openPosition:
      pickCandidateCompactProfileValue(candidate, [
        "openPosition",
        "open_position",
        "appliedPosition",
        "roleCapability",
        "role_capability",
        "roleTitle",
        "currentAppliedRole",
      ]) ||
      activeCandidateRoleFallback(candidate) ||
      "—",
    nickname: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, ["nickname"]),
    ),
    applyingLocation: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "applyingLocation",
        "applying_location",
        "applicationLocation",
        "locationApplyingFor",
        "site",
        "location",
      ]),
    ),
    referredBy:
      displayCandidateProfileValue(
        pickCandidateCompactProfileValue(candidate, [
          "referredBy",
          "referred_by",
          "whoReferredYou",
          "referrer",
          "createdBy",
        ]),
      ) || "Talent Pool",
    employeeId: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "employeeId",
        "referrerEmployeeId",
        "referrer_employee_id",
      ]),
    ),
    firstName: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, ["firstName", "first_name"]) ||
        splitName.firstName,
    ),
    lastName: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, ["lastName", "last_name"]) ||
        splitName.lastName,
    ),
    middleName: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, ["middleName", "middle_name"]) ||
        splitName.middleName,
    ),
    suffix: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, ["suffix", "extension"]),
    ),
    dateOfBirth: displayCandidateProfileValue(
      formatCandidateDateOnly(
        pickCandidateCompactProfileValue(candidate, [
          "dateOfBirth",
          "date_of_birth",
        ]),
      ),
    ),
    age: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "ageAsOfApplication",
        "age_as_of_application",
        "age",
      ]),
    ),
    email: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, ["email", "candidateEmail"]),
    ),
    phone1: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "phone1",
        "phoneNumber1",
        "contactNumber",
        "contact_number",
        "phone",
      ]),
    ),
    phone2: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, ["phone2", "phoneNumber2"]),
    ),
    physicalAddress: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "physicalAddress",
        "physical_address",
        "address",
      ]),
    ),
    workExperience: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "workExperience",
        "work_experience",
        "hasWorkExperience",
      ]),
    ),
    recentIndustry: displayCandidateProfileValue(
      primaryExperience.industry ||
        primaryExperience.industryRelevantExperience ||
        primaryExperience.relevantExperience ||
        primaryExperience.industryExperience,
    ),
    recentLength: displayCandidateProfileValue(
      primaryExperience.lengthOfWorkExperience ||
        primaryExperience.length_of_work_experience ||
        primaryExperience.length ||
        primaryExperience.experienceLength ||
        primaryExperience.years,
    ),
    recentRole: displayCandidateProfileValue(primaryExperience.role),
    recentCompany: displayCandidateProfileValue(primaryExperience.company),
    recentMonthlyCompensation: displayCandidateProfileValue(
      !isEmptyCandidateProfileValue(
        primaryExperience.monthlyCompensation ||
          primaryExperience.monthly_compensation,
      )
        ? formatCurrency(
            primaryExperience.monthlyCompensation ||
              primaryExperience.monthly_compensation,
          )
        : "—",
    ),
    recentReasonForLeaving: displayCandidateProfileValue(
      primaryExperience.reasonForLeaving ||
        primaryExperience.reason_for_leaving,
    ),
    educationalAttainment: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "educationalAttainment",
        "highestEducationalAttainment",
        "highest_educational_attainment",
      ]),
    ),
    affiliations: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "affiliations",
        "certifications",
        "affiliationsAndCertifications",
        "affiliations_certifications_json",
      ]),
    ),
    trainingAttended: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "trainingAttended",
        "training_attended",
      ]),
    ),
    fullyVaccinated: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "fullyVaccinated",
        "fully_vaccinated",
      ]),
    ),
    comfortableOnSite: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "comfortableOnSite",
        "comfortable_on_site",
      ]),
    ),
    willingGraveyard: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "willingGraveyard",
        "willing_graveyard",
      ]),
    ),
    employmentInterest: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "employmentInterest",
        "employment_interest",
      ]),
    ),
    remoteWorkAccess: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "remoteWorkAccess",
        "remote_work_access",
      ]),
    ),
    willingDrugTest: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "willingDrugTest",
        "willing_drug_test",
      ]),
    ),
    willingBackgroundCheck: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "willingBackgroundCheck",
        "willing_background_check",
      ]),
    ),
    reference1: references[0]
      ? displayCandidateProfileValue(
          (references[0].name || "—") +
            (references[0].phone ? " / " + references[0].phone : ""),
        )
      : "—",
    reference2: references[1]
      ? displayCandidateProfileValue(
          (references[1].name || "—") +
            (references[1].phone ? " / " + references[1].phone : ""),
        )
      : "—",
    reference3: references[2]
      ? displayCandidateProfileValue(
          (references[2].name || "—") +
            (references[2].phone ? " / " + references[2].phone : ""),
        )
      : "—",
    audioFileName: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "audioFileName",
        "audio_file_name",
        "audioUploadName",
      ]),
    ),
    attachmentFileName: displayCandidateProfileValue(
      pickCandidateCompactProfileValue(candidate, [
        "attachmentFileName",
        "attachment_file_name",
        "supportingFileName",
        "resumeFileName",
        "fileUploadName",
      ]),
    ),
    consentAccepted: displayCandidateProfileValue(
      consentValue === true ||
        consentValue === 1 ||
        consentValue === "1" ||
        consentValue === "true"
        ? "Yes"
        : consentValue === false ||
            consentValue === 0 ||
            consentValue === "0" ||
            consentValue === "false"
          ? "No"
          : "—",
    ),
  };
}

const MAJOR_REQUIREMENTS = [
  "Medical Records",
  "NBI Clearance",
  "Birth Certificate",
  "Valid ID",
];

const PRE_EMPLOYMENT_REQUIREMENT_GROUPS = [
  {
    id: "major",
    title: "Major Requirements",
    badge: "Required before Onboarding",
    requirements: MAJOR_REQUIREMENTS,
  },
  {
    id: "other",
    title: "Other Requirements",
    badge: "",
    requirements: [
      "Transcript of Records and/or Diploma",
      "ID picture (2 pcs passport size)",
      "Urinalysis, Fecalysis, Pregnancy Test, Drug Test, Chest X-ray",
      "TIN Verification Slip",
      "SSS E1 Form",
      "PhilHealth MDR",
      "Pag-IBIG MDF",
      "Vaccination Card",
    ],
  },
  {
    id: "previous-employment",
    title: "Previous Employment",
    badge: "",
    requirements: ["BIR 2316 Form", "Employment Certificate"],
  },
];

const ALL_REQUIREMENTS = PRE_EMPLOYMENT_REQUIREMENT_GROUPS.flatMap(
  (group) => group.requirements,
);

const ASSESSMENT_STATUS_OPTIONS = ["Pending", "Taken"];
const ASSESSMENT_FAILURE_THRESHOLD = 30;

const ASSESSMENT_RESULT_OPTIONS = [
  "Assessment Fit",
  "Assessment Not Fit",
  "For Reassessment",
];

const ASSESSMENT_STATUS_DROPDOWN_OPTIONS = ASSESSMENT_STATUS_OPTIONS.map(
  (option) => ({
    value: option,
    label: option,
  }),
);

const ASSESSMENT_RESULT_DROPDOWN_OPTIONS = ASSESSMENT_RESULT_OPTIONS.map(
  (option) => ({ value: option, label: option }),
);


function safeJsonParseValue(value, fallback = null) {
  if (!value) return fallback;

  if (typeof value === "object") return value;

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function getFinalInterviewSubmissions(candidate = {}) {
  const submittedForms =
    candidate.finalInterviewSubmittedForms ||
    candidate.final_interview_submitted_forms ||
    candidate.finalInterviewSubmissions ||
    candidate.final_interview_submissions ||
    candidate.submittedFinalInterviewForms ||
    candidate.final_interview_submissions_json ||
    [];

  const parsedForms = Array.isArray(submittedForms)
    ? submittedForms
    : safeJsonParseValue(submittedForms, []);

  return [...(parsedForms || [])].filter(Boolean);
}

function getFinalInterviewSubmissionId(submission = {}) {
  return cleanText(
    submission.id ||
      submission.submissionId ||
      submission.submission_id ||
      submission.formSubmissionId ||
      submission.form_submission_id ||
      "",
  );
}

function getFinalInterviewAttemptNo(submission = {}, fallback = 1) {
  const value = Number(
    submission.attemptNo ||
      submission.attempt_no ||
      submission.attempt ||
      fallback,
  );

  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function isFinalInterviewSubmissionStarted(submission = {}) {
  const status = cleanText(
    submission.status ||
      submission.interviewStatus ||
      submission.interview_status ||
      "",
  ).toLowerCase();

  return Boolean(
    ["in progress", "started", "completed"].includes(status) ||
      submission.startedAt ||
      submission.startedAtIso ||
      submission.started_at ||
      submission.started_at_iso ||
      submission.submittedAt ||
      submission.submittedAtIso ||
      submission.submitted_at ||
      submission.submitted_at_iso ||
      submission.completedAt ||
      submission.completedAtIso ||
      submission.completed_at ||
      submission.completed_at_iso,
  );
}

function isFinalInterviewSubmissionCompleted(submission = {}) {
  const status = cleanText(
    submission.status ||
      submission.interviewStatus ||
      submission.interview_status ||
      "",
  ).toLowerCase();

  return Boolean(
    status === "completed" ||
      submission.submittedAt ||
      submission.submittedAtIso ||
      submission.submitted_at ||
      submission.submitted_at_iso ||
      submission.completedAt ||
      submission.completedAtIso ||
      submission.completed_at ||
      submission.completed_at_iso,
  );
}

function getLatestFinalInterviewSubmission(candidate = {}) {
  const parsedForms = getFinalInterviewSubmissions(candidate);

  return [...parsedForms]
    .map((submission, index) => ({
      submission,
      attemptNo: getFinalInterviewAttemptNo(
        submission,
        index + 1,
      ),
    }))
    .sort((first, second) => {
      if (second.attemptNo !== first.attemptNo) {
        return second.attemptNo - first.attemptNo;
      }

      const firstSubmission = first.submission || {};
      const secondSubmission = second.submission || {};

      const firstTime = new Date(
        firstSubmission.completedAtIso ||
          firstSubmission.completed_at_iso ||
          firstSubmission.submittedAtIso ||
          firstSubmission.submitted_at_iso ||
          firstSubmission.startedAtIso ||
          firstSubmission.started_at_iso ||
          firstSubmission.completedAt ||
          firstSubmission.completed_at ||
          firstSubmission.submittedAt ||
          firstSubmission.submitted_at ||
          firstSubmission.startedAt ||
          firstSubmission.started_at ||
          firstSubmission.createdAt ||
          firstSubmission.created_at ||
          0,
      ).getTime();

      const secondTime = new Date(
        secondSubmission.completedAtIso ||
          secondSubmission.completed_at_iso ||
          secondSubmission.submittedAtIso ||
          secondSubmission.submitted_at_iso ||
          secondSubmission.startedAtIso ||
          secondSubmission.started_at_iso ||
          secondSubmission.completedAt ||
          secondSubmission.completed_at ||
          secondSubmission.submittedAt ||
          secondSubmission.submitted_at ||
          secondSubmission.startedAt ||
          secondSubmission.started_at ||
          secondSubmission.createdAt ||
          secondSubmission.created_at ||
          0,
      ).getTime();

      return (
        (Number.isFinite(secondTime) ? secondTime : 0) -
        (Number.isFinite(firstTime) ? firstTime : 0)
      );
    })[0]?.submission;
}

function getTimelineFinalInterviewScoreSummary(item = {}, candidate = {}) {
  const latestSubmission = getLatestFinalInterviewSubmission(candidate) || {};

  const directSummary =
    item.scoreSummary ||
    item.score_summary ||
    item.extra?.scoreSummary ||
    item.extra?.score_summary ||
    item.finalInterviewScoreSummary ||
    item.final_interview_score_summary ||
    latestSubmission.scoreSummary ||
    latestSubmission.score_summary ||
    latestSubmission.finalInterviewScoreSummary ||
    latestSubmission.final_interview_score_summary ||
    {};

  const parsedSummary = safeJsonParseValue(directSummary, directSummary) || {};

  const finalInterviewSummary =
    parsedSummary.finalInterview ||
    parsedSummary.final_interview ||
    parsedSummary.finalInterviewSummary ||
    parsedSummary.final_interview_summary ||
    parsedSummary.finalInterviewScoreSummary ||
    parsedSummary.final_interview_score_summary ||
    {};

  const parsedFinalInterviewSummary =
    safeJsonParseValue(finalInterviewSummary, finalInterviewSummary) || {};

  const directResult =
    item.finalInterviewResult ||
    item.final_interview_result ||
    item.interviewResult ||
    item.interview_result ||
item.extra?.finalInterviewResult ||
    item.extra?.final_interview_result ||
    item.extra?.interviewResult ||
    item.extra?.interview_result ||
    parsedFinalInterviewSummary.finalInterviewResult ||
    parsedFinalInterviewSummary.final_interview_result ||
    parsedFinalInterviewSummary.finalResult ||
    parsedFinalInterviewSummary.final_result ||
    parsedFinalInterviewSummary.interviewResult ||
    parsedFinalInterviewSummary.interview_result ||
    parsedFinalInterviewSummary.result ||
    latestSubmission.finalInterviewResult ||
    latestSubmission.final_interview_result ||
    latestSubmission.interviewResult ||
    latestSubmission.interview_result ||
    "";

  const directScore =
    item.finalInterviewScore ||
    item.final_interview_score ||
    item.interviewScore ||
    item.interview_score ||
    item.extra?.finalInterviewScore ||
    item.extra?.final_interview_score ||
    item.extra?.interviewScore ||
    item.extra?.interview_score ||
    parsedFinalInterviewSummary.finalInterviewScore ||
    parsedFinalInterviewSummary.final_interview_score ||
    parsedFinalInterviewSummary.interviewScore ||
    parsedFinalInterviewSummary.interview_score ||
    parsedFinalInterviewSummary.totalScore ||
    parsedFinalInterviewSummary.total_score ||
    parsedFinalInterviewSummary.score ||
    latestSubmission.finalInterviewScore ||
    latestSubmission.final_interview_score ||
    latestSubmission.interviewScore ||
    latestSubmission.interview_score ||
    "";

  const directMaxScore =
    item.finalInterviewMaxScore ||
    item.final_interview_max_score ||
    item.extra?.finalInterviewMaxScore ||
    item.extra?.final_interview_max_score ||
    parsedFinalInterviewSummary.finalInterviewMaxScore ||
    parsedFinalInterviewSummary.final_interview_max_score ||
    parsedFinalInterviewSummary.maxScore ||
    parsedFinalInterviewSummary.max_score ||
    parsedFinalInterviewSummary.totalPossibleScore ||
    parsedFinalInterviewSummary.total_possible_score ||
    latestSubmission.finalInterviewMaxScore ||
    latestSubmission.final_interview_max_score ||
    "";

  const directPercentage =
    item.finalInterviewPercentage ||
    item.final_interview_percentage ||
    item.extra?.finalInterviewPercentage ||
    item.extra?.final_interview_percentage ||
    parsedFinalInterviewSummary.finalInterviewPercentage ||
    parsedFinalInterviewSummary.final_interview_percentage ||
    parsedFinalInterviewSummary.percentage ||
    parsedFinalInterviewSummary.percent ||
    parsedFinalInterviewSummary.scorePercentage ||
    parsedFinalInterviewSummary.score_percentage ||
    latestSubmission.finalInterviewPercentage ||
    latestSubmission.final_interview_percentage ||
    "";

  const ratingCount =
    item.finalInterviewRatingCount ||
    item.final_interview_rating_count ||
    item.extra?.finalInterviewRatingCount ||
    item.extra?.final_interview_rating_count ||
    parsedFinalInterviewSummary.finalInterviewRatingCount ||
    parsedFinalInterviewSummary.final_interview_rating_count ||
    parsedFinalInterviewSummary.answeredRatingFields ||
    parsedFinalInterviewSummary.answered_rating_fields ||
    parsedFinalInterviewSummary.ratingCount ||
    parsedFinalInterviewSummary.rating_count ||
    parsedSummary.finalInterviewRatingCount ||
    parsedSummary.final_interview_rating_count ||
    parsedSummary.finalInterviewAnsweredRatingFields ||
    parsedSummary.final_interview_answered_rating_fields ||
    latestSubmission.finalInterviewRatingCount ||
    latestSubmission.final_interview_rating_count ||
    "";

  return {
    ...parsedSummary,
    ...parsedFinalInterviewSummary,
    finalInterviewResult: directResult,
    final_interview_result: directResult,
    finalResult: directResult,
    final_result: directResult,
    result: directResult,
    finalInterviewScore: directScore,
    final_interview_score: directScore,
    totalScore: directScore,
    total_score: directScore,
    score: directScore,
    finalInterviewMaxScore: directMaxScore,
    final_interview_max_score: directMaxScore,
    maxScore: directMaxScore,
    max_score: directMaxScore,
    finalInterviewPercentage: directPercentage,
    final_interview_percentage: directPercentage,
    percentage: directPercentage,
    percent: directPercentage,
    finalInterviewRatingCount: ratingCount,
    final_interview_rating_count: ratingCount,
  };
}

function isNoRatingFinalInterviewValue(value = "") {
  const text = cleanText(value).toLowerCase();

  return (
    !text ||
    text === "no rating" ||
    text === "no rating recorded" ||
    text === "not rated" ||
    text === "n/a" ||
    text === "na" ||
    text === "none" ||
    text === "—" ||
    text === "-"
  );
}

function hasFinalInterviewRating(scoreSummary = {}) {
  const directResult =
    scoreSummary.finalInterviewResult ||
    scoreSummary.final_interview_result ||
    scoreSummary.finalResult ||
    scoreSummary.final_result ||
    scoreSummary.interviewResult ||
    scoreSummary.interview_result ||
    "";

  if (directResult && !isNoRatingFinalInterviewValue(directResult)) {
    return true;
  }

  const ratingCount = Number(
    scoreSummary.finalInterviewRatingCount ??
      scoreSummary.final_interview_rating_count ??
      scoreSummary.answeredRatingFields ??
      scoreSummary.answered_rating_fields ??
      scoreSummary.ratingCount ??
      scoreSummary.rating_count ??
      "",
  );

  if (Number.isFinite(ratingCount) && ratingCount > 0) {
    return true;
  }

  const finalScore =
    scoreSummary.finalInterviewScore ??
    scoreSummary.final_interview_score ??
    scoreSummary.interviewScore ??
    scoreSummary.interview_score ??
    "";

  const finalPercentage =
    scoreSummary.finalInterviewPercentage ??
    scoreSummary.final_interview_percentage ??
    "";

  return cleanText(finalScore) !== "" || cleanText(finalPercentage) !== "";
}

function getFinalInterviewResult(scoreSummary = {}) {
  const directResult =
    scoreSummary.finalInterviewResult ||
    scoreSummary.final_interview_result ||
    scoreSummary.finalResult ||
    scoreSummary.final_result ||
    scoreSummary.interviewResult ||
    scoreSummary.interview_result ||
    "";

  if (directResult && !isNoRatingFinalInterviewValue(directResult)) {
    return cleanText(directResult);
  }

  if (!hasFinalInterviewRating(scoreSummary)) {
    return "";
  }

  if (typeof scoreSummary.passed === "boolean") {
    return scoreSummary.passed ? "Passed" : "Failed";
  }

  const totalScore = Number(
    scoreSummary.finalInterviewScore ??
      scoreSummary.final_interview_score ??
      scoreSummary.interviewScore ??
      scoreSummary.interview_score,
  );

  const passingScore = Number(
    scoreSummary.finalInterviewPassingScore ??
      scoreSummary.final_interview_passing_score ??
      scoreSummary.passingScore ??
      scoreSummary.passing_score ??
      80,
  );

  if (Number.isFinite(totalScore) && Number.isFinite(passingScore)) {
    return totalScore >= passingScore ? "Passed" : "Failed";
  }

  return "";
}

function getFinalInterviewScoreDisplay(scoreSummary = {}) {
  if (!hasFinalInterviewRating(scoreSummary)) {
    return "";
  }

  const totalScore =
    scoreSummary.finalInterviewScore ??
    scoreSummary.final_interview_score ??
    scoreSummary.interviewScore ??
    scoreSummary.interview_score ??
    "";

  const maxScore =
    scoreSummary.finalInterviewMaxScore ??
    scoreSummary.final_interview_max_score ??
    scoreSummary.maxScore ??
    scoreSummary.max_score ??
    "";

  const percentage =
    scoreSummary.finalInterviewPercentage ??
    scoreSummary.final_interview_percentage ??
    scoreSummary.percentage ??
    scoreSummary.percent ??
    "";

  if (totalScore !== "" && maxScore !== "") {
    return `${totalScore} / ${maxScore}`;
  }

  if (percentage !== "") {
    return `${percentage}%`;
  }

  if (totalScore !== "") {
    return String(totalScore);
  }

  return "";
}


function getJobEvaluationScoreDisplay(scoreSummary = {}) {
  const directSummary =
    scoreSummary.jobEvaluation ||
    scoreSummary.job_evaluation ||
    scoreSummary.jobEvaluationScore ||
    scoreSummary.job_evaluation_score ||
    {};

  const parsedSummary =
    safeJsonParseValue(directSummary, directSummary) || {};

  const totalScore =
    parsedSummary.totalScore ??
    parsedSummary.total_score ??
    parsedSummary.percentageScore ??
    parsedSummary.percentage_score ??
    parsedSummary.score ??
    scoreSummary.jobEvaluationTotalScore ??
    scoreSummary.job_evaluation_total_score ??
    scoreSummary.jobEvaluationPercentage ??
    scoreSummary.job_evaluation_percentage ??
    "";

  if (cleanText(totalScore) === "") {
    return "";
  }

  const maximumScore =
    parsedSummary.maxScore ??
    parsedSummary.max_score ??
    parsedSummary.maximumScore ??
    parsedSummary.maximum_score ??
    scoreSummary.jobEvaluationMaxScore ??
    scoreSummary.job_evaluation_max_score ??
    100;

  const rankValue =
    parsedSummary.rank ??
    parsedSummary.jobEvaluationRank ??
    parsedSummary.job_evaluation_rank ??
    scoreSummary.jobEvaluationRank ??
    scoreSummary.job_evaluation_rank ??
    "";

  function formatScoreValue(value, fallback = "") {
    if (value === null || value === undefined || value === "") {
      return fallback;
    }

    const numberValue = Number(value);

    if (!Number.isFinite(numberValue)) {
      return cleanText(value);
    }

    return numberValue.toLocaleString("en-PH", {
      maximumFractionDigits: 2,
    });
  }

  const scoreText = formatScoreValue(totalScore);
  const maximumText = formatScoreValue(maximumScore, "100");
  const cleanRank = cleanText(rankValue).replace(/^rank\s+/i, "");

  return `${scoreText} / ${maximumText}${
    cleanRank ? ` · Rank ${cleanRank}` : ""
  }`;
}

function getJobEvaluationSummaryLink(candidate = {}, submission = {}) {
  const rawLink = cleanText(
    submission.savedFormLink ||
      submission.saved_form_link ||
      submission.jobEvaluationLink ||
      submission.job_evaluation_link ||
      candidate.jobEvaluationLink ||
      candidate.job_evaluation_link ||
      candidate.savedFormLink ||
      candidate.saved_form_link ||
      "",
  );

  return rawLink ? resolveFinalInterviewFormLink(rawLink) : "";
}

function getJobEvaluationRemarksDisplay(submission = {}) {
  const directRemarks = cleanText(
    submission.jobEvaluationRemarks ||
      submission.job_evaluation_remarks ||
      submission.evaluationRemarks ||
      submission.evaluation_remarks ||
      submission.remarks ||
      submission.interviewNotes ||
      submission.interview_notes ||
      "",
  );

  if (directRemarks) return directRemarks;

  const answers =
    safeJsonParseValue(submission.answers, submission.answers) || {};

  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    return "";
  }

  const savedRemarks = Object.entries(answers)
    .filter(([key]) =>
      String(key || "").startsWith("__final_interview_remark__"),
    )
    .map(([, value]) => cleanText(value))
    .filter(Boolean);

  return [...new Set(savedRemarks)].join("\n");
}

function getFinalInterviewResultClass(result = "") {
  const value = cleanText(result).toLowerCase();

  if (
    value.includes("pass") ||
    value.includes("fit") ||
    value.includes("recommended") ||
    value.includes("hire")
  ) {
    return "border-emerald-100 bg-emerald-50 text-emerald-700";
  }

  if (
    value.includes("fail") ||
    value.includes("not") ||
    value.includes("reject") ||
    value.includes("decline")
  ) {
    return "border-red-100 bg-red-50 text-red-700";
  }

  return "border-blue-100 bg-blue-50 text-sibs-navy";
}

function formatAssessmentScoreDisplay(value) {
  const text = cleanText(value);

  if (!text) return "";

  const numberValue = Number(text);

  if (!Number.isFinite(numberValue)) return text;

  return `${numberValue.toLocaleString("en-PH", {
    maximumFractionDigits: 2,
  })} / 100`;
}

function getAssessmentSummaryTestType(candidate = {}) {
  return (
    cleanText(
      candidate.assessmentType ||
        candidate.assessment_type ||
        candidate.assessmentTestType ||
        candidate.assessment_test_type ||
        candidate.testType ||
        candidate.test_type,
    ) || "Online Assessment"
  );
}

function getAssessmentSummaryOutcome(candidate = {}) {
  // CSR-Fit stores a *provisional behavioral* percentage, not a complete
  // cognitive/overall grade. Never infer a Pass/Fail from that number.
  if (cleanText(candidate.assessmentResult || candidate.assessment_result).toLowerCase() === 'submitted') return 'Submitted';
  const rawScore =
    candidate.assessmentScore ??
    candidate.assessment_score ??
    "";
  const scoreText = cleanText(rawScore);

  if (scoreText) {
    const numericScore = Number(scoreText);

    if (Number.isFinite(numericScore)) {
      return numericScore < ASSESSMENT_FAILURE_THRESHOLD ? "Failed" : "Passed";
    }
  }

  const result = cleanText(getAssessmentResult(candidate));
  const normalizedResult = result.toLowerCase();

  if (
    normalizedResult.includes("not fit") ||
    normalizedResult.includes("fail") ||
    normalizedResult.includes("reject")
  ) {
    return "Failed";
  }

  if (
    normalizedResult.includes("fit") ||
    normalizedResult.includes("pass") ||
    normalizedResult.includes("recommend")
  ) {
    return "Passed";
  }

  return displayValueOrNA(result);
}

function getSummaryOutcomeTextClass(value = "") {
  const normalizedValue = cleanText(value).toLowerCase();

  if (
    normalizedValue.includes("pass") ||
    normalizedValue.includes("fit") ||
    normalizedValue.includes("recommend") ||
    normalizedValue.includes("hire")
  ) {
    return "text-emerald-600";
  }

  if (
    normalizedValue.includes("fail") ||
    normalizedValue.includes("not") ||
    normalizedValue.includes("reject") ||
    normalizedValue.includes("decline")
  ) {
    return "text-red-600";
  }

  return "text-sibs-navy";
}

function getTimelineAssessmentScore(item = {}) {
  return (
    item.assessmentScore ??
    item.assessment_score ??
    item.extra?.assessmentScore ??
    item.extra?.assessment_score ??
    ""
  );
}

function cleanText(value) {
  return String(value ?? "").trim();
}

function formatCurrentAuditActorLabel(user = {}) {
  const accessLabels = {
    1: "TA",
    2: "HR",
    3: "HR Admin",
    7: "Super Admin",
  };

  const accessValues = getInternalNhoAdminAccessValues(user);
  const highestAccess = accessValues.length
    ? Math.max(...accessValues)
    : Number(user?.adminAccess || user?.admin_access || 0);

  const normalizedRole = normalizeInternalNhoRole(
    user?.resolvedRole ||
      user?.resolved_role ||
      user?.role ||
      user?.userRole ||
      user?.user_role ||
      user?.adminRole ||
      user?.admin_role ||
      user?.roleName ||
      user?.role_name ||
      "",
  );

  const roleLabels = {
    ta: "TA",
    talent_acquisition: "TA",
    hr: "HR",
    human_resource: "HR",
    human_resources: "HR",
    hr_admin: "HR Admin",
    hradmin: "HR Admin",
    super_admin: "Super Admin",
    superadmin: "Super Admin",
  };

  const accessLabel =
    accessLabels[highestAccess] || roleLabels[normalizedRole] || "User";

  const displayName = cleanText(
    user?.fullName ||
      user?.full_name ||
      user?.name ||
      [user?.firstName, user?.middleName, user?.lastName]
        .map(cleanText)
        .filter(Boolean)
        .join(" ") ||
      [user?.first_name, user?.middle_name, user?.last_name]
        .map(cleanText)
        .filter(Boolean)
        .join(" ") ||
      user?.sibs_id ||
      user?.sibsId ||
      user?.username ||
      "",
  );

  return `${accessLabel} - ${displayName || "Unknown User"}`;
}


function normalizeInternalNhoRole(value = "") {
  return cleanText(value)
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function getInternalNhoAdminAccessValues(user = {}) {
  const directValues = [
    user?.adminAccess,
    user?.admin_access,
    user?.gy_user_access,
    user?.access,
    user?.adminLevel,
    user?.admin_level,
  ];

  const assignedValues = Array.isArray(user?.assignedAccounts)
    ? user.assignedAccounts.flatMap((account) => [
        account?.adminAccess,
        account?.admin_access,
        account?.gy_user_access,
        account?.access,
      ])
    : [];

  return [...directValues, ...assignedValues]
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value));
}

function canInternalRescheduleNho(user = {}) {
  const allowedAccessValues = new Set([1, 2, 3, 7]);

  if (
    getInternalNhoAdminAccessValues(user).some((value) =>
      allowedAccessValues.has(value),
    )
  ) {
    return true;
  }

  const roleCandidates = [
    user?.resolvedRole,
    user?.resolved_role,
    user?.role,
    user?.userRole,
    user?.user_role,
    user?.adminRole,
    user?.admin_role,
    user?.roleName,
    user?.role_name,
  ]
    .map(normalizeInternalNhoRole)
    .filter(Boolean);

  const allowedRoles = new Set([
    "ta",
    "talent_acquisition",
    "hr",
    "human_resource",
    "human_resources",
    "hr_admin",
    "hradmin",
    "super_admin",
    "superadmin",
  ]);

  return roleCandidates.some((role) => allowedRoles.has(role));
}

function getCandidatePipelineDeleteFileDisplay(file = {}) {
  const requirement =
    getOfficialRequirementFromFile(file) ||
    cleanText(
      file.requirement ||
        file.label ||
        file.category ||
        file.title,
    );

  if (requirement) {
    return `the selected file for ${requirement}`;
  }

  const rawName = cleanText(
    file.fileName ||
      file.savedFileName ||
      file.filename ||
      file.name,
  );

  if (!rawName) return "the selected document";

  const extensionMatch = rawName.match(/(\.[a-zA-Z0-9]{1,10})$/);
  const extension = extensionMatch?.[1] || "";
  const baseName = extension
    ? rawName.slice(0, -extension.length)
    : rawName;

  if (rawName.length <= 56) {
    return `"${rawName}"`;
  }

  return `"${baseName.slice(0, 44).trim()}...${extension}"`;
}

function getHistoryTitle(item = {}) {
  return cleanText(
    item.stage ||
      item.title ||
      item.pipelineStage ||
      item.pipeline_stage ||
      item.currentStage ||
      item.current_stage ||
      item.status ||
      "",
  );
}

function isUncommittedPrfStatusTimelineEntry(item = {}) {
  const reasonText = cleanText(
    item.reason ||
      item.description ||
      item.message ||
      item.note ||
      "",
  ).toLowerCase();

  const remarksText = cleanText(item.remarks).toLowerCase();
  const stageText = getHistoryTitle(item).toLowerCase();

  const isPrfSelectionOnly =
    /^prf status (?:updated|changed) to (?:matched|not matched)\.?$/.test(
      reasonText,
    ) ||
    /^prf status:\s*(?:matched|not matched)\.?$/.test(remarksText);

  const hasCommittedMovement = Boolean(
    cleanText(
      item.toStage ||
        item.to_stage ||
        item.extra?.toStage ||
        item.extra?.to_stage ||
        "",
    ),
  );

  const isCommittedStage = [
    "online assessment",
    "drop-off",
    "drop off",
  ].includes(stageText);

  return isPrfSelectionOnly && !hasCommittedMovement && !isCommittedStage;
}

function isFinalInterviewTimelineItem(item = {}) {
  const stageText = getHistoryTitle(item).toLowerCase();
  const reasonText = cleanText(item.reason).toLowerCase();
  const remarksText = cleanText(item.remarks).toLowerCase();

  return (
    stageText === "interviewed" ||
    stageText.includes("final interview") ||
    reasonText.includes("final interview") ||
    reasonText.includes("job evaluation") ||
    remarksText.includes("final interview") ||
    remarksText.includes("job evaluation")
  );
}


function getLatestFinalInterviewTimelineIndex(items = []) {
  const safeItems = Array.isArray(items)
    ? items
    : [];

  for (
    let index = safeItems.length - 1;
    index >= 0;
    index -= 1
  ) {
    if (isFinalInterviewTimelineItem(safeItems[index])) {
      return index;
    }
  }

  return -1;
}

function normalizeRequirement(value = "") {
  return cleanText(value).toLowerCase().replace(/\s+/g, " ");
}

function normalizeRequirementSlug(value = "") {
  return cleanText(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function getOfficialRequirementMatch(value = "") {
  const key = normalizeRequirementSlug(value);

  if (!key) return "";

  return (
    ALL_REQUIREMENTS.find((requirement) => {
      const requirementKey = normalizeRequirementSlug(requirement);

      return (
        key === requirementKey ||
        key.startsWith(`${requirementKey}_`) ||
        key.includes(requirementKey)
      );
    }) || ""
  );
}

function getOfficialRequirementFromFile(file = {}) {
  const directRequirement =
    file.requirement || file.label || file.category || file.title || "";

  const directMatch = getOfficialRequirementMatch(directRequirement);

  if (directMatch) return directMatch;

  const filename =
    file.savedFileName ||
    file.saved_file_name ||
    file.filename ||
    file.storedFileName ||
    file.stored_file_name ||
    file.fileName ||
    file.name ||
    file.originalName ||
    file.originalname ||
    file.filePath ||
    file.storedPath ||
    "";

  return getOfficialRequirementMatch(filename);
}

function isOfficialNhoFile(file = {}) {
  return Boolean(getOfficialRequirementFromFile(file));
}

function isMajorRequirement(requirement = "") {
  const key = normalizeRequirement(requirement);

  return MAJOR_REQUIREMENTS.some(
    (item) => normalizeRequirement(item) === key,
  );
}

function formatFileSize(size = 0) {
  const numberSize = Number(size || 0);

  if (!numberSize) return EMPTY_DISPLAY_VALUE;

  const kb = numberSize / 1024;

  if (kb < 1024) return `${kb.toFixed(1)} KB`;

  return `${(kb / 1024).toFixed(1)} MB`;
}

function getFileIcon(fileName = "") {
  const value = String(fileName || "").toLowerCase();

  if (/\.(jpg|jpeg|png|gif|webp|heic|heif)$/i.test(value)) return FileImage;
  if (/\.(xls|xlsx|csv)$/i.test(value)) return FileSpreadsheet;

  return FileText;
}

function getCurrentTimestamp() {
  return formatHrisDateTimeLocalized(new Date(), "en-PH", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getApiErrorMessage(error, fallback = "Request failed.") {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    fallback
  );
}

function getResolvedFileUrl(fileUrl = "") {
  const value = cleanText(fileUrl);

  if (!value) return "";

  if (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("data:") ||
    value.startsWith("blob:")
  ) {
    return value;
  }

  const apiBaseUrl = cleanText(import.meta.env.VITE_API_URL).replace(/\/+$/, "");

  if (value.startsWith("/api/") && apiBaseUrl) {
    return `${apiBaseUrl}${value}`;
  }

  return value;
}

function normalizeOnlineInterviewLink(value = "") {
  const rawLink = cleanText(value);

  if (!rawLink) return "";

  if (/^https?:\/\//i.test(rawLink)) {
    return rawLink;
  }

  if (/^\/\//.test(rawLink)) {
    return `https:${rawLink}`;
  }

  if (/^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(rawLink)) {
    return `https://${rawLink}`;
  }

  return rawLink;
}

function isRawBrowserFile(file) {
  return typeof File !== "undefined" && file instanceof File;
}

function buildCandidatePipelineFileUrl(candidateId = "", file = {}) {
  const filename =
    file.savedFileName ||
    file.saved_file_name ||
    file.filename ||
    file.storedFileName ||
    file.stored_file_name ||
    file.fileName ||
    file.name ||
    "";

  if (!candidateId || !filename) return "";

  return `/api/candidate-pipeline/file/${encodeURIComponent(
    candidateId,
  )}/${encodeURIComponent(filename)}`;
}

function normalizeUploadedFile(file = {}, candidateId = "") {
  const savedFileName =
    file.savedFileName ||
    file.saved_file_name ||
    file.filename ||
    file.storedFileName ||
    file.stored_file_name ||
    "";

  /*
   * Keep Candidate Pipeline display names aligned with the actual physical
   * file stored on the server. Unsaved local uploads fall back to the
   * original browser filename until the backend returns savedFileName.
   */
  const fileName =
    savedFileName ||
    file.fileName ||
    file.name ||
    file.originalName ||
    file.originalname ||
    "";

  const rawFileUrl =
    file.fileUrl ||
    file.url ||
    file.dataUrl ||
    file.previewUrl ||
    file.downloadUrl ||
    buildCandidatePipelineFileUrl(candidateId, {
      ...file,
      fileName,
      savedFileName,
    });

  const officialRequirement = getOfficialRequirementFromFile({
    ...file,
    savedFileName,
    fileName,
  });

  return {
    ...file,
    id:
      file.id ||
      file.fileId ||
      file.file_id ||
      `NHO-FILE-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    requirement:
      officialRequirement ||
      file.requirement ||
      file.label ||
      file.category ||
      "",
    fileName,
    savedFileName,
    filename: file.filename || savedFileName,
    fileSize: file.fileSize || file.size || 0,
    fileType:
      file.fileType ||
      file.type ||
      file.mimetype ||
      file.mimeType ||
      "application/octet-stream",
    fileUrl: getResolvedFileUrl(rawFileUrl),
    filePath: file.filePath || file.storedPath || file.path || "",
    storedPath: file.storedPath || file.filePath || file.path || "",
    uploadedAt:
      file.uploadedAt ||
      file.uploaded_at ||
      file.createdAt ||
      file.created_at ||
      file.updatedAt ||
      file.updated_at ||
      "",
uploadedBy:
      file.uploadedBy ||
      file.uploaded_by ||
      file.createdBy ||
      file.created_by ||
      file.updatedBy ||
      file.updated_by ||
      "",
    applicantFolderName:
      file.applicantFolderName ||
      file.applicant_folder_name ||
      file.folderName ||
      "",
    candidatePipelineId:
      file.candidatePipelineId ||
      file.candidate_pipeline_id ||
      file.ownerCandidatePipelineId ||
      file.owner_candidate_pipeline_id ||
      candidateId ||
      "",
    candidate_pipeline_id:
      file.candidate_pipeline_id ||
      file.candidatePipelineId ||
      file.owner_candidate_pipeline_id ||
      file.ownerCandidatePipelineId ||
      candidateId ||
      "",
    ownerCandidatePipelineId:
      file.ownerCandidatePipelineId ||
      file.owner_candidate_pipeline_id ||
      file.candidatePipelineId ||
      file.candidate_pipeline_id ||
      candidateId ||
      "",
    owner_candidate_pipeline_id:
      file.owner_candidate_pipeline_id ||
      file.ownerCandidatePipelineId ||
      file.candidate_pipeline_id ||
      file.candidatePipelineId ||
      candidateId ||
      "",
    rawFile: file.rawFile || null,
  };
}

function getNhoFileOwnerRecordId(file = {}) {
  return cleanText(
    file.ownerCandidatePipelineId ||
      file.owner_candidate_pipeline_id ||
      file.candidatePipelineId ||
      file.candidate_pipeline_id,
  );
}

function isNhoFileOwnedByCandidate(
  file = {},
  candidateRecordId = "",
) {
  const expectedRecordId = cleanText(
    candidateRecordId,
  ).toLowerCase();

  const ownerRecordId = getNhoFileOwnerRecordId(
    file,
  ).toLowerCase();

  if (!expectedRecordId || !ownerRecordId) {
    return true;
  }

  return ownerRecordId === expectedRecordId;
}

function normalizeOfficialUploadedFile(file = {}, candidateId = "") {
  if (!isOfficialNhoFile(file)) return null;

  return normalizeUploadedFile(file, candidateId);
}

function filterOfficialUploadedFiles(files = [], candidateId = "") {
  return files
    .filter(Boolean)
    .filter((file) =>
      isNhoFileOwnedByCandidate(
        file,
        candidateId,
      ),
    )
    .map((file) => normalizeOfficialUploadedFile(file, candidateId))
    .filter(Boolean)
    .filter((file) =>
      isNhoFileOwnedByCandidate(
        file,
        candidateId,
      ),
    );
}

function getRequirementSortIndex(requirement = "") {
  const key = normalizeRequirement(requirement);

  const index = ALL_REQUIREMENTS.findIndex(
    (item) => normalizeRequirement(item) === key,
  );

  return index === -1 ? 9999 : index;
}

function getNhoFileIdentity(file = {}) {
  const safeFile = file && typeof file === "object" ? file : {};

  return cleanText(
    safeFile.storedPath ||
      safeFile.stored_path ||
      safeFile.filePath ||
      safeFile.file_path ||
      safeFile.savedFileName ||
      safeFile.saved_file_name ||
      safeFile.filename ||
      safeFile.fileUrl ||
      safeFile.url ||
      safeFile.id ||
      `${safeFile.fileName || safeFile.name || "file"}:${safeFile.fileSize || safeFile.size || 0}`,
  ).toLowerCase();
}

function dedupeFiles(files = [], candidateId = "") {
  const map = new Map();

  filterOfficialUploadedFiles(files, candidateId).forEach((file) => {
    const requirementKey = normalizeRequirement(file.requirement);
    const fileIdentity = getNhoFileIdentity(file);

    if (!requirementKey || !fileIdentity) return;

    const key = `${requirementKey}::${fileIdentity}`;
    const current = map.get(key);

    if (!current) {
      map.set(key, file);
      return;
    }

    const currentPersisted = isPersistedNhoFile(current);
    const nextPersisted = isPersistedNhoFile(file);

    if (!currentPersisted && nextPersisted) {
      map.set(key, {
        ...current,
        ...file,
      });
      return;
    }

    const currentDate = new Date(current.uploadedAt || 0).getTime();
    const nextDate = new Date(file.uploadedAt || 0).getTime();

    if (!Number.isFinite(currentDate) || nextDate >= currentDate) {
      map.set(key, {
        ...current,
        ...file,
      });
    }
  });

  return Array.from(map.values()).sort((a, b) => {
    const aMajor = isMajorRequirement(a.requirement) ? 0 : 1;
    const bMajor = isMajorRequirement(b.requirement) ? 0 : 1;

    if (aMajor !== bMajor) return aMajor - bMajor;

    const requirementSort =
      getRequirementSortIndex(a.requirement) -
      getRequirementSortIndex(b.requirement);

    if (requirementSort !== 0) return requirementSort;

    const dateSort =
      new Date(a.uploadedAt || 0).getTime() -
      new Date(b.uploadedAt || 0).getTime();

    if (Number.isFinite(dateSort) && dateSort !== 0) return dateSort;

    return cleanText(a.fileName).localeCompare(cleanText(b.fileName));
  });
}


function mergeLoadedNhoFilesWithPendingFiles(
  loadedFiles = [],
  currentFiles = [],
  candidateId = "",
) {
  const pendingFiles = currentFiles.filter((file) =>
    isRawBrowserFile(file?.rawFile),
  );

  return dedupeFiles(
    [
      ...pendingFiles,
      ...loadedFiles,
    ],
    candidateId,
  );
}

function getNhoRoutedStageFromPayload(
  payload = {},
  candidate = {},
) {
  const responsePayload = payload?.data ?? payload;

  const payloadStage =
    cleanText(payload.routedStage) ||
    cleanText(payload.routed_stage) ||
    cleanText(payload.nextStage) ||
    cleanText(payload.next_stage) ||
    cleanText(responsePayload?.routedStage) ||
    cleanText(responsePayload?.routed_stage) ||
    cleanText(responsePayload?.nextStage) ||
    cleanText(responsePayload?.next_stage);

  const candidateStage =
    cleanText(candidate?.currentStage) ||
    cleanText(candidate?.current_stage) ||
    cleanText(candidate?.currentPipelineStage) ||
    cleanText(candidate?.current_pipeline_stage) ||
    cleanText(candidate?.pipelineStage) ||
    cleanText(candidate?.pipeline_stage) ||
    cleanText(candidate?.stage);

  if (payloadStage) return payloadStage;
  if (candidateStage) return candidateStage;

  // Progress alone must never imply a stage move.
  return "For NHO";
}

function sortUploadedFiles(files = []) {
  return files.slice().sort((a, b) => {
    const requirementSort =
      getRequirementSortIndex(a.requirement) -
      getRequirementSortIndex(b.requirement);

    if (requirementSort !== 0) return requirementSort;

    return cleanText(a.fileName).localeCompare(cleanText(b.fileName));
  });
}

function calculateProgress(files = [], requirements = ALL_REQUIREMENTS) {
  const uploadedMap = new Map();

  filterOfficialUploadedFiles(files).forEach((file) => {
    const key = normalizeRequirement(file.requirement);
    if (key) uploadedMap.set(key, file);
  });

  const completed = requirements.filter((requirement) =>
    uploadedMap.has(normalizeRequirement(requirement)),
  ).length;

  const total = requirements.length;
  const percent = total ? Math.round((completed / total) * 100) : 0;

  return {
    completed,
    total,
    percent,
    isComplete: total > 0 && completed >= total,
  };
}

function getFilesFromApiPayload(payload) {
  const responsePayload = payload?.data ?? payload;

  if (Array.isArray(responsePayload)) return responsePayload;
  if (Array.isArray(responsePayload?.files)) return responsePayload.files;
  if (Array.isArray(responsePayload?.data?.files)) {
    return responsePayload.data.files;
  }
  if (Array.isArray(responsePayload?.candidate?.nhoFiles)) {
    return responsePayload.candidate.nhoFiles;
  }
  if (Array.isArray(responsePayload?.candidate?.nho_files)) {
    return responsePayload.candidate.nho_files;
  }
  if (Array.isArray(responsePayload?.data?.nhoFiles)) {
    return responsePayload.data.nhoFiles;
  }
  if (Array.isArray(responsePayload?.data?.nho_files)) {
    return responsePayload.data.nho_files;
  }

  return [];
}

function getCandidateFromApiPayload(payload) {
  const responsePayload = payload?.data ?? payload;

  if (!responsePayload || typeof responsePayload !== "object") {
    return null;
  }

  return (
    responsePayload.candidate ||
    responsePayload.data?.candidate ||
    responsePayload.data ||
    responsePayload
  );
}


function unwrapCandidatePipelineResponse(response) {
  if (!response || typeof response !== "object") {
    return {};
  }

  const isAxiosResponse =
    Object.prototype.hasOwnProperty.call(response, "status") ||
    Object.prototype.hasOwnProperty.call(response, "headers") ||
    Object.prototype.hasOwnProperty.call(response, "config") ||
    Object.prototype.hasOwnProperty.call(response, "request");

  if (isAxiosResponse && response.data !== undefined) {
    return response.data || {};
  }

  return response;
}

function isPersistedNhoFile(file = {}) {
  const savedName = cleanText(
    file.savedFileName ||
      file.saved_file_name ||
      file.filename ||
      file.storedFileName ||
      file.stored_file_name,
  );

  const savedPath = cleanText(
    file.storedPath ||
      file.stored_path ||
      file.filePath ||
      file.file_path ||
      file.path,
  );

  const fileUrl = cleanText(
    file.fileUrl ||
      file.url ||
      file.downloadUrl ||
      file.download_url,
  );

  return Boolean(
    savedName ||
      savedPath ||
      (fileUrl &&
        !fileUrl.startsWith("blob:") &&
        !fileUrl.startsWith("data:")),
  );
}

function isSameNhoReadBackFile(
  pendingFile = {},
  savedFile = {},
) {
  if (
    normalizeRequirement(pendingFile.requirement) !==
      normalizeRequirement(savedFile.requirement) ||
    !isPersistedNhoFile(savedFile)
  ) {
    return false;
  }

  const pendingName = cleanText(
    pendingFile.fileName ||
      pendingFile.name,
  ).toLowerCase();

  const savedName = cleanText(
    savedFile.fileName ||
      savedFile.originalName ||
      savedFile.original_name,
  ).toLowerCase();

  const pendingSize = Number(
    pendingFile.fileSize ||
      pendingFile.size ||
      0,
  );

  const savedSize = Number(
    savedFile.fileSize ||
      savedFile.size ||
      0,
  );

  return Boolean(
    (pendingName &&
      savedName &&
      pendingName === savedName) ||
      (pendingSize > 0 &&
        savedSize > 0 &&
        pendingSize === savedSize),
  );
}

function getMissingReadBackNhoFiles(
  pendingFiles = [],
  savedFiles = [],
) {
  return pendingFiles.filter(
    (pendingFile) =>
      !savedFiles.some((savedFile) =>
        isSameNhoReadBackFile(
          pendingFile,
          savedFile,
        ),
      ),
  );
}

async function verifyNhoFilesByReadBack({
  candidateId,
  pendingFiles = [],
}) {
  const response = await api.get(
    `/api/candidate-pipeline/${encodeURIComponent(
      candidateId,
    )}/nho/files`,
    {
      withCredentials: true,
      params: {
        _t: Date.now(),
        verification: "read-back",
      },
    },
  );

  const payload =
    unwrapCandidatePipelineResponse(response);

  if (payload?.success === false) {
    throw new Error(
      payload?.message ||
        "Unable to verify the uploaded files.",
    );
  }

  const savedFiles = dedupeFiles(
    getFilesFromApiPayload(payload),
    candidateId,
  );

  const missingFiles =
    getMissingReadBackNhoFiles(
      pendingFiles,
      savedFiles,
    );

  if (missingFiles.length) {
    const missingRequirements = missingFiles
      .map((file) => file.requirement)
      .filter(Boolean)
      .join(", ");

    throw new Error(
      `The server did not return the saved file${
        missingFiles.length === 1 ? "" : "s"
      } for: ${
        missingRequirements ||
        "the selected requirements"
      }.`,
    );
  }

  return {
    payload,
    files: savedFiles,
    candidate:
      getCandidateFromApiPayload(payload) ||
      {},
  };
}

function getCandidateStageValue(candidate = {}) {
  return cleanText(
    candidate.currentStage ||
      candidate.current_stage ||
      candidate.currentPipelineStage ||
      candidate.current_pipeline_stage ||
      candidate.pipelineStage ||
      candidate.pipeline_stage ||
      candidate.stage,
  );
}

async function refreshNhoCandidate(candidateId) {
  const response = await api.get(
    `/api/candidate-pipeline/${encodeURIComponent(
      candidateId,
    )}`,
    {
      withCredentials: true,
      params: {
        _t: Date.now(),
      },
    },
  );

  const payload =
    unwrapCandidatePipelineResponse(response);

  return (
    getCandidateFromApiPayload(payload) ||
    {}
  );
}

function normalizePrfStatus(value) {
  const text = cleanText(value);

  if (!text) return "Review";

  const key = text.toLowerCase();

  if (
    key === "matched" ||
    key === "match" ||
    key === "prf matched" ||
    key === "approved"
  ) {
    return "Matched";
  }

  if (
    key === "not matched" ||
    key === "unmatched" ||
    key === "not_match" ||
    key === "not-match"
  ) {
    return "Not Matched";
  }

  if (
    key === "review" ||
    key === "for review" ||
    key === "pending" ||
    key === "prf review"
  ) {
    return "Review";
  }

  return text;
}

function FormDropdown({
  label,
  value,
  options = [],
  placeholder = "Select option...",
  disabled = false,
  dropdownId = "",
  openDropdownId = "",
  onOpenDropdownChange,
  onChange,
}) {
  const dropdownRef = useRef(null);
  const [internalOpen, setInternalOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);

  const isControlled = Boolean(
    dropdownId && typeof onOpenDropdownChange === "function",
  );

  const open = isControlled
    ? openDropdownId === dropdownId
    : internalOpen;

  const selectedOption = options.find((option) => option.value === value);

  function updateOpenDirection() {
    const control = dropdownRef.current;

    if (!control) return;

    const controlRect = control.getBoundingClientRect();
    const boundary =
      control.closest?.('[data-dropdown-boundary="true"]') ||
      control.closest?.(".overflow-y-auto");
    const boundaryRect = boundary?.getBoundingClientRect?.();

    const viewportPadding = 12;
    const gap = 8;
    const viewportHeight =
      window.innerHeight || document.documentElement.clientHeight;
    const boundaryTop = Math.max(
      viewportPadding,
      boundaryRect?.top ?? viewportPadding,
    );
    const boundaryBottom = Math.min(
      viewportHeight - viewportPadding,
      boundaryRect?.bottom ?? viewportHeight - viewportPadding,
    );
    const menuHeight = Math.min(
      260,
      Math.max(44, options.length * 44 + 8),
    );
    const availableBelow = Math.max(
      0,
      boundaryBottom - controlRect.bottom - gap,
    );
    const availableAbove = Math.max(
      0,
      controlRect.top - boundaryTop - gap,
    );

    setOpenUpward(
      availableBelow < menuHeight && availableAbove > availableBelow,
    );
  }

  useEffect(() => {
    if (!open) return undefined;

    updateOpenDirection();

    function handlePositionChange() {
      updateOpenDirection();
    }

    window.addEventListener("resize", handlePositionChange);
    window.addEventListener("scroll", handlePositionChange, true);

    return () => {
      window.removeEventListener("resize", handlePositionChange);
      window.removeEventListener("scroll", handlePositionChange, true);
    };
  }, [open, options.length]);
  useEffect(() => {
    if (!open || disabled) return undefined;

    function closeDropdown() {
      if (isControlled) {
        onOpenDropdownChange((current) => current === dropdownId ? "" : current);
        return;
      }

      setInternalOpen(false);
    }

    function handleClickOutside(event) {
      if (!dropdownRef.current) return;

      if (!dropdownRef.current.contains(event.target)) {
        closeDropdown();
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        closeDropdown();
      }
    }

    document.addEventListener("pointerdown", handleClickOutside, true);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleClickOutside, true);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open, disabled, isControlled, dropdownId, onOpenDropdownChange]);

  function handleToggle() {
    if (disabled) return;

    if (!open) {
      updateOpenDirection();
    }

    if (isControlled) {
      onOpenDropdownChange(open ? "" : dropdownId);
      return;
    }

    setInternalOpen((previous) => !previous);
  }

  function handleSelect(option) {
    if (disabled || !open || option.disabled) return;

    onChange?.(option.value);

    if (isControlled) {
      onOpenDropdownChange("");
      return;
    }

    setInternalOpen(false);
  }

  return (
    <div className="block">
      {label && (
        <span className="text-xs font-extrabold uppercase tracking-wide text-sibs-navy">
          {label}
        </span>
      )}

      <div ref={dropdownRef} className="relative mt-2">
        <button
          type="button"
          disabled={disabled}
          onClick={handleToggle}
          aria-label={label}
          aria-expanded={open && !disabled}
          aria-haspopup="listbox"
          className={`flex h-11 w-full items-center justify-between gap-3 rounded-[10px] border bg-white px-4 text-left text-sm font-bold shadow-sm outline-none transition ${
            open
              ? "border-sibs-orange ring-4 ring-sibs-orange/10"
              : "border-sibs-border hover:border-sibs-orange"
          } ${
            disabled
              ? "cursor-not-allowed bg-slate-100 text-slate-400 opacity-70"
              : "text-sibs-navy"
          }`}
        >
          <span
            className={`min-w-0 flex-1 truncate ${
              selectedOption ? "text-sibs-navy" : "text-sibs-muted"
            }`}
          >
            {selectedOption?.label || placeholder}
          </span>

          <ChevronDown
            size={18}
            className={`shrink-0 text-sibs-navy transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        <div
          inert={!open || disabled}
          aria-hidden={!open || disabled}
          className={`sibs-animated-dropdown absolute left-0 z-[99999] w-full ${
            openUpward
              ? "bottom-[calc(100%+8px)] sibs-animated-dropdown-up"
              : "top-[calc(100%+8px)]"
          } ${open && !disabled ? "open" : "closed pointer-events-none"}`}
        >
          <div className="sibs-animated-dropdown-inner">
            <div className="sibs-animated-dropdown-box max-h-[260px] overflow-hidden rounded-[10px] border border-sibs-border bg-white shadow-[0_18px_45px_rgba(15,23,42,0.16)]">
              <div className="max-h-[260px] overflow-y-auto py-1 sibs-scrollbar">
                {options.map((option) => {
                  const active = option.value === value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      disabled={Boolean(option.disabled)}
                      onClick={() => handleSelect(option)}
                      className={`flex min-h-[44px] w-full items-center px-4 text-left text-sm font-semibold transition disabled:cursor-default disabled:opacity-70 ${
                        active
                          ? "bg-sibs-cream-light text-sibs-orange"
                          : "bg-white text-sibs-navy hover:bg-sibs-surface hover:text-sibs-orange"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function getCandidateRecordId(candidate = {}) {
  return getCandidatePipelineRecordId(candidate);
}

/*
 * NHO file routes accept only candidate_pipeline.id.
 * Public candidate IDs, application IDs, and Talent Pool IDs may be numeric
 * and can collide with another Candidate Pipeline row, so they must never be
 * used as a fallback for an upload route.
 */
function getStrictCandidatePipelineRecordId(candidate = {}) {
  const safeCandidate =
    candidate && typeof candidate === "object"
      ? candidate
      : {};

  /*
   * Use the exact same database-record resolver used by Assessment and the
   * other Candidate Pipeline actions. In normalized board records, `id` can
   * contain the public/application identifier (for example 21), while
   * `dbId` / candidatePipelineId contains candidate_pipeline.id (for example
   * 10). Never read generic `id` directly for NHO routes.
   */
  const recordId = cleanText(
    safeCandidate.candidatePipelineRowId ||
      safeCandidate.candidate_pipeline_row_id ||
      getCandidatePipelineRecordId(safeCandidate),
  );

  /*
   * Do not fall back to generic id, candidateId, applicationId, or
   * sourceTalentPoolId. A missing pipeline primary key must stop the upload
   * instead of silently routing it to another numeric namespace.
   */
  return /^\d+$/.test(recordId) ? recordId : "";
}

function getCandidateNhoUploadIdentity(candidate = {}) {
  const recordId = getStrictCandidatePipelineRecordId(
    candidate,
  );

  const identityKey = cleanText(
    getCandidatePipelineIdentityKey(candidate),
  );

  const candidateId =
    cleanText(candidate.candidateId) ||
    cleanText(candidate.candidate_id);

  const applicationId =
    cleanText(candidate.candidateApplicationId) ||
    cleanText(candidate.candidate_application_id) ||
    cleanText(candidate.applicationId) ||
    cleanText(candidate.application_id);

  return {
    recordId,
    stateKey: recordId
      ? `record:${recordId.toLowerCase()}`
      : identityKey,
    candidateId,
    applicationId,
    candidateName:
      cleanText(candidate.name) ||
      cleanText(candidate.candidateName),
    candidateEmail:
      cleanText(candidate.email) ||
      cleanText(candidate.candidateEmail) ||
      cleanText(candidate.candidate_email),
  };
}

/*
 * API payloads can contain public/application/source IDs. For an open NHO
 * session, the selected candidate_pipeline primary key is authoritative and
 * must survive every response merge and local board update.
 */
function lockCandidatePipelinePrimaryKey(
  candidate = {},
  recordId = "",
) {
  const lockedRecordId = cleanText(recordId);

  if (!lockedRecordId) {
    return candidate && typeof candidate === "object"
      ? { ...candidate }
      : {};
  }

  const primaryKeyValue = /^\d+$/.test(lockedRecordId)
    ? Number(lockedRecordId)
    : lockedRecordId;

  return {
    ...(candidate && typeof candidate === "object"
      ? candidate
      : {}),
    id: primaryKeyValue,
    candidatePipelineRowId: primaryKeyValue,
    candidate_pipeline_row_id: primaryKeyValue,
    dbId: primaryKeyValue,
    db_id: primaryKeyValue,
    candidatePipelineId: primaryKeyValue,
    candidate_pipeline_id: primaryKeyValue,
    pipelineRecordId: primaryKeyValue,
    pipeline_record_id: primaryKeyValue,
  };
}

function isSameCandidateNhoUploadIdentity(
  firstIdentity = {},
  secondIdentity = {},
) {
  const firstRecordId = cleanText(
    firstIdentity.recordId,
  ).toLowerCase();

  const secondRecordId = cleanText(
    secondIdentity.recordId,
  ).toLowerCase();

  if (firstRecordId && secondRecordId) {
    return firstRecordId === secondRecordId;
  }

  const firstStateKey = cleanText(
    firstIdentity.stateKey,
  ).toLowerCase();

  const secondStateKey = cleanText(
    secondIdentity.stateKey,
  ).toLowerCase();

  return Boolean(
    firstStateKey &&
    secondStateKey &&
    firstStateKey === secondStateKey,
  );
}


function buildOffersPageCandidateParams(candidate = {}) {
  const params = new URLSearchParams();

  const candidatePipelineId =
    cleanText(getCandidateRecordId(candidate));

  const candidateApplicationId =
    cleanText(candidate.candidateApplicationId) ||
    cleanText(candidate.candidate_application_id) ||
    cleanText(candidate.applicationId) ||
    cleanText(candidate.application_id);

  const candidateId =
    cleanText(candidate.candidateId) ||
    cleanText(candidate.candidate_id);

  const candidateName =
    cleanText(candidate.name) ||
    cleanText(candidate.candidateName) ||
    cleanText(candidate.fullName) ||
    cleanText(candidate.full_name);

  const candidateEmail =
    cleanText(candidate.email) ||
    cleanText(candidate.candidateEmail) ||
    cleanText(candidate.candidate_email);

  if (candidatePipelineId) {
    params.set(
      "candidatePipelineId",
      candidatePipelineId,
    );
  }

  if (candidateApplicationId) {
    params.set(
      "candidateApplicationId",
      candidateApplicationId,
    );
  }

  if (candidateId) {
    params.set("candidateId", candidateId);
  }

  if (candidateName) {
    params.set("candidateName", candidateName);
  }

  if (candidateEmail) {
    params.set("candidateEmail", candidateEmail);
  }

  params.set("source", "candidate-pipeline");
  params.set("openOffer", "1");

  return params;
}

function isSameCandidateRecord(
  firstCandidate = {},
  secondCandidate = {},
) {
  return isSameCandidatePipelineRecord(
    firstCandidate,
    secondCandidate,
  );
}

function getCandidateTimeline(candidate = {}) {
  const safeCandidate =
    candidate && typeof candidate === "object"
      ? candidate
      : {};

  const rawTimeline =
    safeCandidate.timeline ||
    safeCandidate.movementTimeline ||
    safeCandidate.movement_timeline ||
    safeCandidate.pipelineTimeline ||
    safeCandidate.pipeline_timeline ||
    safeCandidate.history ||
    safeCandidate.pipelineHistory ||
    safeCandidate.pipeline_history ||
    [];

  const parsedTimeline = Array.isArray(rawTimeline)
    ? rawTimeline
    : safeJsonParseValue(rawTimeline, []);

  return Array.isArray(parsedTimeline)
? parsedTimeline.filter(Boolean)
    : [];
}

function getCandidateFromRealtimePayload(payload = {}) {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  return (
    payload.candidate ||
    payload.data?.candidate ||
    payload.data?.data?.candidate ||
    payload.updatedCandidate ||
    payload.updated_candidate ||
    payload.data ||
    payload
  );
}

function mergeCandidateRealtimeUpdate(
  currentCandidate = {},
  incomingCandidate = {},
) {
  const currentTimeline = getCandidateTimeline(currentCandidate);
  const incomingTimeline = getCandidateTimeline(incomingCandidate);

  const resolvedTimeline = incomingTimeline.length
    ? incomingTimeline
    : currentTimeline;

  return {
    ...(currentCandidate || {}),
    ...(incomingCandidate || {}),
    timeline: resolvedTimeline,
    movementTimeline: resolvedTimeline,
    movement_timeline: resolvedTimeline,
    pipelineTimeline: resolvedTimeline,
    pipeline_timeline: resolvedTimeline,
  };
}

function RequirementCard({
  requirement,
  uploadedFiles = [],
  uploadedBy = "",
  disabled = false,
  onUpload,
  onSelect,
  onRemove,
}) {
  const inputRef = useRef(null);
  const hasFiles = uploadedFiles.length > 0;

  async function handleFileChange(event) {
    const selectedFiles = Array.from(event.target.files || []);

    if (!selectedFiles.length) return;

    const filePayloads = selectedFiles.map((file) => ({
      id: `NHO-FILE-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      requirement,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type || "application/octet-stream",
      fileUrl: URL.createObjectURL(file),
      uploadedAt: new Date().toISOString(),
      uploadedBy: cleanText(uploadedBy) || "System",
      rawFile: file,
    }));

    onUpload?.(requirement, filePayloads);
    event.target.value = "";
  }

  return (
    <div
      className={`rounded-[10px] border p-4 transition ${
        hasFiles
          ? "border-emerald-200 bg-emerald-50/50"
          : "border-sibs-border bg-sibs-surface"
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
            hasFiles
              ? "border-emerald-500 bg-emerald-500 text-white"
              : "border-sibs-border bg-white"
          }`}
        >
          {hasFiles && <Check size={14} strokeWidth={3} />}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <p
              title={requirement}
              className="truncate text-sm font-extrabold text-sibs-navy"
            >
              {requirement}
            </p>

            <div className="flex shrink-0 items-center gap-2">
              {isMajorRequirement(requirement) && (
                <span className="rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-sibs-navy">
                  Major
                </span>
              )}

              {hasFiles && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  {uploadedFiles.length} file{uploadedFiles.length === 1 ? "" : "s"}
                </span>
              )}
            </div>
          </div>

          {hasFiles ? (
            <div className="mt-3 space-y-2">
              {uploadedFiles.map((uploadedFile) => {
                const FileIcon = getFileIcon(
                  uploadedFile.fileName || uploadedFile.savedFileName,
                );

                return (
                  <div
                    key={`${uploadedFile.id}-${getNhoFileIdentity(uploadedFile)}`}
                    className="flex min-w-0 items-center gap-2 rounded-[10px] border border-emerald-100 bg-white p-3"
                  >
                    <button
                      type="button"
                      onClick={() => onSelect?.(uploadedFile)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <FileIcon size={18} className="shrink-0 text-emerald-700" />

                      <span className="min-w-0 flex-1">
                        <span
                          title={
                            uploadedFile.fileName ||
                            uploadedFile.savedFileName
                          }
                          className="block truncate text-xs font-extrabold text-emerald-800"
                        >
                          {uploadedFile.fileName ||
                            uploadedFile.savedFileName ||
                            "Uploaded file"}
                        </span>

                        <span className="mt-0.5 block text-[11px] font-bold text-emerald-700/80">
                          {formatFileSize(uploadedFile.fileSize)}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onRemove?.(uploadedFile)}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-red-100 bg-red-50 text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-70"
                      title="Remove this file"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-dashed border-emerald-300 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-70"
              >
                Add more files
                <UploadCloud size={15} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              className="mt-3 flex w-full items-center justify-between rounded-[10px] border border-dashed border-sibs-border bg-white px-3 py-3 text-left text-xs font-extrabold text-sibs-navy transition hover:border-sibs-orange disabled:cursor-not-allowed disabled:opacity-70"
            >
              Upload files for this requirement
              <UploadCloud size={16} />
            </button>
          )}

          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            accept={ACCEPTED_FILE_TYPES}
            disabled={disabled}
            onChange={handleFileChange}
          />
        </div>
      </div>
    </div>
  );
}

function FilePreviewPanel({ file }) {
  if (!file) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center rounded-[10px] border border-dashed border-sibs-border bg-sibs-surface p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-[10px] border border-sibs-border bg-white text-sibs-navy shadow-sm">
          <FileText size={27} />
        </div>

        <p className="mt-4 text-base font-extrabold text-sibs-navy">
          No file selected
        </p>

        <p className="mt-2 max-w-xs text-sm font-semibold leading-6 text-sibs-tertiary-5">
          Select an uploaded requirement file to preview details here.
        </p>
      </div>
    );
  }

  const FileIcon = getFileIcon(file.fileName);
  const resolvedFileUrl = getResolvedFileUrl(file.fileUrl);
  const isImage =
    resolvedFileUrl &&
    !String(resolvedFileUrl).startsWith("blob:") &&
    (/^image\//i.test(file.fileType || "") ||
      /\.(jpg|jpeg|png|gif|webp)$/i.test(file.fileName || ""));

  return (
    <div className="rounded-[10px] border border-sibs-border bg-sibs-surface p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] bg-white text-sibs-navy shadow-sm">
          <FileIcon size={24} />
        </div>

        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-wide text-sibs-navy">
            Selected File
          </p>

          <h3
            title={file.fileName || file.savedFileName}
            className="mt-1 break-words text-base font-extrabold text-sibs-navy"
          >
            {file.fileName || file.savedFileName || "Uploaded file"}
          </h3>

          <p className="mt-1 text-xs font-bold text-sibs-tertiary-5">
            {formatFileSize(file.fileSize)}
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-3 rounded-[10px] border border-sibs-border bg-white p-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-sibs-tertiary-5">
            Requirement
          </p>

          <p className="mt-1 text-sm font-bold text-sibs-navy">
            {file.requirement || "NHO Uploaded File"}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-sibs-tertiary-5">
            Uploaded At
          </p>

          <p className="mt-1 text-sm font-bold text-sibs-navy">
            {file.uploadedAt ? formatDateTime(file.uploadedAt) : "Not saved yet"}
          </p>
        </div>

        {file.uploadedBy && (
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-sibs-tertiary-5">
              Uploaded By
            </p>

            <p className="mt-1 break-words text-sm font-bold text-sibs-navy">
              {file.uploadedBy}
            </p>
          </div>
        )}

        {file.applicantFolderName && (
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-sibs-tertiary-5">
              Server Folder
            </p>

            <p className="mt-1 break-words text-sm font-bold text-sibs-navy">
              {file.applicantFolderName}
            </p>
          </div>
        )}
      </div>

      {isImage && (
        <div className="mt-5 overflow-hidden rounded-[10px] border border-sibs-border bg-white">
          <img
            src={resolvedFileUrl}
            alt={file.fileName || "Uploaded file"}
            className="max-h-[280px] w-full object-contain"
          />
        </div>
      )}

      {resolvedFileUrl && (
        <a
          href={resolvedFileUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-sibs-navy px-4 text-sm font-extrabold text-white transition hover:bg-sibs-navy-light"
        >
          Open File
        </a>
      )}
    </div>
  );
}

function PreEmploymentRequirementsPanel({
  candidateName = "",
  candidateEmail = "",
  uploadedBy = "",
  files = [],
  selectedFile = null,
  disabled = false,
  saveError = "",
  saveSuccess = "",
  onUpload,
  onRemove,
  onSelectFile,
}) {
  const uploadedMap = useMemo(() => {
    const map = new Map();

    filterOfficialUploadedFiles(files).forEach((file) => {
      const key = normalizeRequirement(file.requirement);

      if (!key) return;

      if (!map.has(key)) {
        map.set(key, []);
      }

      map.get(key).push(file);
    });

    return map;
  }, [files]);

  const majorProgress = useMemo(
    () => calculateProgress(files, MAJOR_REQUIREMENTS),
    [files],
  );

  const totalProgress = useMemo(
    () => calculateProgress(files, ALL_REQUIREMENTS),
    [files],
  );

  return (
    <div className="rounded-[10px] border border-sibs-border bg-white p-5 shadow-sm">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-[10px] border border-sibs-border bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h3 className="break-words text-lg font-extrabold uppercase text-sibs-navy">
                  {candidateName || "Candidate"}
                </h3>

                <p className="mt-1 break-words text-sm font-extrabold uppercase text-sibs-navy">
                  {candidateEmail || "No email provided"}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <span className="rounded-full bg-sibs-surface px-3 py-1 text-xs font-extrabold text-sibs-navy">
                  Pre-Employment
                </span>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                    majorProgress.isComplete
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {majorProgress.completed} / {majorProgress.total} Major
                </span>

                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-extrabold text-sibs-navy">
                  {totalProgress.completed} / {totalProgress.total} Total
                </span>
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between text-xs font-extrabold uppercase tracking-wide text-sibs-navy">
                <span>Major Completion</span>
                <span>{majorProgress.percent}%</span>
              </div>

              <div className="h-3 overflow-hidden rounded-full bg-sibs-surface">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    majorProgress.isComplete
                      ? "bg-emerald-600"
                      : "bg-sibs-navy"
                  }`}
                  style={{ width: `${majorProgress.percent}%` }}
                />
              </div>

              <div className="mt-4 mb-2 flex items-center justify-between text-xs font-extrabold uppercase tracking-wide text-sibs-navy">
                <span>Total Completion</span>
                <span>{totalProgress.percent}%</span>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-sibs-surface">
                <div
                  className="h-full rounded-full bg-sibs-navy/70 transition-all duration-300"
                  style={{ width: `${totalProgress.percent}%` }}
                />
              </div>
            </div>

            {!majorProgress.isComplete && (
              <div className="mt-4 rounded-[10px] border border-amber-100 bg-amber-50 px-4 py-3 text-sm font-bold leading-6 text-amber-700">
                Candidate has fewer than 4 major requirements. After saving,
                this candidate will be moved to{" "}
                <span className="font-extrabold">
                  For Onboarding - Incomplete Requirements
                </span>{" "}
                for Talent Pool follow-up.
              </div>
            )}

            {majorProgress.isComplete && (
              <div className="mt-4 rounded-[10px] border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-bold leading-6 text-emerald-700">
                Candidate completed the 4 major requirements and can proceed to
                Onboarding.
              </div>
            )}

            {saveError && (
              <div className="mt-4 rounded-[10px] border border-red-100 bg-red-50 px-4 py-3 text-sm font-bold leading-6 text-red-600">
                {saveError}
              </div>
            )}

            {saveSuccess && (
              <div className="mt-4 rounded-[10px] border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-bold leading-6 text-emerald-700">
                {saveSuccess}
              </div>
            )}
          </section>

          <section className="rounded-[10px] border border-sibs-border bg-white p-5 shadow-sm">
            <h3 className="text-lg font-extrabold text-sibs-navy">
              Pre-Employment Requirements
            </h3>

            <div className="mt-5 space-y-6">
              {PRE_EMPLOYMENT_REQUIREMENT_GROUPS.map((group) => {
                const groupProgress = calculateProgress(
                  files,
                  group.requirements,
                );

                return (
                  <div
                    key={group.id}
                    className="border-t border-sibs-border pt-5 first:border-t-0 first:pt-0"
                  >
                    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <h4 className="text-base font-extrabold text-sibs-navy">
                          {group.title}
                        </h4>

                        <span className="rounded-full bg-sibs-surface px-3 py-1 text-xs font-extrabold text-sibs-navy">
                          {groupProgress.completed} / {groupProgress.total}
                        </span>
                      </div>

                      {group.badge && (
                        <span
                          className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-extrabold ${
                            groupProgress.isComplete
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {group.badge}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {group.requirements.map((requirement) => {
                        const uploadedFiles =
                          uploadedMap.get(normalizeRequirement(requirement)) ||
                          [];

                        return (
                          <RequirementCard
                            key={requirement}
                            requirement={requirement}
                            uploadedFiles={uploadedFiles}
                            uploadedBy={uploadedBy}
                            disabled={disabled}
                            onUpload={onUpload}
                            onRemove={onRemove}
                            onSelect={onSelectFile}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="xl:sticky xl:top-0 xl:self-start">
          <FilePreviewPanel file={selectedFile} />
        </aside>
      </div>
    </div>
  );
}

function UpdateAssessmentModal({
  open,
  candidate,
  candidateId,
  onClose,
  onSaved,
  confirmAction,
}) {
  const [assessmentStatus, setAssessmentStatus] = useState("Pending");
  const [assessmentResult, setAssessmentResult] = useState("");
  const [assessmentScore, setAssessmentScore] = useState("");
  const [assessmentRemarks, setAssessmentRemarks] = useState("");
  const [assessmentFile, setAssessmentFile] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [openAssessmentDropdown, setOpenAssessmentDropdown] = useState("");

  const { record: currentRecord, loading: assessmentLoading, error: assessmentLoadError } = useCurrentAssessmentRecord(open, candidateId);
  const isSubmittedAssessment = isSubmittedOnlineAssessment(currentRecord || {});
  const answeredAttachment = useAnsweredAssessmentAttachment(open, candidateId, currentRecord, isSubmittedAssessment);
  const attachmentPending = answeredAttachment.required && !answeredAttachment.file;
  const recordedScore = getRecordedAssessmentScore(currentRecord || {});
  const recordedDecision = getRecordedAssessmentReviewDecision(currentRecord || {});
  const initialResult = getInitialAssessmentResult(currentRecord || {});
  const scoreReadOnly = isSubmittedAssessment || recordedScore !== "";

  const assessmentScoreNumber = Number(assessmentScore);
  const hasValidAssessmentScore = Boolean(
    assessmentStatus === "Taken" &&
      assessmentScore !== "" &&
      Number.isFinite(assessmentScoreNumber) &&
      assessmentScoreNumber >= 0 &&
      assessmentScoreNumber <= 100,
  );

  const isAutomaticAssessmentFailure = Boolean(
    hasValidAssessmentScore &&
      assessmentScoreNumber < ASSESSMENT_FAILURE_THRESHOLD,
  );

  useEffect(() => {
    if (!open || !currentRecord) return;

    const existingStatus =
      currentRecord.assessmentStatus || currentRecord.assessment_status || "";

    const initialStatus =
      cleanText(existingStatus).toLowerCase() === "taken"
        ? "Taken"
        : "Pending";

    // A freshly submitted online assessment already has a server-recorded score.
    // Preserve saved reviews; otherwise preselect the existing score suggestion.
    setAssessmentStatus(initialStatus);
    setAssessmentScore(recordedScore);
    setAssessmentResult(initialResult);
    setAssessmentRemarks(
      currentRecord.assessmentRemarks ||
        currentRecord.assessment_remarks ||
        "",
    );
    setAssessmentFile(null);
    setErrorMessage("");
    setOpenAssessmentDropdown("");
  }, [
    open,
    currentRecord,
    recordedScore,
    initialResult,
  ]);

  if (!open) return null;

  function handleAssessmentScoreChange(value) {
    if (scoreReadOnly) return;
    const cleanValue = cleanText(value);

    if (cleanValue === "") {
      setAssessmentScore("");
      setAssessmentResult("");
      return;
    }

    const numberValue = Number(cleanValue);

    if (!Number.isFinite(numberValue)) return;
    if (numberValue < 0) return;
    if (numberValue > 100) return;

    setAssessmentScore(cleanValue);
    setAssessmentResult(getSuggestedAssessmentResult(cleanValue));
  }

  function handleAssessmentScoreWheel(event) {
    event.preventDefault();
    event.currentTarget.blur();
  }

  function handleAssessmentScoreKeyDown(event) {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    event.stopPropagation();

    if (!currentRecord || assessmentLoading || assessmentLoadError || assessmentStatus !== "Taken" || attachmentPending || isSaving) return;

    const resolvedCandidateId = cleanText(candidateId);

    if (!resolvedCandidateId) {
      setErrorMessage("Candidate Pipeline ID is missing.");
      return;
    }

    if (assessmentStatus === "Taken" && assessmentScore === "") {
      setErrorMessage("Assessment score is required when status is Taken.");
      return;
    }

    if (assessmentScore !== "") {
      const scoreValue = Number(assessmentScore);

      if (!Number.isFinite(scoreValue) || scoreValue < 0 || scoreValue > 100) {
        setErrorMessage("Assessment score must be from 0 to 100.");
        return;
      }
    }

    if (
      assessmentStatus === "Taken" &&
      !cleanText(assessmentResult)
    ) {
      setErrorMessage("Assessment result is required when status is Taken.");
      return;
    }

    const confirmation = await confirmAction?.(
      `Save assessment update for ${candidate?.name || "this candidate"}?`,
    );

    if (confirmation && !confirmation.confirmed) return;

    const actionNotes = cleanText(confirmation?.notes);
    setIsSaving(true);
    setErrorMessage("");

    try {
      const formData = new FormData();

      formData.append("assessmentStatus", assessmentStatus);
      formData.append("assessment_status", assessmentStatus);

      formData.append(
        "assessmentResult",
        assessmentStatus === "Taken" ? assessmentResult : "",
      );
      formData.append(
        "assessment_result",
        assessmentStatus === "Taken" ? assessmentResult : "",
      );

      formData.append(
        "assessmentScore",
        assessmentStatus === "Taken" ? assessmentScore : "",
      );
      formData.append(
        "assessment_score",
        assessmentStatus === "Taken" ? assessmentScore : "",
      );

      formData.append("assessmentRemarks", assessmentRemarks);
      formData.append("assessment_remarks", assessmentRemarks);
      formData.append("notes", actionNotes);
      formData.append("actionNotes", actionNotes);
      formData.append("action_notes", actionNotes);

      const fileToSave = answeredAttachment.required ? answeredAttachment.file : assessmentFile;
      if (fileToSave) formData.append("assessmentFile", fileToSave, fileToSave.name);

      const response = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          resolvedCandidateId,
        )}/assessment`,
        formData,
        {
          withCredentials: true,
          headers: {
            "Content-Type": "multipart/form-data",
          },
        },
      );

      const payload = response?.data || {};

      if (payload?.success === false) {
        throw new Error(payload?.message || "Failed to save assessment.");
      }

      const apiCandidate = getCandidateFromApiPayload(payload) || {};

      const nextCandidate = {
        ...(candidate || {}),
        ...apiCandidate,
        assessmentStatus:
          apiCandidate.assessmentStatus ||
          apiCandidate.assessment_status ||
          assessmentStatus,
        assessmentResult:
          apiCandidate.assessmentResult ||
          apiCandidate.assessment_result ||
          (assessmentStatus === "Taken" ? assessmentResult : ""),
        assessmentScore:
          apiCandidate.assessmentScore ??
          apiCandidate.assessment_score ??
          (assessmentStatus === "Taken" ? assessmentScore : ""),
        assessment_score:
          apiCandidate.assessment_score ??
          apiCandidate.assessmentScore ??
          (assessmentStatus === "Taken" ? assessmentScore : ""),
        assessmentRemarks:
          apiCandidate.assessmentRemarks ||
          apiCandidate.assessment_remarks ||
          assessmentRemarks,
      };

      onSaved?.(nextCandidate, payload);
    } catch (error) {
      setErrorMessage(
        getApiErrorMessage(error, "Failed to save assessment."),
      );
    } finally {
      setIsSaving(false);
    }
  }

  const footer = (
    <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
      <CandidateModalSecondaryButton
        type="button"
        onClick={onClose}
        disabled={isSaving}
      >
        Cancel
      </CandidateModalSecondaryButton>
      {currentRecord && hasValidAssessmentScore ? (
        <CandidateModalPrimaryButton
          type="submit"
          form="candidate-inline-assessment-form"
          disabled={isSaving || !assessmentResult || attachmentPending}
          className="min-w-[140px]"
        >
          {isSaving ? <Loader2 size={15} className="animate-spin" /> : <ClipboardCheck size={15} />}
          {isSaving ? "Saving..." : "Save Assessment"}
        </CandidateModalPrimaryButton>
      ) : null}
    </div>
  );

  return (
    <CandidatePipelineModalShell
      open={open}
      icon={ClipboardCheck}
      title="Update Assessment"
      subtitle="Save the candidate's online assessment status, result, score, and attachment."
      badge="Assessment"
      onClose={onClose}
      closeDisabled={isSaving}
      maxWidth="max-w-xl"
      zIndex="z-[11000]"
      footer={footer}
    >
      <form
        id="candidate-inline-assessment-form"
        onSubmit={handleSubmit}
        className={isSaving ? "pointer-events-none space-y-4 opacity-70" : "space-y-4"}
      >
        <CandidateModalSummary
          candidate={candidate || {}}
          stage={candidate?.currentStage || candidate?.currentPipelineStage || "Online Assessment"}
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
            <FormDropdown
              label="Assessment Status"
              value={assessmentStatus}
              options={ASSESSMENT_STATUS_DROPDOWN_OPTIONS}
              disabled={isSaving}
              dropdownId="assessment-status"
              openDropdownId={openAssessmentDropdown}
              onOpenDropdownChange={setOpenAssessmentDropdown}
              placeholder="Select assessment status"
              onChange={(value) => {
                setAssessmentStatus(value);

                if (value !== "Taken") {
                  setAssessmentResult("");
                  setAssessmentScore("");
                } else if (scoreReadOnly || initialResult) {
                  setAssessmentScore(recordedScore);
                  setAssessmentResult(initialResult);
                }
              }}
            />

            {assessmentStatus === "Taken" ? (<>
            <label className="block">
              <span className="text-xs font-extrabold uppercase tracking-wide text-sibs-navy">
                Assessment Score
              </span>

              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                inputMode="decimal"
                value={assessmentScore}
                readOnly={scoreReadOnly}
                aria-readonly={scoreReadOnly}
                disabled={isSaving || assessmentStatus !== "Taken"}
                onChange={(event) =>
                  handleAssessmentScoreChange(event.target.value)
                }
                onWheel={handleAssessmentScoreWheel}
                onKeyDown={handleAssessmentScoreKeyDown}
                placeholder="Enter score from 0 to 100"
                className="mt-2 h-11 w-full rounded-[10px] border border-sibs-border bg-white read-only:bg-sibs-canvas read-only:cursor-default px-3 text-sm font-bold text-sibs-navy outline-none transition [appearance:textfield] placeholder:text-sibs-muted focus:border-sibs-orange disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />

              <p className="mt-1 text-xs font-semibold leading-5 text-sibs-tertiary-5">
                {isSubmittedAssessment
                  ? recordedScore !== ""
                    ? "Recorded provisional behavioral score from the completed assessment (read-only). HR review is required."
                    : "No valid score was recorded for this submission. Review the source assessment; the score is read-only."
                  : scoreReadOnly
                    ? "Recorded assessment score (read-only)."
                    : "Enter the score first. The suggested result is selected automatically."}
              </p>
            </label>

            {(hasValidAssessmentScore || isSubmittedAssessment) ? (
              <div>
                <FormDropdown
                  label="Assessment Result"
                  value={assessmentResult}
                  options={ASSESSMENT_RESULT_DROPDOWN_OPTIONS}
                  disabled={isSaving || !hasValidAssessmentScore}
                  dropdownId="assessment-result"
                  openDropdownId={openAssessmentDropdown}
                  onOpenDropdownChange={setOpenAssessmentDropdown}
                  placeholder="Select assessment result"
                  onChange={setAssessmentResult}
                />

                {hasValidAssessmentScore && (
                  <p className="mt-1 text-xs font-semibold leading-5 text-sibs-tertiary-5">
                    {isSubmittedAssessment && !recordedDecision
                      ? "Suggested from the recorded score using the existing assessment rules. Review and confirm before saving."
                      : "Suggested from the score. You can still select another assessment result."}
                  </p>
                )}
              </div>
            ) : null}

            {isAutomaticAssessmentFailure && (
              <div className="rounded-[10px] border border-red-100 bg-red-50 px-4 py-3 text-sm font-bold leading-6 text-red-700">
                This score is below {ASSESSMENT_FAILURE_THRESHOLD}. The result
                will be set to <span className="font-extrabold">Assessment Not Fit</span>,
                the candidate will be marked as Drop-off automatically, and a
                notification email will be attempted after saving.
              </div>
            )}

            <label className="block">
              <span className="text-xs font-extrabold uppercase tracking-wide text-sibs-navy">
                Remarks
              </span>

              <textarea
                value={assessmentRemarks}
                disabled={isSaving}
                onChange={(event) => setAssessmentRemarks(event.target.value)}
                rows={4}
                placeholder="Add assessment remarks..."
                className="mt-2 w-full resize-none rounded-[10px] border border-sibs-border bg-white px-3 py-3 text-sm font-semibold leading-6 text-sibs-navy outline-none transition placeholder:text-sibs-muted focus:border-sibs-orange"
              />
            </label>

            <div className="block">
              <span className="text-xs font-extrabold uppercase tracking-wide text-sibs-navy">
                Assessment Attachment
              </span>

              {answeredAttachment.required ? <AnsweredAssessmentAttachment attachment={answeredAttachment} disabled={isSaving} /> : <div className="mt-2 rounded-[10px] border border-dashed border-sibs-border bg-white p-4">
                {recordedDecision && <SavedAssessmentAttachment key={candidateId} record={currentRecord} candidateId={candidateId} disabled={isSaving} />}
                <input
                  type="file"
                  disabled={isSaving}
                  accept={ACCEPTED_FILE_TYPES}
                  onChange={(event) =>
                    setAssessmentFile(event.target.files?.[0] || null)
                  }
                  className="block w-full text-sm font-bold text-sibs-navy file:mr-4 file:rounded-[10px] file:border-0 file:bg-sibs-navy file:px-4 file:py-2 file:text-sm file:font-extrabold file:text-white hover:file:bg-sibs-navy-light"
                />

                <p className="mt-2 text-xs font-semibold leading-5 text-sibs-tertiary-5">
                  Allowed: PDF, DOC, DOCX, XLS, XLSX, CSV, JPG, PNG, WEBP,
                  HEIC.
                </p>

                {assessmentFile && (
                  <p className="mt-2 break-words text-xs font-extrabold text-sibs-navy">
                    Selected: {assessmentFile.name}
                  </p>
                )}
              </div>}
            </div>
            </>) : null}

            {errorMessage && (
              <div className="rounded-[10px] border border-red-100 bg-red-50 px-4 py-3 text-sm font-bold leading-6 text-red-600">
                {errorMessage}
              </div>
            )}
          </div>
          ) : null}
        </CandidateModalSection>
      </form>
    </CandidatePipelineModalShell>
  );
}


function getAssessmentEmailCandidateName(candidate = {}) {
  return (
    cleanText(candidate.name) ||
    cleanText(candidate.candidateName) ||
    cleanText(candidate.fullName) ||
    cleanText(candidate.full_name) ||
    "Candidate"
  );
}

function getAssessmentEmailRole(candidate = {}) {
  return (
    cleanText(candidate.roleCapability) ||
    cleanText(candidate.role_capability) ||
    cleanText(candidate.currentAppliedRole) ||
    cleanText(candidate.current_applied_role) ||
    cleanText(candidate.openPosition) ||
    cleanText(candidate.open_position) ||
    cleanText(candidate.positionTitle) ||
    cleanText(candidate.position_title) ||
    cleanText(candidate.position) ||
    "the available"
  );
}

function addDaysToInputDate(days = 7) {
  const date = new Date();
  date.setDate(date.getDate() + days);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatPreviewDeadline(value) {
  if (!value) return "the scheduled deadline";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return formatHrisDateLocalized(date, "en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
const assessmentEmailMonthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const assessmentEmailWeekdayLabels = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function padDateNumber(value) {
  return String(value).padStart(2, "0");
}

function toDateInputValue(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";

  return `${date.getFullYear()}-${padDateNumber(date.getMonth() + 1)}-${padDateNumber(
    date.getDate(),
  )}`;
}

function parseDateInputValue(value) {
  if (!value) return null;

  const rawValue = String(value).trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(rawValue)) {
    const parts = rawValue.split("-");
    const year = Number(parts[0]);
    const month = Number(parts[1]) - 1;
    const day = Number(parts[2]);

    const date = new Date(year, month, day);

    if (Number.isNaN(date.getTime())) return null;

    return date;
  }

  if (/^\d{2}\/\d{2}\/\d{4}$/.test(rawValue)) {
    const parts = rawValue.split("/");
    const month = Number(parts[0]) - 1;
    const day = Number(parts[1]);
    const year = Number(parts[2]);

    const date = new Date(year, month, day);

    if (Number.isNaN(date.getTime())) return null;

    return date;
  }

  const fallbackDate = new Date(rawValue);

  if (Number.isNaN(fallbackDate.getTime())) return null;

  return fallbackDate;
}

function formatAssessmentDateDisplay(value) {
  const date = parseDateInputValue(value);

  if (!date) return "Select deadline";

  return formatHrisDateLocalized(date, "en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function isSameAssessmentDate(firstDate, secondDate) {
  if (!firstDate || !secondDate) return false;

  return (
    firstDate.getFullYear() === secondDate.getFullYear() &&
    firstDate.getMonth() === secondDate.getMonth() &&
    firstDate.getDate() === secondDate.getDate()
  );
}

function buildAssessmentCalendarDays(displayDate) {
  const year = displayDate.getFullYear();
  const month = displayDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1);
  const startDay = firstDayOfMonth.getDay();

  const calendarStart = new Date(year, month, 1 - startDay);
  const days = [];

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(calendarStart);
    date.setDate(calendarStart.getDate() + index);

    days.push({
      date,
      dateValue: toDateInputValue(date),
      dayNumber: date.getDate(),
      isCurrentMonth: date.getMonth() === month,
    });
  }

  return days;
}

function isPastAssessmentDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return true;

  const today = new Date();

  const todayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  const targetStart = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );

  return targetStart < todayStart;
}

function AssessmentDeadlineDatePicker({
  value,
  onChange,
  placeholder = "Select deadline",
  disabled = false,
}) {
  const calendarRef = useRef(null);
  const selectedDate = parseDateInputValue(value);
  const today = new Date();

  const [open, setOpen] = useState(false);
  const [displayDate, setDisplayDate] = useState(() => {
    if (selectedDate) {
      return new Date(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        1,
      );
    }

    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  const currentMonthStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    1,
  );

  const displayMonthStart = new Date(
    displayDate.getFullYear(),
    displayDate.getMonth(),
    1,
  );

  const disablePreviousMonth = displayMonthStart <= currentMonthStart;

  const calendarDays = useMemo(
    () => buildAssessmentCalendarDays(displayDate),
    [displayDate],
  );

  useEffect(() => {
    if (selectedDate) {
      setDisplayDate(
        new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1),
      );
    }
  }, [value]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (!calendarRef.current) return;

      if (!calendarRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  function goPreviousMonth() {
    setDisplayDate(
      (previous) =>
        new Date(previous.getFullYear(), previous.getMonth() - 1, 1),
    );
  }

  function goNextMonth() {
    setDisplayDate(
      (previous) =>
        new Date(previous.getFullYear(), previous.getMonth() + 1, 1),
    );
  }

  function handleSelectDate(date) {
    if (isPastAssessmentDate(date)) return;

    onChange(toDateInputValue(date));
    setOpen(false);
  }

  function handleClear() {
    onChange("");
    setOpen(false);
  }

  function handleToday() {
    onChange(toDateInputValue(today));
    setDisplayDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setOpen(false);
  }

  return (
    <div ref={calendarRef} className="relative z-[300] min-w-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((previous) => !previous)}
        className={`flex h-11 w-full min-w-0 items-center justify-between gap-3 rounded-[10px] border bg-white px-4 text-left text-sm font-bold shadow-sm outline-none transition ${
          open
            ? "border-sibs-orange ring-4 ring-sibs-orange/10"
            : "border-sibs-border hover:border-sibs-orange"
        } ${
          disabled
            ? "cursor-not-allowed bg-gray-50 text-gray-400 opacity-70"
            : "text-sibs-navy"
        }`}
      >
        <span className="inline-flex min-w-0 flex-1 items-center gap-2 truncate">
          <CalendarDays
            size={16}
            className="shrink-0 text-sibs-navy"
          />

          <span
            className={`min-w-0 truncate ${
              value ? "text-sibs-navy" : "text-gray-400"
            }`}
          >
            {value ? formatAssessmentDateDisplay(value) : placeholder}
          </span>
        </span>

        <ChevronDown
          size={18}
          className={`shrink-0 text-sibs-navy transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <div
        className={`sibs-animated-dropdown absolute left-0 top-[calc(100%+8px)] z-[99999] w-[340px] max-w-[calc(100vw-2rem)] ${
          open && !disabled ? "open" : "closed"
        }`}
      >
        <div className="sibs-animated-dropdown-inner">
          <div className="sibs-animated-dropdown-box overflow-hidden rounded-[10px] border border-sibs-border bg-white shadow-[0_18px_45px_rgba(15,23,42,0.18)]">
          <div className="flex items-center justify-between border-b border-sibs-border px-4 py-3">
            <button
              type="button"
              onClick={goPreviousMonth}
              disabled={disablePreviousMonth}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sibs-navy transition hover:bg-sibs-faint disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent"
            >
              <ChevronLeft size={18} />
            </button>

            <p className="min-w-0 flex-1 text-center text-sm font-extrabold text-sibs-navy">
              {assessmentEmailMonthNames[displayDate.getMonth()]}{" "}
              {displayDate.getFullYear()}
            </p>

            <button
              type="button"
              onClick={goNextMonth}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sibs-navy transition hover:bg-sibs-faint"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="px-4 py-4">
            <div className="grid grid-cols-7 gap-1">
              {assessmentEmailWeekdayLabels.map((dayLabel) => (
                <div
                  key={dayLabel}
                  className="flex h-8 items-center justify-center text-xs font-extrabold text-sibs-navy"
                >
                  {dayLabel}
                </div>
              ))}

              {calendarDays.map((day) => {
                  const active =
                    selectedDate && isSameAssessmentDate(day.date, selectedDate);
                  const currentDay = isSameAssessmentDate(day.date, today);
                  const disabledDay = isPastAssessmentDate(day.date);

                  return (
                    <button
                      key={day.dateValue}
                      type="button"
                      disabled={disabledDay}
                      onClick={() => handleSelectDate(day.date)}
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-extrabold transition ${
                        disabledDay
                          ? "cursor-not-allowed text-slate-300 opacity-45"
                          : active
                            ? "bg-sibs-orange text-white"
                            : currentDay
                              ? "bg-sibs-surface text-sibs-navy"
                              : day.isCurrentMonth
                                ? "text-sibs-navy hover:bg-sibs-faint"
                                : "text-sibs-muted hover:bg-sibs-surface"
                      }`}
                    >
                      {day.dayNumber}
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-sibs-border px-5 py-3">
            <button
              type="button"
              onClick={handleClear}
              className="rounded-lg px-2 py-1 text-xs font-extrabold text-sibs-navy transition hover:bg-sibs-surface"
            >
              Clear
            </button>

            <button
              type="button"
              onClick={handleToday}
              className="rounded-lg px-2 py-1 text-xs font-extrabold text-sibs-navy transition hover:bg-sibs-surface"
            >
              Today
            </button>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
}


function getSuggestedNhoFriday(referenceDate = new Date()) {
  const result =
    getManilaCalendarDate(referenceDate);

  const weekday =
    result.getDay();

  // SiBS NHO is scheduled on the Friday of the NEXT calendar week.
  //
  // Examples:
  // Monday, September 28, 2026 -> Friday, October 9, 2026
  // Friday, October 2, 2026 -> Friday, October 9, 2026
  // Sunday, October 4, 2026 -> Friday, October 9, 2026
  const daysUntilNextMonday =
    weekday === 0
      ? 1
      : 8 - weekday;

  const daysUntilNextWeekFriday =
    daysUntilNextMonday + 4;

  result.setDate(
    result.getDate() +
      daysUntilNextWeekFriday,
  );

  return result;
}

function isSelectableNhoFriday(
  date,
  referenceDate = new Date(),
) {
  if (
    !(date instanceof Date) ||
    Number.isNaN(date.getTime())
  ) {
    return false;
  }

  const dateOnly = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );

  const today =
    getManilaCalendarDate(
      referenceDate,
    );

  // The suggested NHO remains next week's Friday, but HR/TA may
  // intentionally choose this week's Friday when the candidate
  // can start NHO earlier. Only past Fridays are blocked.
  return (
    dateOnly.getDay() === 5 &&
    dateOnly.getTime() >=
      today.getTime()
  );
}

function formatNhoScheduleDateDisplay(
  value,
) {
  const date = parseDateInputValue(value);

  if (!date) {
    return "Select a Friday";
  }

  return formatHrisDateLocalized(toDateInputValue(date), "en-PH", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
}

function normalizeNhoTimeInput(value = "") {
  const text = cleanText(value);
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text);

  if (!match) return "";

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return "";
  }

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatNhoScheduleTimeDisplay(value = "") {
  const normalized = normalizeNhoTimeInput(value);
  if (!normalized) return "Time not set";

  const [hours, minutes] = normalized.split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;

  return `${displayHour}:${String(minutes).padStart(2, "0")} ${period}`;
}

const NHO_MIN_TIME_MINUTES = 8 * 60;
const NHO_MAX_TIME_MINUTES = 18 * 60;

const NHO_TIME_MINUTE_OPTIONS = [
  "00",
  "05",
  "10",
  "15",
  "20",
  "25",
  "30",
  "35",
  "40",
  "45",
  "50",
  "55",
].map((minute) => ({
  value: minute,
  label: minute,
}));

const NHO_TIME_HOUR_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const hour = index + 1;

  return {
    value: hour,
    label: String(hour).padStart(2, "0"),
  };
});

function toNhoHour24(hour12, period) {
  let hour = Number(hour12);

  if (period === "AM" && hour === 12) hour = 0;
  if (period === "PM" && hour !== 12) hour += 12;

  return hour;
}

function isNhoTimePartsAvailable(hour12, minute, period) {
  const hour24 = toNhoHour24(hour12, period);
  const minuteNumber = Number(minute);
  const totalMinutes = hour24 * 60 + minuteNumber;

  return (
    Number.isFinite(totalMinutes) &&
    totalMinutes >= NHO_MIN_TIME_MINUTES &&
    totalMinutes <= NHO_MAX_TIME_MINUTES
  );
}

function isNhoTimeWithinAvailableWindow(value = "") {
  const normalized = normalizeNhoTimeInput(value);
  if (!normalized) return false;

  const [hours, minutes] = normalized.split(":").map(Number);
  const totalMinutes = hours * 60 + minutes;

  return (
    totalMinutes >= NHO_MIN_TIME_MINUTES &&
    totalMinutes <= NHO_MAX_TIME_MINUTES
  );
}

function getNhoTimeParts(value = "") {
  const normalized = normalizeNhoTimeInput(value) || "08:00";
  const [hour24, minute] = normalized.split(":").map(Number);

  return {
    hour12: hour24 % 12 || 12,
    minute: String(minute).padStart(2, "0"),
    period: hour24 >= 12 ? "PM" : "AM",
  };
}

function buildNhoTimeValue(hour12, minute, period) {
  const hour24 = toNhoHour24(hour12, period);

  return `${String(hour24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function NhoTimeDropdown({
  dropdownId = "",
  openDropdown = "",
  setOpenDropdown,
  value,
  options = [],
  onChange,
  placeholder = "Select",
  disabled = false,
}) {
  const dropdownRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const [menuPosition, setMenuPosition] = useState(null);

  const open =
    openDropdown === dropdownId;

  const selectedOption = options.find(
    (option) =>
      String(option.value) === String(value),
  );

  useLayoutEffect(() => {
    if (
      !open ||
      !buttonRef.current
    ) {
      setMenuPosition(null);
      return undefined;
    }

    function updatePosition() {
      const button =
        buttonRef.current;

      if (!button) return;

      const rect =
        button.getBoundingClientRect();

      const boundary =
        button.closest?.(
          '[data-dropdown-boundary="true"]',
        ) ||
        button.closest?.(
          ".overflow-y-auto",
        );

      const boundaryRect =
        boundary?.getBoundingClientRect?.();

      const viewportPadding = 10;
      const menuGap = 6;
      const viewportHeight =
        window.innerHeight ||
        document.documentElement.clientHeight;
      const viewportWidth =
        window.innerWidth ||
        document.documentElement.clientWidth;

      /*
       * The Schedule NHO modal has a fixed footer. Its scrollable
       * data-dropdown-boundary ends directly above that footer, so
       * use that boundary instead of the full viewport. This keeps
       * Hour/Minute menus from being hidden behind the footer.
       */
      const topBoundary = Math.max(
        viewportPadding,
        boundaryRect?.top ??
          viewportPadding,
      );

      const bottomBoundary = Math.min(
        viewportHeight -
          viewportPadding,
        boundaryRect?.bottom ??
          viewportHeight -
            viewportPadding,
      );

      const desiredMenuHeight =
        Math.min(
          220,
          Math.max(
            44,
            options.length * 38 + 8,
          ),
        );

      const spaceBelow = Math.max(
        0,
        bottomBoundary -
          rect.bottom -
          menuGap,
      );

      const spaceAbove = Math.max(
        0,
        rect.top -
          topBoundary -
          menuGap,
      );

      const openUpward =
        spaceBelow <
          desiredMenuHeight &&
        spaceAbove >
          spaceBelow;

      const availableHeight =
        openUpward
          ? spaceAbove
          : spaceBelow;

      const maxHeight = Math.max(
        76,
        Math.min(
          desiredMenuHeight,
          availableHeight,
        ),
      );

      const width = Math.min(
        rect.width,
        viewportWidth -
          viewportPadding * 2,
      );

      const left = Math.min(
        Math.max(
          viewportPadding,
          rect.left,
        ),
        viewportWidth -
          width -
          viewportPadding,
      );

      const top = openUpward
        ? Math.max(
            topBoundary,
            rect.top -
              maxHeight -
              menuGap,
          )
        : rect.bottom +
          menuGap;

      setMenuPosition({
        left,
        top,
        width,
        maxHeight,
        openUpward,
      });
    }

    updatePosition();

    window.addEventListener(
      "resize",
      updatePosition,
    );
    window.addEventListener(
      "scroll",
      updatePosition,
      true,
    );

    return () => {
      window.removeEventListener(
        "resize",
        updatePosition,
      );
      window.removeEventListener(
        "scroll",
        updatePosition,
        true,
      );
    };
  }, [
    open,
    options.length,
  ]);

  useEffect(() => {
    if (!open) return undefined;

    function handleClickOutside(event) {
      const isInsideControl =
        dropdownRef.current?.contains(
          event.target,
        );

      const isInsideMenu =
        menuRef.current?.contains(
          event.target,
        );

      if (
        !isInsideControl &&
        !isInsideMenu
      ) {
        setOpenDropdown?.("");
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpenDropdown?.("");
      }
    }

    document.addEventListener(
      "mousedown",
      handleClickOutside,
    );
    document.addEventListener(
      "keydown",
      handleEscape,
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleClickOutside,
      );
      document.removeEventListener(
        "keydown",
        handleEscape,
      );
    };
  }, [
    open,
    setOpenDropdown,
  ]);

  function handleSelect(option) {
    if (
      disabled ||
      option.disabled
    ) {
      return;
    }

    onChange?.(option.value);
    setOpenDropdown?.("");
  }

  return (
    <div
      ref={dropdownRef}
      className="relative"
    >
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() =>
          setOpenDropdown?.(
            open
              ? ""
              : dropdownId,
          )
        }
        className={`flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-[10px] border bg-sibs-surface px-3 text-left sibs-text-xs font-bold outline-none transition ${
          open
            ? "border-sibs-orange bg-white ring-4 ring-sibs-orange/10"
            : "border-sibs-border hover:border-sibs-orange/40 hover:bg-white"
        } ${
          disabled
            ? "cursor-not-allowed bg-slate-100 text-slate-400 opacity-70"
            : "text-sibs-navy"
        }`}
      >
        <span className="truncate">
          {selectedOption?.label ||
            placeholder}
        </span>

        <ChevronDown
          size={15}
          className={`shrink-0 text-sibs-navy transition-transform ${
            open
              ? "rotate-180"
              : ""
          }`}
        />
      </button>

      {open &&
      !disabled &&
      typeof document !==
        "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              role="listbox"
              className="sibs-animated-dropdown open fixed z-[13000]"
              style={{
                left:
                  menuPosition?.left ??
                  0,
                top:
                  menuPosition?.top ??
                  0,
                width:
                  menuPosition?.width ??
                  buttonRef.current
                    ?.getBoundingClientRect()
                    .width ??
                  0,
                visibility:
                  menuPosition
                    ? "visible"
                    : "hidden",
              }}
            >
              <div className="sibs-animated-dropdown-inner">
                <div
                  className="sibs-animated-dropdown-box overflow-hidden rounded-[10px] border border-sibs-border bg-white shadow-[0_20px_25px_-5px_rgba(4,44,81,0.16),0_8px_10px_-6px_rgba(4,44,81,0.14)]"
                  style={{
                    maxHeight:
                      menuPosition?.maxHeight ??
                      220,
                  }}
                >
                  <div
                    className="overflow-y-auto py-1 sibs-scrollbar"
                style={{
                  maxHeight:
                    menuPosition
                      ?.maxHeight ??
                    220,
                }}
              >
                {options.map(
                  (option) => {
                    const active =
                      String(
                        option.value,
                      ) ===
                      String(value);

                    return (
                      <button
                        key={String(
                          option.value,
                        )}
                        type="button"
                        role="option"
                        aria-selected={
                          active
                        }
                        disabled={
                          option.disabled
                        }
                        onClick={() =>
                          handleSelect(
                            option,
                          )
                        }
                        className={`flex min-h-[38px] w-full items-center justify-between gap-2 px-3 text-left sibs-text-xs font-semibold transition ${
                          option.disabled
                            ? "cursor-not-allowed bg-white text-slate-300"
                            : active
                              ? "bg-sibs-cream-light text-sibs-orange"
                              : "bg-white text-sibs-navy hover:bg-sibs-cream-light hover:text-sibs-orange"
                        }`}
                      >
                        <span>
                          {option.label}
                        </span>

                        {active &&
                        !option.disabled ? (
                          <Check
                            size={14}
                          />
                        ) : null}
                      </button>
                    );
                  },
                )}
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function NhoTimePicker({
  value = "",
  disabled = false,
  onChange,
}) {
  const [openDropdown, setOpenDropdown] = useState("");
  const { hour12, minute, period } = getNhoTimeParts(value);

  function commitTime(nextHour = hour12, nextMinute = minute, nextPeriod = period) {
    let safeHour = Number(nextHour);
    let safeMinute = String(nextMinute).padStart(2, "0");
    let safePeriod = nextPeriod;

    if (!isNhoTimePartsAvailable(safeHour, safeMinute, safePeriod)) {
      if (safePeriod === "AM") {
        safeHour = 8;
        safeMinute = "00";
      } else if (safePeriod === "PM") {
        if (safeHour === 6) {
          safeMinute = "00";
        } else if (
          !isNhoTimePartsAvailable(safeHour, "00", safePeriod)
        ) {
          safeHour = 12;
          safeMinute = "00";
        }
      }
    }

    const nextValue = buildNhoTimeValue(
      safeHour,
      safeMinute,
      safePeriod,
    );

    onChange?.(nextValue);
  }

  function handleHourChange(nextHour) {
    commitTime(nextHour, minute, period);
  }

  function handleMinuteChange(nextMinute) {
    commitTime(hour12, nextMinute, period);
  }

  function handlePeriodChange(nextPeriod) {
    commitTime(hour12, minute, nextPeriod);
    setOpenDropdown("");
  }

  return (
    <div className="rounded-[10px] border border-sibs-border bg-sibs-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="sibs-kicker text-sibs-muted">NHO Time</p>
          <p className="mt-1 sibs-text-xs font-extrabold text-sibs-navy">
            {formatNhoScheduleTimeDisplay(value)}
          </p>
        </div>

      </div>

      <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
        <div>
          <label className="mb-1 block sibs-kicker text-sibs-muted">
            Hour
          </label>

          <NhoTimeDropdown
            dropdownId="nho-hour"
            openDropdown={openDropdown}
            setOpenDropdown={setOpenDropdown}
            value={hour12}
            options={NHO_TIME_HOUR_OPTIONS.map((option) => ({
              ...option,
              disabled: !isNhoTimePartsAvailable(
                option.value,
                period === "PM" && option.value === 6 ? "00" : minute,
                period,
              ),
            }))}
            onChange={handleHourChange}
            placeholder="Hour"
            disabled={disabled}
          />
        </div>

        <div>
          <label className="mb-1 block sibs-kicker text-sibs-muted">
            Minute
          </label>

          <NhoTimeDropdown
            dropdownId="nho-minute"
            openDropdown={openDropdown}
            setOpenDropdown={setOpenDropdown}
            value={minute}
            options={NHO_TIME_MINUTE_OPTIONS.map((option) => ({
              ...option,
              disabled: !isNhoTimePartsAvailable(
                hour12,
                option.value,
                period,
              ),
            }))}
            onChange={handleMinuteChange}
            placeholder="Minute"
            disabled={disabled}
          />
        </div>

        <div>
          <label className="mb-1 block sibs-kicker text-sibs-muted">
            AM/PM
          </label>

          <div className="flex h-10 overflow-hidden rounded-[10px] border border-sibs-border bg-white">
            {["AM", "PM"].map((item) => (
              <button
                key={item}
                type="button"
                disabled={disabled}
                onClick={() => handlePeriodChange(item)}
                className={`w-12 sibs-text-micro font-bold transition ${
                  period === item
                    ? "bg-sibs-orange text-white"
                    : "bg-white text-sibs-navy hover:bg-sibs-cream-light hover:text-sibs-orange"
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="mt-3 sibs-text-xs font-semibold text-sibs-muted">
        Available NHO time is from 8:00 AM through 6:00 PM.
      </p>
    </div>
  );
}

function formatNhoScheduleSummaryDisplay(dateValue, timeValue = "") {
  const date = parseDateInputValue(dateValue);

  if (!date) return "Not Scheduled";

  const dateDisplay = formatHrisDateLocalized(toDateInputValue(date), "en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const normalizedTime = normalizeNhoTimeInput(timeValue);

  return normalizedTime
    ? `${dateDisplay}, ${formatNhoScheduleTimeDisplay(normalizedTime)}`
    : dateDisplay;
}

function getCandidateNhoTimeInput(candidate = {}) {
  const schedule =
    candidate.nhoSchedule ||
    candidate.nho_schedule ||
    {};

  return (
    normalizeNhoTimeInput(
      schedule.startTime ||
        schedule.start_time ||
        schedule.time ||
        candidate.nhoStartTime ||
        candidate.nho_start_time ||
        candidate.nhoTime ||
        candidate.nho_time,
    ) || "08:00"
  );
}

function getCandidateNhoStartDateInput(
  candidate = {},
) {
  const schedule =
    candidate.nhoSchedule ||
    candidate.nho_schedule ||
    {};

  const existingValue =
    schedule.startDate ||
    schedule.start_date ||
    schedule.date ||
    candidate.nhoStartDate ||
    candidate.nho_start_date ||
    candidate.nhoDate ||
    candidate.nho_date ||
    "";

  const existingDate =
    parseDateInputValue(
      existingValue,
    );

  if (
    existingDate &&
    isSelectableNhoFriday(existingDate)
  ) {
    return toDateInputValue(existingDate);
  }

  return toDateInputValue(
    getSuggestedNhoFriday(),
  );
}


function getManilaCalendarDate(referenceDate = new Date()) {
  const sourceDate =
    referenceDate instanceof Date
      ? referenceDate
      : new Date(referenceDate);

  const safeDate = Number.isNaN(sourceDate.getTime())
    ? new Date()
    : sourceDate;

  const parts = createSystemDateTimeFormatter("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(safeDate);

  const get = (type) =>
    Number(parts.find((part) => part.type === type)?.value || 0);

  return new Date(get("year"), get("month") - 1, get("day"));
}

function getFirstSelectableInternalNhoDate(referenceDate = new Date()) {
  const result = getManilaCalendarDate(referenceDate);

  while (result.getDay() === 0 || result.getDay() === 6) {
    result.setDate(result.getDate() + 1);
  }

  return result;
}

function isSelectableInternalNhoDate(date, referenceDate = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return false;
  }

  const dateOnly = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );

  const today = getManilaCalendarDate(referenceDate);
  const dayOfWeek = dateOnly.getDay();

  return (
    dateOnly.getTime() >= today.getTime() &&
    dayOfWeek !== 0 &&
    dayOfWeek !== 6
  );
}

function getCandidateNhoRescheduleDateInput(candidate = {}) {
  const schedule =
    candidate.nhoSchedule ||
    candidate.nho_schedule ||
    {};

  const existingValue =
    schedule.startDate ||
    schedule.start_date ||
    schedule.date ||
    candidate.nhoStartDate ||
    candidate.nho_start_date ||
    candidate.nhoDate ||
    candidate.nho_date ||
    "";

  const existingDate = parseDateInputValue(existingValue);

  if (existingDate && isSelectableInternalNhoDate(existingDate)) {
    return toDateInputValue(existingDate);
  }

  return toDateInputValue(getFirstSelectableInternalNhoDate());
}

function hasCandidateRespondedToNhoSchedule(candidate = {}) {
  const schedule =
    candidate.nhoSchedule ||
    candidate.nho_schedule ||
    {};

  const responseStatus = String(
    schedule.responseStatus ||
      schedule.response_status ||
      candidate.nhoResponseStatus ||
      candidate.nho_response_status ||
      "",
  )
    .trim()
    .toLowerCase();

  const rescheduleApprovalStatus = String(
    schedule.rescheduleApprovalStatus ||
      schedule.reschedule_approval_status ||
      candidate.nhoRescheduleApprovalStatus ||
      candidate.nho_reschedule_approval_status ||
      "",
  )
    .trim()
    .toLowerCase();

  if (responseStatus === "accepted") {
    return true;
  }

  if (responseStatus === "rescheduled") {
    return rescheduleApprovalStatus === "accepted";
  }

  if (["pending", "pending response"].includes(responseStatus)) {
    return false;
  }

  return Boolean(
    String(
      schedule.respondedAt ||
        schedule.responded_at ||
        candidate.nhoRespondedAt ||
        candidate.nho_responded_at ||
        "",
    ).trim(),
  );
}

function isCandidateNhoRescheduleAwaitingApproval(candidate = {}) {
  const schedule =
    candidate.nhoSchedule ||
    candidate.nho_schedule ||
    {};

  const responseStatus = cleanText(
    schedule.responseStatus ||
      schedule.response_status ||
      candidate.nhoResponseStatus ||
      candidate.nho_response_status,
  ).toLowerCase();

  const rescheduleApprovalStatus = cleanText(
    schedule.rescheduleApprovalStatus ||
      schedule.reschedule_approval_status ||
      candidate.nhoRescheduleApprovalStatus ||
      candidate.nho_reschedule_approval_status,
  ).toLowerCase();

  return (
    responseStatus === "rescheduled" &&
    rescheduleApprovalStatus !== "accepted"
  );
}

function DecemberEmploymentStartPicker({ nhoDate, value, onChange, disabled = false }) {
  if (!requiresManualNhoEmploymentStartDate(nhoDate)) return null;
  return (
    <div className="mt-4 rounded-[10px] border border-sibs-orange/30 bg-sibs-cream-light p-3 space-y-2">
      <DatePicker
        label="Employment Start Date"
        required
        value={value}
        min={minimumManualNhoEmploymentStartDate(nhoDate)}
        onChange={onChange}
        disabled={disabled}
        placeholder="Select employment start date"
        showCalendarIcon
        showToday={false}
        portalClassName="z-[12000]"
      />
      <p className="sibs-text-xs font-semibold text-sibs-muted">
        December scheduling: TA/HR must manually select the employment start date.
        The system will not automatically assign the following Monday.
      </p>
    </div>
  );
}

function NhoInternalRescheduleModal({
  open,
  candidate,
  currentValue,
  currentTime = "",
  value,
  timeValue = "",
  employmentStartValue = "",
  onEmploymentStartChange,
  isSaving = false,
  onChange,
  onTimeChange,
  onClose,
  onSubmit,
}) {
  const selectedDate = parseDateInputValue(value);
  const earliestDate = getFirstSelectableInternalNhoDate();

  const [displayDate, setDisplayDate] = useState(() => {
    const source = selectedDate || earliestDate;

    return new Date(source.getFullYear(), source.getMonth(), 1);
  });

  useEffect(() => {
    if (!open) return;

    const source = parseDateInputValue(value) || earliestDate;

    setDisplayDate(
      new Date(source.getFullYear(), source.getMonth(), 1),
    );
  }, [open, value]);

  const calendarDays = useMemo(
    () => buildAssessmentCalendarDays(displayDate),
    [displayDate],
  );

  const earliestMonth = new Date(
    earliestDate.getFullYear(),
    earliestDate.getMonth(),
    1,
  );

  const displayedMonth = new Date(
    displayDate.getFullYear(),
    displayDate.getMonth(),
    1,
  );

  const disablePreviousMonth =
    displayedMonth.getTime() <= earliestMonth.getTime();

  if (!open) return null;

  function handleClose() {
    if (isSaving) return;
    onClose?.();
  }

  function handleSelectDate(date) {
    if (!isSelectableInternalNhoDate(date)) return;

    onChange?.(toDateInputValue(date));
  }

  const footer = (
    <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
      <CandidateModalSecondaryButton
        type="button"
        onClick={handleClose}
        disabled={isSaving}
      >
        Cancel
      </CandidateModalSecondaryButton>

      <CandidateModalPrimaryButton
        type="button"
        onClick={onSubmit}
        disabled={
          isSaving ||
          !selectedDate ||
          !isSelectableInternalNhoDate(selectedDate) ||
          !isNhoTimeWithinAvailableWindow(timeValue) ||
          (requiresManualNhoEmploymentStartDate(value) &&
            !isValidManualNhoEmploymentStartDate(value, employmentStartValue))
        }
        className="min-w-[190px]"
      >
        {isSaving ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <CalendarDays size={16} />
        )}
        {isSaving ? "Rescheduling..." : "Reschedule & Send Email"}
      </CandidateModalPrimaryButton>
    </div>
  );

  return (
    <CandidatePipelineModalShell
      open={open}
      icon={CalendarDays}
      title="Reschedule NHO"
      subtitle="Choose a new NHO date and time. Today and future weekdays are available; Saturdays and Sundays are disabled."
      badge="For NHO"
      onClose={handleClose}
      closeDisabled={isSaving}
      maxWidth="max-w-xl"
      zIndex="z-[11600]"
      footer={footer}
    >
      <div
        className={
          isSaving
            ? "pointer-events-none space-y-4 opacity-70"
            : "space-y-4"
        }
      >
        <CandidateModalSummary
          candidate={candidate || {}}
          stage="For NHO"
        />

        <CandidateModalSection
          title="New NHO Schedule"
          subtitle="HR, TA, HR Admin, and Super Admin may select any weekday from today onward and set the NHO time."
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-[10px] border border-sibs-border bg-sibs-surface px-4 py-3">
              <p className="sibs-kicker text-sibs-muted">Current NHO Date</p>
              <p className="mt-1 sibs-text-sm font-extrabold text-sibs-navy">
                {formatNhoScheduleDateDisplay(currentValue)}
              </p>
              <p className="mt-1 sibs-text-xs font-bold text-sibs-muted">
                {formatNhoScheduleTimeDisplay(currentTime)}
              </p>
            </div>

            <div className="rounded-[10px] border border-emerald-100 bg-emerald-50 px-4 py-3">
              <p className="sibs-kicker text-emerald-700">New NHO Date</p>
              <p className="mt-1 sibs-text-sm font-extrabold text-emerald-800">
                {formatNhoScheduleDateDisplay(value)}
              </p>
              <p className="mt-1 sibs-text-xs font-bold text-emerald-700">
                {formatNhoScheduleTimeDisplay(timeValue)}
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-[10px] border border-sibs-border bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-sibs-border px-4 py-3">
              <button
                type="button"
                disabled={disablePreviousMonth || isSaving}
                onClick={() =>
                  setDisplayDate(
                    (previous) =>
                      new Date(
                        previous.getFullYear(),
                        previous.getMonth() - 1,
                        1,
                      ),
                  )
                }
                className="flex h-9 w-9 items-center justify-center rounded-full text-sibs-navy transition hover:bg-sibs-faint disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="Previous month"
              >
                <ChevronLeft size={18} />
              </button>

              <p className="sibs-text-xs font-extrabold text-sibs-navy">
                {assessmentEmailMonthNames[displayDate.getMonth()]}{" "}
                {displayDate.getFullYear()}
              </p>

              <button
                type="button"
                disabled={isSaving}
                onClick={() =>
                  setDisplayDate(
                    (previous) =>
                      new Date(
                        previous.getFullYear(),
                        previous.getMonth() + 1,
                        1,
                      ),
                  )
                }
                className="flex h-9 w-9 items-center justify-center rounded-full text-sibs-navy transition hover:bg-sibs-faint disabled:cursor-not-allowed disabled:opacity-60"
                aria-label="Next month"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <div className="p-4">
              <div className="grid grid-cols-7 gap-1">
                {assessmentEmailWeekdayLabels.map((dayLabel) => (
                  <div
                    key={dayLabel}
                    className="flex h-8 items-center justify-center sibs-text-micro font-extrabold text-sibs-navy"
                  >
                    {dayLabel}
                  </div>
                ))}

                {calendarDays.map((day) => {
                  const isWeekend =
                    day.date.getDay() === 0 || day.date.getDay() === 6;
                  const selectable = isSelectableInternalNhoDate(day.date);
                  const active =
                    selectedDate &&
                    isSameAssessmentDate(day.date, selectedDate);
                  const isToday = isSameAssessmentDate(
                    day.date,
                    getManilaCalendarDate(),
                  );

                  return (
                    <button
                      key={day.dateValue}
                      type="button"
                      disabled={!selectable || isSaving}
                      onClick={() => handleSelectDate(day.date)}
                      className={`flex h-10 w-10 items-center justify-center rounded-full sibs-text-xs font-extrabold transition ${
                        active
                          ? "bg-sibs-orange text-white shadow-sm"
                          : selectable
                            ? isToday
                              ? "bg-sibs-faint text-sibs-navy hover:bg-sky-100"
                              : "text-sibs-navy hover:bg-sibs-faint"
                            : isWeekend
                              ? "cursor-not-allowed bg-red-50 text-red-200"
                              : day.isCurrentMonth
                                ? "cursor-not-allowed text-slate-300"
                                : "cursor-not-allowed text-slate-200"
                      }`}
                      title={
                        selectable
                          ? "Select this NHO date"
                          : isWeekend
                            ? "Saturday and Sunday are unavailable"
                            : "Past dates are unavailable"
                      }
                    >
                      {day.dayNumber}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4">
            <NhoTimePicker
              value={timeValue}
              disabled={isSaving}
              onChange={onTimeChange}
            />
            <DecemberEmploymentStartPicker
              nhoDate={value}
              value={employmentStartValue}
              onChange={onEmploymentStartChange}
              disabled={isSaving}
            />
          </div>

          <div className="mt-4 rounded-[10px] border border-blue-100 bg-blue-50 px-4 py-3">
            <p className="sibs-text-xs font-bold leading-5 text-sibs-navy">
              Available dates start today. Saturdays and Sundays are disabled.
              Select an available NHO time from 8:00 AM through 6:00 PM before sending the updated schedule.
            </p>
          </div>
        </CandidateModalSection>
      </div>
    </CandidatePipelineModalShell>
  );
}

function NhoScheduleModal({
  open,
  candidate,
  value,
  timeValue = "",
  employmentStartValue = "",
  onEmploymentStartChange,
  isSaving = false,
  onChange,
  onTimeChange,
  onClose,
  onSubmit,
}) {
  const selectedDate =
    parseDateInputValue(value);

  const suggestedFriday =
    getSuggestedNhoFriday();

  if (!open) return null;

  function handleClose() {
    if (isSaving) return;
    onClose?.();
  }

  const footer = (
    <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
      <CandidateModalSecondaryButton
        type="button"
        onClick={handleClose}
        disabled={isSaving}
      >
        Cancel
      </CandidateModalSecondaryButton>

      <CandidateModalPrimaryButton
        type="button"
        onClick={onSubmit}
        disabled={
          isSaving ||
          !selectedDate ||
          !isSelectableNhoFriday(selectedDate) ||
          !isNhoTimeWithinAvailableWindow(timeValue) ||
          (requiresManualNhoEmploymentStartDate(value) &&
            !isValidManualNhoEmploymentStartDate(value, employmentStartValue))
        }
className="min-w-[132px]"
      >
        {isSaving ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <CalendarDays size={16} />
        )}
        {isSaving ? "Scheduling..." : "Schedule NHO"}
      </CandidateModalPrimaryButton>
    </div>
  );

  return (
    <CandidatePipelineModalShell
      open={open}
      icon={CalendarDays}
      title="Schedule NHO"
      subtitle="Select an upcoming Friday in the Google-style calendar, then choose the NHO time."
      badge="NHO"
      onClose={handleClose}
      closeDisabled={isSaving}
      maxWidth="max-w-3xl"
      zIndex="z-[11500]"
      footer={footer}
    >
      <div
        className={
          isSaving
            ? "pointer-events-none space-y-4 opacity-70"
            : "space-y-4"
        }
      >
        <CandidateModalSummary
          candidate={candidate || {}}
          stage={candidate?.currentStage || candidate?.currentPipelineStage || "Accepted"}
        />

        <CandidateModalSection
          title="NHO Schedule"
          subtitle="The suggested NHO is Friday of next week. This week\'s upcoming Friday may still be selected for an earlier NHO."
        >
          <div className="rounded-[10px] border border-blue-100 bg-blue-50 px-4 py-3">
            <p className="sibs-text-xs font-bold leading-5 text-sibs-navy">
              Suggested NHO date:{" "}
              <span className="font-extrabold">
                {formatNhoScheduleDateDisplay(
                  toDateInputValue(suggestedFriday),
                )}
              </span>
            </p>
          </div>

          <NhoGoogleCalendarMonth
            value={value}
            disabled={isSaving}
            onSelectDate={(nextDate) => {
              const parsed = parseDateInputValue(nextDate);
              if (parsed && isSelectableNhoFriday(parsed)) onChange?.(nextDate);
            }}
            isBookableFriday={(date) => isSelectableNhoFriday(date)}
          />

          <div className="mt-4 rounded-[10px] border border-emerald-100 bg-emerald-50 p-4">
            <p className="sibs-kicker text-emerald-700">
              Selected NHO Start Date
            </p>
            <p className="mt-1 sibs-text-sm font-extrabold text-emerald-800">
              {formatNhoScheduleDateDisplay(value)}
            </p>
          </div>

          <div className="mt-4">
            <NhoTimePicker
              value={timeValue}
              disabled={isSaving}
              onChange={onTimeChange}
            />
            <DecemberEmploymentStartPicker
              nhoDate={value}
              value={employmentStartValue}
              onChange={onEmploymentStartChange}
              disabled={isSaving}
            />
          </div>
        </CandidateModalSection>
      </div>
    </CandidatePipelineModalShell>
  );
}

function getAssessmentClientBaseUrl() {
  const configuredUrl = cleanText(
    import.meta.env.VITE_CLIENT_APP_URL ||
      import.meta.env.VITE_APP_URL ||
      import.meta.env.VITE_PUBLIC_APP_URL ||
      import.meta.env.VITE_FRONTEND_URL,
  );

  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, "");
  }

  return "https://sibs-hris.getleadsource.com";
}

// Assessment links are issued securely by the HRIS Server for each candidate.
// Never place a shared external assessment URL in the invitation payload.

function getCurrentAppOrigin() {
  /*
   * Use the actual browser origin so local development opens the PDF through
   * localhost, while the deployed frontend automatically uses the production
   * HRIS domain.
   *
   * Local:
   *   http://localhost:5173
   *
   * Production:
   *   https://sibs-hris.getleadsource.com
   */
  if (
    typeof window !== "undefined" &&
    window.location?.origin
  ) {
    return String(window.location.origin).replace(/\/+$/, "");
  }

  const configuredOrigin = cleanText(
    import.meta.env.VITE_CLIENT_APP_URL ||
      import.meta.env.VITE_APP_URL ||
      import.meta.env.VITE_PUBLIC_APP_URL ||
      import.meta.env.VITE_FRONTEND_URL,
  );

  if (configuredOrigin) {
    return configuredOrigin.replace(/\/+$/, "");
  }

  return "https://sibs-hris.getleadsource.com";
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function getLatestFinalInterviewSubmittedForm(candidate = {}) {
  const forms = safeArray(
    candidate.finalInterviewSubmittedForms ||
      candidate.final_interview_submissions ||
      candidate.finalInterviewSubmissions ||
      candidate.submittedFinalInterviewForms ||
      candidate.submitted_final_interview_forms,
  );

  if (!forms.length) return null;

  return [...forms]
    .filter(Boolean)
    .sort((a, b) => {
      const aTime = new Date(
        a.submittedAtIso ||
          a.submitted_at_iso ||
          a.submittedAt ||
          a.submitted_at ||
          a.createdAt ||
          a.created_at ||
          0,
      ).getTime();

      const bTime = new Date(
        b.submittedAtIso ||
          b.submitted_at_iso ||
          b.submittedAt ||
          b.submitted_at ||
          b.createdAt ||
          b.created_at ||
          0,
      ).getTime();

      return (
        (Number.isFinite(bTime) ? bTime : 0) -
        (Number.isFinite(aTime) ? aTime : 0)
      );
    })[0];
}

function isFinalInterviewFormLink(link = "") {
  return cleanText(link).includes("/recruitment/final-interview-form");
}

function finalInterviewLinkHasSavedDataParams(link = "") {
  const value = cleanText(link);

  if (!value) return false;

  try {
    const parsedUrl = new URL(
      value,
      typeof window !== "undefined"
        ? window.location.origin
        : "https://sibs-hris.getleadsource.com",
    );

    return Boolean(
      parsedUrl.searchParams.get("submissionId") ||
        parsedUrl.searchParams.get("formId"),
    );
  } catch {
    return value.includes("submissionId=") || value.includes("formId=");
  }
}

function resolveFinalInterviewFormLink(link = "") {
  const value = cleanText(link);
  const appOrigin = getCurrentAppOrigin();

  if (!value) return "";

  if (value.startsWith("http://") || value.startsWith("https://")) {
    try {
      const parsedUrl = new URL(value);

      if (parsedUrl.pathname === "/recruitment/final-interview-form") {
        return `${appOrigin}${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`;
      }

      return value;
    } catch {
      return value;
    }
  }

  if (value.startsWith("/")) {
    return `${appOrigin}${value}`;
  }

  return `${appOrigin}/${value}`;
}

function buildFinalInterviewFormLink(candidate = {}, item = {}) {
  const appOrigin = getCurrentAppOrigin();
  const latestSubmission = getLatestFinalInterviewSubmittedForm(candidate) || {};

  const candidateId =
    cleanText(candidate.candidateId) ||
    cleanText(candidate.candidate_id) ||
    cleanText(latestSubmission.candidateId) ||
    cleanText(latestSubmission.candidate_id) ||
    "";

  const candidateApplicationId =
    cleanText(candidate.candidateApplicationId) ||
    cleanText(candidate.candidate_application_id) ||
    cleanText(candidate.applicationId) ||
    cleanText(candidate.application_id) ||
    cleanText(latestSubmission.candidateApplicationId) ||
    cleanText(latestSubmission.candidate_application_id) ||
    cleanText(candidate.id) ||
    "";

  const positionId =
    cleanText(item.positionId) ||
    cleanText(item.position_id) ||
    cleanText(item.extra?.positionId) ||
    cleanText(item.extra?.position_id) ||
    cleanText(latestSubmission.positionId) ||
    cleanText(latestSubmission.position_id) ||
    cleanText(candidate.positionId) ||
    cleanText(candidate.position_id) ||
    cleanText(candidate.finalInterviewPositionId) ||
    cleanText(candidate.final_interview_position_id) ||
    cleanText(candidate.offerDetails?.positionId) ||
    cleanText(candidate.hiringRequirementId) ||
    "";

  const formId =
    cleanText(item.formId) ||
    cleanText(item.form_id) ||
    cleanText(item.extra?.formId) ||
    cleanText(item.extra?.form_id) ||
    cleanText(latestSubmission.formId) ||
    cleanText(latestSubmission.form_id) ||
    cleanText(candidate.finalInterviewFormId) ||
    cleanText(candidate.final_interview_form_id) ||
    "";

  const submissionId =
    cleanText(item.submissionId) ||
    cleanText(item.submission_id) ||
    cleanText(item.extra?.submissionId) ||
    cleanText(item.extra?.submission_id) ||
    cleanText(latestSubmission.id) ||
    cleanText(latestSubmission.submissionId) ||
    cleanText(latestSubmission.submission_id) ||
    "";

  if (!candidateId && !candidateApplicationId) return "";

  const params = new URLSearchParams();

  if (candidateId) params.set("candidateId", candidateId);
  if (candidateApplicationId) {
    params.set("candidateApplicationId", candidateApplicationId);
  }
  if (positionId) params.set("positionId", positionId);
  if (formId) params.set("formId", formId);
  if (submissionId) params.set("submissionId", submissionId);

  params.set("mode", "view");

  return `${appOrigin}/recruitment/final-interview-form?${params.toString()}`;
}

function getTimelineFinalInterviewFormLink(item = {}, candidate = {}) {
  const possibleSavedLinks = [
    item.savedFormLink,
    item.saved_form_link,
    item.finalInterviewLink,
    item.final_interview_link,
    item.extra?.savedFormLink,
    item.extra?.saved_form_link,
    item.extra?.finalInterviewLink,
    item.extra?.final_interview_link,
  ];

  const savedFinalInterviewLink = possibleSavedLinks.find((link) =>
    isFinalInterviewFormLink(link),
  );

  if (
    savedFinalInterviewLink &&
    finalInterviewLinkHasSavedDataParams(savedFinalInterviewLink)
  ) {
    return resolveFinalInterviewFormLink(savedFinalInterviewLink);
  }

  const stageText = cleanText(item.stage).toLowerCase();
  const reasonText = cleanText(item.reason).toLowerCase();

  const isInterviewLog =
    stageText.includes("interview") ||
    reasonText.includes("interview") ||
    reasonText.includes("job evaluation");

  if (!isInterviewLog && !savedFinalInterviewLink) return "";

  return buildFinalInterviewFormLink(candidate, item);
}

function buildTimelineItemWithFinalInterviewLink(item = {}, candidate = {}) {
  const finalInterviewFormLink = getTimelineFinalInterviewFormLink(
    item,
    candidate,
  );

  if (!finalInterviewFormLink) return item;

  return {
    ...item,
    savedFormLink: finalInterviewFormLink,
    saved_form_link: finalInterviewFormLink,
    assessmentLink: finalInterviewFormLink,
    assessment_link: finalInterviewFormLink,
    extra: {
      ...(item.extra || {}),
      savedFormLink: finalInterviewFormLink,
      saved_form_link: finalInterviewFormLink,
      assessmentLink: finalInterviewFormLink,
      assessment_link: finalInterviewFormLink,
    },
  };
}

function AssessmentEmailFormatModal({
  open,
  candidate,
  form,
  isSending = false,
  onChange,
  onClose,
  onSend,
}) {
  if (!open) return null;

  const candidateName = getAssessmentEmailCandidateName(candidate);
  const roleName = form.roleName || getAssessmentEmailRole(candidate);
  const deadlineText = formatPreviewDeadline(form.emailDeadline);

  const footer = (
    <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
      <CandidateModalSecondaryButton
        type="button"
        onClick={onClose}
        disabled={isSending}
      >
        Cancel
      </CandidateModalSecondaryButton>

      <CandidateModalPrimaryButton
        type="button"
        onClick={onSend}
        disabled={isSending}
        className="min-w-[180px]"
      >
        {isSending ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Mail size={16} />
        )}
        {isSending ? "Sending..." : "Send Assessment Email"}
      </CandidateModalPrimaryButton>
    </div>
  );

  return (
    <CandidatePipelineModalShell
      open={open}
      icon={Mail}
      title="Assessment Email Format"
      subtitle="Review the message before sending the online assessment invitation."
      badge="Email Preview"
      onClose={onClose}
      closeDisabled={isSending}
      maxWidth="max-w-[760px]"
      zIndex="z-[12000]"
      footer={footer}
    >
      <div
        className={
          isSending
            ? "pointer-events-none space-y-4 opacity-70"
            : "space-y-4"
        }
      >
        <CandidateModalSummary
          candidate={candidate || {}}
          stage={candidate?.currentStage || candidate?.currentPipelineStage || "Online Assessment"}
        />

        <CandidateModalSection
          title="Email Details"
          subtitle="Confirm the recipient, deadline, subject, and role before sending."
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block">
              <span className="sibs-kicker text-sibs-navy">
                Recipient Email
              </span>
              <input
                type="email"
                value={form.recipientEmail}
                disabled={isSending}
                onChange={(event) =>
                  onChange({
                    ...form,
                    recipientEmail: event.target.value,
                  })
                }
                className="mt-2 h-11 w-full rounded-[10px] border border-sibs-border bg-white px-3 sibs-text-xs font-bold text-sibs-navy outline-none transition focus:border-sibs-orange focus:ring-4 focus:ring-sibs-orange/10 disabled:cursor-not-allowed disabled:bg-slate-100"
              />
            </label>

            <label className="block">
              <span className="sibs-kicker text-sibs-navy">
                Assessment Deadline
              </span>
              <div className="mt-2">
                <AssessmentDeadlineDatePicker
                  value={form.emailDeadline}
                  disabled={isSending}
                  placeholder="Select deadline"
                  onChange={(nextDate) =>
                    onChange({
                      ...form,
                      emailDeadline: nextDate,
                    })
                  }
                />
              </div>
            </label>

            <label className="block md:col-span-2">
              <span className="sibs-kicker text-sibs-navy">Subject</span>
              <input
                value={form.emailSubject}
                disabled={isSending}
                onChange={(event) =>
                  onChange({
                    ...form,
                    emailSubject: event.target.value,
                  })
                }
                className="mt-2 h-11 w-full rounded-[10px] border border-sibs-border bg-white px-3 sibs-text-xs font-bold text-sibs-navy outline-none transition focus:border-sibs-orange focus:ring-4 focus:ring-sibs-orange/10 disabled:cursor-not-allowed disabled:bg-slate-100"
              />
            </label>

            <label className="block md:col-span-2">
              <span className="sibs-kicker text-sibs-navy">Role / Position</span>
              <input
                value={form.roleName}
                disabled={isSending}
                onChange={(event) =>
                  onChange({
                    ...form,
                    roleName: event.target.value,
                  })
                }
                className="mt-2 h-11 w-full rounded-[10px] border border-sibs-border bg-white px-3 sibs-text-xs font-bold text-sibs-navy outline-none transition focus:border-sibs-orange focus:ring-4 focus:ring-sibs-orange/10 disabled:cursor-not-allowed disabled:bg-slate-100"
              />
            </label>
          </div>
        </CandidateModalSection>

        <CandidateModalSection
          title="Email Preview"
          subtitle="This is the message format the candidate will receive."
        >
          <div className="mx-auto max-w-[560px] overflow-hidden rounded-[10px] border border-amber-200/60 bg-amber-50/40 shadow-sm">
            <div className="bg-white px-8 py-5 text-center">
              <img
                src={SIBS_ASSESSMENT_LOGO_PREVIEW_URL}
                alt="SiBS - Practice. Purpose. Philosophy."
                width={360}
                className="mx-auto block h-auto w-[360px] max-w-full object-contain"
                draggable={false}
              />
            </div>

            <div className="px-8 py-6 text-sm leading-6 text-black">
              <p>
                Hi <span className="font-bold">{candidateName}</span>,
              </p>

              <p className="mt-4">
                Thank you for your interest in the {roleName} role at SiBS
                Contact Center! We're thrilled to have you take the next step
                in our selection process.
              </p>

              <p className="mt-4">
                Your next step is to complete our online assessment. This is a
                fantastic opportunity for you to showcase your skills and
                demonstrate how you handle various customer service scenarios.
                By completing this assessment, we will get to know you better
                and understand how we can best support you when you join our
                team.
              </p>

              <p className="mt-4 font-bold">Here's how to proceed:</p>
              <ol className="ml-5 list-decimal">
                <li>
                  Click on the following link to access the assessment:{" "}
                  <span className="font-semibold text-sibs-navy">
                    SiBS CSR-Fit Online Assessment (a unique secure link is generated when sent)
                  </span>
                </li>
                <li>Complete the assessment by {deadlineText}.</li>
                <li>
                  Ensure you have a quiet space and a stable internet
                  connection.
                </li>
              </ol>

              <p className="mt-4 font-bold">Tips for Success:</p>
              <ul className="ml-5 list-disc">
                <li>Take your time to read each question carefully.</li>
                <li>
                  The cognitive module has a 60-minute timer. You may use a
                  calculator, scratch paper, and pencil, but not AI,
                  automated solvers or search engines.
                </li>
                <li>
                  For the best experience, use a laptop or computer in a
                  quiet, distraction-free space throughout the assessment.
                </li>
              </ul>

              <p className="mt-4">
                If you have any questions or encounter any issues, feel free to
                reach out to us at{" "}
                <span className="text-blue-700 underline">
                  careers@thesiblingssolutions.com
                </span>{" "}
                or call us at 09178303126.
              </p>

              <p className="mt-4">
                We're looking forward to seeing your responses and moving
                further in the selection process!
              </p>

              <p className="mt-8">
                Best regards,
                <br />
                <span className="font-bold">Talent Acquisition Team</span>
                <br />
                SiBS Contact Center
              </p>
            </div>
          </div>
        </CandidateModalSection>
      </div>
    </CandidatePipelineModalShell>
  );
}


function getCandidateOfferVersions(candidate = {}) {
  const directVersions =
    candidate.offerVersions ||
    candidate.offer_versions ||
    candidate.candidateOfferVersions ||
    candidate.candidate_offer_versions ||
    [];

  const parsedVersions = Array.isArray(directVersions)
    ? directVersions
    : safeJsonParseValue(directVersions, []);

  const latestVersion =
    candidate.latestOfferVersion ||
    candidate.latest_offer_version ||
    null;

  const merged = [
    ...(Array.isArray(parsedVersions) ? parsedVersions : []),
    ...(latestVersion ? [latestVersion] : []),
  ];

  const versionMap = new Map();

  merged.filter(Boolean).forEach((version) => {
    const versionNumber = Number(
      version.versionNumber ??
        version.version_number ??
        version.offerVersion ??
        version.offer_version ??
        0,
    );

    const key = versionNumber > 0
      ? `version:${versionNumber}`
      : cleanText(
          version.id ||
            version.offerVersionId ||
            version.offer_version_id ||
            version.pdfFilename ||
            version.pdf_filename,
        );

    if (!key) return;

    versionMap.set(key, {
      ...version,
      versionNumber:
        versionNumber > 0 ? versionNumber : "",
      version_number:
        versionNumber > 0 ? versionNumber : "",
    });
  });

  return Array.from(versionMap.values()).sort(
    (first, second) =>
      Number(second.versionNumber || second.version_number || 0) -
      Number(first.versionNumber || first.version_number || 0),
  );
}

function getOfferVersionNumber(version = {}) {
  const value = Number(
    version.versionNumber ??
      version.version_number ??
      version.offerVersion ??
      version.offer_version ??
      0,
  );

  return Number.isFinite(value) && value > 0 ? value : 0;
}

function getOfferVersionPdfFilename(version = {}) {
  return cleanText(
    version.pdfFilename ||
      version.pdf_filename ||
      version.employmentOfferPdfFilename ||
      version.employment_offer_pdf_filename ||
      "",
  );
}

function isOfferVersionPdfAvailable(version = {}) {
  return Boolean(
    version.pdfAvailable ||
      version.pdf_available ||
      version.hasPdf ||
      version.has_pdf ||
      getOfferVersionPdfFilename(version) ||
      version.pdfRelativePath ||
      version.pdf_relative_path ||
      version.pdfUrl ||
      version.pdf_url,
  );
}

function getTimelineOfferVersionNumber(item = {}) {
  const directValue = Number(
    item.offerVersion ??
      item.offer_version ??
      item.versionNumber ??
      item.version_number ??
      item.extra?.offerVersion ??
      item.extra?.offer_version ??
      item.extra?.versionNumber ??
      item.extra?.version_number ??
      0,
  );

  if (Number.isFinite(directValue) && directValue > 0) {
    return directValue;
  }

  const combinedText = [
    item.reason,
    item.remarks,
    item.description,
    item.message,
  ]
    .map(cleanText)
    .filter(Boolean)
    .join(" ");

  const match = combinedText.match(
    /(?:offer\s*)?(?:version|revision)\s*#?\s*(\d+)/i,
  );

  return match ? Number(match[1]) : 0;
}

function isOfferTimelineEntry(item = {}) {
  const stageText = getHistoryTitle(item).toLowerCase();
  const combinedText = [
    item.reason,
    item.remarks,
    item.description,
    item.message,
  ]
    .map(cleanText)
    .join(" ")
    .toLowerCase();

  return (
    stageText === "offered" ||
    stageText.includes("offer") ||
    combinedText.includes("offer approval") ||
    combinedText.includes("offer prepared") ||
    combinedText.includes("offer revision") ||
    combinedText.includes("revised offer")
  );
}

function shouldDisplayEmploymentOfferPdf(item = {}) {
  if (!isOfferTimelineEntry(item)) return false;

  const combinedText = [
    item.reason,
    item.remarks,
    item.description,
    item.message,
  ]
    .map(cleanText)
    .join(" ")
    .toLowerCase();

  return (
    combinedText.includes("approval notification") ||
    combinedText.includes("notification email sent") ||
    combinedText.includes("submitted for approval") ||
    combinedText.includes("revised offer submitted") ||
    combinedText.includes("offer details prepared") ||
    combinedText.includes("offer prepared")
  );
}

function findTimelineOfferVersion(
  item = {},
  offerVersions = [],
) {
  const requestedVersion =
    getTimelineOfferVersionNumber(item);

  if (requestedVersion > 0) {
    const exactVersion = offerVersions.find(
      (version) =>
        getOfferVersionNumber(version) ===
        requestedVersion,
    );

    if (exactVersion) return exactVersion;
  }

  return (
    offerVersions.find(
      (version) =>
        isOfferVersionPdfAvailable(version),
    ) ||
    null
  );
}

function getEmploymentOfferPdfApiOrigin() {
  const configuredApiOrigin = cleanText(
    import.meta.env.VITE_API_URL ||
      import.meta.env.VITE_API_BASE_URL,
  )
    .replace(/\/+$/, "")
    .replace(/\/api$/i, "");

  if (
    typeof window !== "undefined" &&
    window.location?.hostname
  ) {
    const hostname = String(
      window.location.hostname,
    ).toLowerCase();

    const isLocalFrontend = [
      "localhost",
      "127.0.0.1",
      "0.0.0.0",
      "::1",
    ].includes(hostname);

    /*
     * Vite does not currently proxy /api. When the client runs on
     * localhost:5173, open the PDF directly from the configured backend
     * (normally localhost:5000) instead of loading the React login page.
     */
    if (isLocalFrontend) {
      return (
        configuredApiOrigin ||
        "http://localhost:5000"
      );
    }

    /*
     * Production serves /api through the same public HRIS domain.
     */
    return String(window.location.origin)
      .replace(/\/+$/, "");
  }

  return (
    configuredApiOrigin ||
    "https://sibs-hris.getleadsource.com"
  );
}

function buildEmploymentOfferPdfUrl(
  candidatePipelineId = "",
  versionNumber = "",
) {
  const candidateId = cleanText(candidatePipelineId);
  const version = cleanText(versionNumber);

  if (!candidateId || !version) return "";

  return `${getEmploymentOfferPdfApiOrigin()}/api/candidate-pipeline/${encodeURIComponent(
    candidateId,
  )}/offer-versions/${encodeURIComponent(version)}/pdf`;
}


const DETAIL_ICON_TONES = {
  navy: "border-blue-100 bg-sky-50 text-sibs-navy",
  orange: "border-orange-100 bg-sibs-cream-light text-sibs-orange",
  emerald: "border-emerald-100 bg-emerald-50 text-emerald-700",
  amber: "border-amber-100 bg-amber-50 text-amber-700",
  red: "border-red-100 bg-red-50 text-red-700",
};

function getPipelineStageName(stage) {
  if (typeof stage === "string" || typeof stage === "number") {
    return cleanText(stage);
  }

  return cleanText(
    stage?.value ||
      stage?.label ||
      stage?.name ||
      stage?.stage ||
      stage?.title,
  );
}

function getJourneyStages() {
  const seen = new Set();

  return [
    ...(Array.isArray(pipelineStages) ? pipelineStages : []),
    INCOMPLETE_ONBOARDING_STAGE,
    ONBOARDING_STAGE,
    "Hired / Active",
  ]
    .map(getPipelineStageName)
    .filter(Boolean)
    .filter((stage) => normalizePipelineStageForVisibility(stage) !== "Drop-off")
    .filter((stage) => {
      const key = normalizePipelineStageForVisibility(stage) || stage;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function getStatusTone(value = "") {
  const key = cleanText(value).toLowerCase();

  if (
    key.includes("rejected") ||
    key.includes("not matched") ||
    key.includes("not fit") ||
    key.includes("drop-off") ||
    key.includes("drop off")
  ) {
    return "red";
  }

  if (
    key.includes("matched") ||
    key.includes("fit") ||
    key.includes("pass") ||
    key.includes("complete") ||
    key.includes("approved") ||
    key.includes("accepted") ||
    key.includes("hired") ||
    key === "taken"
  ) {
    return "emerald";
  }

  if (
    key.includes("pending") ||
    key.includes("review") ||
    key.includes("scheduled") ||
    key.includes("reassessment")
  ) {
    return "amber";
  }

  return "navy";
}

function getOutcomePillClass(value = "") {
  const tone = getStatusTone(value);

  if (tone === "emerald") {
    return "border-emerald-100 bg-emerald-50 text-emerald-700";
  }
  if (tone === "red") {
    return "border-red-100 bg-red-50 text-red-700";
  }
  if (tone === "amber") {
    return "border-amber-100 bg-amber-50 text-amber-700";
  }

  return "border-blue-100 bg-sky-50 text-sibs-navy";
}

function CandidateDetailItem({
  icon: Icon,
  label,
  value,
  children,
  tone = "navy",
  className = "",
}) {
  const displayValue = displayValueOrNA(value);

  return (
    <div className={`flex min-w-0 items-center gap-3 py-2.5 ${className}`}>
      <span
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border ${
          DETAIL_ICON_TONES[tone] || DETAIL_ICON_TONES.navy
        }`}
      >
        <Icon size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[9.5px] font-semibold leading-tight text-sibs-muted 2xl:text-[10px]">
          {label}
        </p>
        {children || (
          <p
            title={String(displayValue)}
            className={`mt-1 min-w-0 truncate text-[11.5px] font-extrabold leading-tight 2xl:text-xs ${
              tone === "orange" ? "text-sibs-orange" : "text-sibs-navy"
            }`}
          >
            {displayValue}
          </p>
        )}
      </div>
    </div>
  );
}

/** Read-only HRIS session progress. "In progress" is not a live-presence indicator. */
function CsrFitProgressPanel({ progress, loading, error, children }) {
  const status = String(progress?.status || 'UNKNOWN');
  const inProgress = status === 'IN_PROGRESS';
  const moduleExpired = status === 'MODULE_TIME_EXPIRED';
  const timedOut = status === 'TIME_EXPIRED';
  const submitted = status === 'SUBMITTED';
  const pending = status === 'INVITED';
  const expiredInvite = status === 'INVITATION_EXPIRED';
  const completedModules = Math.max(0, Math.min(7, Number(progress?.completedModules) || 0));
  const totalModules = Number(progress?.totalModules) || 7;
  const moduleNumber = Number(progress?.moduleNumber);
  const hasModule = moduleNumber >= 1 && moduleNumber <= 7 && !progress?.legacy;
  const tone = submitted ? 'emerald' : (timedOut || expiredInvite) ? 'rose' : (inProgress || moduleExpired) ? 'orange' : 'slate';
  const toneStyle = {
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    rose: 'border-rose-200 bg-rose-50 text-rose-700',
    orange: 'border-orange-200 bg-orange-50 text-orange-700',
    slate: 'border-slate-200 bg-slate-50 text-slate-600',
  }[tone];
  const label = submitted ? 'Assessment submitted'
    : timedOut ? 'Assessment time expired'
    : moduleExpired ? 'Module time expired'
    : inProgress ? 'Assessment in progress'
    : pending ? 'Invitation sent'
    : expiredInvite ? 'Invitation expired'
    : status === 'NOT_INVITED' ? 'Awaiting invitation'
    : 'Progress unavailable';
  const details = hasModule
    ? `Module ${moduleNumber} of ${totalModules} · ${progress.moduleName}`
    : progress?.legacy ? 'Earlier assessment format'
    : pending ? 'Waiting for candidate to start'
    : submitted ? 'The submitted assessment is available for HR review'
    : timedOut ? 'Awaiting completion of the timed-out submission'
    : null;
  const saved = Number.isInteger(progress?.answeredInModule) ? progress.answeredInModule : null;
  const total = Number.isInteger(progress?.totalQuestionsInModule) ? progress.totalQuestionsInModule : null;

  return (
    <section className="sibs-card min-w-0 overflow-hidden p-3.5 sm:p-4" aria-label="Candidate online assessment progress">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-sibs-border pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="sibs-tone-navy-icon inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"><ClipboardCheck size={16}/></span>
          <div className="min-w-0">
            <h3 className="sibs-modal-section-title">Online Assessment Progress</h3>
            <p className="sibs-modal-section-subtitle mt-0.5">Recorded exam status · Updated automatically</p>
          </div>
        </div>
        {loading && !progress ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sibs-muted"><Loader2 size={13} className="animate-spin"/> Checking progress</span>
        ) : progress ? (
          <span role="status" className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-extrabold ${toneStyle}`}>
            {inProgress || moduleExpired ? <CirclePlay size={13}/> : submitted ? <CheckCircle2 size={13}/> : <ClipboardCheck size={13}/>}
            {label}
          </span>
        ) : null}
      </div>
      {progress && (
        <div className="pt-3">
          {details && <p className="text-[12px] font-extrabold text-sibs-navy">{details}</p>}
          {hasModule && (inProgress || moduleExpired || timedOut) && (
            <p className="mt-1 text-[11px] font-semibold text-sibs-secondary">
              {timedOut ? 'Overall assessment time has ended' : moduleExpired ? 'Module deadline reached · Awaiting next step' : progress.phase === 'QUESTIONS' ? 'Candidate is taking this module' : 'Candidate is viewing this module’s instructions'}
              {saved !== null && total !== null ? ` · ${saved}/${total} items recorded` : ''}
            </p>
          )}
          {hasModule && (
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold text-sibs-secondary">
                <span>Completed modules</span><span className="tabular-nums">{completedModules}/{totalModules}</span>
              </div>
              <div className="min-w-0 overflow-x-auto pb-1" aria-label="Assessment progress, left to right">
                <ol className="grid w-full min-w-[980px] list-none grid-cols-7 gap-1.5 p-0" aria-label="Assessment modules in order">
                  {CSR_FIT_MODULE_NAMES.map((name, index) => {
                    const number = index + 1;
                    const active = number === moduleNumber && !submitted;
                    const completed = number <= completedModules && !active;
                    const theme = active ? 'bg-[#082e53] text-white' : completed ? 'bg-[#dcfce7] text-[#166534]' : 'bg-[#eaf2fa] text-[#082e53]';
                    const clipPath = index === 0
                      ? 'polygon(0 0, calc(100% - 15px) 0, 100% 50%, calc(100% - 15px) 100%, 0 100%)'
                      : 'polygon(0 0, calc(100% - 15px) 0, 100% 50%, calc(100% - 15px) 100%, 0 100%, 15px 50%)';
                    return <li key={name} aria-current={active ? 'step' : undefined}
                      aria-label={`Step ${number}: ${name}, ${active ? (timedOut || moduleExpired ? 'time expired' : 'current module') : completed ? 'completed' : 'upcoming'}`}
                      style={{ clipPath }}
                      className={`relative flex min-h-[136px] min-w-0 flex-col justify-center py-3 pr-[19px] ${index === 0 ? 'pl-3' : 'pl-[22px]'} ${theme}`}>
                      {active && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[5px] bg-[#ff5c28]" />}
                      <span className={`flex items-center gap-1 text-[10px] font-extrabold uppercase ${active ? 'text-[#ffad87]' : completed ? 'text-[#166534]' : 'text-[#ec5825]'}`}>
                        {completed && <CheckCircle2 size={12} aria-hidden="true" />} Step {number}
                      </span>
                      <h4 className="mt-1.5 break-words text-[11px] font-extrabold leading-[1.4]">{name}</h4>
                      <span className={`mt-2 flex items-center gap-1 text-[10px] font-semibold ${active ? 'text-white/90' : completed ? 'text-[#166534]' : 'text-[#36546e]'}`}>
                        <Clock3 size={12} className="shrink-0" aria-hidden="true" /> {index === 4 ? '1 min × 2 rounds' : `${CSR_FIT_MODULE_LIMITS[index]} min`}
                      </span>
                    </li>;
                  })}
                </ol>
              </div>
            </div>
          )}
          {(inProgress || moduleExpired) && <p className="mt-2 text-[10px] text-sibs-muted">Based on saved assessment activity; this does not confirm the candidate is currently online.</p>}
        </div>
      )}
      {progress?.activityLog && <div className="mt-3"><CsrFitActivityLog log={progress.activityLog}/></div>}
      {error && <p role="status" className="pt-2 text-[11px] text-rose-700">Could not refresh assessment progress. The last recorded status may be outdated.</p>}
      {children && <div className="mt-4 border-t border-sibs-border pt-4">{children}</div>}
    </section>
  );
}

function CandidateStageJourney({ currentStage = "" }) {
  const stages = getJourneyStages();
  const normalizedCurrent =
    normalizePipelineStageForVisibility(currentStage) || cleanText(currentStage);
  const currentIndex = stages.findIndex(
    (stage) =>
      (normalizePipelineStageForVisibility(stage) || stage) === normalizedCurrent,
  );
  const isDropOff = normalizedCurrent === "Drop-off";
  const stageCount = stages.length;
  const progressPercent =
    currentIndex > 0 && stageCount > 1
      ? Math.min(100, (currentIndex / (stageCount - 1)) * 100)
      : 0;
  const edgeInsetPercent = stageCount > 0 ? 50 / stageCount : 0;

  if (!stages.length) return null;

  return (
    <section className="sibs-card relative overflow-hidden p-3.5 sm:p-4 2xl:p-4.5">
      <div className="sibs-top-accent" />

      <div className="mb-3 flex flex-col gap-2.5 border-b border-sibs-border pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="sibs-tone-navy-icon inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]">
            <Route size={15} />
          </span>

          <div className="min-w-0 pt-0.5">
            <h3 className="sibs-modal-section-title">Recruitment Journey</h3>
            <p className="sibs-modal-section-subtitle mt-0.5">
              {isDropOff
                ? "Candidate is outside the active recruitment pipeline."
                : "Progress through the candidate recruitment pipeline."}
            </p>
          </div>
        </div>

        {!isDropOff ? (
          <div className="flex shrink-0 items-center gap-2 sm:pt-0.5">
            <span className="sibs-kicker">Current Stage</span>
            <span className="sibs-badge-info normal-case tracking-normal">
              {normalizedCurrent || "No stage"}
            </span>
          </div>
        ) : null}
      </div>

      {isDropOff ? (
        <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2.5 sibs-text-xs font-bold text-rose-700">
          Candidate is currently outside the active recruitment pipeline.
        </div>
      ) : (
        <div className="relative w-full overflow-x-auto sibs-scrollbar pb-2 pt-0.5 sm:overflow-visible">
          <div className="relative min-w-[720px] sm:min-w-0">
            {stageCount > 1 ? (
              <div
                className="pointer-events-none absolute top-[12px] h-px bg-sibs-border"
                style={{
                  left: `${edgeInsetPercent}%`,
                  right: `${edgeInsetPercent}%`,
                }}
                aria-hidden="true"
              >
                <div
                  className="h-full bg-sibs-navy transition-[width] duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            ) : null}

            <div
              className="relative grid w-full items-start"
              style={{
                gridTemplateColumns: `repeat(${stageCount}, minmax(0, 1fr))`,
              }}
            >
              {stages.map((stage, index) => {
                const normalizedStage =
                  normalizePipelineStageForVisibility(stage) || stage;
                const isActive = normalizedStage === normalizedCurrent;
                const isComplete = currentIndex >= 0 && index < currentIndex;

                return (
                  <div
                    key={`${normalizedStage}-${index}`}
                    className="min-w-0 px-0.5 text-center sm:px-1"
                  >
                    <div className="flex justify-center">
                      <span
                        className={`relative z-[1] inline-flex h-6 w-6 items-center justify-center rounded-full border text-[8.5px] font-extrabold shadow-xs transition 2xl:h-7 2xl:w-7 2xl:text-[9px] ${
                          isActive
                            ? "border-sibs-orange bg-sibs-orange text-white shadow-[0_4px_10px_rgba(255,92,40,0.18)]"
                            : isComplete
                              ? "border-sibs-navy bg-sibs-navy text-white"
                              : "border-sibs-border bg-white text-sibs-muted"
                        }`}
                      >
                        {isComplete ? <Check size={11} /> : index + 1}
                      </span>
                    </div>

                    <p
                      title={stage}
                      className={`mt-1.5 px-0.5 font-jakarta text-[8px] sm:text-[7.5px] 2xl:text-[9px] font-extrabold leading-[1.2] ${
                        isActive
                          ? "text-sibs-navy"
                          : isComplete
                            ? "text-sibs-navy"
                            : "text-sibs-muted"
                      }`}
                    >
                      {stage}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function ManualCandidateResponseDropdown({
  candidate,
  options = [],
  onDecision,
}) {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current || !menuRef.current) return undefined;

    const updatePosition = () => {
      if (!buttonRef.current || !menuRef.current) return;

      const rect = buttonRef.current.getBoundingClientRect();
      const scrollParent = buttonRef.current.closest(".overflow-y-auto");
      const scrollBounds = scrollParent?.getBoundingClientRect();
      const menuHeight = menuRef.current.firstElementChild.scrollHeight + 14;
      const viewportPadding = 8;
      const menuOffset = 6;
      const topBoundary = Math.max(viewportPadding, scrollBounds?.top ?? 0);
      const bottomBoundary = Math.min(
        window.innerHeight - viewportPadding,
        scrollBounds?.bottom ?? window.innerHeight,
      );
      const spaceAbove = Math.max(0, rect.top - topBoundary - menuOffset);
      const spaceBelow = Math.max(
        0,
        bottomBoundary - rect.bottom - menuOffset,
      );
      const openUpward = spaceBelow < menuHeight && spaceAbove > spaceBelow;
      const availableHeight = openUpward ? spaceAbove : spaceBelow;
      const maxHeight = Math.min(menuHeight, availableHeight);
      const width = Math.min(176, window.innerWidth - viewportPadding * 2);
      const preferredLeft = window.innerWidth < 640 ? rect.left : rect.right - width;
      const left = Math.min(
        Math.max(viewportPadding, preferredLeft),
        window.innerWidth - width - viewportPadding,
      );
      const top = openUpward
        ? Math.max(topBoundary, rect.top - maxHeight - menuOffset)
        : rect.bottom + menuOffset;

      setMenuPosition({ left, top, width, maxHeight, isUpward: openUpward });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      const isInsideAnchor = containerRef.current?.contains(event.target);
      const isInsideMenu = menuRef.current?.contains(event.target);
      if (!isInsideAnchor && !isInsideMenu) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-8.5 items-center justify-between gap-2 rounded-lg border border-sibs-border bg-sibs-surface px-3 text-xs font-extrabold text-sibs-navy shadow-2xs transition hover:border-sibs-navy hover:bg-white focus:outline-none focus:ring-2 focus:ring-sibs-orange/20 cursor-pointer"
        aria-expanded={open}
        aria-haspopup="true"
      >
        <span>Record Decision</span>
        <ChevronDown
          size={14}
          className={`text-sibs-muted transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              className={`sibs-animated-dropdown open fixed z-[12001] w-44 ${menuPosition?.isUpward ? "sibs-animated-dropdown-up" : ""}`}
              style={{
                left: menuPosition?.left ?? 0,
                top: menuPosition?.top ?? 0,
                width: menuPosition?.width ?? 176,
                visibility: menuPosition ? "visible" : "hidden",
              }}
            >
              <div className="sibs-animated-dropdown-inner">
                <div
                  className="sibs-animated-dropdown-box overflow-hidden rounded-[10px] border border-sibs-border bg-white p-1.5 shadow-xl"
                  style={{
                    maxHeight: menuPosition?.maxHeight ?? undefined,
                  }}
                >
                  <div
                    className="flex flex-col gap-1.5 overflow-y-auto sibs-scrollbar"
                    style={{
                      maxHeight: menuPosition
                        ? Math.max(0, menuPosition.maxHeight - 14)
                        : undefined,
                    }}
                  >
                {options.map((decision) => (
                  <button
                    key={decision}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onDecision?.(candidate, decision);
                    }}
                    className={`flex w-full items-center justify-center rounded-lg border px-3 py-2 text-xs font-extrabold transition-all duration-150 cursor-pointer ${getOfferDecisionClass(
                      decision,
                    )}`}
                  >
                    <span>{decision}</span>
                  </button>
                ))}
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

const CandidatePipelineModal = ({
  open,
  suspendFocusTrap = false,
  candidate,
  onClose,
  onUpdatePrfStatus,
  onOpenScheduleModal,
  onOpenMoveModal,
  onOpenAssessmentModal,
  onOpenDropOffModal,
  onSendAssessmentEmail,
  onCancelInterview,
  onSendOfferEmail,
  onOfferDecision,
}) => {
  const { confirmAction, ConfirmationDialog } = useConfirmDialog();
  const [showTalentPoolDetails, setShowTalentPoolDetails] = useState(false);
  const [showFullHistory, setShowFullHistory] = useState(false);
  const [showNhoUploadModal, setShowNhoUploadModal] = useState(false);
  const [interviewNotesDraft, setInterviewNotesDraft] = useState("");
  const [candidateFilesById, setCandidateFilesById] = useState({});
  const [localCandidate, setLocalCandidate] = useState(null);
  const activeCandidateRef = useRef(null);

  /*
   * Lock NHO ownership to the candidate that opened this modal session.
   * A board refresh can reorder/remove cards while the file picker or save
   * request is open. The upload must keep the original candidate identity.
   */
  const nhoUploadSessionIdentityRef = useRef(null);
  const nhoUploadSessionCandidateRef = useRef(null);
  const nhoModalWasOpenRef = useRef(false);

  if (
    open &&
    (
      !nhoModalWasOpenRef.current ||
      !nhoUploadSessionIdentityRef.current?.recordId
    )
  ) {
    const rawOpenedCandidate =
      candidate && typeof candidate === "object"
        ? { ...candidate }
        : null;

    const openedIdentity =
      getCandidateNhoUploadIdentity(
rawOpenedCandidate || {},
      );

    const openedCandidate =
      rawOpenedCandidate
        ? lockCandidatePipelinePrimaryKey(
            rawOpenedCandidate,
            openedIdentity.recordId,
          )
        : null;

    nhoUploadSessionCandidateRef.current =
      openedCandidate;
    nhoUploadSessionIdentityRef.current =
      openedIdentity;
  }

  if (!open && nhoModalWasOpenRef.current) {
    nhoUploadSessionCandidateRef.current = null;
    nhoUploadSessionIdentityRef.current = null;
  }

  nhoModalWasOpenRef.current = open;

  const nhoUploadSessionIdentity =
    nhoUploadSessionIdentityRef.current || {};

  const nhoUploadSessionKey =
    nhoUploadSessionIdentity.stateKey || "";

  const openedModalCandidate =
    nhoUploadSessionCandidateRef.current ||
    candidate ||
    null;

  const [selectedNhoFile, setSelectedNhoFile] = useState(null);
  const [isLoadingNhoFiles, setIsLoadingNhoFiles] = useState(false);
  const [isSavingNhoFiles, setIsSavingNhoFiles] = useState(false);
  const [isSendingAssessmentEmail, setIsSendingAssessmentEmail] =
    useState(false);
  const [isProceedingInitialScreening, setIsProceedingInitialScreening] =
    useState(false);
  const [
    hasSelectedPrfStatusThisSession,
    setHasSelectedPrfStatusThisSession,
  ] = useState(false);
  const [isResendingAssessmentEmail, setIsResendingAssessmentEmail] =
    useState(false);
  const [isResendingDropOffEmail, setIsResendingDropOffEmail] =
    useState(false);
  const [showAssessmentEmailModal, setShowAssessmentEmailModal] = useState(false);
  const [assessmentEmailForm, setAssessmentEmailForm] = useState({
    recipientEmail: "",
    emailSubject: "SiBS Online Assessment Invitation",
    emailDeadline: addDaysToInputDate(7),
    roleName: "",
  });
  const [showAssessmentModal, setShowAssessmentModal] = useState(false);
  const [csrFitResult, setCsrFitResult] = useState(null);
  const [csrFitProgress, setCsrFitProgress] = useState(null);
  const [csrFitProgressLoading, setCsrFitProgressLoading] = useState(false);
  const [csrFitProgressError, setCsrFitProgressError] = useState(false);
  const [csrFitResultLoading, setCsrFitResultLoading] = useState(false);
  const [csrFitResultError, setCsrFitResultError] = useState('');
  const [showRevisedOfferModal, setShowRevisedOfferModal] = useState(false);
  const [isSubmittingRevisedOffer, setIsSubmittingRevisedOffer] = useState(false);
  const [loadedOfferVersions, setLoadedOfferVersions] = useState([]);
  const [isLoadingOfferVersions, setIsLoadingOfferVersions] = useState(false);
  const [employmentOfferPreview, setEmploymentOfferPreview] = useState({
    open: false,
    filename: "",
    requestUrl: "",
  });
  const [showNhoScheduleModal, setShowNhoScheduleModal] = useState(false);
  const [nhoScheduleDate, setNhoScheduleDate] = useState(() =>
    toDateInputValue(getSuggestedNhoFriday()),
  );
  const [nhoScheduleTime, setNhoScheduleTime] = useState("08:00");
  const [nhoManualStartDate, setNhoManualStartDate] = useState("");
  const [nhoRescheduleManualStartDate, setNhoRescheduleManualStartDate] = useState("");
  const [nhoApprovalManualSelection, setNhoApprovalManualSelection] = useState({ key: "", date: "" });
  const [showNhoRescheduleModal, setShowNhoRescheduleModal] = useState(false);
  const [nhoRescheduleDate, setNhoRescheduleDate] = useState(() =>
    toDateInputValue(getFirstSelectableInternalNhoDate()),
  );
  const [nhoRescheduleTime, setNhoRescheduleTime] = useState("08:00");
  const [isSchedulingNho, setIsSchedulingNho] = useState(false);
  const [isReschedulingNho, setIsReschedulingNho] = useState(false);
  const [isAcceptingNhoReschedule, setIsAcceptingNhoReschedule] = useState(false);
  const [isResendingNhoEmail, setIsResendingNhoEmail] = useState(false);
  const [isCreatingFinalInterviewRetake, setIsCreatingFinalInterviewRetake] = useState(false);
  const [isStartingInterview, setIsStartingInterview] = useState(false);
  const [isApprovingInterviewReschedule, setIsApprovingInterviewReschedule] =
    useState(false);

  const isCandidateProcessRunning =
    isSavingNhoFiles ||
    isSendingAssessmentEmail ||
    isProceedingInitialScreening ||
    isResendingAssessmentEmail ||
    isResendingDropOffEmail ||
    isSubmittingRevisedOffer ||
    isSchedulingNho ||
    isReschedulingNho ||
    isAcceptingNhoReschedule ||
    isResendingNhoEmail ||
    isCreatingFinalInterviewRetake ||
    isStartingInterview ||
    isApprovingInterviewReschedule;
  const [nhoFilesError, setNhoFilesError] = useState("");
  const [nhoFilesSuccess, setNhoFilesSuccess] = useState("");
  const [deleteFileConfirmation, setDeleteFileConfirmation] = useState({
    open: false,
    file: null,
  });

  const [statusModal, setStatusModal] = useState({
    open: false,
    type: "success",
    title: "",
    message: "",
    closeParentOnClose: false,
    afterClose: null,
    deleteFileResult: false,
    nhoSaveResult: false,
  });

  const {
    handleResendDropOffEmail,
    setCandidateList,
    syncSelectedCandidate,
  } = useCandidatePipeline();
  const { user } = useUser();
  const currentAuditActorLabel = useMemo(
    () => formatCurrentAuditActorLabel(user),
    [user],
  );

  const navigate = useNavigate();
  const { pathname } = useLocation();
  const stayOnNhoPage =
    pathname.replace(/\/+$/, "") === "/recruitment/new-hire-orientation";

  async function handleResendDropOffNotification() {
    if (!activeCandidate || isResendingDropOffEmail) return;

    setIsResendingDropOffEmail(true);

    try {
      await handleResendDropOffEmail(activeCandidate);
    } finally {
      setIsResendingDropOffEmail(false);
    }
  }

  function showStatusModal({
    type = "success",
    title = "",
    message = "",
    closeParentOnClose = false,
    afterClose = null,
    deleteFileResult = false,
    nhoSaveResult = false,
  }) {
    setStatusModal({
      open: true,
      type,
      title,
      message,
      deleteFileResult: Boolean(deleteFileResult),
      nhoSaveResult: Boolean(nhoSaveResult),
      closeParentOnClose:
        Boolean(closeParentOnClose),
      afterClose:
        typeof afterClose === "function"
          ? afterClose
          : null,
    });
  }

  function closeStatusModal() {
    const shouldCloseParent =
      statusModal.type === "success" &&
      statusModal.closeParentOnClose;

    const afterClose =
      typeof statusModal.afterClose === "function"
        ? statusModal.afterClose
        : null;

    setStatusModal((previous) => ({
      ...previous,
      open: false,
      closeParentOnClose: false,
      afterClose: null,
    }));

    if (shouldCloseParent) {
      /*
       * Close Candidate Pipeline Details in the same render cycle as the
       * success modal. The previous 150 ms delay briefly rendered the parent
       * details modal again after the user pressed OK.
       */
      onClose?.();
      afterClose?.();
      return;
    }

    /*
     * Errors close only the Failed modal. Candidate details and all
     * write forms remain available and reappear so the user can correct
     * the issue and retry.
     */
    afterClose?.();
  }

  useEffect(() => {
    if (!open) return;

    const sessionCandidate =
      nhoUploadSessionCandidateRef.current ||
      openedModalCandidate ||
      null;

    setShowTalentPoolDetails(false);
    setShowFullHistory(false);
    setShowNhoUploadModal(false);
    setInterviewNotesDraft(
      sessionCandidate?.interviewNotes || "",
    );
    setLocalCandidate(sessionCandidate);
    setSelectedNhoFile(null);
    setIsSendingAssessmentEmail(false);
    setIsProceedingInitialScreening(false);
    setHasSelectedPrfStatusThisSession(false);
    setIsResendingAssessmentEmail(false);
    setShowAssessmentModal(false);
    setShowRevisedOfferModal(false);
    setIsSubmittingRevisedOffer(false);
    setLoadedOfferVersions(
      getCandidateOfferVersions(sessionCandidate || {}),
    );
    setIsLoadingOfferVersions(false);
    setEmploymentOfferPreview({
      open: false,
      filename: "",
      requestUrl: "",
    });
    setShowNhoScheduleModal(false);
    setNhoManualStartDate("");
    setNhoRescheduleManualStartDate("");
    setNhoApprovalManualSelection({ key: "", date: "" });
    setIsSchedulingNho(false);
    setIsAcceptingNhoReschedule(false);
    setIsResendingNhoEmail(false);
    setNhoScheduleDate(
      getCandidateNhoStartDateInput(
        sessionCandidate || {},
      ),
    );
    setNhoFilesError("");
    setNhoFilesSuccess("");
    setStatusModal({
      open: false,
      type: "success",
      title: "",
      message: "",
      closeParentOnClose: false,
      afterClose: null,
      deleteFileResult: false,
      nhoSaveResult: false,
    });
  }, [
    open,
    nhoUploadSessionKey,
  ]);

  const activeCandidate = useMemo(() => {
    const sessionCandidate =
      openedModalCandidate || {};

    if (!localCandidate) {
      return sessionCandidate;
    }

    if (
      !isSameCandidatePipelineRecord(
        sessionCandidate,
        localCandidate,
      )
    ) {
      /*
       * Keep the candidate that opened the modal. Never switch the open
       * details modal to the next card after a board reorder or refresh.
       */
      return sessionCandidate;
    }

    return mergeCandidatePipelineRecord(
      sessionCandidate,
      localCandidate,
    );
  }, [openedModalCandidate, localCandidate]);

  const candidateRealtimeSignature = useMemo(
    () =>
      JSON.stringify({
        identity:
          getCandidatePipelineIdentityKey(candidate),
        interviewDate:
          candidate?.interviewDate ||
          candidate?.interview_date ||
          "",
        interviewType:
          candidate?.interviewType ||
          candidate?.interview_type ||
          "",
        interviewStatus:
          candidate?.interviewStatus ||
          candidate?.interview_status ||
          "",
        interviewResponseStatus:
          candidate?.interviewResponseStatus ||
          candidate?.interview_response_status ||
          "",
        onlineInterviewLink:
          candidate?.onlineInterviewLink ||
          candidate?.online_interview_link ||
          "",
        timeline: getCandidateTimeline(candidate),
      }),
    [candidate],
  );

  useEffect(() => {
    activeCandidateRef.current = activeCandidate;
  }, [activeCandidate]);

  useEffect(() => {
    if (!open || !candidate) return;

    setLocalCandidate((previousCandidate) => {
      if (
        previousCandidate &&
        !isSameCandidateRecord(previousCandidate, candidate)
      ) {
        /* Ignore a different card injected by a board reorder. */
        return previousCandidate;
      }

      return mergeCandidateRealtimeUpdate(
        previousCandidate || candidate,
        candidate,
      );
    });
  }, [open, candidateRealtimeSignature]);

  useEffect(() => {
    if (!open) return undefined;

    function handleCandidateRealtimeUpdate(event) {
      const incomingCandidate = getCandidateFromRealtimePayload(
        event?.detail || {},
      );

      if (
        !incomingCandidate ||
        typeof incomingCandidate !== "object"
      ) {
        return;
      }

      const currentCandidate =
        activeCandidateRef.current || {};

      if (!isSameCandidateRecord(currentCandidate, incomingCandidate)) {
        return;
      }

      setLocalCandidate((previousCandidate) =>
        mergeCandidateRealtimeUpdate(
          previousCandidate || currentCandidate,
          incomingCandidate,
        ),
      );
    }

    window.addEventListener(
      "ta-pipeline-candidates-updated",
      handleCandidateRealtimeUpdate,
    );

    window.addEventListener(
      "ta-interview-schedule-updated",
      handleCandidateRealtimeUpdate,
    );

    return () => {
      window.removeEventListener(
        "ta-pipeline-candidates-updated",
        handleCandidateRealtimeUpdate,
      );

      window.removeEventListener(
        "ta-interview-schedule-updated",
        handleCandidateRealtimeUpdate,
      );
    };
  }, [open]);

  const activePrfStatus = normalizePrfStatus(
    activeCandidate.prfStatus || activeCandidate.prf_status,
  );
  const isSuccessfulHeadcount =
    Boolean(
      activeCandidate.isSuccessfulHeadcount ||
        activeCandidate.is_successful_headcount,
    ) ||
    String(
      activeCandidate.successfulHeadcountStatus ||
        activeCandidate.successful_headcount_status ||
        "",
    ).toLowerCase() === "counted";

  const compactProfileSummary = useMemo(
    () => getCandidateCompactProfileSummary(activeCandidate),
    [activeCandidate],
  );

  const expandedProfileDetails = useMemo(
    () => getCandidateExpandedProfileDetails(activeCandidate),
    [activeCandidate],
  );

  const compactCreatedDate =
    activeCandidate.createdAt ||
    activeCandidate.created_at ||
    activeCandidate.appliedAt ||
    activeCandidate.applied_at ||
    activeCandidate.applicationDate ||
    activeCandidate.application_date ||
    "";

  const candidateNhoUploadIdentity =
    nhoUploadSessionIdentityRef.current ||
    getCandidateNhoUploadIdentity(
      openedModalCandidate || {},
    );

  const candidateNhoUploadId =
    candidateNhoUploadIdentity.recordId;

  const candidateUploadKey =
    candidateNhoUploadIdentity.stateKey;

  // Candidate responses arrive through a public link. Retrieve the latest
  // authoritative NHO response when this record opens so a proposed date
  // is not hidden by a stale Kanban/Talent Pool snapshot.
  useEffect(() => {
    if (!open || !candidateNhoUploadId) return undefined;

    let active = true;

    async function refreshNhoResponseOnOpen() {
      try {
        const response = await api.get(
          `/api/candidate-pipeline/${encodeURIComponent(candidateNhoUploadId)}`,
          { params: { _t: Date.now() }, withCredentials: true },
        );
        const payload = response?.data || {};
        const fetched = getCandidateFromApiPayload(payload);

        if (!active || payload.success === false || !fetched) return;

        setLocalCandidate((previous) => {
          const original = nhoUploadSessionCandidateRef.current || {};
          const current = previous || original;
          if (!isSameCandidatePipelineRecord(original, fetched)) {
            return previous;
          }
          return mergeCandidateRealtimeUpdate(current, fetched);
        });
      } catch (error) {
        // The existing record remains usable if a background refresh fails.
        console.error("Candidate NHO response refresh failed:", error);
      }
    }

    refreshNhoResponseOnOpen();
    return () => { active = false; };
  }, [open, candidateNhoUploadId]);

  const candidateFiles = useMemo(() => {
    if (!candidateUploadKey) return [];
    return candidateFilesById[candidateUploadKey] || [];
  }, [candidateFilesById, candidateUploadKey]);

  const candidateOfferVersions = useMemo(() => {
    const versionsFromCandidate =
      getCandidateOfferVersions(activeCandidate);

    const versionMap = new Map();

    [
      ...versionsFromCandidate,
      ...loadedOfferVersions,
    ].forEach((version) => {
      const versionNumber =
        getOfferVersionNumber(version);

      const key = versionNumber > 0
        ? `version:${versionNumber}`
        : cleanText(
            version.id ||
              version.offerVersionId ||
              version.offer_version_id ||
              getOfferVersionPdfFilename(version),
          );

      if (!key) return;

      versionMap.set(key, {
        ...(versionMap.get(key) || {}),
        ...version,
      });
    });

    return Array.from(versionMap.values()).sort(
      (first, second) =>
        getOfferVersionNumber(second) -
        getOfferVersionNumber(first),
    );
  }, [activeCandidate, loadedOfferVersions]);

  useEffect(() => {
    let isActive = true;
    const abortController = new AbortController();

    async function loadOfferVersions() {
      if (!open || !candidateNhoUploadId) {
        setLoadedOfferVersions([]);
        return;
      }

      const candidateVersions =
        getCandidateOfferVersions(activeCandidate);

      if (
        candidateVersions.some(
          (version) =>
            isOfferVersionPdfAvailable(version),
        )
      ) {
        setLoadedOfferVersions(candidateVersions);
      }

      setIsLoadingOfferVersions(true);

      try {
        const response = await api.get(
          `/api/candidate-pipeline/${encodeURIComponent(
            candidateNhoUploadId,
          )}/offer-versions`,
          {
            withCredentials: true,
            signal: abortController.signal,
            params: {
              _t: Date.now(),
            },
          },
        );

        if (!isActive || abortController.signal.aborted) {
          return;
        }

        const payload =
          unwrapCandidatePipelineResponse(response);

        const versions =
          payload?.offerVersions ||
          payload?.offer_versions ||
          payload?.data?.offerVersions ||
          payload?.data?.offer_versions ||
          payload?.versions ||
          payload?.data?.versions ||
          [];

        if (Array.isArray(versions)) {
          setLoadedOfferVersions(versions);
        }
      } catch (error) {
        if (
          !isActive ||
          abortController.signal.aborted ||
          error?.code === "ERR_CANCELED" ||
          error?.name === "CanceledError"
        ) {
          return;
        }

        /*
         * Keep candidate-provided offer versions as the fallback.
         * The timeline remains usable even when the optional history
         * endpoint is unavailable.
         */
        setLoadedOfferVersions((current) =>
          current.length
            ? current
            : getCandidateOfferVersions(
                activeCandidateRef.current || {},
              ),
        );
      } finally {
        if (isActive && !abortController.signal.aborted) {
          setIsLoadingOfferVersions(false);
        }
      }
    }

    loadOfferVersions();

    return () => {
      isActive = false;
      abortController.abort();
    };
  }, [
    open,
    candidateNhoUploadId,
  ]);


  const sortedCandidateFiles = useMemo(
    () => sortUploadedFiles(candidateFiles),
    [candidateFiles],
  );

  const majorNhoProgress = useMemo(
    () => calculateProgress(sortedCandidateFiles, MAJOR_REQUIREMENTS),
    [sortedCandidateFiles],
  );

  const totalNhoProgress = useMemo(
    () => calculateProgress(sortedCandidateFiles, ALL_REQUIREMENTS),
    [sortedCandidateFiles],
  );

  useEffect(() => {
    if (!sortedCandidateFiles.length) {
      setSelectedNhoFile(null);
      return;
    }

    setSelectedNhoFile((current) => {
      if (
        current &&
        sortedCandidateFiles.some((file) => file.id === current.id)
      ) {
        return current;
      }

      return sortedCandidateFiles[0] || null;
    });
  }, [sortedCandidateFiles]);

  const rawCurrentStage =
    activeCandidate?.currentStage ||
    activeCandidate?.currentPipelineStage ||
    activeCandidate?.pipelineStage ||
    activeCandidate?.stage ||
    "";

  const currentStage =
    normalizePipelineStageForVisibility(rawCurrentStage) ||
    rawCurrentStage;

  const nextStage = getNextStage(currentStage);

  const isLeadStage = false;
  const isInitialScreening = currentStage === "Initial Screening";
  /*
   * A candidate restored from Drop-off can return to Initial Screening with
   * an already-saved PRF result. The modal session flag resets whenever the
   * modal is reopened, so it must not be required to show the Proceed button.
   *
   * If the candidate is currently in Initial Screening and the saved/current
   * PRF status is Matched or Not Matched, the action is valid immediately.
   */
  const canProceedInitialScreening =
    isInitialScreening &&
    ["Matched", "Not Matched"].includes(activePrfStatus);
  const isOnlineAssessment = currentStage === "Online Assessment";
  const isAssessmentFit = currentStage === "Assessment Fit";
  const isInterviewScheduled = currentStage === "Interview Scheduled";
  const isInterviewed = currentStage === "Interviewed";
  const isOffered = currentStage === "Offered";

  const normalizedOfferDecision = cleanText(
    activeCandidate.latestOfferVersion?.candidateResponse ||
      activeCandidate.latestOfferVersion?.candidate_response ||
      activeCandidate.offerDecision ||
      activeCandidate.offer_decision ||
      activeCandidate.candidateResponse ||
      activeCandidate.candidate_response,
  ).toLowerCase();

  const normalizedOfferRevisionStatus = cleanText(
    activeCandidate.latestOfferVersion?.approvalStatus ||
      activeCandidate.latestOfferVersion?.approval_status ||
      activeCandidate.offerApprovalStatus ||
      activeCandidate.offer_approval_status ||
      activeCandidate.offerRevisionStatus ||
      activeCandidate.offer_revision_status ||
      activeCandidate.offerStatus ||
      activeCandidate.offer_status,
  ).toLowerCase();

  const isOfferNegotiationRequested =
    normalizedOfferDecision === "negotiate" ||
    normalizedOfferDecision === "negotiation requested";

  const isRevisedOfferPendingApproval = [
    "pending",
    "for review",
    "for_review",
    "revised_offer_pending_approval",
  ].includes(normalizedOfferRevisionStatus);

  const isOfferApprovalRejected =
    normalizedOfferRevisionStatus ===
    "rejected";

  const hasFinalOfferDecision = [
    "accepted",
    "rejected",
  ].includes(normalizedOfferDecision);

  const currentOfferBasicDailyRate = Number(
    activeCandidate.latestApprovedOfferVersion?.basicDailyRate ??
      activeCandidate.latestApprovedOfferVersion?.basic_daily_rate ??
      activeCandidate.offerDetails?.basicPay ??
      activeCandidate.offerDetails?.basic_daily_rate ??
      0,
  );

  const currentOfferDailyDeMinimis = Number(
    activeCandidate.latestApprovedOfferVersion?.dailyDeMinimis ??
      activeCandidate.latestApprovedOfferVersion?.daily_de_minimis ??
      activeCandidate.offerDetails?.deminimisDailyRate ??
      activeCandidate.offerDetails?.daily_de_minimis ??
      0,
  );

  const isAccepted =
    currentStage === "Accepted" ||
    currentStage === "Accepted (For NHO)";
  const forNHO = currentStage === "For NHO";
  const canInternalRescheduleNhoAccess = canInternalRescheduleNho(user);
  const isIncompleteOnboarding =
    currentStage === INCOMPLETE_ONBOARDING_STAGE;
  const isOnboarding = currentStage === ONBOARDING_STAGE;

  /*
   * Stage-gated display values prevent stale fields from later
   * processes from appearing while the candidate is still in an
   * earlier stage.
   */
  const canShowAssessmentStageData =
    isPipelineStageAtOrAfter(
      currentStage,
      "Online Assessment",
    );

  const visibleTimeline = useMemo(
    () =>
      getVisibleCandidateTimeline(
        getCandidateTimeline(activeCandidate),
        currentStage,
      ).filter(
        (item) => !isUncommittedPrfStatusTimelineEntry(item),
      ),
    [activeCandidate, currentStage],
  );

  const latestFinalInterviewTimelineIndex = useMemo(
    () =>
      getLatestFinalInterviewTimelineIndex(
        visibleTimeline,
      ),
    [visibleTimeline],
  );

  const visibleMovementReason = useMemo(
    () =>
      getVisibleMovementReason(
        visibleTimeline,
        activeCandidate.reasonForMovement,
      ),
    [
      visibleTimeline,
      activeCandidate.reasonForMovement,
    ],
  );

  const isDropOffStage = currentStage === "Drop-off";

  function hasReachedPipelineStage(targetStage) {
    if (!isDropOffStage) {
      return isPipelineStageAtOrAfter(currentStage, targetStage);
    }

    return visibleTimeline.some((item) => {
      const timelineStage = normalizePipelineStageForVisibility(
        item.stage ||
          item.pipelineStage ||
          item.pipeline_stage ||
          item.currentStage ||
          item.current_stage ||
          "",
      );

      return Boolean(
        timelineStage &&
          timelineStage !== "Drop-off" &&
          isPipelineStageAtOrAfter(timelineStage, targetStage),
      );
    });
  }

  const canShowNhoUploads =
    forNHO ||
    isIncompleteOnboarding ||
    isOnboarding;

  const isEarlyStageBeforeOffer =
    isInitialScreening ||
    isOnlineAssessment ||
    isAssessmentFit ||
    isInterviewScheduled ||
    isInterviewed;

  const hasAssessmentDetailAccess =
    !isInitialScreening &&
    (hasReachedPipelineStage("Online Assessment") ||
      Boolean(
        activeCandidate.assessmentResult ||
          activeCandidate.assessment_result ||
          activeCandidate.assessmentScore ||
          activeCandidate.assessment_score,
      ));

  // Read the authoritative submitted attempt, not an editable summary field.
  // The candidate_pipeline primary key is deliberately distinct from the
  // applicant's external candidateId (which may contain the same number).
  const csrFitPipelineId = getCandidatePipelineRecordId(activeCandidate);
  const progressSubmitted = csrFitProgress?.status === 'SUBMITTED';
  // Never display the preceding candidate's response during a record switch.
  const currentCsrFitResult = csrFitResult?.available && csrFitPipelineId &&
    String(csrFitResult.candidatePipelineId) === String(csrFitPipelineId) ? csrFitResult : null;
  useEffect(() => {
    if (!open || !hasAssessmentDetailAccess || !csrFitPipelineId) {
      setCsrFitResult(null);
      setCsrFitResultLoading(false);
      setCsrFitResultError('');
      return undefined;
    }
    let live = true;
    let inFlight = false;
    setCsrFitResult(null);
    setCsrFitResultLoading(true);
    setCsrFitResultError('');
    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const { data } = await api.get(`/api/assessment/candidate/${encodeURIComponent(csrFitPipelineId)}/result`);
        if (live) {
          setCsrFitResult(data?.data?.available ? data.data : null);
          setCsrFitResultError('');
        }
      } catch (error) {
        if (live) {
          const status = Number(error?.response?.status);
          if ([401, 403, 404].includes(status)) setCsrFitResult(null);
          if (status !== 404) setCsrFitResultError(error?.response?.data?.message || 'Unable to load submitted exam results.');
        }
      } finally {
        inFlight = false;
        if (live) setCsrFitResultLoading(false);
      }
    };
    void refresh();
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 30_000);
    window.addEventListener('focus', refresh);
    return () => {
      live = false;
      window.clearInterval(poll);
      window.removeEventListener('focus', refresh);
    };
  }, [open, hasAssessmentDetailAccess, csrFitPipelineId, progressSubmitted]);

  // Only authorized HR viewers receive a status-only, token-free progress summary.
  // Does not request or expose candidate answers, scores, or question bank data.
  useEffect(() => {
    if (!open || !hasAssessmentDetailAccess || !csrFitPipelineId) {
      setCsrFitProgress(null);
      setCsrFitProgressLoading(false);
      setCsrFitProgressError(false);
      return undefined;
    }
    let live = true;
    let inFlight = false;
    setCsrFitProgress(null);
    setCsrFitProgressError(false);
    setCsrFitProgressLoading(true);
    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const { data } = await api.get(`/api/assessment/candidate/${encodeURIComponent(csrFitPipelineId)}/progress`);
        if (live) {
          setCsrFitProgress(data?.data || null);
          setCsrFitProgressError(false);
        }
      } catch (error) {
        if (live) {
          setCsrFitProgressError(true);
          // An older HRIS server may not yet have the progress endpoint.
          // Never misreport a candidate as "Not started" on a failed lookup.
        }
      } finally {
        inFlight = false;
        if (live) setCsrFitProgressLoading(false);
      }
    };
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 15_000);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [open, hasAssessmentDetailAccess, csrFitPipelineId]);

  const hasInterviewDetailAccess =
    !isInitialScreening &&
    !isOnlineAssessment &&
    (hasReachedPipelineStage("Assessment Fit") ||
      hasInterviewSchedule(activeCandidate) ||
      Boolean(
        activeCandidate.finalInterviewResult ||
          activeCandidate.final_interview_result ||
          activeCandidate.interviewDate ||
          activeCandidate.interview_date,
      ));

  const hasOfferDetailAccess =
    !isEarlyStageBeforeOffer &&
    hasReachedPipelineStage("Offered");

  const hasNhoDetailAccess =
    !isEarlyStageBeforeOffer &&
    !isOffered &&
    (hasReachedPipelineStage("Accepted") ||
      forNHO ||
      isIncompleteOnboarding ||
      isOnboarding);

  const sortedMovementHistory = useMemo(() => {
    return [...visibleTimeline].sort((first, second) => {
      const firstTime = new Date(
        first.date || first.createdAt || first.created_at || first.updatedAt || 0,
      ).getTime();
      const secondTime = new Date(
        second.date || second.createdAt || second.created_at || second.updatedAt || 0,
      ).getTime();

      return (Number.isFinite(secondTime) ? secondTime : 0) -
        (Number.isFinite(firstTime) ? firstTime : 0);
    });
  }, [visibleTimeline]);

  const displayedMovementHistory = showFullHistory
    ? sortedMovementHistory
    : sortedMovementHistory.slice(0, 3);

  useEffect(() => {
    let isActive = true;
    const abortController =
      new AbortController();

    const requestIdentity =
      getCandidateNhoUploadIdentity(
        activeCandidate,
      );

    async function loadSavedNhoFiles() {
      if (
        !open ||
        !requestIdentity.recordId ||
        !requestIdentity.stateKey ||
        !canShowNhoUploads
      ) {
        return;
      }

      setIsLoadingNhoFiles(true);
      setNhoFilesError("");
      setNhoFilesSuccess("");

      try {
        const response = await api.get(
          `/api/candidate-pipeline/${encodeURIComponent(
            requestIdentity.recordId,
          )}/nho/files`,
          {
            withCredentials: true,
            signal: abortController.signal,
            params: {
              _t: Date.now(),
              candidatePipelineId:
                requestIdentity.recordId,
              candidateId:
                requestIdentity.candidateId,
              candidateApplicationId:
                requestIdentity.applicationId,
              candidateName:
                requestIdentity.candidateName,
              candidateEmail:
                requestIdentity.candidateEmail,
            },
          },
        );

        if (
          !isActive ||
          abortController.signal.aborted
        ) {
          return;
        }

        const responseCandidate =
          getCandidateFromApiPayload(
            response,
          );

        const responseIdentity =
          getCandidateNhoUploadIdentity(
            responseCandidate || {},
          );

        if (
          responseIdentity.recordId &&
          !isSameCandidateNhoUploadIdentity(
            requestIdentity,
            responseIdentity,
          )
        ) {
          const ownershipError =
            new Error(
              "The server returned pre-employment files for a different candidate.",
            );

          ownershipError.code =
            "NHO_CANDIDATE_OWNERSHIP_MISMATCH";

          throw ownershipError;
        }

        const currentIdentity =
          getCandidateNhoUploadIdentity(
            activeCandidateRef.current || {},
          );

        if (
          !isSameCandidateNhoUploadIdentity(
            requestIdentity,
            currentIdentity,
          )
        ) {
          return;
        }

        const responseFiles =
          getFilesFromApiPayload(
            response,
          );

        const normalizedFiles =
          dedupeFiles(
            responseFiles,
            requestIdentity.recordId,
          );

        setCandidateFilesById(
          (previous) => {
            const currentFiles =
              previous[
                requestIdentity.stateKey
              ] || [];

            const mergedFiles =
              mergeLoadedNhoFilesWithPendingFiles(
                normalizedFiles,
                currentFiles,
                requestIdentity.recordId,
              );

            return {
              ...previous,
              [requestIdentity.stateKey]:
                mergedFiles,
            };
          },
        );

        if (
          responseCandidate &&
          typeof responseCandidate === "object" &&
          responseIdentity.recordId
        ) {
          setLocalCandidate(
            (previous) => ({
              ...(previous ||
                activeCandidate),
              ...responseCandidate,
            }),
          );
        }
      } catch (error) {
        if (
          !isActive ||
          abortController.signal.aborted ||
          error?.code === "ERR_CANCELED" ||
          error?.name === "CanceledError"
        ) {
          return;
        }

        const message = getApiErrorMessage(
          error,
          "Unable to load saved pre-employment files.",
        );

        setNhoFilesError(message);

        showStatusModal({
          type: "error",
          title: "Unable to Load Files",
          message,
        });
      } finally {
        if (
          isActive &&
          !abortController.signal.aborted
) {
          setIsLoadingNhoFiles(false);
        }
      }
    }

    loadSavedNhoFiles();

    return () => {
      isActive = false;
      abortController.abort();
    };
  }, [
    open,
    candidateNhoUploadId,
    candidateUploadKey,
    canShowNhoUploads,
  ]);

  const nhoScheduleDetails = useMemo(() => {
    const schedule =
      activeCandidate?.nhoSchedule ||
      activeCandidate?.nho_schedule ||
      {};

    return {
      startDate:
        schedule.startDate ||
        schedule.start_date ||
        schedule.date ||
        activeCandidate?.nhoStartDate ||
        activeCandidate?.nho_start_date ||
        activeCandidate?.nhoDate ||
        activeCandidate?.nho_date ||
        "",
      startTime:
        normalizeNhoTimeInput(
          schedule.startTime ||
            schedule.start_time ||
            schedule.time ||
            activeCandidate?.nhoStartTime ||
            activeCandidate?.nho_start_time ||
            activeCandidate?.nhoTime ||
            activeCandidate?.nho_time,
        ),
      account:
        schedule.account ||
        activeCandidate?.nhoAccount ||
        activeCandidate?.offerDetails?.account ||
        activeCandidate?.roleAccount ||
        "—",
      trainer:
        schedule.trainer ||
        activeCandidate?.nhoTrainer ||
        activeCandidate?.trainer ||
        "—",
      updatedShiftSchedule:
        schedule.updatedShiftSchedule ||
        schedule.shiftSchedule ||
        activeCandidate?.updatedShiftSchedule ||
        activeCandidate?.nhoShiftSchedule ||
        "—",
      endorsementStatus:
        schedule.endorsementStatus ||
        activeCandidate?.endorsementStatus ||
        activeCandidate?.nhoEndorsementStatus ||
        "Pending",
      location:
        schedule.location ||
        activeCandidate?.nhoLocation ||
        activeCandidate?.workLocation ||
        "—",
      remarks: schedule.remarks || activeCandidate?.nhoRemarks || "",
      responseStatus: cleanText(
        schedule.responseStatus ||
          schedule.response_status ||
          activeCandidate?.nhoResponseStatus ||
          activeCandidate?.nho_response_status,
      ),
      rescheduleApprovalStatus: cleanText(
        schedule.rescheduleApprovalStatus ||
          schedule.reschedule_approval_status ||
          activeCandidate?.nhoRescheduleApprovalStatus ||
          activeCandidate?.nho_reschedule_approval_status,
      ),
      originalDate: schedule.originalDate || schedule.original_date || "",
      originalTime: normalizeNhoTimeInput(
        schedule.originalTime || schedule.original_time,
      ),
      status:
        schedule.status ||
        activeCandidate?.nhoStatus ||
        activeCandidate?.nho_status ||
        (schedule.startDate ||
        schedule.start_date ||
        schedule.date ||
        activeCandidate?.nhoStartDate ||
        activeCandidate?.nho_start_date ||
        activeCandidate?.nhoDate ||
        activeCandidate?.nho_date
          ? "Scheduled"
          : "Not Scheduled"),
    };
  }, [activeCandidate]);

  const hasNhoSchedule = useMemo(() => {
    return Boolean(
      nhoScheduleDetails.startDate && nhoScheduleDetails.startDate !== "—",
    );
  }, [nhoScheduleDetails]);

  const candidateHasRespondedToNhoSchedule = useMemo(
    () => hasCandidateRespondedToNhoSchedule(activeCandidate),
    [activeCandidate],
  );

  const candidateNhoRescheduleAwaitingApproval = useMemo(
    () => isCandidateNhoRescheduleAwaitingApproval(activeCandidate),
    [activeCandidate],
  );

  const canReviewCandidateNhoRequest =
    candidateNhoRescheduleAwaitingApproval &&
    (isAccepted || forNHO) &&
    canInternalRescheduleNhoAccess;

  const candidateNhoProposedDateDisplay = hasNhoSchedule
    ? formatNhoScheduleSummaryDisplay(
        nhoScheduleDetails.startDate,
        nhoScheduleDetails.startTime,
      )
    : "Not provided";

  const candidateHasSchedule = hasInterviewSchedule(activeCandidate);
  const latestFinalInterviewAttempt =
    getLatestFinalInterviewSubmission(activeCandidate) || null;
  const hasActiveFinalInterviewAttempt = Boolean(
    latestFinalInterviewAttempt &&
      isFinalInterviewSubmissionStarted(latestFinalInterviewAttempt) &&
      !isFinalInterviewSubmissionCompleted(latestFinalInterviewAttempt),
  );
  const modalStatus = getDisplayInterviewStatus(activeCandidate);
  const isInterviewReadyToStart =
    isInterviewScheduled &&
    cleanText(modalStatus).toLowerCase() === "scheduled";
  const isInterviewInProgress =
    isInterviewScheduled &&
    (
      cleanText(modalStatus).toLowerCase() === "interview in progress" ||
      hasActiveFinalInterviewAttempt
    );
  const isInterviewRescheduled =
    isInterviewScheduled &&
    cleanText(modalStatus).toLowerCase() === "rescheduled";
  const canApproveInterviewRescheduleAccess =
    canInternalRescheduleNhoAccess;
  const interviewResponseStatus = cleanText(
    activeCandidate?.interviewResponseStatus ||
      activeCandidate?.interview_response_status,
  ).toLowerCase();
  const candidateConfirmedInterview = [
    "accepted",
    "rescheduled",
  ].includes(interviewResponseStatus);
  const canStartOrContinueInterview =
    hasActiveFinalInterviewAttempt ||
    isInterviewInProgress ||
    (isInterviewReadyToStart && candidateConfirmedInterview);

  async function refreshInterviewCandidateFromServer({
    showError = false,
  } = {}) {
    const recordId = cleanText(candidateNhoUploadId);

    if (!recordId) {
      if (showError) {
        showStatusModal({
          type: "error",
          title: "Unable to Refresh Interview",
          message: "Candidate Pipeline ID is missing.",
        });
      }

      return null;
    }

    try {
      const response = await api.get(
        `/api/candidate-pipeline/${encodeURIComponent(recordId)}`,
        {
          params: { _t: Date.now() },
          withCredentials: true,
        },
      );

      const payload = response?.data || {};

      if (payload?.success === false) {
        throw new Error(
          payload?.message ||
            "Unable to load the latest candidate interview status.",
        );
      }

      const incomingCandidate =
        payload?.candidate ||
        payload?.data?.candidate ||
        payload?.data ||
        null;

      if (
        !incomingCandidate ||
        typeof incomingCandidate !== "object"
      ) {
        throw new Error(
          "The latest candidate interview status could not be loaded.",
        );
      }

      const currentCandidate =
        activeCandidateRef.current ||
        activeCandidate ||
        {};

      const mergedCandidate =
        mergeCandidateRealtimeUpdate(
          currentCandidate,
          incomingCandidate,
        );

      activeCandidateRef.current = mergedCandidate;

      setLocalCandidate((previousCandidate) =>
        mergeCandidateRealtimeUpdate(
          previousCandidate || currentCandidate,
          incomingCandidate,
        ),
      );

      window.dispatchEvent(
        new CustomEvent("ta-pipeline-candidates-updated", {
          detail: {
            candidate: mergedCandidate,
            source: "candidate-interview-response-refresh",
          },
        }),
      );

      return mergedCandidate;
    } catch (error) {
      if (showError) {
        showStatusModal({
          type: "error",
          title: "Unable to Refresh Interview",
          message: getApiErrorMessage(
            error,
            "Unable to load the latest candidate interview status.",
          ),
        });
      }

      return null;
    }
  }

  async function handleRefreshMovementHistory() {
    const currentCandidate =
      activeCandidateRef.current ||
      activeCandidate ||
      {};

    const recordId = cleanText(
      getCandidatePipelineRecordId(currentCandidate) ||
        candidateNhoUploadId,
    );

    if (!recordId) {
      return currentCandidate;
    }

    try {
      const response = await api.get(
        `/api/candidate-pipeline/${encodeURIComponent(recordId)}`,
        {
          params: { _t: Date.now() },
          withCredentials: true,
        },
      );

      const payload = response?.data || {};

      if (payload?.success === false) {
        throw new Error(
          payload?.message ||
            "Unable to load the latest movement history.",
        );
      }

      const incomingCandidate =
        getCandidateFromApiPayload(payload);

      if (
        !incomingCandidate ||
        typeof incomingCandidate !== "object"
      ) {
        throw new Error(
          "The latest movement history could not be loaded.",
        );
      }

      const mergedCandidate =
        mergeCandidateRealtimeUpdate(
          currentCandidate,
          incomingCandidate,
        );

      activeCandidateRef.current = mergedCandidate;

      return mergedCandidate;
    } catch (error) {
      console.error(
        "Refresh Movement History candidate error:",
        error,
      );

      return currentCandidate;
    }
  }

  useEffect(() => {
    if (
      !open ||
      !isInterviewScheduled ||
      !candidateNhoUploadId ||
      isInterviewInProgress ||
      candidateConfirmedInterview
    ) {
      return undefined;
    }

    let isActive = true;
    let requestInFlight = false;

    async function refreshPendingInterviewResponse() {
      if (!isActive || requestInFlight) return;

      requestInFlight = true;

      try {
        await refreshInterviewCandidateFromServer();
      } finally {
        requestInFlight = false;
      }
    }

    function handleWindowFocus() {
      refreshPendingInterviewResponse();
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        refreshPendingInterviewResponse();
      }
    }

    refreshPendingInterviewResponse();

    const intervalId = window.setInterval(
      refreshPendingInterviewResponse,
      4000,
    );

    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange,
    );

    return () => {
      isActive = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange,
      );
    };
  }, [
    open,
    isInterviewScheduled,
    candidateNhoUploadId,
    isInterviewInProgress,
    candidateConfirmedInterview,
  ]);

  function syncCandidateAfterAction(nextCandidate = {}, detail = {}) {
    const mergedCandidate = {
      ...activeCandidate,
      ...nextCandidate,
    };

    setLocalCandidate(mergedCandidate);

    window.dispatchEvent(
      new CustomEvent("ta-pipeline-candidates-updated", {
        detail: {
          candidate: mergedCandidate,
          ...detail,
        },
      }),
    );

    return mergedCandidate;
  }

  async function handleProceedInitialScreening(event) {
    event?.preventDefault?.();
    event?.stopPropagation?.();

    if (isProceedingInitialScreening) return;

    if (!candidateNhoUploadId) {
      showStatusModal({
        type: "error",
        title: "Unable to Proceed",
        message: "Candidate Pipeline ID is missing.",
      });
      return;
    }

    if (!["Matched", "Not Matched"].includes(activePrfStatus)) {
      showStatusModal({
        type: "error",
        title: "PRF Status Required",
        message: "Select Matched or Unmatched before proceeding.",
      });
      return;
    }

    const recipientEmail = cleanText(activeCandidate.email);

    if (!recipientEmail) {
      showStatusModal({
        type: "error",
        title: "Candidate Email Required",
        message: "Add the candidate email before proceeding.",
      });
      return;
    }

    const confirmation = await confirmAction(
      activePrfStatus === "Matched" ? (
        <>
          Move{" "}
          <strong className="font-extrabold text-sibs-navy">
            {activeCandidate?.name || "this candidate"}
          </strong>{" "}
          from Initial Screening to Online Assessment?
        </>
      ) : (
        <>
          Proceed with{" "}
          <strong className="font-extrabold text-sibs-navy">
            {activeCandidate?.name || "this candidate"}
          </strong>{" "}
          from Initial Screening?
        </>
      ),
    );

    if (!confirmation?.confirmed) return;

    const actionNotes = cleanText(confirmation.notes);

    setIsProceedingInitialScreening(true);

    try {
      const response = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          candidateNhoUploadId,
        )}/initial-screening/proceed`,
        {
          prfStatus: activePrfStatus,
          prf_status: activePrfStatus,
          notes: actionNotes,
          actionNotes,
          action_notes: actionNotes,

          /*
           * Send the selected candidate's stable identities with the action.
           * The server uses them to protect against numeric ID namespace
           * collisions between Candidate Pipeline and Talent Pool records.
           */
          candidatePipelineId: candidateNhoUploadId,
          candidate_pipeline_id: candidateNhoUploadId,
          candidateId:
            activeCandidate?.candidateId || activeCandidate?.candidate_id || "",
          candidate_id:
            activeCandidate?.candidateId || activeCandidate?.candidate_id || "",
          candidateApplicationId:
            activeCandidate?.candidateApplicationId ||
            activeCandidate?.candidate_application_id ||
            activeCandidate?.applicationId ||
            activeCandidate?.application_id ||
            "",
          sourceTalentPoolId:
            activeCandidate?.sourceTalentPoolId ||
            activeCandidate?.source_talent_pool_id ||
            "",
          candidateName:
            activeCandidate?.name || activeCandidate?.candidateName || "",
          candidateEmail: recipientEmail,

          recipientEmail,
          email: recipientEmail,
          roleName: getAssessmentEmailRole(activeCandidate),
          emailSubject:
            activePrfStatus === "Matched"
              ? "SiBS Online Assessment Invitation"
              : `Application Update - ${getAssessmentEmailRole(
                  activeCandidate,
                )}`,
          emailDeadline: addDaysToInputDate(7),
        },
        {
          withCredentials: true,
        },
      );

      const payload = response?.data || {};

      if (payload?.success === false) {
        throw new Error(
          payload?.message || "Failed to proceed with initial screening.",
        );
      }

      const apiCandidate = getCandidateFromApiPayload(payload) || {};
      syncCandidateAfterAction(apiCandidate, { payload });
      const isUnmatched = payload?.outcome === "unmatched";

      showStatusModal({
        type: "success",
        title: isUnmatched
          ? "Candidate Moved to Drop-off"
          : "Candidate Moved to Online Assessment",
        message:
          payload?.message ||
          (isUnmatched
            ? "The unmatched notification was sent and the candidate was moved to Drop-off."
            : "The assessment invitation was sent and the candidate was moved to Online Assessment."),
        closeParentOnClose: true,
      });
    } catch (error) {
      showStatusModal({
        type: "error",
        title: "Initial Screening Failed",
        message: getApiErrorMessage(
          error,
          "Failed to proceed with initial screening.",
        ),
      });
    } finally {
      setIsProceedingInitialScreening(false);
    }
  }

  async function handleResendAssessmentEmail(event) {
    event?.preventDefault?.();
    event?.stopPropagation?.();

    if (isResendingAssessmentEmail) return;

    if (!candidateNhoUploadId) {
      showStatusModal({
        type: "error",
        title: "Unable to Resend",
        message: "Candidate Pipeline ID is missing.",
      });
      return;
    }

    const recipientEmail =
      cleanText(
        activeCandidate.assessmentEmailRecipient ||
          activeCandidate.assessment_email_recipient,
      ) || cleanText(activeCandidate.email);

    if (!recipientEmail) {
      showStatusModal({
        type: "error",
        title: "Candidate Email Required",
        message: "Add the candidate email before resending the assessment.",
      });
      return;
    }

    setIsResendingAssessmentEmail(true);

    try {
      const response = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          candidateNhoUploadId,
        )}/assessment/send-email`,
        {
          recipientEmail,
          email: recipientEmail,
          emailSubject: "SiBS Online Assessment Invitation",
          subject: "SiBS Online Assessment Invitation",
          emailDeadline: addDaysToInputDate(7),
          deadline: addDaysToInputDate(7),
          roleName: getAssessmentEmailRole(activeCandidate),
          resend: true,
        },
        {
          withCredentials: true,
        },
      );

      const payload = response?.data || {};

      if (payload?.success === false) {
        throw new Error(payload?.message || "Failed to resend assessment email.");
      }

      const apiCandidate = getCandidateFromApiPayload(payload) || {};
      syncCandidateAfterAction(apiCandidate, { payload });

      showStatusModal({
        type: "success",
        title: "Assessment Email Resent",
        message:
          payload?.message ||
          `Assessment email resent successfully to ${recipientEmail}.`,
      });
    } catch (error) {
      showStatusModal({
        type: "error",
        title: "Resend Assessment Email Failed",
        message: getApiErrorMessage(
          error,
          "Failed to resend assessment email.",
        ),
      });
    } finally {
      setIsResendingAssessmentEmail(false);
    }
  }

  function handleSendAssessmentEmailClick(event) {
    event.preventDefault();
    event.stopPropagation();

    setAssessmentEmailForm({
      recipientEmail:
        cleanText(
          activeCandidate.assessmentEmailRecipient ||
            activeCandidate.assessment_email_recipient,
        ) ||
        cleanText(activeCandidate.email) ||
        "",
      emailSubject: "SiBS Online Assessment Invitation",
      emailDeadline: addDaysToInputDate(7),
      roleName: getAssessmentEmailRole(activeCandidate),
    });

    setShowAssessmentEmailModal(true);
  }

  async function handleConfirmSendAssessmentEmail(event) {
    event?.preventDefault?.();
    event?.stopPropagation?.();

    if (!candidateNhoUploadId) {
      showStatusModal({
        type: "error",
        title: "Unable to Send",
        message: "Candidate Pipeline ID is missing.",
      });
      return;
    }

    if (!cleanText(assessmentEmailForm.recipientEmail)) {
      showStatusModal({
        type: "error",
        title: "Recipient Required",
        message: "Please enter the recipient email address.",
      });
      return;
    }

    setIsSendingAssessmentEmail(true);

    try {
      const response = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          candidateNhoUploadId,
        )}/assessment/send-email`,
        {
          recipientEmail: assessmentEmailForm.recipientEmail,
          email: assessmentEmailForm.recipientEmail,
          emailSubject: assessmentEmailForm.emailSubject,
          subject: assessmentEmailForm.emailSubject,
          emailDeadline: assessmentEmailForm.emailDeadline,
          deadline: assessmentEmailForm.emailDeadline,
          roleName: assessmentEmailForm.roleName,
        },
        {
          withCredentials: true,
        },
      );

      const payload = response?.data || {};

      if (payload?.success === false) {
        throw new Error(payload?.message || "Failed to send assessment email.");
      }

      const apiCandidate = getCandidateFromApiPayload(payload) || {};

      syncCandidateAfterAction({
        ...apiCandidate,
        assessmentEmailSent:
          apiCandidate.assessmentEmailSent ??
          apiCandidate.assessment_email_sent ??
          true,
        assessment_email_sent:
          apiCandidate.assessment_email_sent ??
          apiCandidate.assessmentEmailSent ??
          true,
        assessmentEmailSentAt:
          apiCandidate.assessmentEmailSentAt ||
          apiCandidate.assessment_email_sent_at ||
          new Date().toISOString(),
        assessment_email_sent_at:
          apiCandidate.assessment_email_sent_at ||
          apiCandidate.assessmentEmailSentAt ||
          new Date().toISOString(),
        assessmentEmailRecipient:
          apiCandidate.assessmentEmailRecipient ||
          apiCandidate.assessment_email_recipient ||
          assessmentEmailForm.recipientEmail,
        assessment_email_recipient:
          apiCandidate.assessment_email_recipient ||
          apiCandidate.assessmentEmailRecipient ||
          assessmentEmailForm.recipientEmail,
      });

      setShowAssessmentEmailModal(false);

      showStatusModal({
        type: "success",
        title: "Assessment Email Sent",
        message:
          payload?.message ||
          `Assessment email sent successfully to ${assessmentEmailForm.recipientEmail}.`,
      });
    } catch (error) {
      showStatusModal({
        type: "error",
        title: "Send Assessment Email Failed",
        message: getApiErrorMessage(error, "Failed to send assessment email."),
      });
    } finally {
      setIsSendingAssessmentEmail(false);
    }
  }

  function handleOpenAssessmentModalClick(event) {
    event.preventDefault();
    event.stopPropagation();
    setShowAssessmentModal(true);
  }

  function handleAssessmentSaved(nextCandidate, payload = {}) {
    const mergedCandidate = syncCandidateAfterAction(nextCandidate || {});
    const automaticallyDropped = Boolean(
      payload?.automaticDropOff || payload?.automatic_drop_off,
    );
    const emailWarning = cleanText(
      payload?.emailWarning || payload?.email_warning,
    );

    setShowAssessmentModal(false);

    if (typeof onOpenAssessmentModal === "function") {
      try {
        window.dispatchEvent(
          new CustomEvent("ta-assessment-updated", {
            detail: {
              candidate: mergedCandidate,
              payload,
            },
          }),
        );
      } catch {
        // Ignore event dispatch warning.
      }
    }

    showStatusModal({
      type: "success",
      title: automaticallyDropped
        ? "Candidate Moved to Drop-off"
        : "Assessment Saved",
      message:
        payload?.message ||
        emailWarning ||
        (automaticallyDropped
          ? "The assessment was saved and the candidate was automatically marked as Drop-off."
          : "Assessment details were saved successfully."),
      closeParentOnClose: automaticallyDropped,
    });
  }

  async function handleLocalPrfStatusUpdate(firstArg, secondArg) {
    const nextPrfStatus =
      secondArg ||
      firstArg?.prfStatus ||
      firstArg?.prf_status ||
      firstArg ||
      "Review";

    const normalizedStatus = normalizePrfStatus(nextPrfStatus);

    setHasSelectedPrfStatusThisSession(false);

    const currentTimeline = Array.isArray(activeCandidate.timeline)
      ? activeCandidate.timeline
      : [];

    const movementReason =
      normalizedStatus === "Matched"
        ? "PRF status changed to Matched. Candidate is ready to move to Online Assessment."
        : `PRF status set to ${normalizedStatus}.`;

    const incomingCandidatePatch =
      typeof firstArg === "object" &&
      firstArg !== null &&
      isSameCandidatePipelineRecord(
        activeCandidate,
        firstArg,
      )
        ? firstArg
        : {};

    const nextCandidate = {
      ...activeCandidate,
      ...incomingCandidatePatch,

      /*
       * A PRF dropdown change may update PRF fields only. Keep the
       * exact candidate profile currently open in the modal.
       */
      id: activeCandidate.id,
      dbId:
        activeCandidate.dbId ||
        activeCandidate.id,
      candidateId:
        activeCandidate.candidateId,
      candidateApplicationId:
        activeCandidate.candidateApplicationId,
      applicationId:
        activeCandidate.applicationId ||
        activeCandidate.candidateApplicationId,
      sourceTalentPoolId:
        activeCandidate.sourceTalentPoolId,
      name: activeCandidate.name,
      candidateName:
        activeCandidate.candidateName ||
        activeCandidate.name,
      email: activeCandidate.email,

      prfStatus: normalizedStatus,
      prf_status: normalizedStatus,
      prfReviewed: normalizedStatus === "Matched",
      prf_reviewed: normalizedStatus === "Matched",
      prfReviewedAt:
        normalizedStatus === "Matched"
          ? new Date().toISOString()
          : activeCandidate.prfReviewedAt,
      prf_reviewed_at:
        normalizedStatus === "Matched"
          ? new Date().toISOString()
          : activeCandidate.prf_reviewed_at,
      currentStage: "Initial Screening",
      currentPipelineStage: "Initial Screening",
      pipelineStage: "Initial Screening",
      stage: "Initial Screening",
      reasonForMovement: movementReason,
      timeline: [
        ...currentTimeline,
        {
          stage: "Initial Screening",
          owner: currentAuditActorLabel,
          source: "PRF Review",
          timestamp: getCurrentTimestamp(),
          reason: movementReason,
          remarks: `PRF Status: ${normalizedStatus}`,
        },
      ],
    };

    setLocalCandidate(nextCandidate);

    try {
      const response = await onUpdatePrfStatus?.(
        nextCandidate,
        normalizedStatus,
      );

      if (response === null || response?.success === false) {
        setLocalCandidate(activeCandidate);
        setHasSelectedPrfStatusThisSession(false);
        return response;
      }

      /*
       * The backend is authoritative for the current pipeline stage.
       * Do not keep the optimistic hard-coded Initial Screening value when
       * the saved database row is already in another stage. Doing so makes
       * the modal display Initial Screening while the Proceed endpoint reads
       * a different current_stage and correctly rejects the request.
       */
      const responseCandidate =
        getCandidateFromApiPayload(response) || {};

      setLocalCandidate((currentCandidate) =>
        mergeCandidateRealtimeUpdate(
          currentCandidate || nextCandidate,
          responseCandidate,
        ),
      );

      setHasSelectedPrfStatusThisSession(
        ["Matched", "Not Matched"].includes(normalizedStatus),
      );

      return response;
    } catch (error) {
      console.error("Update PRF status from modal error:", error);
      setLocalCandidate(activeCandidate);
      setHasSelectedPrfStatusThisSession(false);
      return null;
    }
  }

  function handleOpenInterviewSchedule() {
    activeCandidateRef.current = activeCandidate;
    onOpenScheduleModal?.(activeCandidate);
  }

  async function handleApproveInterviewReschedule() {
    if (
      isApprovingInterviewReschedule ||
      !canApproveInterviewRescheduleAccess
    ) {
      return;
    }

    const recordId = cleanText(
      getCandidateRecordId(activeCandidate) ||
        candidateNhoUploadId,
    );

    if (!recordId) {
      showStatusModal({
        type: "error",
        title: "Unable to Approve Reschedule",
        message: "Candidate Pipeline ID is missing.",
      });
      return;
    }

    setIsApprovingInterviewReschedule(true);

    try {
      const response = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          recordId,
        )}/interview/approve-reschedule`,
        {},
        {
          withCredentials: true,
        },
      );

      const payload =
        unwrapCandidatePipelineResponse(response) ||
        response?.data ||
        {};

      if (payload?.success === false) {
        throw new Error(
          payload?.message ||
            "Unable to approve the candidate's interview reschedule.",
        );
      }

      const apiCandidate =
        getCandidateFromApiPayload(payload) || {};

      syncCandidateAfterAction({
        ...apiCandidate,
        interviewStatus:
          apiCandidate.interviewStatus ||
          apiCandidate.interview_status ||
          "Scheduled",
        interview_status:
          apiCandidate.interview_status ||
          apiCandidate.interviewStatus ||
          "Scheduled",
        interviewResponseStatus:
          apiCandidate.interviewResponseStatus ||
          apiCandidate.interview_response_status ||
          "Rescheduled",
        interview_response_status:
          apiCandidate.interview_response_status ||
          apiCandidate.interviewResponseStatus ||
          "Rescheduled",
      });

      showStatusModal({
        type: "success",
        title: "Reschedule Approved",
        message:
          payload?.message ||
          "The candidate's rescheduled interview was approved and the confirmation email was sent.",
      });
    } catch (error) {
      showStatusModal({
        type: "error",
        title: "Approval Failed",
        message: getApiErrorMessage(
          error,
          "Unable to approve the candidate's interview reschedule.",
        ),
      });
    } finally {
      setIsApprovingInterviewReschedule(false);
    }
  }

  async function handleSubmitRevisedOffer(revisedOffer) {
    const candidateId = cleanText(candidateNhoUploadId);

    if (!candidateId) {
      showStatusModal({
        type: "error",
        title: "Unable to Create Revised Offer",
        message: "Candidate Pipeline ID is missing.",
      });
      return;
    }

    if (isSubmittingRevisedOffer) return;

    setIsSubmittingRevisedOffer(true);

    try {
      const response = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
candidateId,
        )}/offer-revisions`,
        {
          basicDailyRate: revisedOffer.basicDailyRate,
          basic_daily_rate: revisedOffer.basicDailyRate,
          dailyDeMinimis: revisedOffer.dailyDeMinimis,
          daily_de_minimis: revisedOffer.dailyDeMinimis,
          remarks: revisedOffer.remarks || "",
        },
        {
          withCredentials: true,
        },
      );

      const payload = unwrapCandidatePipelineResponse(response);

      if (payload?.success === false) {
        throw new Error(
          payload?.message ||
            "Failed to submit the revised offer for approval.",
        );
      }

      const apiCandidate = getCandidateFromApiPayload(payload) || {};
      const offerVersion =
        payload?.offerVersion ||
        payload?.offer_version ||
        payload?.data?.offerVersion ||
        payload?.data?.offer_version ||
        {};

      syncCandidateAfterAction(
        {
          ...apiCandidate,
          offerDecision: "Negotiate",
          offer_decision: "Negotiate",
          offerRevisionStatus: "revised_offer_pending_approval",
          offer_revision_status: "revised_offer_pending_approval",
          latestOfferVersion: {
            ...(activeCandidate.latestOfferVersion || {}),
            ...offerVersion,
            approvalStatus:
              offerVersion.approvalStatus ||
              offerVersion.approval_status ||
              "pending",
            approval_status:
              offerVersion.approval_status ||
              offerVersion.approvalStatus ||
              "pending",
            candidateResponse: "pending",
            candidate_response: "pending",
          },
        },
        { payload },
      );

      setShowRevisedOfferModal(false);

      showStatusModal({
        type: "success",
        title: "Revised Offer Submitted",
        message:
          payload?.message ||
          "The revised offer was submitted for approval and the approver notification was sent.",
      });
    } catch (error) {
      showStatusModal({
        type: "error",
        title: "Revised Offer Submission Failed",
        message: getApiErrorMessage(
          error,
          "Failed to submit the revised offer for approval.",
        ),
      });
    } finally {
      setIsSubmittingRevisedOffer(false);
    }
  }

  function handleGoToOffer() {
    const params =
      buildOffersPageCandidateParams(activeCandidate);

    const nextPath =
      `/recruitment/offers?${params.toString()}`;

    const navigationState = {
      selectedOfferCandidate: {
        candidatePipelineId:
          getCandidateRecordId(activeCandidate),
        candidateApplicationId:
          activeCandidate.candidateApplicationId ||
          activeCandidate.candidate_application_id ||
          activeCandidate.applicationId ||
          activeCandidate.application_id ||
          "",
        candidateId:
          activeCandidate.candidateId ||
          activeCandidate.candidate_id ||
          "",
        candidateName:
          activeCandidate.name ||
          activeCandidate.candidateName ||
          "",
        candidateEmail:
          activeCandidate.email ||
          activeCandidate.candidateEmail ||
          "",
      },
    };

    /*
     * Close every modal or temporary overlay owned by Candidate Pipeline
     * before changing routes. This prevents the Candidate Details overlay,
     * assessment modal, email modal, or status modal from remaining visible
     * on the Offers page.
     */
    setShowAssessmentModal(false);
    setShowRevisedOfferModal(false);
    setShowAssessmentEmailModal(false);
    setShowTalentPoolDetails(false);
    setSelectedNhoFile(null);
    setNhoFilesError("");
    setNhoFilesSuccess("");
    setStatusModal({
      open: false,
      type: "success",
      title: "",
      message: "",
      closeParentOnClose: false,
      afterClose: null,
    });

    onClose?.();

    /*
     * Let React apply the close state first, then navigate to the selected
     * candidate filter on the Offers page.
     */
    requestAnimationFrame(() => {
      navigate(nextPath, {
        state: navigationState,
      });
    });
  }

  function handleMoveToNextStage() {
    const candidateForMove = {
      ...activeCandidate,
      prfStatus: activePrfStatus,
      prf_status: activePrfStatus,
      prfReviewed: activePrfStatus === "Matched",
      prf_reviewed: activePrfStatus === "Matched",
      currentStage: activeCandidate.currentStage || "Initial Screening",
      currentPipelineStage:
        activeCandidate.currentPipelineStage ||
        activeCandidate.currentStage ||
        "Initial Screening",
      pipelineStage:
        activeCandidate.pipelineStage ||
        activeCandidate.currentStage ||
        "Initial Screening",
      stage: activeCandidate.stage || activeCandidate.currentStage,
    };

    onOpenMoveModal?.(candidateForMove);
  }

  function handleRequirementUpload(requirement, filePayloads = []) {
    const uploadIdentity =
      nhoUploadSessionIdentityRef.current ||
      {};

    if (
      !uploadIdentity.recordId ||
      !uploadIdentity.stateKey
    ) {
      return;
    }

    setNhoFilesError("");
    setNhoFilesSuccess("");

    setCandidateFilesById((previous) => {
      const currentFiles =
        previous[
          uploadIdentity.stateKey
        ] || [];

      const nextUploadedFiles = (
        Array.isArray(filePayloads)
          ? filePayloads
          : [filePayloads]
      ).map((filePayload) =>
        normalizeUploadedFile(
          {
            ...filePayload,
            requirement,
            candidatePipelineId:
              uploadIdentity.recordId,
            candidate_pipeline_id:
              uploadIdentity.recordId,
            ownerCandidatePipelineId:
              uploadIdentity.recordId,
            owner_candidate_pipeline_id:
              uploadIdentity.recordId,
          },
          uploadIdentity.recordId,
        ),
      );

      const nextFiles = dedupeFiles(
        [
          ...currentFiles,
          ...nextUploadedFiles,
        ],
        uploadIdentity.recordId,
      );

      setSelectedNhoFile(
        nextUploadedFiles[0] ||
          nextFiles[0] ||
          null,
      );

      return {
        ...previous,
        [uploadIdentity.stateKey]:
          nextFiles,
      };
    });
  }

  function requestRequirementFileDelete(fileToRemove) {
    if (!fileToRemove) return;

    setDeleteFileConfirmation({
      open: true,
      file: fileToRemove,
    });
  }

  function cancelRequirementFileDelete() {
    setDeleteFileConfirmation({
      open: false,
      file: null,
    });
  }

  async function confirmRequirementFileDelete() {
    const fileToRemove = deleteFileConfirmation.file;

    setDeleteFileConfirmation({
      open: false,
      file: null,
    });

    if (!fileToRemove) return;

    await permanentlyRemoveRequirementFile(fileToRemove);
  }

  async function permanentlyRemoveRequirementFile(fileToRemove) {
    const uploadIdentity =
      nhoUploadSessionIdentityRef.current ||
      {};

    if (
      !uploadIdentity.recordId ||
      !uploadIdentity.stateKey
    ) {
      return;
    }

    const fileName =
      cleanText(
        fileToRemove?.fileName ||
          fileToRemove?.savedFileName ||
          fileToRemove?.filename,
      ) ||
      "this file";

    setNhoFilesError("");
    setNhoFilesSuccess("");

    const removeFileFromLocalState = (
      responseFiles = null,
    ) => {
      const targetIdentity =
        getNhoFileIdentity(fileToRemove);

      const targetId =
        cleanText(fileToRemove?.id);

      setCandidateFilesById(
        (previous) => {
          const currentFiles =
            previous[
              uploadIdentity.stateKey
            ] || [];

          const nextFiles =
            Array.isArray(responseFiles)
              ? dedupeFiles(
                  responseFiles,
                  uploadIdentity.recordId,
                )
              : currentFiles.filter(
                  (file) => {
                    if (
                      targetId &&
                      cleanText(file?.id) ===
                        targetId
                    ) {
                      return false;
                    }

                    return (
                      getNhoFileIdentity(file) !==
                      targetIdentity
                    );
                  },
                );

          setSelectedNhoFile(
            (current) => {
              const currentRemoved =
                (targetId &&
                  cleanText(current?.id) ===
                    targetId) ||
                (targetIdentity &&
                  getNhoFileIdentity(
                    current,
                  ) ===
                    targetIdentity);

              return currentRemoved
                ? nextFiles[0] ||
                    null
                : current;
            },
          );

          return {
            ...previous,
            [uploadIdentity.stateKey]:
              nextFiles,
          };
        },
      );
    };

    /*
     * Pending files have not reached the server yet, so they only need
     * to be removed from local state.
     */
    if (
      fileToRemove?.rawFile ||
      !isPersistedNhoFile(
        fileToRemove,
      )
    ) {
      removeFileFromLocalState();

      setNhoFilesSuccess(
        `${fileName} was removed from the pending upload list.`,
      );

      return;
    }

    setIsSavingNhoFiles(true);

    try {
      const fileIdentity =
        getNhoFileIdentity(
          fileToRemove,
        );

      const response =
        await api.delete(
          `/api/candidate-pipeline/${encodeURIComponent(
            uploadIdentity.recordId,
          )}/nho/files/${encodeURIComponent(
            cleanText(fileToRemove?.id) ||
              fileIdentity,
          )}`,
          {
            withCredentials: true,
            data: {
              fileIdentity,
              storedPath:
                fileToRemove?.storedPath ||
                "",
              filePath:
                fileToRemove?.filePath ||
                "",
              savedFileName:
                fileToRemove?.savedFileName ||
                fileToRemove?.filename ||
                "",
              requirement:
                fileToRemove?.requirement ||
                "",
            },
          },
        );

      const payload =
        unwrapCandidatePipelineResponse(
          response,
        );

      if (payload?.success === false) {
        throw new Error(
          payload?.message ||
            "Unable to permanently delete the selected file.",
        );
      }

      const responseFiles =
        getFilesFromApiPayload(
          payload,
        );

      removeFileFromLocalState(
        responseFiles,
      );

      const responseCandidate =
        lockCandidatePipelinePrimaryKey(
          getCandidateFromApiPayload(
            payload,
          ) || {},
          uploadIdentity.recordId,
        );

      if (
        responseCandidate &&
        typeof responseCandidate ===
          "object"
      ) {
        setLocalCandidate(
          (previous) => ({
            ...(previous ||
              activeCandidate),
            ...responseCandidate,
          }),
        );

        applyScheduledCandidateToPipelineState(
          responseCandidate,
        );
      }

      const successMessage =
        payload?.message ||
        `${fileName} was permanently deleted.`;

      setNhoFilesSuccess(
        successMessage,
      );

      showStatusModal({
        type: "success",
        title: "File Deleted",
        deleteFileResult: true,
        message:
          successMessage,
      });
    } catch (error) {
      const message =
        getApiErrorMessage(
          error,
          "Unable to delete the physical file. No changes were made.",
        );

      setNhoFilesError(
        message,
      );

      showStatusModal({
        type: "error",
        title: "Delete Failed",
        deleteFileResult: true,
        message,
      });
    } finally {
      setIsSavingNhoFiles(false);
    }
  }

  async function moveCandidateToStage(
    targetStage,
    savedFiles,
    savedMajorProgress,
    actionNotes = "",
  ) {
    if (!candidateNhoUploadId || !targetStage) return null;

    const reason =
      targetStage === INCOMPLETE_ONBOARDING_STAGE
        ? "Candidate has fewer than 4 major pre-employment requirements."
        : "Candidate completed the 4 major pre-employment requirements and is ready for onboarding.";

    const response = await api.post(
      `/api/candidate-pipeline/${encodeURIComponent(candidateNhoUploadId)}/move`,
      {
        targetStage,
        nextStage: targetStage,
        stage: targetStage,
        requestedStage: targetStage,
        reason,
        reasonForMovement: reason,
        notes: actionNotes,
        actionNotes,
        action_notes: actionNotes,
        remarks:
          targetStage === INCOMPLETE_ONBOARDING_STAGE
            ? "Candidate saved with incomplete major requirements."
            : "Candidate completed all major requirements.",
      },
      {
        withCredentials: true,
      },
    );

    const payload = response?.data || {};

    if (payload?.success === false) {
      throw new Error(payload?.message || `Failed to move to ${targetStage}.`);
    }

    const apiCandidate = getCandidateFromApiPayload(payload) || {};

    const nextCandidate = {
      ...activeCandidate,
      ...apiCandidate,
      currentStage: targetStage,
      currentPipelineStage: targetStage,
      pipelineStage: targetStage,
      stage: targetStage,
      reasonForMovement: reason,
      nhoFiles: savedFiles,
      nho_files: savedFiles,
      preEmploymentFiles: savedFiles,
      pre_employment_files: savedFiles,
      uploadedFiles: savedFiles,
      files: savedFiles,
      majorNhoUploadProgress: savedMajorProgress,
      major_nho_upload_progress: savedMajorProgress,
    };

    setLocalCandidate(nextCandidate);

    window.dispatchEvent(
      new CustomEvent("ta-pipeline-candidates-updated", {
        detail: {
          candidate: nextCandidate,
          files: savedFiles,
          majorProgress: savedMajorProgress,
          routedStage: targetStage,
        },
      }),
    );

    window.dispatchEvent(
      new CustomEvent("ta-talent-pool-updated", {
        detail: {
          candidate: nextCandidate,
          files: savedFiles,
          majorProgress: savedMajorProgress,
          routedStage: targetStage,
        },
      }),
    );

    if (targetStage === ONBOARDING_STAGE) {
      window.dispatchEvent(
        new CustomEvent("ta-onboarding-updated", {
          detail: {
            candidate: nextCandidate,
            files: savedFiles,
            majorProgress: savedMajorProgress,
          },
        }),
      );
    }

    return nextCandidate;
  }

  function dispatchNhoSaveRefreshEvents(
    refreshDetail,
  ) {
    if (
      typeof window === "undefined" ||
      !refreshDetail
    ) {
      return;
    }

    /*
     * Candidate Pipeline state is already updated locally. Do not dispatch
     * the global pipeline/talent events here because their current listeners
     * perform a full GET /api/candidate-pipeline reload. That legacy read used
     * to create duplicate rows and also kept the board loading after Save.
     */
    if (
      cleanText(refreshDetail.routedStage) ===
      ONBOARDING_STAGE
    ) {
      window.dispatchEvent(
        new CustomEvent(
          "ta-onboarding-updated",
          {
            detail: refreshDetail,
          },
        ),
      );
    }
  }

  async function handleSavePreEmploymentRequirements() {
    const saveIdentity =
      nhoUploadSessionIdentityRef.current ||
      {};

    if (
      !saveIdentity.recordId ||
      !saveIdentity.stateKey
    ) {
      const message = "Candidate Pipeline ID is missing.";

      setNhoFilesError(message);

      showStatusModal({
        type: "error",
        title: "Unable to Save",
        message,
      });

      return;
    }

    const officialFiles = filterOfficialUploadedFiles(
      sortedCandidateFiles,
      saveIdentity.recordId,
    );

    const newFiles = officialFiles.filter((file) =>
      isRawBrowserFile(file.rawFile),
    );

    if (!officialFiles.length) {
      const message =
        "Please select at least one pre-employment requirement file before saving.";

      setNhoFilesError(message);

      showStatusModal({
        type: "error",
        title: "No Files Selected",
        message,
      });

      return;
    }

    const currentMajorProgress = calculateProgress(
      officialFiles,
      MAJOR_REQUIREMENTS,
    );

    const currentTotalProgress = calculateProgress(
      officialFiles,
      ALL_REQUIREMENTS,
    );

    const confirmation = await confirmAction(
      `Save pre-employment requirements for ${activeCandidate?.name || "this candidate"}?`,
    );

    if (!confirmation?.confirmed) return;

    const actionNotes = cleanText(confirmation.notes);
    setIsSavingNhoFiles(true);
    setNhoFilesError("");
    setNhoFilesSuccess("");

    try {
      const formData = new FormData();

      const filePayloads = officialFiles.map((file) => {
        const hasNewFile = isRawBrowserFile(file.rawFile);

        if (hasNewFile) {
          formData.append(
            "nhoFiles",
            file.rawFile,
            file.fileName,
          );
        }

        return {
          id: file.id,
          requirement: file.requirement,
          fileName: file.fileName,
          savedFileName: file.savedFileName,
          filename: file.filename,
          fileUrl: hasNewFile ? "" : file.fileUrl,
          filePath: file.filePath,
          storedPath: file.storedPath,
          fileType: file.fileType,
          fileSize: file.fileSize,
          uploadedAt: file.uploadedAt,
          uploadedBy: file.uploadedBy,
          applicantFolderName:
            file.applicantFolderName,
          candidatePipelineId:
            saveIdentity.recordId,
          candidate_pipeline_id:
            saveIdentity.recordId,
          ownerCandidatePipelineId:
            saveIdentity.recordId,
          owner_candidate_pipeline_id:
            saveIdentity.recordId,
          hasNewFile,
        };
      });

      formData.append(
        "filePayloads",
        JSON.stringify(filePayloads),
      );

      formData.append(
        "completed",
        String(currentTotalProgress.completed),
      );

      formData.append(
        "total",
        String(currentTotalProgress.total),
      );

      formData.append(
        "percent",
        String(currentTotalProgress.percent),
      );

      formData.append(
        "majorCompleted",
        String(currentMajorProgress.completed),
      );

      formData.append(
        "majorTotal",
        String(currentMajorProgress.total),
      );

      formData.append(
        "majorPercent",
        String(currentMajorProgress.percent),
      );

      formData.append(
        "majorComplete",
        String(currentMajorProgress.isComplete),
      );

      formData.append(
        "previousEmploymentEnabled",
        "true",
      );

      formData.append(
        "candidatePipelineId",
        saveIdentity.recordId,
      );

      formData.append(
        "candidate_pipeline_id",
        saveIdentity.recordId,
      );

      formData.append(
        "candidateIdentityKey",
        saveIdentity.stateKey,
      );

      formData.append(
        "candidateId",
        saveIdentity.candidateId,
      );

      formData.append(
        "candidateApplicationId",
        saveIdentity.applicationId,
      );

      formData.append(
        "candidateName",
        saveIdentity.candidateName,
      );

      formData.append(
        "candidateEmail",
        saveIdentity.candidateEmail,
      );

      formData.append("notes", actionNotes);
      formData.append("actionNotes", actionNotes);
      formData.append("action_notes", actionNotes);

      /*
       * Leave Content-Type unset so the browser generates the multipart
       * boundary. Remove the shared Axios JSON header for this FormData.
       */
      const saveResponse = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          saveIdentity.recordId,
        )}/nho/files`,
        formData,
        {
          withCredentials: true,
          timeout: 90000,
          headers: {
            "Content-Type": undefined,
          },
          transformRequest: [
            (data, headers) => {
              if (headers?.delete) {
                headers.delete("Content-Type");
              } else if (headers) {
                delete headers["Content-Type"];
                delete headers["content-type"];
              }

              return data;
            },
          ],
        },
      );

      let savePayload =
        unwrapCandidatePipelineResponse(
          saveResponse,
        );

      if (savePayload?.success === false) {
        throw new Error(
          savePayload?.message ||
            "Failed to save uploads.",
        );
      }

      let responseFiles = dedupeFiles(
        getFilesFromApiPayload(savePayload),
        saveIdentity.recordId,
      );

      let saveCandidate =
        lockCandidatePipelinePrimaryKey(
          getCandidateFromApiPayload(
            savePayload,
          ) || {},
          saveIdentity.recordId,
        );

      const saveResponseIdentity =
        getCandidateNhoUploadIdentity(
          saveCandidate,
        );

      if (
        saveResponseIdentity.recordId &&
        !isSameCandidateNhoUploadIdentity(
          saveIdentity,
          saveResponseIdentity,
        )
      ) {
        const ownershipError =
          new Error(
            "The server saved or returned files for a different candidate.",
          );

        ownershipError.code =
          "NHO_CANDIDATE_OWNERSHIP_MISMATCH";

        throw ownershipError;
      }

      const responseVerified =
        savePayload?.fileServerVerified === true ||
        savePayload?.data?.fileServerVerified === true;

      /*
       * The current backend verifies each newly uploaded NHO file on the
       * physical file server before returning success and sets
       * fileServerVerified=true.
       *
       * Once that flag is true, do NOT run a second client-side filename /
       * filesize read-back comparison. The persisted metadata can be
       * normalized differently from the browser File object (saved filename,
       * original filename, size representation, etc.), which previously caused
       * a false "Save Failed" message even though the file was already saved.
       *
       * Keep the read-back fallback only for older backend deployments that
       * do not return fileServerVerified.
       */
      if (
        newFiles.length > 0 &&
        !responseVerified
      ) {
        const readBack =
          await verifyNhoFilesByReadBack({
            candidateId:
              saveIdentity.recordId,
            pendingFiles: newFiles,
          });

        responseFiles =
          readBack.files;

        saveCandidate =
          lockCandidatePipelinePrimaryKey(
            readBack.candidate ||
              saveCandidate,
            saveIdentity.recordId,
          );

        savePayload = {
          ...savePayload,
          fileServerVerified: true,
          files: responseFiles,
          candidate: saveCandidate,
        };
      }

      const savedFiles = dedupeFiles(
        responseFiles.length
          ? responseFiles
          : officialFiles.map((file) => ({
              ...file,
              rawFile: null,
            })),
        saveIdentity.recordId,
      );

      const savedMajorProgress = calculateProgress(
        savedFiles,
        MAJOR_REQUIREMENTS,
      );

      const savedTotalProgress = calculateProgress(
        savedFiles,
        ALL_REQUIREMENTS,
      );

      let refreshedCandidate = {};

      try {
        refreshedCandidate =
          await refreshNhoCandidate(
            saveIdentity.recordId,
          );
      } catch {
        refreshedCandidate = {};
      }

      const candidateAfterRefresh =
        lockCandidatePipelinePrimaryKey(
          {
            ...saveCandidate,
            ...refreshedCandidate,
          },
          saveIdentity.recordId,
        );

      // The server's save response is authoritative. Never issue a second
      // /move request based on upload progress (even when 4/4 is complete).
      const stageCheckedCandidate = candidateAfterRefresh;
      const routedStage = getNhoRoutedStageFromPayload(
        savePayload,
        candidateAfterRefresh,
      );

      const nextCandidate =
        lockCandidatePipelinePrimaryKey(
          {
            ...activeCandidate,
            ...candidateAfterRefresh,
            ...stageCheckedCandidate,
            currentStage:
              routedStage ||
              saveCandidate.currentStage ||
              activeCandidate.currentStage,
            currentPipelineStage:
              routedStage ||
              saveCandidate.currentPipelineStage ||
              activeCandidate.currentPipelineStage,
            pipelineStage:
              routedStage ||
saveCandidate.pipelineStage ||
              activeCandidate.pipelineStage,
            stage:
              routedStage ||
              saveCandidate.stage ||
              activeCandidate.stage,
            nhoFiles: savedFiles,
            nho_files: savedFiles,
            preEmploymentFiles: savedFiles,
            pre_employment_files: savedFiles,
            uploadedFiles: savedFiles,
            files: savedFiles,
            majorNhoUploadProgress:
              savedMajorProgress,
            major_nho_upload_progress:
              savedMajorProgress,
          },
          saveIdentity.recordId,
        );

      const currentUploadIdentity =
        getCandidateNhoUploadIdentity(
          activeCandidateRef.current ||
            {},
        );

      if (
        !isSameCandidateNhoUploadIdentity(
          saveIdentity,
          currentUploadIdentity,
        )
      ) {
        return;
      }

      setCandidateFilesById((previous) => ({
        ...previous,
        [saveIdentity.stateKey]: savedFiles,
      }));

      setSelectedNhoFile(savedFiles[0] || null);
      setLocalCandidate(nextCandidate);

      const stageChangedBySave =
        savePayload?.stageChanged === true ||
        savePayload?.data?.stageChanged === true;
      const movedToIncompleteStage =
        stageChangedBySave && routedStage === INCOMPLETE_ONBOARDING_STAGE;
      const movedToOnboarding =
        stageChangedBySave && routedStage === ONBOARDING_STAGE;

      const savedNewFileText =
        newFiles.length > 0
          ? `${newFiles.length} new file${
              newFiles.length === 1 ? "" : "s"
            }`
          : "requirements";

      const successMessage = movedToIncompleteStage
        ? `Saved ${savedNewFileText}. Candidate has fewer than 4 major requirements and was moved to ${INCOMPLETE_ONBOARDING_STAGE}.`
        : movedToOnboarding
          ? `Saved ${savedNewFileText}. Candidate completed all 4 major requirements and was moved to Onboarding.`
          : savedMajorProgress.isComplete && routedStage !== ONBOARDING_STAGE
            ? `Saved successfully. All ${savedMajorProgress.total} major requirements are complete. Use Move to Onboarding in Talent Pool to proceed.`
            : `Saved successfully. ${savedMajorProgress.completed} of ${savedMajorProgress.total} major requirements completed. ${savedTotalProgress.completed} of ${savedTotalProgress.total} total requirements completed.`;

      setNhoFilesSuccess(successMessage);

      applyScheduledCandidateToPipelineState(
        nextCandidate,
      );

      const refreshDetail = {
        candidate: nextCandidate,
        files: savedFiles,
        majorProgress:
          savedMajorProgress,
        routedStage,
        fileServerVerified: true,
        onboardingInserted:
          savePayload?.onboardingInserted ??
          savePayload?.data
            ?.onboardingInserted ??
          false,
        onboardingRecord:
          savePayload?.onboardingRecord ||
          savePayload?.data
            ?.onboardingRecord ||
          null,
      };

      /*
       * Keep the result modal mounted and visible first.
       *
       * Dispatching the pipeline refresh immediately can change the
       * selected candidate's stage in the parent page. The old reset
       * effect then closed the StatusModal before React painted it.
       *
       * Refresh Candidate Pipeline, Talent Pool, and Onboarding only
       * after the user closes the result modal.
       */
      showStatusModal({
        type: "success",
        title: movedToIncompleteStage
          ? "Moved to Talent Pool"
          : movedToOnboarding
            ? "Moved to Onboarding"
            : "Requirements Saved",
        message: successMessage,
        closeParentOnClose:
          movedToIncompleteStage ||
          movedToOnboarding,
        afterClose: () => {
          dispatchNhoSaveRefreshEvents(
            refreshDetail,
          );
        },
      });
    } catch (error) {
      const errorText =
        cleanText(error?.message).toLowerCase();

      const isTimeout =
        error?.code === "ECONNABORTED" ||
        errorText.includes("timeout");

      const message = isTimeout
        ? "Saving took too long. Please check the file server connection and try again."
        : getApiErrorMessage(
            error,
            "Failed to save pre-employment files.",
          );

      setNhoFilesError(message);

      showStatusModal({
        type: "error",
        title: isTimeout
          ? "Save Timed Out"
          : "Save Failed",
        message,
      });
    } finally {
      setIsSavingNhoFiles(false);
    }
  }

  async function handleMoveToOnboarding() {
    if (!majorNhoProgress.isComplete) {
      const message =
        "Candidate must complete all 4 major requirements before moving to Onboarding.";

      setNhoFilesError(message);

      showStatusModal({
        type: "error",
        title: "Incomplete Major Requirements",
        message,
      });

      return;
    }

    const confirmation = await confirmAction(
      `Move ${activeCandidate?.name || "this candidate"} to Onboarding?`,
    );

    if (!confirmation?.confirmed) return;

    const actionNotes = cleanText(confirmation.notes);
    setIsSavingNhoFiles(true);
    setNhoFilesError("");
    setNhoFilesSuccess("");

    try {
      await moveCandidateToStage(
        ONBOARDING_STAGE,
        sortedCandidateFiles,
        majorNhoProgress,
        actionNotes,
      );

      const successMessage =
        "Candidate completed the 4 major requirements and was moved to Onboarding.";

      setNhoFilesSuccess(successMessage);

      showStatusModal({
        type: "success",
        title: "Moved to Onboarding",
        message: successMessage,
      });
    } catch (error) {
      const message = getApiErrorMessage(
        error,
        "Failed to move to Onboarding.",
      );

      setNhoFilesError(message);

      showStatusModal({
        type: "error",
        title: "Move to Onboarding Failed",
        message,
      });
    } finally {
      setIsSavingNhoFiles(false);
    }
  }

  function applyScheduledCandidateToPipelineState(nextCandidate) {
    if (!nextCandidate || typeof nextCandidate !== "object") return;

    if (typeof setCandidateList === "function") {
      setCandidateList((previousCandidates = []) => {
        let foundCandidate = false;

        const nextCandidates = previousCandidates.map((item) => {
          if (!isSameCandidatePipelineRecord(item, nextCandidate)) {
            return item;
          }

          foundCandidate = true;

          return mergeCandidatePipelineRecord(
            item,
            nextCandidate,
          );
        });

        return foundCandidate
          ? nextCandidates
          : previousCandidates;
      });
    }

    if (typeof syncSelectedCandidate === "function") {
      syncSelectedCandidate(nextCandidate);
    }
  }

  function handleScheduleNhoClick() {
    setNhoManualStartDate("");
    setNhoScheduleDate(
      getCandidateNhoStartDateInput(
        activeCandidate,
      ),
    );
    setNhoScheduleTime(
      getCandidateNhoTimeInput(activeCandidate),
    );

    setShowNhoScheduleModal(true);
  }

  const nhoApprovalManualKey = `${candidateNhoUploadId}:${nhoScheduleDetails.startDate}`;
  const nhoApprovalManualDate = nhoApprovalManualSelection.key === nhoApprovalManualKey
    ? nhoApprovalManualSelection.date : "";

  async function handleAcceptNhoReschedule() {
    const candidateId = cleanText(candidateNhoUploadId);

    if (!candidateId) {
      showStatusModal({
        type: "error",
        title: "Accept NHO Failed",
        message: "Candidate Pipeline ID is missing.",
      });
      return;
    }

    if (!canInternalRescheduleNhoAccess) {
      showStatusModal({
        type: "error",
        title: "Access Denied",
        message:
          "Only HR, TA, HR Admin, and Super Admin can accept an applicant-rescheduled NHO date.",
      });
      return;
    }

    if (!candidateNhoRescheduleAwaitingApproval) {
      return;
    }

    if (requiresManualNhoEmploymentStartDate(nhoScheduleDetails.startDate) &&
        !isValidManualNhoEmploymentStartDate(nhoScheduleDetails.startDate, nhoApprovalManualDate)) {
      showStatusModal({ type: "error", title: "Employment Start Date Required",
        message: "Please select the employment start date manually before accepting this December NHO request." });
      return;
    }
    const confirmation = await confirmAction(
      `Accept the applicant-rescheduled NHO date for ${activeCandidate?.name || "this candidate"}?`,
    );

    if (!confirmation?.confirmed) return;

    const actionNotes = cleanText(confirmation.notes);
    setIsAcceptingNhoReschedule(true);

    try {
      const response = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          candidateId,
        )}/nho/accept-reschedule`,
        {
          ...(requiresManualNhoEmploymentStartDate(nhoScheduleDetails.startDate)
            ? { employmentStartDate: nhoApprovalManualDate } : {}),
          notes: actionNotes,
          actionNotes,
          action_notes: actionNotes,
        },
        {
          withCredentials: true,
        },
      );

      const payload = unwrapCandidatePipelineResponse(response);

      if (payload?.success === false) {
        throw new Error(
          payload?.message ||
            "Failed to accept the applicant-rescheduled NHO date.",
        );
      }

      const apiCandidate = lockCandidatePipelinePrimaryKey(
        getCandidateFromApiPayload(payload) || {},
        candidateNhoUploadIdentity.recordId,
      );

      const responseSchedule =
        apiCandidate.nhoSchedule ||
        apiCandidate.nho_schedule ||
        payload.nhoSchedule ||
        payload.nho_schedule ||
        activeCandidate.nhoSchedule ||
        activeCandidate.nho_schedule ||
        {};

      const nextCandidate = lockCandidatePipelinePrimaryKey(
        {
          ...activeCandidate,
          ...apiCandidate,
          nhoSchedule: responseSchedule,
          nho_schedule: responseSchedule,
          nhoStartDate:
            responseSchedule.startDate ||
            responseSchedule.start_date ||
            responseSchedule.date ||
            activeCandidate.nhoStartDate ||
            activeCandidate.nho_start_date ||
            "",
          nho_start_date:
            responseSchedule.startDate ||
            responseSchedule.start_date ||
            responseSchedule.date ||
            activeCandidate.nhoStartDate ||
            activeCandidate.nho_start_date ||
            "",
        },
        candidateNhoUploadIdentity.recordId,
      );

      setLocalCandidate(nextCandidate);
      applyScheduledCandidateToPipelineState(nextCandidate);

      showStatusModal({
        type: "success",
        title: "NHO Date Accepted",
        message:
          payload?.message ||
          "The applicant-rescheduled NHO date was accepted successfully.",
      });
    } catch (error) {
      showStatusModal({
        type: "error",
        title: "Accept NHO Failed",
        message: getApiErrorMessage(
          error,
          "Failed to accept the applicant-rescheduled NHO date.",
        ),
      });
    } finally {
      setIsAcceptingNhoReschedule(false);
    }
  }

  function handleNhoRescheduleClick() {
    if (!canInternalRescheduleNhoAccess || isReschedulingNho) {
      return;
    }

    setNhoRescheduleManualStartDate("");
    setNhoRescheduleDate(
      getCandidateNhoRescheduleDateInput(activeCandidate),
    );
    setNhoRescheduleTime(
      getCandidateNhoTimeInput(activeCandidate),
    );
    setShowNhoRescheduleModal(true);
  }

  async function handleConfirmNhoReschedule() {
    const candidateId = cleanText(candidateNhoUploadId);
    const selectedDate = parseDateInputValue(nhoRescheduleDate);

    if (!candidateId) {
      setShowNhoRescheduleModal(false);
      showStatusModal({
        type: "error",
        title: "NHO Reschedule Failed",
        message: "Candidate Pipeline ID is missing.",
      });
      return;
    }

    if (!canInternalRescheduleNhoAccess) {
      setShowNhoRescheduleModal(false);
      showStatusModal({
        type: "error",
        title: "Access Denied",
        message:
          "Only HR, TA, HR Admin, and Super Admin can reschedule NHO.",
      });
      return;
    }

    if (!selectedDate || !isSelectableInternalNhoDate(selectedDate)) {
      showStatusModal({
        type: "error",
        title: "Invalid NHO Date",
        message:
          "Select today or a future weekday. Saturdays, Sundays, and past dates are unavailable.",
      });
      return;
    }

    const selectedTime = normalizeNhoTimeInput(nhoRescheduleTime);

    if (!isNhoTimeWithinAvailableWindow(selectedTime)) {
      showStatusModal({
        type: "error",
        title: "Invalid NHO Time",
        message: "Select an NHO time from 8:00 AM through 6:00 PM.",
      });
      return;
    }

    if (requiresManualNhoEmploymentStartDate(nhoRescheduleDate) &&
        !isValidManualNhoEmploymentStartDate(nhoRescheduleDate, nhoRescheduleManualStartDate)) {
      showStatusModal({ type: "error", title: "Employment Start Date Required",
        message: "Please select the employment start date manually for this December schedule." });
      return;
    }
    const confirmation = await confirmAction(
      `Reschedule NHO for ${activeCandidate?.name || "this candidate"}?`,
    );

    if (!confirmation?.confirmed) return;

    const actionNotes = cleanText(confirmation.notes);
    setIsReschedulingNho(true);

    try {
      const response = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          candidateId,
        )}/nho/reschedule`,
        {
          startDate: nhoRescheduleDate,
          date: nhoRescheduleDate,
          ...(requiresManualNhoEmploymentStartDate(nhoRescheduleDate)
            ? { employmentStartDate: nhoRescheduleManualStartDate } : {}),
          startTime: selectedTime,
          start_time: selectedTime,
          time: selectedTime,
          notes: actionNotes,
          actionNotes,
          action_notes: actionNotes,
        },
        {
          withCredentials: true,
        },
      );

      const payload = unwrapCandidatePipelineResponse(response);

      if (payload?.success === false) {
        throw new Error(payload?.message || "Failed to reschedule NHO.");
      }

      const apiCandidate = lockCandidatePipelinePrimaryKey(
        getCandidateFromApiPayload(payload) || {},
        candidateNhoUploadIdentity.recordId,
      );

      const nextCandidate = lockCandidatePipelinePrimaryKey(
        {
          ...activeCandidate,
          ...apiCandidate,
          nhoSchedule:
            apiCandidate.nhoSchedule ||
            apiCandidate.nho_schedule ||
            payload.nhoSchedule ||
            payload.nho_schedule ||
            activeCandidate.nhoSchedule ||
            activeCandidate.nho_schedule ||
            {},
          nho_schedule:
            apiCandidate.nhoSchedule ||
            apiCandidate.nho_schedule ||
            payload.nhoSchedule ||
            payload.nho_schedule ||
            activeCandidate.nhoSchedule ||
            activeCandidate.nho_schedule ||
            {},
        },
        candidateNhoUploadIdentity.recordId,
      );

      setLocalCandidate(nextCandidate);
      applyScheduledCandidateToPipelineState(nextCandidate);
      setShowNhoRescheduleModal(false);

      const emailWarning = cleanText(
        payload.emailWarning || payload.email_warning,
      );

      showStatusModal({
        type: "success",
        title: emailWarning ? "NHO Rescheduled" : "NHO Rescheduled & Email Sent",
        message: emailWarning
          ? `${payload?.message || "NHO schedule rescheduled."} ${emailWarning}`
          : payload?.message ||
            `NHO rescheduled to ${formatNhoScheduleDateDisplay(
              nhoRescheduleDate,
            )} and emailed to the candidate.`,
      });
    } catch (error) {
      showStatusModal({
        type: "error",
        title: "NHO Reschedule Failed",
        message: getApiErrorMessage(error, "Failed to reschedule NHO."),
      });
    } finally {
      setIsReschedulingNho(false);
    }
  }

  async function handleResendNhoScheduleEmail() {
    const candidateId = cleanText(candidateNhoUploadId);

    if (!candidateId || isResendingNhoEmail) {
      return;
    }

    setIsResendingNhoEmail(true);

    try {
      const response = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          candidateId,
        )}/nho/resend-email`,
        {},
        {
          withCredentials: true,
        },
      );

      const payload = unwrapCandidatePipelineResponse(response);

      if (payload?.success === false) {
        throw new Error(
          payload?.message || "Failed to resend the NHO schedule email.",
        );
      }

      const apiCandidate = lockCandidatePipelinePrimaryKey(
        getCandidateFromApiPayload(payload) || {},
        candidateNhoUploadIdentity.recordId,
      );

      if (apiCandidate?.id || apiCandidate?.candidateId) {
        setLocalCandidate((current) =>
          lockCandidatePipelinePrimaryKey(
            {
              ...(current || activeCandidate),
              ...apiCandidate,
            },
            candidateNhoUploadIdentity.recordId,
          ),
        );
      }

      showStatusModal({
        type: "success",
        title: "NHO Email Resent",
        message:
          payload?.message ||
          `NHO schedule email resent to ${
            activeCandidate?.email || "the candidate"
          }.`,
      });
    } catch (error) {
      showStatusModal({
        type: "error",
        title: "NHO Email Resend Failed",
        message: getApiErrorMessage(
          error,
          "Failed to resend the NHO schedule email.",
        ),
      });
    } finally {
      setIsResendingNhoEmail(false);
    }
  }

async function handleConfirmScheduleNho() {
    const candidateId =
      cleanText(candidateNhoUploadId);

    const selectedDate =
      parseDateInputValue(
        nhoScheduleDate,
      );

    if (!candidateId) {
      setShowNhoScheduleModal(false);

      showStatusModal({
        type: "error",
        title: "NHO Scheduling Failed",
        message:
          "Candidate Pipeline ID is missing.",
      });

      return;
    }

    if (
      !selectedDate ||
      !isSelectableNhoFriday(
        selectedDate,
      )
    ) {
      setShowNhoScheduleModal(false);

      showStatusModal({
        type: "error",
        title: "Invalid NHO Start Date",
        message:
          "Please select an upcoming Friday. The suggested NHO is next week, but this week\'s Friday may be selected if the candidate can start earlier.",
      });

      return;
    }

    const normalizedStage =
      cleanText(currentStage);

    if (
      normalizedStage !== "Accepted" &&
      normalizedStage !==
        "Accepted (For NHO)"
    ) {
      setShowNhoScheduleModal(false);

      showStatusModal({
        type: "error",
        title: "NHO Scheduling Failed",
        message:
          "Only accepted candidates can be scheduled for NHO.",
      });

      return;
    }

    const selectedTime = normalizeNhoTimeInput(nhoScheduleTime);

    if (!isNhoTimeWithinAvailableWindow(selectedTime)) {
      setShowNhoScheduleModal(false);

      showStatusModal({
        type: "error",
        title: "Invalid NHO Time",
        message: "Please select an NHO time from 8:00 AM through 6:00 PM.",
      });

      return;
    }

    if (requiresManualNhoEmploymentStartDate(nhoScheduleDate) &&
        !isValidManualNhoEmploymentStartDate(nhoScheduleDate, nhoManualStartDate)) {
      showStatusModal({ type: "error", title: "Employment Start Date Required",
        message: "Please select the employment start date manually for this December schedule." });
      return;
    }
    const confirmation = await confirmAction(
      `Schedule NHO for ${activeCandidate?.name || "this candidate"}?`,
    );

    if (!confirmation?.confirmed) return;

    const actionNotes = cleanText(confirmation.notes);
    setIsSchedulingNho(true);

    try {
      const selectedDateDisplay =
        formatNhoScheduleDateDisplay(
          nhoScheduleDate,
        );

      const schedulePayload = {
        candidatePipelineId:
          candidateNhoUploadIdentity.recordId,
        candidateId:
          candidateNhoUploadIdentity.candidateId,
        candidateApplicationId:
          candidateNhoUploadIdentity.applicationId,
        candidateName:
          candidateNhoUploadIdentity.candidateName,
        candidateEmail:
          candidateNhoUploadIdentity.candidateEmail,
        startDate: nhoScheduleDate,
        date: nhoScheduleDate,
        ...(requiresManualNhoEmploymentStartDate(nhoScheduleDate)
          ? { employmentStartDate: nhoManualStartDate } : {}),
        startTime: selectedTime,
        start_time: selectedTime,
        time: selectedTime,
        account:
          activeCandidate
            ?.offerDetails
            ?.account ||
          activeCandidate?.account ||
          activeCandidate
            ?.nhoAccount ||
          "—",
        trainer:
          activeCandidate?.trainer ||
          activeCandidate?.nhoTrainer ||
          "To be assigned",
        updatedShiftSchedule:
          activeCandidate
            ?.updatedShiftSchedule ||
          activeCandidate
            ?.nhoShiftSchedule ||
          "To be assigned",
        shiftSchedule:
          activeCandidate
            ?.updatedShiftSchedule ||
          activeCandidate
            ?.nhoShiftSchedule ||
          "To be assigned",
        endorsementStatus:
          "For Endorsement",
        location:
          activeCandidate
            ?.workLocation ||
          activeCandidate
            ?.nhoLocation ||
          activeCandidate
            ?.applyingLocation ||
          "—",
        status: "Scheduled",
        notes: actionNotes,
        actionNotes,
        action_notes: actionNotes,
        remarks:
          `NHO scheduled for ${selectedDateDisplay} at ${formatNhoScheduleTimeDisplay(selectedTime)}.`,
      };

      const response = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          candidateId,
        )}/nho/schedule`,
        schedulePayload,
        {
          withCredentials: true,
        },
      );

      const payload =
        unwrapCandidatePipelineResponse(
          response,
        );

      if (payload?.success === false) {
        throw new Error(
          payload?.message ||
            "Failed to schedule NHO.",
        );
      }

      const apiCandidate =
        lockCandidatePipelinePrimaryKey(
          getCandidateFromApiPayload(
            payload,
          ) || {},
          candidateNhoUploadIdentity.recordId,
        );

      const responseSchedule =
        apiCandidate.nhoSchedule ||
        apiCandidate.nho_schedule ||
        payload.nhoSchedule ||
        payload.nho_schedule ||
        schedulePayload;

      const scheduledStage =
        cleanText(
          payload?.routedStage ||
            payload?.routed_stage ||
            apiCandidate?.currentStage ||
            apiCandidate?.current_stage ||
            apiCandidate?.currentPipelineStage ||
            apiCandidate?.current_pipeline_stage ||
            apiCandidate?.pipelineStage ||
            apiCandidate?.pipeline_stage,
        ) || "Accepted";

      const nextCandidate =
        lockCandidatePipelinePrimaryKey(
          {
            ...activeCandidate,
            ...apiCandidate,
            currentStage: scheduledStage,
            current_stage: scheduledStage,
            currentPipelineStage:
              scheduledStage,
            current_pipeline_stage:
              scheduledStage,
            pipelineStage: scheduledStage,
            pipeline_stage: scheduledStage,
            stage: scheduledStage,
            nhoSchedule:
              responseSchedule,
            nho_schedule:
              responseSchedule,
            nhoStartDate:
              responseSchedule.startDate ||
              responseSchedule.date ||
              nhoScheduleDate,
            nho_start_date:
              responseSchedule.startDate ||
              responseSchedule.date ||
              nhoScheduleDate,
          },
          candidateNhoUploadIdentity.recordId,
        );

      setLocalCandidate(
        nextCandidate,
      );

      /*
       * Update the Candidate Pipeline board immediately from the successful
       * response. This avoids dispatching the global refresh event, which
       * reloads up to 500 candidates and keeps the page in a loading state.
       */
      applyScheduledCandidateToPipelineState(
        nextCandidate,
      );

      setShowNhoScheduleModal(
        false,
      );

      showStatusModal({
        type: "success",
        title: "NHO Scheduled",
        message:
          payload?.message ||
          `${activeCandidate.name || "Candidate"}'s NHO was proposed for ${selectedDateDisplay}. The candidate remains in Accepted until the NHO schedule is accepted.`,
        /*
         * Clicking OK closes Candidate Pipeline Details. The board was
         * already updated locally above, so no full pipeline reload is needed.
         */
        closeParentOnClose: true,
      });
    } catch (error) {
      setShowNhoScheduleModal(
        false,
      );

      showStatusModal({
        type: "error",
        title: "NHO Scheduling Failed",
        message: getApiErrorMessage(
          error,
          "Failed to schedule NHO.",
        ),
      });
    } finally {
      setIsSchedulingNho(false);
    }
  }

 function openFinalInterviewForm() {
    const submittedForms =
      getFinalInterviewSubmissions(
        activeCandidate,
      );

    /*
     * Continue Interview must reopen the newest attempt by attempt number.
     * A retake that is In Progress may not have a submittedAt timestamp yet,
     * so sorting only by submission time can incorrectly reopen Attempt 1.
     */
    const sortedAttempts = submittedForms
      .map((submission, index) => ({
        submission,
        attemptNo: getFinalInterviewAttemptNo(
          submission,
          index + 1,
        ),
      }))
      .sort(
        (first, second) =>
          second.attemptNo - first.attemptNo,
      );

    const latestAttempt =
      sortedAttempts[0] || null;

    const latestSubmission =
      latestAttempt?.submission || null;

    const candidatePositionId =
      getCandidateAppliedPositionId(
        activeCandidate,
        latestSubmission?.positionId ||
          latestSubmission?.position_id ||
          "",
      );

    const candidatePositionTitle =
      getCandidateAppliedPositionTitle(
        activeCandidate,
        latestSubmission?.positionTitle ||
          latestSubmission?.position_title ||
          "",
      );

    const preferredFormId =
      latestSubmission?.templateFormId ||
      latestSubmission?.template_form_id ||
      activeCandidate.finalInterviewFormId ||
      activeCandidate.final_interview_form_id ||
      latestSubmission?.formId ||
      latestSubmission?.form_id ||
      "";

    const currentAttemptFormId =
      latestSubmission?.formInstanceId ||
      latestSubmission?.form_instance_id ||
      latestSubmission?.formId ||
      latestSubmission?.form_id ||
      "";

    const matchedSettingsForm =
      findMatchingFinalInterviewForm({
        preferredFormId,
        positionId: candidatePositionId,
        positionTitle: candidatePositionTitle,
      });

    const positionId =
      getFinalInterviewFormPositionId(
        matchedSettingsForm,
      ) ||
      candidatePositionId ||
      "";

    const positionTitle =
      getFinalInterviewFormPositionTitle(
        matchedSettingsForm,
      ) ||
      candidatePositionTitle ||
      "";

    const templateFormId =
      getFinalInterviewFormId(
        matchedSettingsForm,
      ) ||
      preferredFormId ||
      (
        positionId
          ? `final-interview-${positionId}`
          : "default-job-evaluation"
      );

    const formId =
      currentAttemptFormId ||
      templateFormId;

    const submissionId =
      latestSubmission?.id ||
      latestSubmission?.submissionId ||
      latestSubmission?.submission_id ||
      "";

    const params = new URLSearchParams();

    params.set(
      "candidateId",
      activeCandidate.candidateId || "",
    );

    params.set(
      "candidateApplicationId",
      activeCandidate.candidateApplicationId ||
        activeCandidate.id ||
        "",
    );

    if (positionId) {
      params.set("positionId", positionId);
    }

    if (positionTitle) {
      params.set("positionTitle", positionTitle);
    }

    if (templateFormId) {
      params.set("templateFormId", templateFormId);
    }

    if (formId) {
      params.set("formId", formId);
    }

    params.set("mode", "edit");
    params.set("continue", "1");

    if (submissionId) {
      params.set("submissionId", submissionId);
    }

    navigate(
      `/recruitment/final-interview-form?${params.toString()}`,
      {
        state: {
          candidate: {
            ...activeCandidate,
            positionId,
            openPosition:
              positionTitle ||
              activeCandidate.openPosition,
            finalInterviewPositionId: positionId,
            finalInterviewPositionTitle:
              positionTitle,
            finalInterviewFormId: formId,
          },
          matchedFinalInterviewForm:
            matchedSettingsForm,
          allowEditSubmitted: false,
        },
      },
    );
  }

  async function handleStartOrContinueInterview() {
    if (isStartingInterview) return;

    if (
      isInterviewInProgress ||
      hasActiveFinalInterviewAttempt
    ) {
      openFinalInterviewForm();
      return;
    }

    setIsStartingInterview(true);

    try {
      /*
       * The candidate can accept/reschedule from the public email page while
       * this Candidate Pipeline modal is already open. Always reload the
       * authoritative database row before resolving the Final Interview form.
       * This prevents a stale React closure from opening the wrong/empty form.
       */
      const latestCandidate =
        await refreshInterviewCandidateFromServer({
          showError: true,
        });

      if (!latestCandidate) return;

      const latestResponseStatus = cleanText(
        latestCandidate.interviewResponseStatus ||
          latestCandidate.interview_response_status,
      ).toLowerCase();

      if (
        !["accepted", "rescheduled"].includes(
          latestResponseStatus,
        )
      ) {
        showStatusModal({
          type: "error",
          title: "Candidate Response Required",
          message:
            "The interview cannot be started until the candidate accepts or confirms the interview schedule.",
        });
        return;
      }

      const candidatePositionId =
        getCandidateAppliedPositionId(latestCandidate);

      const candidatePositionTitle =
        getCandidateAppliedPositionTitle(latestCandidate);

      const preferredFinalInterviewFormId =
        latestCandidate.finalInterviewTemplateFormId ||
        latestCandidate.final_interview_template_form_id ||
        latestCandidate.finalInterviewFormId ||
        latestCandidate.final_interview_form_id ||
        "";
const concretePreferredFinalInterviewFormId =
        cleanText(preferredFinalInterviewFormId) &&
        cleanText(preferredFinalInterviewFormId) !==
          "default-job-evaluation"
          ? cleanText(preferredFinalInterviewFormId)
          : "";

      const formsResponse = await getFinalInterviewForms();

      const databaseFinalInterviewForms = Array.isArray(
        formsResponse?.data,
      )
        ? formsResponse.data
        : Array.isArray(formsResponse?.data?.data)
          ? formsResponse.data.data
          : Array.isArray(formsResponse?.finalInterviewForms)
            ? formsResponse.finalInterviewForms
            : [];

      const databaseMatchedFinalInterviewForm =
        findMatchingFinalInterviewForm({
          forms: databaseFinalInterviewForms,
          preferredFormId: concretePreferredFinalInterviewFormId,
          positionId: candidatePositionId,
          positionTitle: candidatePositionTitle,
          requireConfiguredQuestions: true,
        });

      const matchedFinalInterviewForm =
        databaseMatchedFinalInterviewForm ||
        findMatchingFinalInterviewForm({
          preferredFormId: concretePreferredFinalInterviewFormId,
          positionId: candidatePositionId,
          positionTitle: candidatePositionTitle,
          requireConfiguredQuestions: true,
        });

      const resolvedPositionId =
        getFinalInterviewFormPositionId(
          matchedFinalInterviewForm,
        ) ||
        candidatePositionId ||
        "";

      const resolvedPositionTitle =
        getFinalInterviewFormPositionTitle(
          matchedFinalInterviewForm,
        ) ||
        candidatePositionTitle ||
        "";

      const resolvedTemplateFormId =
        getFinalInterviewFormId(
          matchedFinalInterviewForm,
        ) ||
        concretePreferredFinalInterviewFormId ||
        (
          resolvedPositionId
            ? `final-interview-${resolvedPositionId}`
            : "default-job-evaluation"
        );

      const candidateRecordId = cleanText(
        getCandidateRecordId(latestCandidate) ||
          candidateNhoUploadId,
      );

      if (!candidateRecordId) {
        showStatusModal({
          type: "error",
          title: "Unable to Start Final Interview",
          message: "Candidate Pipeline ID is missing.",
        });
        return;
      }

      const startResponse = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          candidateRecordId,
        )}/interview/start`,
        {
          candidateId:
            latestCandidate.candidateId ||
            latestCandidate.candidate_id ||
            "",
          candidateApplicationId:
            latestCandidate.candidateApplicationId ||
            latestCandidate.candidate_application_id ||
            latestCandidate.applicationId ||
            latestCandidate.application_id ||
            "",
          positionId: resolvedPositionId,
          positionTitle: resolvedPositionTitle,
          templateFormId: resolvedTemplateFormId,
          formId:
            concretePreferredFinalInterviewFormId ||
            resolvedTemplateFormId,
          formName:
            matchedFinalInterviewForm?.formName ||
            matchedFinalInterviewForm?.form_name ||
            matchedFinalInterviewForm?.name ||
            "Job Evaluation Form",
        },
        {
          withCredentials: true,
        },
      );

      const response = startResponse?.data || {};

      if (!response?.success) {
        throw new Error(
          response?.message ||
            "Unable to start the Final Interview.",
        );
      }

      const responsePayload =
        response?.data && typeof response.data === "object"
          ? response.data
          : response;

      const newSubmission =
        response?.submission ||
        responsePayload?.submission ||
        {};

      const newSubmissionId =
        response?.submissionId ||
        responsePayload?.submissionId ||
        newSubmission?.id ||
        newSubmission?.submissionId ||
        newSubmission?.submission_id ||
        "";

      const newAttemptNo =
        response?.attemptNo ||
        responsePayload?.attemptNo ||
        newSubmission?.attemptNo ||
        newSubmission?.attempt_no ||
        newSubmission?.attempt ||
        "";

      const newSavedFormLink =
        response?.savedFormLink ||
        responsePayload?.savedFormLink ||
        newSubmission?.savedFormLink ||
        newSubmission?.saved_form_link ||
        "";

      const startedPositionId =
        getFinalInterviewFormPositionId(
          matchedFinalInterviewForm,
        ) ||
        newSubmission?.positionId ||
        newSubmission?.position_id ||
        candidatePositionId ||
        "";

      const startedPositionTitle =
        getFinalInterviewFormPositionTitle(
          matchedFinalInterviewForm,
        ) ||
        candidatePositionTitle ||
        "";

      const startedTemplateFormId =
        response?.templateFormId ||
        responsePayload?.templateFormId ||
        getFinalInterviewFormId(
          matchedFinalInterviewForm,
        ) ||
        newSubmission?.templateFormId ||
        newSubmission?.template_form_id ||
        resolvedTemplateFormId;

      const startedFormId =
        response?.formInstanceId ||
        responsePayload?.formInstanceId ||
        response?.formId ||
        responsePayload?.formId ||
        newSubmission?.formInstanceId ||
        newSubmission?.form_instance_id ||
        newSubmission?.formId ||
        newSubmission?.form_id ||
        startedTemplateFormId;

      const responseCandidate =
        response?.candidate ||
        responsePayload?.candidate ||
        response?.data ||
        latestCandidate;

      const startedCandidate = {
        ...latestCandidate,
        ...(responseCandidate &&
        typeof responseCandidate === "object"
          ? responseCandidate
          : {}),
        positionId: startedPositionId,
        openPosition:
          startedPositionTitle ||
          latestCandidate.openPosition,
        finalInterviewPositionId:
          startedPositionId,
        finalInterviewPositionTitle:
          startedPositionTitle,
        finalInterviewTemplateFormId:
          startedTemplateFormId,
        finalInterviewFormId:
          startedFormId,
      };

      activeCandidateRef.current = startedCandidate;
      setLocalCandidate(startedCandidate);

      window.dispatchEvent(
        new CustomEvent("ta-pipeline-candidates-updated", {
          detail: {
            candidate: startedCandidate,
            submission: newSubmission,
            source: "final-interview-start",
          },
        }),
      );

      /*
       * Always open the exact submission returned by Start Interview. The
       * matched template is passed through route state immediately, so the
       * Final Interview page does not wait for a page-level refresh before it
       * can render its questions.
       */
      if (newSavedFormLink) {
        navigate(newSavedFormLink, {
          state: {
            candidate: startedCandidate,
            matchedFinalInterviewForm:
              matchedFinalInterviewForm,
            allowEditSubmitted: false,
            finalInterviewRetake:
              Boolean(
                newSubmission?.isRetake ||
                  newSubmission?.is_retake ||
                  Number(newAttemptNo) > 1,
              ),
            submissionId: newSubmissionId,
            attemptNo: newAttemptNo,
          },
        });
        return;
      }

      if (newSubmissionId) {
        const params = new URLSearchParams();

        params.set(
          "candidateId",
          startedCandidate.candidateId ||
            startedCandidate.candidate_id ||
            "",
        );
        params.set(
          "candidateApplicationId",
          startedCandidate.candidateApplicationId ||
            startedCandidate.candidate_application_id ||
            startedCandidate.applicationId ||
            "",
        );
        params.set("submissionId", newSubmissionId);
        params.set("templateFormId", startedTemplateFormId);
        params.set("formId", startedFormId);
        params.set("mode", "edit");
        params.set("continue", "1");

        if (startedPositionId) {
          params.set("positionId", startedPositionId);
        }

        if (startedPositionTitle) {
          params.set("positionTitle", startedPositionTitle);
        }

        if (newAttemptNo) {
          params.set("attempt", String(newAttemptNo));
        }

        navigate(
          `/recruitment/final-interview-form?${params.toString()}`,
          {
            state: {
              candidate: startedCandidate,
              matchedFinalInterviewForm:
                matchedFinalInterviewForm,
              allowEditSubmitted: false,
              submissionId: newSubmissionId,
              attemptNo: newAttemptNo,
            },
          },
        );
        return;
      }

      showStatusModal({
        type: "error",
        title: "Unable to Start Final Interview",
        message:
          "A new Final Interview attempt could not be created. Please try again.",
      });
    } catch (error) {
      showStatusModal({
        type: "error",
        title: "Unable to Start Final Interview",
        message: getApiErrorMessage(
          error,
          "Unable to start the Final Interview.",
        ),
      });
    } finally {
      setIsStartingInterview(false);
    }
  }

  async function handleRetakeFinalInterview() {
    if (isCreatingFinalInterviewRetake) return;

    const confirmed = window.confirm(
      "Create a new Final Interview attempt?\n\n" +
        "The previous interview scores, remarks, and Job Evaluation will remain available.",
    );

    if (!confirmed) return;

    const submittedForms = Array.isArray(
      activeCandidate.finalInterviewSubmittedForms,
    )
      ? activeCandidate.finalInterviewSubmittedForms
      : [];

    const latestSubmission = [...submittedForms].sort((a, b) => {
      const aTime = new Date(
        a.submittedAtIso ||
          a.completedAtIso ||
          a.createdAtIso ||
          a.submittedAt ||
          a.createdAt ||
          0,
      ).getTime();

      const bTime = new Date(
        b.submittedAtIso ||
          b.completedAtIso ||
          b.createdAtIso ||
          b.submittedAt ||
          b.createdAt ||
          0,
      ).getTime();

      return (
        (Number.isFinite(bTime) ? bTime : 0) -
        (Number.isFinite(aTime) ? aTime : 0)
      );
    })[0] || {};

    const candidateRecordId =
      activeCandidate.dbId ||
      activeCandidate.id ||
      activeCandidate.pipelineId ||
      activeCandidate.pipeline_id ||
      "";

    if (!candidateRecordId) {
      showStatusModal({
        type: "error",
        title: "Retake unavailable",
        message: "Candidate Pipeline record ID is missing.",
      });
      return;
    }

    try {
      setIsCreatingFinalInterviewRetake(true);

      const response = await api.post(
        `/api/candidate-pipeline/${encodeURIComponent(
          candidateRecordId,
        )}/final-interview/retake`,
        {
          candidateId: activeCandidate.candidateId || "",
          candidateApplicationId:
            activeCandidate.candidateApplicationId ||
            activeCandidate.id ||
            "",
          positionId:
            latestSubmission.positionId ||
            latestSubmission.position_id ||
            getCandidateAppliedPositionId(activeCandidate),
          formId:
            latestSubmission.formId ||
            latestSubmission.form_id ||
            activeCandidate.finalInterviewFormId ||
            activeCandidate.final_interview_form_id ||
            "",
          formName:
            latestSubmission.formName ||
            latestSubmission.form_name ||
            "Job Evaluation Form",
          remarks:
            "HR created a new Final Interview retake attempt.",
        },
        {
          withCredentials: true,
        },
      );

      const payload = response?.data || {};

      if (payload?.success === false) {
        throw new Error(
          payload?.message ||
            "Failed to create the Final Interview retake.",
        );
      }

      const savedFormLink =
        payload.savedFormLink ||
        payload.retake?.savedFormLink ||
        payload.data?.savedFormLink ||
        "";

      if (!savedFormLink) {
        throw new Error(
          "The retake was created, but no Job Evaluation link was returned.",
        );
      }

      navigate(savedFormLink, {
        state: {
          candidate: payload.candidate || payload.data || activeCandidate,
          allowEditSubmitted: false,
          finalInterviewRetake: true,
          attemptNo: payload.attemptNo || payload.retake?.attemptNo,
        },
      });
    } catch (error) {
      showStatusModal({
        type: "error",
        title: "Retake Final Interview failed",
        message:
          error?.response?.data?.message ||
          error?.message ||
          "Failed to create a new Final Interview attempt.",
      });
    } finally {
      setIsCreatingFinalInterviewRetake(false);
    }
  }

  const nhoScheduleSection = (
    <div className="rounded-[10px] border border-sibs-border bg-sibs-surface p-4">
      {isCandidateProcessRunning && (
        <div
          className="fixed inset-0 z-[24000] cursor-wait bg-transparent"
          aria-hidden="true"
        />
      )}
<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-sibs-navy">
            NHO Schedule
          </h3>

          <p className="mt-1 line-clamp-2 text-xs font-medium leading-5 text-sibs-tertiary-5">
            Review and manage the candidate’s new hire onboarding schedule.
          </p>
        </div>

        <span
          className={`w-fit shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${
            hasNhoSchedule
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-amber-200 bg-amber-50 text-amber-700"
          }`}
        >
          {nhoScheduleDetails.status}
        </span>
      </div>

      {hasNhoSchedule ? (
        <>
          <div className="mt-4 rounded-[10px] bg-white p-4">
            <DetailRow
              label="Start Date"
              value={displayValueOrNA(
                formatNhoScheduleDateDisplay(nhoScheduleDetails.startDate),
              )}
            />
            <DetailRow
              label="NHO Time"
              value={displayValueOrNA(
                nhoScheduleDetails.startTime
                  ? formatNhoScheduleTimeDisplay(nhoScheduleDetails.startTime)
                  : "",
              )}
            />
            <DetailRow label="Account" value={displayValueOrNA(nhoScheduleDetails.account)} />
            <DetailRow label="Trainer" value={displayValueOrNA(nhoScheduleDetails.trainer)} />
            <DetailRow
              label="Updated Shift Schedule"
              value={displayValueOrNA(nhoScheduleDetails.updatedShiftSchedule)}
            />
            <DetailRow
              label="Endorsement Status"
              value={displayValueOrNA(nhoScheduleDetails.endorsementStatus)}
            />
            <DetailRow label="Location" value={displayValueOrNA(nhoScheduleDetails.location)} />
          </div>

          {nhoScheduleDetails.remarks && (
            <div className="mt-4 rounded-[10px] border border-sibs-border bg-white p-4">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-sibs-navy">
                Remarks
              </p>
              <p className="mt-2 text-sm font-medium leading-6 text-sibs-muted">
                {nhoScheduleDetails.remarks}
              </p>
            </div>
          )}
        </>
      ) : (
        <div className="mt-4 rounded-[10px] border border-dashed border-sibs-border bg-white p-5 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[10px] bg-sibs-surface text-sibs-navy shadow-sm">
            <CalendarDays size={22} />
          </div>

          <p className="mt-3 text-sm font-bold text-sibs-navy">
            NHO schedule not set
          </p>

          <p className="mt-1 text-xs font-medium leading-5 text-sibs-muted">
            Set the candidate’s start date, trainer, and schedule details for
            onboarding.
          </p>
        </div>
      )}
    </div>
  );

  const isCsrFitSubmitted = Boolean(currentCsrFitResult) || progressSubmitted ||
    cleanText(activeCandidate.assessmentResult || activeCandidate.assessment_result).toLowerCase() === 'submitted';
  // Only show results after completion. The submitted server attempt is the
  // authoritative CSR-Fit signal; legacy records use Taken / Completed.
  const assessmentCompletionStatus = cleanText(
    activeCandidate.assessmentStatus || activeCandidate.assessment_status,
  ).toLowerCase();
  const assessmentCompletionResult = cleanText(
    activeCandidate.assessmentResult || activeCandidate.assessment_result,
  ).toLowerCase();
  const hasCompletedAssessment = isCsrFitSubmitted ||
    ['taken', 'completed', 'submitted'].includes(assessmentCompletionStatus) ||
    ['taken', 'completed', 'submitted'].includes(assessmentCompletionResult);
  const csrFitComposite = currentCsrFitResult?.score?.behavioralComposite;
  const assessmentSummaryScore = isCsrFitSubmitted && currentCsrFitResult
    ? (csrFitComposite == null ? 'Pending review' : `${Number(csrFitComposite).toFixed(2)}%`)
    : formatAssessmentScoreDisplay(
      activeCandidate.assessmentScore ?? activeCandidate.assessment_score,
    ) || EMPTY_DISPLAY_VALUE;
  const assessmentSummaryOutcome = isCsrFitSubmitted ? 'Submitted' : getAssessmentSummaryOutcome(activeCandidate);
  const assessmentTone = getStatusTone(assessmentSummaryOutcome);
  const interviewSummaryScore =
    activeCandidate.finalInterviewScore !== null &&
    activeCandidate.finalInterviewScore !== undefined &&
    activeCandidate.finalInterviewScore !== ""
      ? `${activeCandidate.finalInterviewScore}%`
      : activeCandidate.final_interview_score !== null &&
          activeCandidate.final_interview_score !== undefined &&
          activeCandidate.final_interview_score !== ""
        ? `${activeCandidate.final_interview_score}%`
        : EMPTY_DISPLAY_VALUE;
  const interviewSummaryResult =
    cleanText(
      activeCandidate.finalInterviewResult ||
        activeCandidate.final_interview_result,
    ) || EMPTY_DISPLAY_VALUE;
  const latestInterviewSubmission =
    getLatestFinalInterviewSubmission(activeCandidate) || {};
  const jobEvaluationScoreSummary = getTimelineFinalInterviewScoreSummary(
    {},
    activeCandidate,
  );
  const jobEvaluationSummaryScore =
    getJobEvaluationScoreDisplay(jobEvaluationScoreSummary) || EMPTY_DISPLAY_VALUE;
  const jobEvaluationSummaryLink = getJobEvaluationSummaryLink(
    activeCandidate,
    latestInterviewSubmission,
  );
  const jobEvaluationSummaryRemarks =
    getJobEvaluationRemarksDisplay(latestInterviewSubmission) || EMPTY_DISPLAY_VALUE;

  const recordFooter = (
    <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
      {!isInitialScreening && currentStage !== "Drop-off" && (
        <button
          type="button"
          onClick={() => onOpenDropOffModal?.(activeCandidate)}
          className="w-full sm:w-auto inline-flex h-8.5 2xl:h-10 items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 2xl:px-4 text-xs font-extrabold text-red-600 transition hover:bg-red-100 active:scale-[0.98]"
        >
          <UserX size={15} />
          Mark Drop-off
        </button>
      )}

      {isOnlineAssessment && (
        <CandidateModalSecondaryButton
          type="button"
          disabled={isResendingAssessmentEmail}
          onClick={handleResendAssessmentEmail}
        >
          {isResendingAssessmentEmail ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <Mail size={15} />
          )}
          {isResendingAssessmentEmail ? "Resending..." : "Resend Assessment Email"}
        </CandidateModalSecondaryButton>
      )}

      {isInterviewed && (
        <CandidateModalSecondaryButton
          type="button"
          disabled={isCreatingFinalInterviewRetake}
          onClick={handleRetakeFinalInterview}
        >
          {isCreatingFinalInterviewRetake ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <RefreshCcw size={15} />
          )}
          {isCreatingFinalInterviewRetake ? "Creating Retake..." : "Retake Final Interview"}
        </CandidateModalSecondaryButton>
      )}

      {forNHO && !candidateNhoRescheduleAwaitingApproval && canInternalRescheduleNhoAccess && (
        <CandidateModalSecondaryButton
          type="button"
          disabled={isReschedulingNho}
          onClick={handleNhoRescheduleClick}
        >
          {isReschedulingNho ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <CalendarDays size={15} />
          )}
          {isReschedulingNho ? "Rescheduling..." : "Reschedule NHO"}
        </CandidateModalSecondaryButton>
      )}

      {forNHO && (
        <CandidateModalSecondaryButton
          type="button"
          disabled={isResendingNhoEmail}
          onClick={handleResendNhoScheduleEmail}
        >
          {isResendingNhoEmail ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <Mail size={15} />
          )}
          {isResendingNhoEmail ? "Resending..." : "Resend NHO Email"}
        </CandidateModalSecondaryButton>
      )}

      {canProceedInitialScreening && (
        <CandidateModalPrimaryButton
          type="button"
          disabled={isProceedingInitialScreening}
          onClick={handleProceedInitialScreening}
          className="min-w-[180px]"
        >
          {isProceedingInitialScreening ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <ArrowRight size={15} />
          )}
          {isProceedingInitialScreening
            ? "Processing..."
            : activePrfStatus === "Not Matched"
              ? "Proceed"
              : "Advance to Online Assessment"}
        </CandidateModalPrimaryButton>
      )}

      {isOnlineAssessment && (
        <CandidateModalPrimaryButton type="button" onClick={handleOpenAssessmentModalClick}>
          <ClipboardCheck size={15} />
          Update Assessment
        </CandidateModalPrimaryButton>
      )}

      {isAssessmentFit && canScheduleInterview(activeCandidate) && (
        <CandidateModalPrimaryButton type="button" onClick={handleOpenInterviewSchedule}>
          <CalendarDays size={15} />
          Schedule Interview
        </CandidateModalPrimaryButton>
      )}

      {isInterviewScheduled &&
        (candidateHasSchedule || hasActiveFinalInterviewAttempt) &&
        canStartOrContinueInterview && (
          <CandidateModalPrimaryButton
            type="button"
            disabled={isStartingInterview}
            onClick={handleStartOrContinueInterview}
          >
            {isStartingInterview ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <CirclePlay size={15} />
            )}
            {isStartingInterview
              ? "Starting..."
              : isInterviewInProgress
                ? "Continue Interview"
                : "Start Interview"}
          </CandidateModalPrimaryButton>
        )}

      {isInterviewed && nextStage && (
        <CandidateModalPrimaryButton type="button" onClick={handleMoveToNextStage}>
          <ArrowRight size={15} />
          Move to {nextStage}
        </CandidateModalPrimaryButton>
      )}

      {isOffered &&
        isOfferApprovalRejected && (
          <CandidateModalPrimaryButton
            type="button"
            onClick={() =>
              onOpenMoveModal?.(
                activeCandidate,
                "Offered",
              )
            }
          >
            <RefreshCcw size={15} />
            Create New Offer
          </CandidateModalPrimaryButton>
        )}

      {isOffered &&
        !isOfferApprovalRejected && (
          <CandidateModalPrimaryButton
            type="button"
            onClick={handleGoToOffer}
          >
            <ArrowRight size={15} />
            Go to Offer
          </CandidateModalPrimaryButton>
        )}

      {isAccepted && !candidateNhoRescheduleAwaitingApproval && (
        <CandidateModalPrimaryButton
          type="button"
          disabled={isSchedulingNho}
          onClick={handleScheduleNhoClick}
        >
          {isSchedulingNho ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <CalendarDays size={15} />
          )}
          {isSchedulingNho ? "Scheduling..." : "Schedule NHO"}
        </CandidateModalPrimaryButton>
      )}

      {(forNHO || isIncompleteOnboarding) && (
        <CandidateModalPrimaryButton type="button" onClick={() => setShowNhoUploadModal(true)}>
          <UploadCloud size={15} />
          Manage Requirements
        </CandidateModalPrimaryButton>
      )}

      {isIncompleteOnboarding && majorNhoProgress.isComplete && !isOnboarding && (
        <CandidateModalPrimaryButton
          type="button"
          disabled={isSavingNhoFiles || isLoadingNhoFiles}
          onClick={handleMoveToOnboarding}
        >
          <ArrowRight size={15} />
          Move to Onboarding
        </CandidateModalPrimaryButton>
      )}
    </div>
  );

  if (!open || !candidate) return null;

  return (
    <>
      {ConfirmationDialog}
      <CandidatePipelineModalShell
        open={open}
        icon={BriefcaseBusiness}
        title="Candidate Pipeline Record"
        suspendFocusTrap={suspendFocusTrap}
        badge={currentStage}
        subtitle={
          <nav
            aria-label="Breadcrumb"
            className="flex min-w-0 items-center gap-1.5"
          >
            <span className="hidden sm:inline truncate">
              Candidate Pipeline
            </span>
            <span aria-hidden="true" className="hidden sm:inline shrink-0 text-white/40">
              /
            </span>
            <span
              aria-current="page"
              className="truncate font-semibold text-white/90"
            >
              Candidate Record
            </span>
          </nav>
        }
        onClose={onClose}
        closeDisabled={isCandidateProcessRunning}
        maxWidth="max-w-[1180px]"
        zIndex="z-[9999]"
        movementHistoryCandidate={activeCandidate}
        showMovementHistory
        onBeforeOpenMovementHistory={handleRefreshMovementHistory}
        footer={recordFooter}
      >
        <div className="space-y-3 2xl:space-y-4">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,0.7fr)]">
            <CandidateModalSummary
              candidate={activeCandidate}
              stage={currentStage}
              statusClass={getStageClass(currentStage)}
              compact
              showAssignment={false}
            />

            <section className="relative overflow-hidden rounded-[10px] border border-orange-200/60 bg-gradient-to-br from-sibs-cream-light to-sibs-cream-subtle p-4 shadow-[0_9px_24px_rgba(255,92,40,0.07)] sm:p-4.5">
              <div className="pointer-events-none absolute -right-8 -bottom-10 h-28 w-28 rounded-full bg-sibs-orange/[0.07]" />
              <div className="relative flex h-full items-center gap-3.5">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-orange-200/80 bg-white text-sibs-orange shadow-sm">
                  <ShieldCheck size={21} />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[9.5px] font-semibold text-sibs-muted 2xl:text-[10px]">
                      Current PRF Status
                    </p>
                    {isSuccessfulHeadcount ? (
                      <span className="rounded-full border border-emerald-100 bg-emerald-50 px-2 py-0.5 text-[7.5px] font-extrabold uppercase tracking-wide text-emerald-700">
                        Successful HC
                      </span>
                    ) : null}
                  </div>

                  <p
                    className={`mt-1 truncate text-xl font-black tracking-[-0.02em] 2xl:text-2xl ${
                      getStatusTone(activePrfStatus) === "red"
                        ? "text-red-600"
                        : getStatusTone(activePrfStatus) === "emerald"
                          ? "text-emerald-700"
                          : "text-sibs-orange"
                    }`}
                  >
                    {activePrfStatus || "Review"}
                  </p>

                  <p className="mt-1 text-[9.5px] font-semibold text-sibs-muted 2xl:text-[10px]">
                    Created on {compactCreatedDate ? formatCandidateDateOnly(compactCreatedDate) : EMPTY_DISPLAY_VALUE}
                  </p>
                </div>
              </div>
            </section>
          </div>

          <CandidateStageJourney currentStage={currentStage} />
          {hasAssessmentDetailAccess && (currentCsrFitResult || progressSubmitted ||
            (isOnlineAssessment || ['IN_PROGRESS', 'MODULE_TIME_EXPIRED', 'TIME_EXPIRED'].includes(csrFitProgress?.status)) &&
            !(hasCompletedAssessment && csrFitProgress?.status === 'NOT_INVITED')) && (
            <CsrFitProgressPanel progress={csrFitProgress} loading={csrFitProgressLoading} error={csrFitProgressError}>
              {currentCsrFitResult ? (
                <PublicCsrFitAssessmentResultModal key={`candidate-${currentCsrFitResult.attemptId}`} open={open}
                  data={currentCsrFitResult} candidateMode inline />
              ) : isCsrFitSubmitted ? (
                csrFitResultLoading ? <p role="status" className="flex items-center gap-2 text-xs text-sibs-muted"><Loader2 size={13} className="animate-spin"/>Loading submitted assessment results…</p>
                  : <p role="status" className="text-xs text-sibs-muted">{csrFitResultError || 'Submitted assessment results are not available yet. Results refresh automatically.'}</p>
              ) : null}
            </CsrFitProgressPanel>
          )}


          <CandidateModalSection
            icon={<UserCheck size={17} />}
            title="Candidate Information"
            subtitle="Master requisition and profile details."
            headerAction={
              <CandidateModalSecondaryButton
                type="button"
                onClick={() => setShowTalentPoolDetails((previous) => !previous)}
                className="!h-8 !rounded-[10px] !border-sibs-border !px-3 !text-[10px] !font-extrabold !text-sibs-navy hover:!border-sibs-orange/35 hover:!bg-sibs-cream-light hover:!text-sibs-orange"
              >
                <Eye size={14} />
                <span className="whitespace-nowrap">
                  {showTalentPoolDetails ? "Hide Full Profile" : "View Full Submitted Profile"}
                </span>
              </CandidateModalSecondaryButton>
            }
          >
            {isInitialScreening ? (
              <div className="mb-3 flex flex-col gap-2 rounded-[10px] border border-sibs-border bg-sibs-surface px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-[10px] font-bold text-sibs-muted">Lead PRF Action</span>
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="radiogroup"
                  aria-label="Lead PRF Action"
                >
                  {[
                    { value: "Matched", label: "Matched" },
                    { value: "Not Matched", label: "Unmatched" },
                  ].map((option) => {
                    const isChecked = activePrfStatus === option.value;
                    return (
                      <label
                        key={option.value}
                        className={`group inline-flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-2.5 text-[10px] font-semibold transition ${
                          isChecked
                            ? "border-sibs-orange bg-sibs-cream-light font-bold text-sibs-orange"
                            : "border-sibs-border bg-white text-sibs-muted hover:border-sibs-orange/40 hover:text-sibs-orange"
                        }`}
                      >
                        <input
                          type="radio"
                          name="leadPrfAction"
                          value={option.value}
                          checked={isChecked}
                          onChange={() => handleLocalPrfStatusUpdate(option.value)}
                          className="h-3 w-3 shrink-0 cursor-pointer border-sibs-border accent-sibs-orange"
                        />
                        <span className="whitespace-nowrap">{option.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  label: "Applied Role",
                  value: displayValueOrNA(activeCandidate.roleTitle || activeCandidate.roleAccount),
                  icon: BriefcaseBusiness,
                },
                {
                  label: "Target Account",
                  value: displayValueOrNA(activeCandidate.account),
                  icon: Building2,
                },
                {
                  label: "Email Address",
                  value: displayValueOrNA(activeCandidate.email),
                  icon: Mail,
                },
                {
                  label: "Candidate ID",
                  value: displayValueOrNA(activeCandidate.candidateId),
                  icon: IdCard,
                },
                {
                  label: "Contact Number",
                  value: displayValueOrNA(activeCandidate.phone || activeCandidate.contactNumber),
                  icon: Phone,
                },
                {
                  label: "Current Location",
                  value: displayValueOrNA(compactProfileSummary.currentLocation || activeCandidate.applyingLocation),
                  icon: MapPin,
                },
                {
                  label: "Source",
                  value: displayValueOrNA(activeCandidate.source || activeCandidate.metadata?.source),
                  icon: Database,
                },
                {
                  label: "PRF Status",
                  value: activePrfStatus || "Review",
                  icon: ClipboardCheck,
                  tone: "orange",
                },
                {
                  label: "Created Date",
                  value: compactCreatedDate ? formatCandidateDateOnly(compactCreatedDate) : EMPTY_DISPLAY_VALUE,
                  icon: CalendarDays,
                },
              ].map((item, index) => (
                <CandidateDetailItem
                  key={item.label}
                  icon={item.icon}
                  label={item.label}
                  value={item.value}
                  tone={item.tone}
                  className={`${
                    index % 3 !== 2 ? "lg:border-r lg:border-sibs-border lg:pr-4" : ""
                  } ${index % 3 !== 0 ? "lg:pl-4" : ""} border-b border-sibs-border last:border-b-0 lg:border-b-0`}
                />
              ))}
            </div>
          </CandidateModalSection>

          {showTalentPoolDetails && (
            <div className="sibs-page-card-in">
              <CandidateTalentPoolDetailsPanel candidate={activeCandidate} />
            </div>
          )}

          {hasAssessmentDetailAccess && hasCompletedAssessment && (
            <CandidateModalSection
              icon={<ClipboardCheck size={17} />}
              title="Assessment Summary"
              subtitle="Online assessment results and remarks."
              headerAction={
                assessmentSummaryOutcome ? (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[9.5px] font-extrabold tracking-wide uppercase ${
                      assessmentTone === "red"
                        ? "border-red-200 bg-red-50 text-red-700"
                        : assessmentTone === "emerald"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-orange-200 bg-orange-50 text-sibs-orange"
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {assessmentSummaryOutcome}
                  </span>
                ) : null
              }
            >
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(250px,0.85fr)_minmax(0,1.4fr)]">
                {/* Score Card — Emphasized just like the Matched card */}
                <div
                  className={`relative overflow-hidden rounded-[10px] border p-4 shadow-[0_9px_24px_rgba(0,0,0,0.035)] sm:p-4.5 ${
                    assessmentTone === "red"
                      ? "border-red-200/70 bg-gradient-to-br from-red-50/80 via-rose-50/40 to-orange-50/30"
                      : assessmentTone === "emerald"
                        ? "border-emerald-200/70 bg-gradient-to-br from-emerald-50/80 via-emerald-50/40 to-teal-50/30"
                        : "border-orange-200/60 bg-gradient-to-br from-sibs-cream-light to-sibs-cream-subtle"
                  }`}
                >
                  <div
                    className={`pointer-events-none absolute -right-8 -bottom-10 h-28 w-28 rounded-full ${
                      assessmentTone === "red"
                        ? "bg-red-500/[0.08]"
                        : assessmentTone === "emerald"
                          ? "bg-emerald-500/[0.08]"
                          : "bg-sibs-orange/[0.07]"
                    }`}
                  />
                  <div className="relative flex h-full items-center gap-3.5">
                    <span
                      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border bg-white shadow-sm ${
                        assessmentTone === "red"
                          ? "border-red-200/80 text-red-600"
                          : assessmentTone === "emerald"
                            ? "border-emerald-200/80 text-emerald-600"
                            : "border-orange-200/80 text-sibs-orange"
                      }`}
                    >
                      <Award size={21} />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[9.5px] font-semibold text-sibs-muted 2xl:text-[10px]">
                          {isCsrFitSubmitted ? 'Behavioral Score · Provisional' : 'Assessment Score'}
                        </p>
                        {assessmentSummaryOutcome ? (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[7.5px] font-extrabold uppercase tracking-wide ${
                              assessmentTone === "red"
                                ? "border-red-100 bg-red-50 text-red-700"
                                : assessmentTone === "emerald"
                                  ? "border-emerald-100 bg-emerald-50 text-emerald-700"
                                  : "border-orange-100 bg-orange-50 text-sibs-orange"
                            }`}
                          >
                            {assessmentSummaryOutcome}
                          </span>
                        ) : null}
                      </div>

                      <p
                        className={`mt-1 truncate text-xl font-black tracking-[-0.02em] 2xl:text-2xl ${
                          assessmentTone === "red"
                            ? "text-red-600"
                            : assessmentTone === "emerald"
                              ? "text-emerald-700"
                              : "text-sibs-orange"
                        }`}
                      >
                        {assessmentSummaryScore}
                      </p>

                      <p className="mt-1 text-[9.5px] font-semibold text-sibs-muted 2xl:text-[10px]">
                        {isCsrFitSubmitted ? 'CSR-Fit · Cognitive scoring pending' : getAssessmentSummaryTestType(activeCandidate)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Candidate Detail Items: Status and Remarks */}
                <div className="grid h-full grid-cols-1 items-center rounded-[10px] border border-sibs-border bg-gradient-to-r from-emerald-50/20 to-sky-50/20 px-3 py-2 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] sm:px-4 sm:py-0">
                  <div className="flex h-full min-w-0 items-center justify-start border-b border-sibs-border py-2 sm:border-b-0 sm:border-r sm:border-sibs-border sm:py-3 sm:pr-4 sm:justify-start">
                    <CandidateDetailItem
                      icon={CheckCircle2}
                      label="Status"
                      value={
                        activeCandidate.assessmentStatus ||
                        activeCandidate.assessment_status ||
                        (getAssessmentResult(activeCandidate) ? "Taken" : "Pending")
                      }
                      tone={getStatusTone(
                        activeCandidate.assessmentStatus ||
                          activeCandidate.assessment_status ||
                          (getAssessmentResult(activeCandidate) ? "Taken" : "Pending"),
                      )}
                      className="!py-0"
                    />
                  </div>


                  <div className="flex h-full min-w-0 items-center justify-start py-2 sm:py-3 sm:pl-4 sm:justify-start">
                    <CandidateDetailItem
                      icon={MessageSquareText}
                      label="Remarks"
                      className="!py-0"
                    >
                      <ExpandableCandidateRemark
                        value={displayValueOrNA(
                          activeCandidate.assessmentRemarks ||
                            activeCandidate.assessment_remarks,
                        )}
                      />
                    </CandidateDetailItem>
                  </div>
                </div>
              </div>
            </CandidateModalSection>
          )}

          {hasInterviewDetailAccess && (
            <CandidateModalSection
              icon={<Users size={17} />}
              title="Interview Summary"
              subtitle="Details of the final interview and evaluation."
            >
              {/* Full-width Metric Strip */}
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-sibs-border/80 bg-sibs-surface p-2.5 sm:px-3.5 sm:py-2.5">
                <div className="flex flex-wrap items-center gap-3.5 sm:gap-6">
                  {/* Final Interview Metric */}
                  <div className="flex items-center gap-2">
                    <span className="text-[9.5px] font-bold uppercase tracking-wider text-sibs-muted 2xl:text-[10px]">
                      Final Interview:
                    </span>
                    <span
                      className={`rounded-lg border px-2.5 py-0.5 text-[10px] font-black tabular-nums sm:text-xs ${getOutcomePillClass(
                        interviewSummaryResult,
                      )}`}
                    >
                      {interviewSummaryScore}
                    </span>
                    {interviewSummaryResult && (
                      <span className={getSummaryOutcomeTextClass(interviewSummaryResult)}>
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold sm:text-xs">
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {interviewSummaryResult}
                        </span>
                      </span>
                    )}
                  </div>

                  <span className="hidden h-3.5 w-px bg-sibs-border sm:block" />

                  {/* Job Evaluation Metric */}
                  <div className="flex items-center gap-2">
                    <span className="text-[9.5px] font-bold uppercase tracking-wider text-sibs-muted 2xl:text-[10px]">
                      Job Evaluation:
                    </span>
                    <span
                      className={`rounded-lg border px-2.5 py-0.5 text-[10px] font-black tabular-nums sm:text-xs ${
                        jobEvaluationSummaryScore !== EMPTY_DISPLAY_VALUE
                          ? "border-emerald-100 bg-emerald-50 text-emerald-700"
                          : "border-blue-100 bg-sky-50 text-sibs-navy"
                      }`}
                    >
                      {jobEvaluationSummaryScore}
                    </span>
                  </div>
                </div>

                {/* Status Indicator */}
                {getDisplayInterviewStatus(activeCandidate) !== EMPTY_DISPLAY_VALUE && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-sibs-muted">
                      Status:
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[8.5px] font-extrabold tracking-wide uppercase ${
                        getStatusTone(getDisplayInterviewStatus(activeCandidate)) === "emerald"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : getStatusTone(getDisplayInterviewStatus(activeCandidate)) === "amber"
                            ? "border-amber-200 bg-amber-50 text-amber-700"
                            : "border-blue-200 bg-sky-50 text-sibs-navy"
                      }`}
                    >
                      {getDisplayInterviewStatus(activeCandidate)}
                    </span>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                <CandidateDetailItem
                  icon={CalendarDays}
                  label="Date / Time"
                  value={displayValueOrNA(formatDateTime(activeCandidate.interviewDate))}
                  className="border-b border-sibs-border sm:border-r sm:border-sibs-border sm:pr-4 lg:border-b-0"
                />
                <CandidateDetailItem
                  icon={Users}
                  label="Interview Type"
                  value={displayValueOrNA(getDisplayInterviewType(activeCandidate))}
                  className="border-b border-sibs-border sm:pl-4 lg:border-r lg:border-sibs-border lg:pr-4 lg:border-b-0"
                />
                <CandidateDetailItem
                  icon={CheckCircle2}
                  label="Interview Status"
                  value={displayValueOrNA(getDisplayInterviewStatus(activeCandidate))}
                  tone={getStatusTone(getDisplayInterviewStatus(activeCandidate))}
                  className="border-b border-sibs-border sm:border-r sm:border-sibs-border sm:pr-4 lg:border-r-0 lg:border-b-0 lg:pl-4"
                />
              </div>

              <div className="mt-1 grid grid-cols-1 border-t border-sibs-border pt-1 sm:grid-cols-2 lg:grid-cols-4">
                <CandidateDetailItem
                  icon={Link2}
                  label="Interview Link"
                  className="border-b border-sibs-border sm:border-r sm:border-sibs-border sm:pr-4 lg:border-b-0"
                >
                  {displayValueOrNA(
                    normalizeOnlineInterviewLink(
                      activeCandidate.onlineInterviewLink ||
                        activeCandidate.online_interview_link,
                    ),
                  ) !== EMPTY_DISPLAY_VALUE ? (
                    <a
                      href={normalizeOnlineInterviewLink(
                        activeCandidate.onlineInterviewLink ||
                          activeCandidate.online_interview_link,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={normalizeOnlineInterviewLink(
                        activeCandidate.onlineInterviewLink ||
                          activeCandidate.online_interview_link,
                      )}
                      className="mt-1 block max-w-full truncate text-[11.5px] font-extrabold text-blue-600 underline 2xl:text-xs"
                    >
                      {normalizeOnlineInterviewLink(
                        activeCandidate.onlineInterviewLink ||
                          activeCandidate.online_interview_link,
                      )}
                    </a>
                  ) : (
                    <p className="mt-1 text-[11.5px] font-extrabold text-sibs-navy 2xl:text-xs">
                      {EMPTY_DISPLAY_VALUE}
                    </p>
                  )}
                </CandidateDetailItem>

                <CandidateDetailItem
                  icon={FileText}
                  label="Job Evaluation Link"
                  className="border-b border-sibs-border sm:pl-4 lg:border-r lg:border-sibs-border lg:pr-4 lg:border-b-0"
                >
                  {displayValueOrNA(jobEvaluationSummaryLink) !== EMPTY_DISPLAY_VALUE ? (
                    <button
                      type="button"
                      title={jobEvaluationSummaryLink}
                      onClick={() => window.open(jobEvaluationSummaryLink, "_blank", "noopener,noreferrer")}
                      className="mt-1 block max-w-full truncate text-left text-[11.5px] font-extrabold text-blue-600 underline 2xl:text-xs"
                    >
                      View Job Evaluation
                    </button>
                  ) : (
                    <p className="mt-1 text-[11.5px] font-extrabold text-sibs-navy 2xl:text-xs">
                      {EMPTY_DISPLAY_VALUE}
                    </p>
                  )}
                </CandidateDetailItem>

                <CandidateDetailItem
                  icon={MessageSquareText}
                  label="Interview Remarks"
                  className="border-b border-sibs-border sm:border-r sm:border-sibs-border sm:pr-4 lg:border-b-0 lg:pl-4"
                >
                  <p className="mt-1 whitespace-pre-line break-words text-[11.5px] font-semibold leading-5 text-sibs-navy 2xl:text-xs">
                    {activeCandidate.interviewNotes ||
                      activeCandidate.interviewerNotes ||
                      activeCandidate.interview_notes ||
                      EMPTY_DISPLAY_VALUE}
                  </p>
                </CandidateDetailItem>

                <CandidateDetailItem
                  icon={BarChart3}
                  label="Job Evaluation Remarks"
                  className="sm:pl-4"
                >
                  <p className="mt-1 whitespace-pre-line break-words text-[11.5px] font-semibold leading-5 text-sibs-navy 2xl:text-xs">
                    {jobEvaluationSummaryRemarks}
                  </p>
                </CandidateDetailItem>
              </div>

              {isInterviewScheduled && candidateHasSchedule && (
                <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-sibs-border pt-3">
                  {isInterviewRescheduled &&
                    canApproveInterviewRescheduleAccess && (
                      <CandidateModalPrimaryButton
                        type="button"
                        disabled={isApprovingInterviewReschedule}
                        onClick={handleApproveInterviewReschedule}
                      >
                        {isApprovingInterviewReschedule ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Check size={14} />
                        )}
                        <span>Approve Reschedule</span>
                      </CandidateModalPrimaryButton>
                    )}
                  <CandidateModalSecondaryButton type="button" onClick={handleOpenInterviewSchedule}>
                    <CalendarDays size={14} />
                    Update Schedule
                  </CandidateModalSecondaryButton>
                  <button
                    type="button"
                    onClick={() => onCancelInterview?.(activeCandidate)}
                    className="inline-flex h-8.5 2xl:h-10 items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3.5 2xl:px-4 text-xs font-extrabold text-red-600 transition hover:bg-red-100 active:scale-[0.98]"
                  >
                    Cancel Interview
                  </button>
                </div>
              )}
            </CandidateModalSection>
          )}

          {hasOfferDetailAccess && (
            <CandidateModalSection
              icon={<DollarSign size={17} />}
              title="Offer Summary"
              subtitle="Final assignment, compensation, approval, and candidate response."
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  {
                    label: "Final Role",
                    value: displayValueOrNA(activeCandidate.offerDetails?.roleTitle || activeCandidate.roleTitle),
                    icon: BriefcaseBusiness,
                  },
                  {
                    label: "Final Account",
                    value: displayValueOrNA(activeCandidate.offerDetails?.account || activeCandidate.account),
                    icon: Building2,
                  },
                  {
                    label: "Hiring Requirement / PRF",
                    value: displayValueOrNA(activeCandidate.offerDetails?.hiringRequirementId || activeCandidate.hiringRequirementId),
                    icon: IdCard,
                  },
                  {
                    label: "Basic Daily Rate",
                    value: formatCurrency(currentOfferBasicDailyRate),
                    icon: DollarSign,
                  },
                  {
                    label: "Daily De Minimis",
                    value: formatCurrency(currentOfferDailyDeMinimis),
                    icon: DollarSign,
                  },
                  {
                    label: "Total Daily Rate",
                    value: formatCurrency(currentOfferBasicDailyRate + currentOfferDailyDeMinimis),
                    icon: DollarSign,
                    tone: "orange",
                  },
                  {
                    label: "Approval Status",
                    value: activeCandidate.offerApprovalStatus || getOfferApprovalSummary(activeCandidate) || "For Review",
                    icon: ShieldCheck,
                    tone: getStatusTone(activeCandidate.offerApprovalStatus || getOfferApprovalSummary(activeCandidate) || "For Review"),
                  },
                  {
                    label: "Candidate Response",
                    value: activeCandidate.offerDecision || activeCandidate.offer_decision || "Pending",
                    icon: CheckCircle2,
                    tone: getStatusTone(activeCandidate.offerDecision || activeCandidate.offer_decision || "Pending"),
                  },
                  {
                    label: "Start Date",
                    value: formatCandidateDateOnly(
                      activeCandidate.offerDetails?.startDate ||
                        activeCandidate.offerStartDate ||
                        activeCandidate.offer_start_date,
                    ),
                    icon: CalendarDays,
                  },
                ].map((item, index) => (
                  <CandidateDetailItem
                    key={item.label}
                    icon={item.icon}
                    label={item.label}
                    value={item.value}
                    tone={item.tone}
                    className={`${
                      index % 3 !== 2 ? "lg:border-r lg:border-sibs-border lg:pr-4" : ""
                    } ${index % 3 !== 0 ? "lg:pl-4" : ""} border-b border-sibs-border last:border-b-0 lg:border-b-0`}
                  />
                ))}
              </div>

              {candidateOfferVersions.length > 0 && (
                <div className="mt-2.5 rounded-[10px] border border-sibs-border bg-white p-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[9.5px] 2xl:text-[10px] font-extrabold uppercase tracking-wide text-sibs-navy">
                      Offer Versions
                    </p>
                    {isLoadingOfferVersions && <Loader2 size={13} className="animate-spin text-sibs-muted" />}
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {candidateOfferVersions.map((version) => {
                      const versionNumber = getOfferVersionNumber(version);
                      const filename =
                        getOfferVersionPdfFilename(version) ||
                        `Employment Offer Version ${versionNumber || ""}.pdf`;
                      const canOpen =
                        versionNumber > 0 && isOfferVersionPdfAvailable(version) && candidateNhoUploadId;

                      return (
                        <div
                          key={version.id || version.offerVersionId || versionNumber || filename}
                          className="flex flex-col gap-1.5 rounded-[10px] border border-sibs-border px-2.5 py-1.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[11px] 2xl:text-xs font-extrabold text-sibs-navy">{filename}</p>
                            <p className="mt-0.5 text-[9.5px] font-semibold text-sibs-muted">
                              Version {versionNumber || EMPTY_DISPLAY_VALUE}
                            </p>
                          </div>
                          {canOpen && (
                            <CandidateModalSecondaryButton
                              type="button"
                              onClick={() =>
                                setEmploymentOfferPreview({
                                  open: true,
                                  filename,
                                  requestUrl: `/api/candidate-pipeline/${encodeURIComponent(
                                    candidateNhoUploadId,
                                  )}/offer-versions/${encodeURIComponent(versionNumber)}/pdf`,
                                })
                              }
                              className="shrink-0 !h-7 2xl:!h-7.5 !text-[11px] !border-sibs-orange/35 !text-sibs-orange hover:!bg-sibs-cream-light"
                            >
                              <Eye size={13} className="text-sibs-orange" />
                              Open PDF
                            </CandidateModalSecondaryButton>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {isOffered && (
                <div className="mt-2.5 flex flex-wrap justify-end gap-2">
                  {isOfferApproved(activeCandidate) && !activeCandidate.offerEmailSent && (
                    <CandidateModalSecondaryButton
                      type="button"
                      onClick={() => onSendOfferEmail?.(activeCandidate)}
                    >
                      <Mail size={14} />
                      Send Offer Email
                    </CandidateModalSecondaryButton>
                  )}

                  {isOfferApproved(activeCandidate) && (
                    <CandidateModalSecondaryButton
                      type="button"
                      onClick={() =>
                        window.open(
                          buildOfferContractLink(activeCandidate),
                          "_blank",
                          "noopener,noreferrer",
                        )
                      }
                    >
                      <Eye size={14} />
                      Open Candidate Offer Link
                    </CandidateModalSecondaryButton>
                  )}

                  {isOfferNegotiationRequested && !isRevisedOfferPendingApproval && (
                    <CandidateModalSecondaryButton
                      type="button"
                      onClick={() => setShowRevisedOfferModal(true)}
                    >
                      <RefreshCcw size={14} />
                      Create Revised Offer
                    </CandidateModalSecondaryButton>
                  )}
                </div>
              )}

              {activeCandidate.offerEmailSent && !hasFinalOfferDecision && !isOfferNegotiationRequested && (
                <div className="mt-2.5 flex flex-col gap-3 rounded-[10px] border border-sibs-border bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-[9.5px] 2xl:text-[10px] font-extrabold uppercase tracking-wide text-sibs-navy">
                      Manual Candidate Response
                    </p>
                    <p className="mt-0.5 text-[10px] font-semibold leading-relaxed text-sibs-muted">
                      Use only when the candidate cannot access the email response link.
                    </p>
                  </div>

                  <ManualCandidateResponseDropdown
                    candidate={activeCandidate}
                    options={offerDecisionOptions}
                    onDecision={onOfferDecision}
                  />
                </div>
              )}
            </CandidateModalSection>
          )}

          {hasNhoDetailAccess && (
            <CandidateModalSection
              icon={<UploadCloud size={15} />}
              title="Pre-Employment Requirements"
            >
              <div className="grid grid-cols-1 gap-x-4 gap-y-2 px-0.5 py-1 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-[9px] sm:text-[9.5px] 2xl:text-[10px] font-extrabold uppercase tracking-wide text-sibs-muted">
                    Major Requirements
                  </p>
                  <p className="mt-0.5 text-[11px] 2xl:text-xs font-extrabold text-sibs-navy">
                    {majorNhoProgress.completed} / {majorNhoProgress.total} ({majorNhoProgress.percent}%)
                  </p>
                </div>
                <div>
                  <p className="text-[9px] sm:text-[9.5px] 2xl:text-[10px] font-extrabold uppercase tracking-wide text-sibs-muted">
                    Overall Requirements
                  </p>
                  <p className="mt-0.5 text-[11px] 2xl:text-xs font-extrabold text-sibs-navy">
                    {totalNhoProgress.completed} / {totalNhoProgress.total} ({totalNhoProgress.percent}%)
                  </p>
                </div>
                <div>
                  <p className="text-[9px] sm:text-[9.5px] 2xl:text-[10px] font-extrabold uppercase tracking-wide text-sibs-muted">
                    NHO Schedule
                  </p>
                  <p className="mt-0.5 text-[11px] 2xl:text-xs font-extrabold text-sibs-navy">
                    {candidateNhoRescheduleAwaitingApproval
                      ? `Requested: ${candidateNhoProposedDateDisplay} (Pending approval)`
                      : nhoScheduleDetails.responseStatus.toLowerCase() === "pending"
                        ? `Proposed: ${candidateNhoProposedDateDisplay} (Awaiting candidate response)`
                        : hasNhoSchedule
                          ? formatNhoScheduleSummaryDisplay(
                              nhoScheduleDetails.startDate,
                              nhoScheduleDetails.startTime,
                            )
                          : "Not Scheduled"}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] sm:text-[9.5px] 2xl:text-[10px] font-extrabold uppercase tracking-wide text-sibs-muted">
                    Routing
                  </p>
                  <p className="mt-0.5 text-[11px] 2xl:text-xs font-extrabold text-sibs-navy">{currentStage}</p>
                </div>
              </div>

              {candidateNhoRescheduleAwaitingApproval && (
                <div className="mt-3 rounded-[10px] border border-amber-200 bg-amber-50 p-3 sm:p-4">
                  {canReviewCandidateNhoRequest && (
                    <DecemberEmploymentStartPicker
                      nhoDate={nhoScheduleDetails.startDate}
                      value={nhoApprovalManualDate}
                      onChange={(date) => setNhoApprovalManualSelection({ key: nhoApprovalManualKey, date })}
                      disabled={isAcceptingNhoReschedule || isReschedulingNho}
                    />
                  )}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-amber-900">
                        Candidate NHO Negotiation — Pending Decision
                      </p>
                      <p className="mt-1 text-sm font-bold text-sibs-navy">
                        Requested: {candidateNhoProposedDateDisplay}
                      </p>
                      {nhoScheduleDetails.originalDate && (
                        <p className="mt-1 text-xs text-amber-800">
                          Original: {formatNhoScheduleSummaryDisplay(
                            nhoScheduleDetails.originalDate,
                            nhoScheduleDetails.originalTime,
                          )}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-amber-800">
                        Accept the applicant's requested date or negotiate another NHO date.
                      </p>
                    </div>
                    {canReviewCandidateNhoRequest && (
                      <div className="flex shrink-0 flex-wrap gap-2">
                        <CandidateModalSecondaryButton
                          type="button"
                          disabled={isReschedulingNho || isAcceptingNhoReschedule}
                          onClick={handleNhoRescheduleClick}
                        >
                          <CalendarDays size={15} />
                          Negotiate Date
                        </CandidateModalSecondaryButton>
                        <CandidateModalPrimaryButton
                          type="button"
                          disabled={isAcceptingNhoReschedule || isReschedulingNho}
                          onClick={handleAcceptNhoReschedule}
                        >
                          {isAcceptingNhoReschedule ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : (
                            <Check size={15} />
                          )}
                          {isAcceptingNhoReschedule ? "Accepting..." : "Accept Requested Date"}
                        </CandidateModalPrimaryButton>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-2.5">
                <div className="mb-1 flex items-center justify-between text-[9.5px] font-extrabold text-sibs-muted">
                  <span>Major completion</span>
                  <span>{majorNhoProgress.percent}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-sibs-surface">
                  <div
                    className="h-full rounded-full bg-sibs-navy transition-all"
                    style={{ width: `${majorNhoProgress.percent}%` }}
                  />
                </div>
              </div>
            </CandidateModalSection>
          )}

        </div>
      </CandidatePipelineModalShell>

      <NhoUploadModal
        open={showNhoUploadModal}
        onClose={() => setShowNhoUploadModal(false)}
        onDeleteResult={({ type = "success", title = "File Deleted", message = "" } = {}) => {
          showStatusModal({ type, title, message, deleteFileResult: true });
        }}
        candidateId={candidateNhoUploadId}
        candidatePublicId={candidateNhoUploadIdentity.candidateId || activeCandidate.candidateId || activeCandidate.candidate_id || ""}
        candidateName={activeCandidate.name || "Candidate"}
        candidateEmail={activeCandidate.email || ""}
        initialFiles={candidateFiles}
        stayOnNhoPage={stayOnNhoPage}
        currentFile={selectedNhoFile || candidateFiles[0] || null}
        previousEmploymentEnabled
        onFilesChanged={({ files: remainingFiles = [], candidate, routedStage } = {}) => {
          if (candidateUploadKey) {
            setCandidateFilesById((previous) => ({
              ...previous,
              [candidateUploadKey]: remainingFiles,
            }));
          }
          if (candidate && typeof candidate === "object") {
            syncCandidateAfterAction(candidate, {
              files: remainingFiles,
              routedStage,
            });
          }
        }}
        onSave={(payload = {}) => {
          const savedFiles = Array.isArray(payload.files) ? payload.files : candidateFiles;
          const saveResultAction = getNhoSaveResultAction({
            uploadedFileCount: savedFiles.length,
            majorProgress: payload.majorProgress || {},
            routedStage: payload.routedStage || "",
          });

          if (candidateUploadKey) {
            setCandidateFilesById((previous) => ({
              ...previous,
              [candidateUploadKey]: savedFiles,
            }));
          }

          if (payload.candidate && typeof payload.candidate === "object") {
            syncCandidateAfterAction(payload.candidate, {
              files: savedFiles,
              routedStage: payload.routedStage,
            });
          }

          setShowNhoUploadModal(false);

          // NHO Management includes incomplete candidates. Keep the user
          // on this page and let its close handler refresh the live cohort.
          if (stayOnNhoPage) {
            showStatusModal({
              nhoSaveResult: true,
              type: "success",
              title: "Requirements Saved",
              message:
                saveResultAction.kind === "complete"
                  ? "The requirement files were saved successfully. All four major requirements are submitted. The candidate remains in NHO Management for review and the next authorized action."
                  : "The requirement files were saved successfully. The candidate remains in NHO Management. Any missing requirements can be completed later.",
              closeParentOnClose: true,
            });
            return;
          }

          if (saveResultAction.navigateToIncompleteRequirements) {
            showStatusModal({
              nhoSaveResult: true,
              type: "success",
              title: "Requirements Saved",
              message:
                "The requirement files were saved successfully. This candidate is now under Incomplete Requirements.",
              closeParentOnClose: true,
              afterClose: () =>
                navigate(
                  "/recruitment/talent-pool?tab=incomplete-requirements",
                ),
            });
            return;
          }

          if (saveResultAction.kind === "for-nho") {
            showStatusModal({
              nhoSaveResult: true,
              type: "success",
              title: "Requirements Saved",
              message:
                "No requirement files are uploaded. This candidate remains under For NHO.",
              closeParentOnClose:
                saveResultAction.closeCandidatePipelineOnSuccess,
            });
            return;
          }

          if (saveResultAction.kind === "complete") {
            showStatusModal({
              nhoSaveResult: true,
              type: "success",
              title: "Requirements Saved",
              message:
                "All 4 major requirements are complete. Open Talent Pool and click Move to Onboarding when ready.",
            });
            return;
          }

          showStatusModal({
            nhoSaveResult: true,
            type: "success",
            title: "Requirements Saved",
            message: "The requirement files were saved successfully.",
          });
        }}
        onSaveError={(message) => {
          showStatusModal({
            nhoSaveResult: true,
            type: "error",
            title: "Save Failed",
            message: message || "Unable to save the requirement files.",
          });
        }}
      />

      <EmploymentOfferPdfPreviewModal
        open={employmentOfferPreview.open}
        filename={employmentOfferPreview.filename}
        requestUrl={employmentOfferPreview.requestUrl}
        onClose={() =>
          setEmploymentOfferPreview({
            open: false,
            filename: "",
            requestUrl: "",
          })
        }
      />

      <RevisedOfferModal
        open={showRevisedOfferModal}
        candidate={activeCandidate}
        currentBasicDailyRate={currentOfferBasicDailyRate}
        currentDailyDeMinimis={currentOfferDailyDeMinimis}
        isSubmitting={isSubmittingRevisedOffer}
        onClose={() => {
          if (!isSubmittingRevisedOffer) {
            setShowRevisedOfferModal(false);
          }
        }}
        onSubmit={handleSubmitRevisedOffer}
      />

      <NhoScheduleModal
        open={showNhoScheduleModal}
        candidate={activeCandidate}
        value={nhoScheduleDate}
        timeValue={nhoScheduleTime}
        isSaving={isSchedulingNho}
        onChange={(date) => { setNhoScheduleDate(date); setNhoManualStartDate(""); }}
        employmentStartValue={nhoManualStartDate}
        onEmploymentStartChange={setNhoManualStartDate}
        onTimeChange={setNhoScheduleTime}
        onClose={() => {
          if (!isSchedulingNho) {
            setShowNhoScheduleModal(false);
          }
        }}
        onSubmit={handleConfirmScheduleNho}
      />

      <NhoInternalRescheduleModal
        open={showNhoRescheduleModal}
        candidate={activeCandidate}
        currentValue={nhoScheduleDetails.startDate}
        currentTime={nhoScheduleDetails.startTime}
        value={nhoRescheduleDate}
        timeValue={nhoRescheduleTime}
        isSaving={isReschedulingNho}
        onChange={(date) => { setNhoRescheduleDate(date); setNhoRescheduleManualStartDate(""); }}
        employmentStartValue={nhoRescheduleManualStartDate}
        onEmploymentStartChange={setNhoRescheduleManualStartDate}
        onTimeChange={setNhoRescheduleTime}
        onClose={() => {
          if (!isReschedulingNho) {
            setShowNhoRescheduleModal(false);
          }
        }}
        onSubmit={handleConfirmNhoReschedule}
      />

      <UpdateAssessmentModal
        open={showAssessmentModal}
        candidate={activeCandidate}
        candidateId={candidateNhoUploadId}
        onClose={() => setShowAssessmentModal(false)}
        onSaved={handleAssessmentSaved}
        confirmAction={confirmAction}
      />

      <AssessmentEmailFormatModal
        open={showAssessmentEmailModal}
        candidate={activeCandidate}
        form={assessmentEmailForm}
        isSending={isSendingAssessmentEmail}
        onChange={setAssessmentEmailForm}
        onClose={() => {
          if (!isSendingAssessmentEmail) {
            setShowAssessmentEmailModal(false);
          }
        }}
        onSend={handleConfirmSendAssessmentEmail}
      />

      <StatusModal
        open={deleteFileConfirmation.open}
        type="confirm"
        title="Delete File?"
        subtitle="Pre-Employment Requirements"
        message={`This will permanently remove ${getCandidatePipelineDeleteFileDisplay(
          deleteFileConfirmation.file || {},
        )} from the Candidate Pipeline server folder. This action cannot be undone.`}
        notice="Deleting a file permanently removes it from the candidate's server folder. Review the selected file before continuing."
        confirmLabel="Delete Permanently"
        cancelLabel="Cancel"
        confirmTone="brand"
        variant="center"
        design="panel"
        onConfirm={confirmRequirementFileDelete}
        onCancel={cancelRequirementFileDelete}
        lockScroll={false}
      />

      <StatusModal
        open={statusModal.open}
        type={statusModal.type}
        title={statusModal.title}
        subtitle={
          statusModal.deleteFileResult || statusModal.nhoSaveResult
            ? "Pre-Employment Requirements"
            : undefined
        }
        message={statusModal.message}
        variant="center"
        design={
          statusModal.deleteFileResult || statusModal.nhoSaveResult
            ? "panel"
            : "default"
        }
        onClose={closeStatusModal}
        lockScroll={false}
      />
    </>
  );
};

export default CandidatePipelineModal;

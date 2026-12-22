import React, { Suspense, lazy } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import NotFound from "@/pages/NotFound";
import LoginPage from "./pages/login/LoginPage";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import PageFallback from "@/components/ui/PageFallback";
import { PublicRouteFallback } from "@/components/ui";
import { useUser } from "./services/context/UserContext";
import {
  cleanRole,
  getDefaultDashboardPath,
  getRawAdminAccess,
} from "./config/accessControl";
import {
  isPublicApplicationHostname,
  isPublicOrExternalRoute,
} from "./config/publicRoutes";

import { loadRouteWithRecovery } from "./lib/utils/routeChunkRecovery.js";

const lazyWithRetry = (componentImport) => lazy(() => loadRouteWithRecovery(componentImport));

// Dashboards
const AdminDashboardPage = lazyWithRetry(() => import("./pages/dashboard/HrAdmin/AdminDashboardPage"));
const EmployeeDashboardPage = lazyWithRetry(() => import("./pages/dashboard/EmployeeDashboardPage"));
const FinanceDashboardPage = lazyWithRetry(() => import("./pages/dashboard/FinanceDashboard/FinanceDashboardPage"));
const OMDashboardPage = lazyWithRetry(() => import("./pages/dashboard/OMDashboard/OMDashboardPage"));
const WFMDashboardPage = lazyWithRetry(() => import("./pages/dashboard/WFMDashboard/WFMDashboardPage"));
const SOMDashboardPage = lazyWithRetry(() => import("./pages/dashboard/SOMDashboard/SOMDashboardPage"));
const SuperAdminDashboardPage = lazyWithRetry(() => import("./pages/dashboard/SuperAdmin/SuperAdminDashboardPage"));
const TADashboardPage = lazyWithRetry(() => import("./pages/dashboard/TADashboard/TADashboardPage"));

// Employees
const EmployeeDataPage = lazyWithRetry(() => import("./pages/employee/EmployeeDataPage"));
const EmployeesPage = lazyWithRetry(() => import("./pages/employee/EmployeesPage"));
const ProfileUserPage = lazyWithRetry(() => import("./pages/profile/UserProfilePage"));

// Core HR & Operations
const AttendancePage = lazyWithRetry(() => import("./pages/attendance/AttendancePage"));
const LeavesPage = lazyWithRetry(() => import("./pages/leaves/LeavesPage"));
const HelpdeskSupportPage = lazyWithRetry(() => import("./pages/helpdesk/HelpdeskSupportPage"));
const ResignationManagementPage = lazyWithRetry(() => import("./pages/resignation-management/ResignationManagementPage"));
const ResigneePage = lazyWithRetry(() => import("./pages/resignee/ResigneePage"));
const RequisitionsPage = lazyWithRetry(() => import("./pages/requisitions/RequisitionPage"));
const SchedulePage = lazyWithRetry(() => import("./pages/schedule/SchedulePage"));
const KronosDatasPage = lazyWithRetry(() => import("./pages/kronos-datas/KronosDatasPage"));
const ApprovalRequest = lazyWithRetry(() => import("./pages/communication/ApprovalRequest"));
const EmailLogsPage = lazyWithRetry(() => import("./pages/communication/EmailLogsPage"));

// Recruitment
const HiringNeedsPage = lazyWithRetry(() => import("./pages/recruitment/HiringNeedsPage"));
const JobDescriptionPage = lazyWithRetry(() => import("./pages/recruitment/JobDescriptionPage"));
const JobDescriptionViewPage = lazyWithRetry(() => import("./pages/recruitment/JobDescriptionViewPage"));
const WorkforceHiringPlanPage = lazyWithRetry(() => import("./pages/recruitment/WorkforceHiringPlanPage"));
const WorkforceHiringOverviewPage = lazyWithRetry(() => import("./pages/recruitment/WorkforceHiringOverviewPage"));
const TalentPoolPage = lazyWithRetry(() => import("./pages/recruitment/talent-pool/TalentPoolPage"));
const TalentPoolApplyPage = lazyWithRetry(() => import("./pages/recruitment/talent-pool/PublicTalentPoolApplicationPage"));
const CandidatePipelinePage = lazyWithRetry(() => import("./pages/recruitment/CandidatePipelinePage"));
const TaHiringTrackersPage = lazyWithRetry(() => import("./pages/recruitment/TaHiringTrackersPage"));
const PublicInterviewDateSelectionPage = lazyWithRetry(() => import("./pages/recruitment/candidate-pipeline/PublicInterviewDateSelectionPage"));
const OffersPage = lazyWithRetry(() => import("./pages/recruitment/OffersPage"));
const EmploymentOfferDocumentPage = lazyWithRetry(() => import("./pages/recruitment/EmploymentOfferDocumentPage"));
const PublicOfferResponsePage = lazyWithRetry(() => import("./pages/recruitment/PublicOfferResponsePage"));
const PublicNhoScheduleResponsePage = lazyWithRetry(() => import("./pages/recruitment/PublicNhoScheduleResponsePage"));
const OnboardingPage = lazyWithRetry(() => import("./pages/recruitment/OnboardingPage"));
const IdCreationTrackerPage = lazyWithRetry(() => import("./pages/recruitment/IdCreationTrackerPage"));
const CandidateExperiencePage = lazyWithRetry(() => import("./pages/recruitment/candidateExperience/CandidateExperiencePage"));
const CandidateExperienceSurveyPage = lazyWithRetry(() => import("./pages/recruitment/candidateExperience/public/CandidateExperienceSurveyPage"));
const SourcingAnalyticsPage = lazyWithRetry(() => import("./pages/recruitment/SourcingAnalyticsPage"));
const ActionItemsPage = lazyWithRetry(() => import("./pages/recruitment/ActionItemsPage"));
const WeeklyReportsPage = lazyWithRetry(() => import("./pages/recruitment/WeeklyReportsPage"));
const AttritionReportsPage = lazyWithRetry(() => import("./pages/recruitment/AttritionReportsPage"));
const AvailablePositionsPage = lazyWithRetry(() => import("./pages/recruitment/AvailablePositionsPage"));
const ApplicantLeadsPage = lazyWithRetry(() => import("./pages/recruitment/ApplicantLeadsPage"));
const PublicJobDescriptionPage = lazyWithRetry(() => import("./pages/recruitment/talent-pool/PublicJobDescriptionPage"));
const FinalInterviewForms = lazyWithRetry(() => import("./components/recruitment/forms/FinalInterviewForms"));
const CsrFitAssessmentPage = lazyWithRetry(() => import("./pages/recruitment/CsrFitAssessmentPage.jsx"));
const PublicCsrFitRegistrationPage = lazyWithRetry(() => import("./pages/recruitment/PublicCsrFitRegistrationPage.jsx"));
const PublicCefrAssessmentPage = lazyWithRetry(() => import("./pages/recruitment/PublicCefrAssessmentPage.jsx"));
const PublicCsrFitAssessmentPage = lazyWithRetry(() => import("./pages/recruitment/PublicCsrFitAssessmentPage.jsx"));
const PublicAssessmentApplicantsPage = lazyWithRetry(() => import("./pages/recruitment/PublicAssessmentApplicantsPage.jsx"));

// Settings
const RecruitmentSettingsPage = lazyWithRetry(() => import("./pages/Settings/RecruitmentSettingsPage"));
const UserSettingsPage = lazyWithRetry(() => import("./pages/Settings/UserSettingsPage"));
const LegacyRecruitmentSettingsAdapter = lazyWithRetry(() => import("./pages/Settings/LegacyRecruitmentSettingsAdapter"));

// New Integrated Modules
const PublicApplicantPortalPage = lazyWithRetry(() => import("./pages/public/PublicApplicantPortalPage"));
const NewHireOrientationPage = lazyWithRetry(() => import("./pages/recruitment/NewHireOrientationPage"));
const QDSDashboardPage = lazyWithRetry(() => import("./pages/dashboard/QDSDashboard/QDSDashboardPage"));
const ESEPCoachingPage = lazyWithRetry(() => import("./pages/recruitment/ESEPCoachingPage"));
const TrainerMonitoringPage = lazyWithRetry(() => import("./pages/recruitment/TrainerMonitoringPage"));
const TraineeLearningPage = lazyWithRetry(() => import("./pages/learning/TraineeLearningPage"));

const InsightsPage = lazyWithRetry(() => import("./pages/insights/InsightsPage"));

// Administration
const DepartmentsPage = lazyWithRetry(() => import("./pages/administration/DepartmentsPage"));
const HrMasterFolderPage = lazyWithRetry(() => import("./pages/administration/HrMasterFolderPage"));
const EmployeeCoeRequestTrackerPage = lazyWithRetry(() => import("./pages/employee/EmployeeCoeRequestTrackerPage"));
const LockersTrackerPage = lazyWithRetry(() => import("./pages/employee/LockersTrackerPage"));
const Bir2316FolderPage = lazyWithRetry(() => import("./pages/employee/Bir2316FolderPage"));
const StatutoryBacklogsPage = lazyWithRetry(() => import("./pages/employee/StatutoryBacklogsPage"));
const BirOrusReferenceGuidePage = lazyWithRetry(() => import("./pages/employee/BirOrusReferenceGuidePage"));
const HrisCredentialsFormatPage = lazyWithRetry(() => import("./pages/employee/HrisCredentialsFormatPage"));
const BlueBoxTrackerPage = lazyWithRetry(() => import("./pages/employee/BlueBoxTrackerPage"));
const FrontDeskFilesPage = lazyWithRetry(() => import("./pages/employee/FrontDeskFilesPage"));
const ContractProgressionUpdatesPage = lazyWithRetry(() => import("./pages/employee/ContractProgressionUpdatesPage"));
const ContractsNosaFilesPage = lazyWithRetry(() => import("./pages/employee/ContractsNosaFilesPage"));
const OffboardingTrackerPage = lazyWithRetry(() => import("./pages/employee/OffboardingTrackerPage"));
const OffboardingFilesPage = lazyWithRetry(() => import("./pages/employee/OffboardingFilesPage"));
const ExitInterviewResponsesPage = lazyWithRetry(() => import("./pages/employee/ExitInterviewResponsesPage"));
const EmployeeRetentionProgramPage = lazyWithRetry(() => import("./pages/employee/EmployeeRetentionProgramPage"));
const ErViolationTrackerPage = lazyWithRetry(() => import("./pages/employee/ErViolationTrackerPage"));
const ForcedLeaveTrackerPage = lazyWithRetry(() => import("./pages/employee/ForcedLeaveTrackerPage"));
const OfficeLocationsPage = lazyWithRetry(() => import("./pages/administration/OfficeLocationsPage"));

// The assessment portal has a separate root and session provider.  A full
// document navigation is required when leaving the legacy HRIS shell.
function PublicAssessmentPortalRedirect() {
  React.useEffect(() => { window.location.replace('/assessment-admin/public-assessment'); }, []);
  return <div className="p-6 text-sm text-sibs-secondary">Opening the Public Assessment administration portal…</div>;
}

function PrivateRoute({ children }) {
  return <ProtectedRoute>{children}</ProtectedRoute>;
}

// Keep old Operations Manager links working for Team Leader sessions.
function OperationsDashboardRoute() {
  const { user } = useUser();
  if (getRawAdminAccess(user) === 8) {
    return <Navigate to="/dashboard/team-leader" replace />;
  }
  return <OMDashboardPage key="operations-manager-dashboard" />;
}

function DashboardRedirect() {
  const { user } = useUser();
  const targetPath = getDefaultDashboardPath(user);
  return <Navigate to={targetPath} replace />;
}

function SettingsRedirect() {
  const { user } = useUser();
  const rawAccess = getRawAdminAccess(user);
  const role = cleanRole(user?.role);
  const isSuperAdmin = rawAccess === 7 || role === "super_admin";

  return (
    <Navigate
      to={isSuperAdmin ? "/settings/users" : "/settings/recruitment"}
      replace
    />
  );
}

function PublicApplicationRoutes() {
  return (
    <Routes>
      <Route path="/" element={<TalentPoolApplyPage />} />

      {/* Public job-description pages opened from the application form. */}
      <Route
        path="/job-description/:id"
        element={<PublicJobDescriptionPage />}
      />
      <Route
        path="/public/job-description/:id"
        element={<PublicJobDescriptionPage />}
      />

      {/* A JD URL without an ID returns to the public application form. */}
      <Route path="/job-description" element={<Navigate to="/" replace />} />
      <Route
        path="/public/job-description"
        element={<Navigate to="/" replace />}
      />

      {/* PUBLIC APPLICANT ONBOARDING PORTAL */}
      <Route path="/applicant-portal" element={<PublicApplicantPortalPage />} />
      <Route path="/public/applicant-portal" element={<PublicApplicantPortalPage />} />

      <Route path="/public-assessment" element={<PublicCsrFitRegistrationPage />} />
      <Route path="/public-assessment/session" element={<PublicCsrFitAssessmentPage />} />
      <Route path="/public-assessment/cefr" element={<PublicCefrAssessmentPage />} />
      <Route path="/online-assessment" element={<CsrFitAssessmentPage />} />

      {/* Keep old public application links working. */}
      <Route path="/apply" element={<Navigate to="/" replace />} />
      <Route
        path="/recruitment/talent-pool/apply"
        element={<Navigate to="/" replace />}
      />
      <Route
        path="/public/talent-pool/apply"
        element={<Navigate to="/" replace />}
      />

      {/* Do not expose private HRIS routes through the public hostname. */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function MainApplicationRoutes() {
  return (
    <Routes>
      {/* PUBLIC APPLICANT ONBOARDING PORTAL */}
      <Route path="/applicant-portal" element={<PublicApplicantPortalPage />} />
      <Route path="/public/applicant-portal" element={<PublicApplicantPortalPage />} />

      {/* AUTH / PUBLIC */}
      <Route path="/" element={<LoginPage />} />
      <Route path="/login" element={<LoginPage />} />

      {/* PUBLIC EMPLOYMENT OFFER RESPONSE */}
      <Route
        path="/public/offer-response/:token"
        element={<PublicOfferResponsePage />}
      />
      <Route
        path="/public/nho-schedule-response/:token"
        element={<PublicNhoScheduleResponsePage />}
      />

      <Route path="/public-assessment" element={<PublicCsrFitRegistrationPage />} />
      <Route path="/public-assessment/session" element={<PublicCsrFitAssessmentPage />} />
      <Route path="/public-assessment/cefr" element={<PublicCefrAssessmentPage />} />

      {/* Public CSR-Fit battery. Keep Job Evaluation on the private Final Interview route. */}
      <Route
        path="/online-assessment"
        element={<CsrFitAssessmentPage />}
      />

      {/* PUBLIC CANDIDATE INTERVIEW SCHEDULING */}
      <Route
        path="/public/interview-date/:token"
        element={<PublicInterviewDateSelectionPage />}
      />

      {/* PUBLIC CANDIDATE EXPERIENCE SURVEY */}
      <Route
        path="/public/candidate-experience-survey"
        element={<CandidateExperienceSurveyPage />}
      />
      <Route
        path="/public/candidate-experience-survey/:token"
        element={<CandidateExperienceSurveyPage />}
      />
      <Route
        path="/recruitment/candidate-experience/survey"
        element={<CandidateExperienceSurveyPage />}
      />

      {/* PUBLIC TALENT POOL APPLICATION FORM */}
      <Route path="/apply" element={<TalentPoolApplyPage />} />

      <Route
        path="/recruitment/talent-pool/apply"
        element={<TalentPoolApplyPage />}
      />

      <Route
        path="/public/talent-pool/apply"
        element={<TalentPoolApplyPage />}
      />

      {/* PUBLIC JOB DESCRIPTION - localhost and main HRIS hostname */}
      <Route
        path="/job-description/:id"
        element={<PublicJobDescriptionPage />}
      />
      <Route
        path="/public/job-description/:id"
        element={<PublicJobDescriptionPage />}
      />
      <Route
        path="/job-description"
        element={<Navigate to="/apply" replace />}
      />
      <Route
        path="/public/job-description"
        element={<Navigate to="/apply" replace />}
      />

      {/* ROUTE ALIASES */}
      <Route
        path="/candidate-pipeline"
        element={<Navigate to="/recruitment/candidate-pipeline" replace />}
      />

      <Route
        path="/talent-pool"
        element={<Navigate to="/recruitment/talent-pool" replace />}
      />

      <Route
        path="/offers"
        element={<Navigate to="/recruitment/offers" replace />}
      />

      <Route
        path="/approval-requests"
        element={<Navigate to="/approval-request" replace />}
      />

      <Route path="/insights" element={<PrivateRoute><Navigate to="/insights/general" replace /></PrivateRoute>} />
      <Route path="/insights/general" element={<PrivateRoute><InsightsPage key="general" section="general" /></PrivateRoute>} />
      <Route path="/insights/timekeeping" element={<PrivateRoute><InsightsPage key="timekeeping" section="timekeeping" /></PrivateRoute>} />
      <Route path="/insights/medical" element={<PrivateRoute><InsightsPage key="medical" section="medical" /></PrivateRoute>} />

      {/* DASHBOARDS */}
      <Route
        path="/dashboard"
        element={
          <PrivateRoute>
            <DashboardRedirect />
          </PrivateRoute>
        }
      />

      <Route
        path="/dashboard/super-admin"
        element={
          <PrivateRoute>
            <SuperAdminDashboardPage key="super-admin-dashboard" />
          </PrivateRoute>
        }
      />

      <Route
        path="/dashboard/admin"
        element={
          <PrivateRoute>
            <AdminDashboardPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/dashboard/employee"
        element={
          <PrivateRoute>
            <EmployeeDashboardPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/dashboard/finance"
        element={
          <PrivateRoute>
            <FinanceDashboardPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/om-dashboard"
        element={
          <PrivateRoute>
            <OperationsDashboardRoute />
          </PrivateRoute>
        }
      />

      <Route
        path="/dashboard/team-leader"
        element={
          <PrivateRoute>
            <OMDashboardPage key="team-leader-dashboard" isTeamLeader />
          </PrivateRoute>
        }
      />

      <Route
        path="/dashboard/wfm"
        element={
          <PrivateRoute>
            <WFMDashboardPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/dashboard/som"
        element={
          <PrivateRoute>
            <SOMDashboardPage />
          </PrivateRoute>
        }
      />

      {/* Department-scoped Helpdesk support queues. The API independently
          enforces access for both direct URL access and navigation.
          Distinct keys force React to remount the shared page when switching
          categories, replaying its entry loading/animation every visit. */}
      <Route
        path="/helpdesk/it-support"
        element={<PrivateRoute><HelpdeskSupportPage key="helpdesk-it-support" category="IT" /></PrivateRoute>}
      />
      <Route
        path="/helpdesk/ta-hr-concerns"
        element={<PrivateRoute><HelpdeskSupportPage key="helpdesk-ta-hr-concerns" category="TA_HR" /></PrivateRoute>}
      />

      {/* EMPLOYEE */}
      <Route
        path="/employee"
        element={
          <PrivateRoute>
            <EmployeesPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/employee/employee-data"
        element={
          <PrivateRoute>
            <EmployeeDataPage />
          </PrivateRoute>
        }
      />

      {/* HR MODULES */}
      <Route
        path="/attendance"
        element={
          <PrivateRoute>
            <AttendancePage />
          </PrivateRoute>
        }
      />

      <Route
        path="/leaves"
        element={
          <PrivateRoute>
            <LeavesPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/resignees"
        element={
          <PrivateRoute>
            <ResigneePage />
          </PrivateRoute>
        }
      />
      {/* Redirect existing bookmarks to the canonical Resignees URL. */}
      <Route
        path="/resignee"
        element={
          <PrivateRoute>
            <Navigate to="/resignees" replace />
          </PrivateRoute>
        }
      />

      <Route
        path="/resignation"
        element={
          <PrivateRoute>
            <ResignationManagementPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/requisitions"
        element={
          <PrivateRoute>
            <RequisitionsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/schedule"
        element={
          <PrivateRoute>
            <SchedulePage />
          </PrivateRoute>
        }
      />

      <Route
        path="/profile/user"
        element={
          <PrivateRoute>
            <ProfileUserPage />
          </PrivateRoute>
        }
      />

      {/* RECRUITMENT */}
      <Route
        path="/recruitment/ta-dashboard"
        element={
          <PrivateRoute>
            <TADashboardPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/hiring-needs"
        element={
          <PrivateRoute>
            <HiringNeedsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/job-description"
        element={
          <PrivateRoute>
            <JobDescriptionPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/job-description/view/:id"
        element={
          <PrivateRoute>
            <JobDescriptionViewPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/workforce-hiring-overview"
        element={
          <PrivateRoute>
            <WorkforceHiringOverviewPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/workforce-hiring-plan"
        element={
          <PrivateRoute>
            <WorkforceHiringPlanPage />
            {/* <NotFound /> */}
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/applicant-leads"
        element={
          <PrivateRoute>
            <ApplicantLeadsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/talent-pool"
        element={
          <PrivateRoute>
            <TalentPoolPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/candidate-pipeline"
        element={
          <PrivateRoute>
            <CandidatePipelinePage />
          </PrivateRoute>
        }
      />

      <Route path="/recruitment/hiring-trackers/:view?" element={<PrivateRoute><TaHiringTrackersPage /></PrivateRoute>} />

      <Route
        path="/recruitment/public-assessment"
        element={<PublicAssessmentPortalRedirect />}
      />

      <Route
        path="/recruitment/offers"
        element={
          <PrivateRoute>
            <OffersPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/offers/document/:candidatePipelineId/:versionNumber"
        element={
          <PrivateRoute>
            <EmploymentOfferDocumentPage />
          </PrivateRoute>
        }
      />

      {/* NEW HIRE ORIENTATION */}
      <Route
        path="/recruitment/new-hire-orientation"
        element={
          <PrivateRoute>
            <NewHireOrientationPage />
          </PrivateRoute>
        }
      />

      {/* QDS DASHBOARD */}
      <Route
        path="/recruitment/qds-dashboard"
        element={
          <PrivateRoute>
            <QDSDashboardPage />
          </PrivateRoute>
        }
      />
      <Route
        path="/dashboard/qds"
        element={
          <PrivateRoute>
            <QDSDashboardPage />
          </PrivateRoute>
        }
      />

      {/* ESEP COACHING */}
      <Route
        path="/recruitment/esep-coaching"
        element={
          <PrivateRoute>
            <ESEPCoachingPage />
          </PrivateRoute>
        }
      />

      {/* TRAINER MONITORING */}
      <Route
        path="/recruitment/trainer-monitoring"
        element={
          <PrivateRoute>
            <TrainerMonitoringPage />
          </PrivateRoute>
        }
      />

      {/* TRAINEE LEARNING */}
      <Route
        path="/trainee-learning"
        element={
          <PrivateRoute>
            <TraineeLearningPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/onboarding"
        element={
          <PrivateRoute>
            <OnboardingPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/id-creation-tracker"
        element={
          <PrivateRoute>
            <IdCreationTrackerPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/candidate-experience"
        element={
          <PrivateRoute>
            <CandidateExperiencePage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/sourcing-analytics"
        element={
          <PrivateRoute>
            <SourcingAnalyticsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/action-items"
        element={
          <PrivateRoute>
            <ActionItemsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/weekly-reports"
        element={
          <PrivateRoute>
            <WeeklyReportsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/attrition-reports"
        element={
          <PrivateRoute>
            <AttritionReportsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/available-positions"
        element={
          <PrivateRoute>
            <AvailablePositionsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/recruitment/final-interview-form"
        element={
          <PrivateRoute>
            <FinalInterviewForms />
          </PrivateRoute>
        }
      />

      {/* ADMINISTRATION */}
      <Route path="/hr-master-folder" element={<PrivateRoute><HrMasterFolderPage /></PrivateRoute>} />
      <Route path="/employee-relations/er-templates" element={<PrivateRoute><HrMasterFolderPage catalog="er-templates" /></PrivateRoute>} />
      <Route path="/employee-records/coe-formats" element={<PrivateRoute><HrMasterFolderPage catalog="coe-formats" /></PrivateRoute>} />
      <Route path="/employee-records/coe-requests" element={<PrivateRoute><EmployeeCoeRequestTrackerPage /></PrivateRoute>} />
      <Route path="/employee-records/lockers" element={<PrivateRoute><LockersTrackerPage /></PrivateRoute>} />
      <Route path="/employee-records/bir-2316" element={<PrivateRoute><Bir2316FolderPage /></PrivateRoute>} />
      <Route path="/employee-records/statutory-backlogs" element={<PrivateRoute><StatutoryBacklogsPage /></PrivateRoute>} />
      <Route path="/employee-records/bir-orus-guide" element={<PrivateRoute><BirOrusReferenceGuidePage /></PrivateRoute>} />
      <Route path="/employee-records/hris-credentials-format" element={<PrivateRoute><HrisCredentialsFormatPage /></PrivateRoute>} />
      <Route path="/employee-records/blue-box" element={<PrivateRoute><BlueBoxTrackerPage /></PrivateRoute>} />
      <Route path="/employee-records/front-desk-files" element={<PrivateRoute><FrontDeskFilesPage /></PrivateRoute>} />
      <Route path="/employee-records/contracts/progression" element={<PrivateRoute><ContractProgressionUpdatesPage /></PrivateRoute>} />
      <Route path="/employee-records/contracts/files" element={<PrivateRoute><ContractsNosaFilesPage /></PrivateRoute>} />
      <Route path="/employee-records/offboarding/files" element={<PrivateRoute><OffboardingFilesPage /></PrivateRoute>} />
      <Route path="/employee-records/offboarding/tracker" element={<PrivateRoute><OffboardingTrackerPage /></PrivateRoute>} />
      <Route path="/employee-records/offboarding/exit-interviews" element={<PrivateRoute><ExitInterviewResponsesPage /></PrivateRoute>} />
      <Route path="/employee-engagement/retention-program" element={<PrivateRoute><EmployeeRetentionProgramPage /></PrivateRoute>} />
      <Route path="/employee-relations/er-violations" element={<PrivateRoute><ErViolationTrackerPage /></PrivateRoute>} />
      <Route path="/employee-relations/forced-leave" element={<PrivateRoute><ForcedLeaveTrackerPage /></PrivateRoute>} />
      <Route path="/employee-records/bir-backlogs" element={<Navigate to="/employee-records/statutory-backlogs" replace />} />
      <Route
        path="/departments"
        element={
          <PrivateRoute>
            <DepartmentsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/locations"
        element={
          <PrivateRoute>
            <OfficeLocationsPage />
          </PrivateRoute>
        }
      />

      {/* SETTINGS */}
      <Route
        path="/settings"
        element={<SettingsRedirect />}
      />

      <Route
        path="/settings/recruitment/*"
        element={
          <PrivateRoute>
            <RecruitmentSettingsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/settings/users"
        element={
          <PrivateRoute>
            <UserSettingsPage />
          </PrivateRoute>
        }
      />

      {/* Backward-compatible legacy settings routes and aliases */}
      <Route
        path="/settings/recruitment-settings"
        element={
          <PrivateRoute>
            <LegacyRecruitmentSettingsAdapter />
          </PrivateRoute>
        }
      />
      <Route
        path="/settings/user-settings"
        element={<Navigate to="/settings/users" replace />}
      />
      <Route
        path="/settings/account-settings"
        element={<Navigate to="/settings/users" replace />}
      />
      <Route
        path="/users"
        element={<Navigate to="/settings/users" replace />}
      />

      {/* COMMUNICATION */}
      <Route
        path="/approval-request"
        element={
          <PrivateRoute>
            <ApprovalRequest />
          </PrivateRoute>
        }
      />

      <Route
        path="/email-logs"
        element={
          <PrivateRoute>
            <EmailLogsPage />
          </PrivateRoute>
        }
      />

      {/* KRONOS */}
      <Route
        path="/kronos-datas"
        element={
          <PrivateRoute>
            <KronosDatasPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/approval-request/job-description/view/:id"
        element={
          <PrivateRoute>
            <JobDescriptionViewPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/approval-requests/job-description/view/:id"
        element={
          <PrivateRoute>
            <JobDescriptionViewPage />
          </PrivateRoute>
        }
      />

      {/* FALLBACK */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default function Router() {
  const location = useLocation();
  const hostname =
    typeof window !== "undefined" ? window.location.hostname : "";
  const isPublic = isPublicOrExternalRoute(location.pathname, hostname);
  const isFinalInterviewForm =
    location.pathname === "/recruitment/final-interview-form" ||
    location.pathname.startsWith("/recruitment/final-interview-form/");
  const isDashboardRoute =
    location.pathname === "/dashboard" ||
    location.pathname.startsWith("/dashboard/") ||
    location.pathname === "/recruitment/om-dashboard" ||
    location.pathname === "/recruitment/ta-dashboard";

  return (
    <Suspense
      fallback={
        isPublic
          ? <PublicRouteFallback />
          : isDashboardRoute
            ? null
            : <PageFallback showHeader={!isFinalInterviewForm} />
      }
    >
      {isPublicApplicationHostname(hostname) ? (
        <PublicApplicationRoutes />
      ) : (
        <MainApplicationRoutes />
      )}
    </Suspense>
  );
}

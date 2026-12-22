import { Navigate } from 'react-router-dom';

// Keep existing bookmarks/imports working after consolidating the directories.
export { CefrAssessmentResultDialog } from './CefrAssessmentResultDialog';

export default function CefrAssessmentApplicantsPage() {
  return <Navigate to="/assessment-admin/public-assessment" replace />;
}

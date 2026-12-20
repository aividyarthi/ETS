import { requireAccess } from '../auth/express.js';

// Thin adapter: the rules live in auth/access.ts. The sequelize argument is kept so route files stay unchanged.
// Each check must run after verifySignedIn.
export default function verifyEditableMiddleware() {
  return {
    verifyProjectOwner: requireAccess('owner', 'projectId'),
    verifyProjectManagerFromProjectId: requireAccess('manager', 'projectId'),
    verifyProjectManagerFromRunId: requireAccess('manager', 'runId'),
    verifyProjectDeveloperFromProjectId: requireAccess('developer', 'projectId'),
    verifyProjectDeveloperFromFolderId: requireAccess('developer', 'folderId'),
    verifyProjectDeveloperFromCaseId: requireAccess('developer', 'caseId'),
    verifyProjectDeveloperFromAttachmentId: requireAccess('developer', 'attachmentId'),
    verifyProjectReporterFromProjectId: requireAccess('reporter', 'projectId'),
    verifyProjectReporterFromRunId: requireAccess('reporter', 'runId'),
    verifyProjectReporterFromCommentableId: requireAccess('reporter', 'commentable'),
    verifyProjectReporterFromRunCaseId: requireAccess('reporter', 'runCaseId'),
  };
}

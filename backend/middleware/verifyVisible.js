import { requireAccess } from '../auth/express.js';

// Thin adapter: the rules live in auth/access.ts. The sequelize argument is kept so route files stay unchanged.
// Each check must run after verifySignedIn.
export default function verifyVisibleMiddleware() {
  return {
    verifyProjectVisibleFromProjectId: requireAccess('visible', 'projectId'),
    verifyProjectVisibleFromFolderId: requireAccess('visible', 'folderId'),
    verifyProjectVisibleFromCaseId: requireAccess('visible', 'caseId'),
    verifyProjectVisibleFromRunId: requireAccess('visible', 'runId'),
    verifyProjectVisibleFromCommentableId: requireAccess('visible', 'commentable'),
    verifyProjectVisibleFromRunCaseId: requireAccess('visible', 'runCaseId'),
    verifyProjectVisibleFromAttachmentId: requireAccess('visible', 'attachmentId'),
  };
}

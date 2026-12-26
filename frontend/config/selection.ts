import { AutomationStatusType, GlobalRoleType, MemberRoleType, TemplateType } from '@/types/base';
import { RunStatusType, TestRunCaseStatusType } from '@/types/status';
import { TestTypeType } from '@/types/testType';
import { PriorityType } from '@/types/priority';
import { LocaleType } from '@/types/locale';

// Append-only: users store the index. Same list in backend/auth/settings.ts.
const roles: GlobalRoleType[] = [{ uid: 'administrator' }, { uid: 'user' }, { uid: 'auditor' }];
const AUDITOR_ROLE = roles.findIndex((entry) => entry.uid === 'auditor');
const memberRoles: MemberRoleType[] = [{ uid: 'manager' }, { uid: 'developer' }, { uid: 'reporter' }];

const categoricalPalette = ['#fba91e', '#6ea56c', '#3ac6e1', '#feda2f', '#f15f47', '#244470', '#9c80bb', '#f595a6'];

/**
 * Locales are grouped by script: Latin-based locales first, followed by CJK.
 * Within Latin-based group, entries are sorted lexicographically by their BCP 47 codes.
 * This matches common UI patterns.
 */
const locales: LocaleType[] = [
  { code: 'de', name: 'Deutsch' },
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'Français' },
  { code: 'pt-BR', name: 'Português' },
  { code: 'zh-CN', name: '简体中文' },
  { code: 'ja', name: '日本語' },
];

// The status of each test run
const testRunStatus: RunStatusType[] = [
  { uid: 'new', color: 'default' },
  { uid: 'inProgress', color: 'primary' },
  { uid: 'underReview', color: 'warning' },
  { uid: 'rejected', color: 'danger' },
  { uid: 'done', color: 'success' },
  { uid: 'closed', color: 'default' },
];

// The states a person can pick: done (4) comes only from sign-off; closed (5) is retired
const RUN_STATE_CHOICES = [0, 1, 2, 3];

// The status of each test case in test run
// Indexed by the stored code, so append-only (blocked came last). RESULT_ORDER is the display order.
const testRunCaseStatus: TestRunCaseStatusType[] = [
  { uid: 'untested', color: 'default', chartColor: '#3ac6e1' },
  { uid: 'passed', color: 'success', chartColor: '#6ea56c' },
  { uid: 'failed', color: 'danger', chartColor: '#f15f47' },
  { uid: 'retest', color: 'secondary', chartColor: '#9353d3' },
  { uid: 'skipped', color: 'default', chartColor: '#a1a1aa' },
  { uid: 'blocked', color: 'warning', chartColor: '#f5a524' },
];

// Each result's colour in progress bars and the failure grid, by stored code
const runCaseStatusColors = ['#d4d4d8', '#17c964', '#f31260', '#9353d3', '#a1a1aa', '#f5a524'];

// Untested, Passed, Failed, Blocked, Retest, Skipped
const RESULT_ORDER = [0, 1, 2, 5, 3, 4];

// A plan's share of the project's cases: in the plan, not in it
const coverageColors = ['#6ea56c', '#a1a1aa'];

const priorities: PriorityType[] = [
  { uid: 'critical', color: '#bb3e03', chartColor: '#bb3e03' },
  { uid: 'high', color: '#ca6702', chartColor: '#ca6702' },
  { uid: 'medium', color: '#ee9b00', chartColor: '#ee9b00' },
  { uid: 'low', color: '#94d2bd', chartColor: '#94d2bd' },
];

// Indexed by the stored code, so append-only
const testTypes: TestTypeType[] = [
  { uid: 'other', chartColor: categoricalPalette[0] },
  { uid: 'security', chartColor: categoricalPalette[1] },
  { uid: 'performance', chartColor: categoricalPalette[2] },
  { uid: 'accessibility', chartColor: categoricalPalette[3] },
  { uid: 'functional', chartColor: categoricalPalette[4] },
  { uid: 'acceptance', chartColor: categoricalPalette[5] },
  { uid: 'usability', chartColor: categoricalPalette[6] },
  { uid: 'smokeSanity', chartColor: categoricalPalette[7] },
  { uid: 'compatibility', chartColor: categoricalPalette[0] },
  { uid: 'destructive', chartColor: categoricalPalette[1] },
  { uid: 'regression', chartColor: categoricalPalette[2] },
  { uid: 'automated', chartColor: categoricalPalette[3] },
  { uid: 'manual', chartColor: categoricalPalette[4] },
  { uid: 'negative', chartColor: categoricalPalette[5] },
  { uid: 'boundary', chartColor: categoricalPalette[6] },
  { uid: 'endToEnd', chartColor: categoricalPalette[7] },
];

const automationStatus: AutomationStatusType[] = [
  { uid: 'automated' },
  { uid: 'automation-not-required' },
  { uid: 'cannot-be-automated' },
  { uid: 'obsolete' },
];

const templates: TemplateType[] = [{ uid: 'text' }, { uid: 'step' }];

export {
  runCaseStatusColors,
  coverageColors,
  roles,
  AUDITOR_ROLE,
  memberRoles,
  locales,
  priorities,
  testTypes,
  automationStatus,
  templates,
  testRunStatus,
  RUN_STATE_CHOICES,
  testRunCaseStatus,
  RESULT_ORDER,
};

/** What the database holds for a name or title, and for the detail of a project, folder or run. */
const TEXT_MAX = 255;
export const isTooLong = (text: string) => text.length > TEXT_MAX;

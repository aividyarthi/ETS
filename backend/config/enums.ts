// Enum mappings for database numeric values to human-readable labels
// These correspond to the frontend config/selection.ts configurations

// The status of each test case in test run. Append-only: the index is stored (blocked came last).
const testRunCaseStatus = ['untested', 'passed', 'failed', 'retest', 'skipped', 'blocked'];

// The status of each test run
const testRunStatus = ['new', 'inProgress', 'underReview', 'rejected', 'done', 'closed'];

// Priority levels
const priorities = ['critical', 'high', 'medium', 'low'];

// Test types. Append-only: the index is stored.
const testTypes = [
  'other',
  'security',
  'performance',
  'accessibility',
  'functional',
  'acceptance',
  'usability',
  'smokeSanity',
  'compatibility',
  'destructive',
  'regression',
  'automated',
  'manual',
  'negative',
  'boundary',
  'endToEnd',
];

// Automation status
const automationStatus = ['automated', 'automation-not-required', 'cannot-be-automated', 'obsolete'];

// Templates
const templates = ['text', 'step'];

export { testRunCaseStatus, testRunStatus, priorities, testTypes, automationStatus, templates };

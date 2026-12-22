// Append-only: users.role stores the index. Same list in frontend/config/selection.ts.
const roles = [{ uid: 'administrator' }, { uid: 'user' }, { uid: 'auditor' }];
const AUDITOR = roles.findIndex((entry) => entry.uid === 'auditor');
const memberRoles = [{ uid: 'manager' }, { uid: 'developer' }, { uid: 'reporter' }];
const MIN_PASSWORD_LENGTH = 12;

const normalizeEmail = (email: unknown) =>
  String(email ?? '')
    .trim()
    .toLowerCase();

/** Today in UTC, as YYYY-MM-DD. */
const today = () => new Date().toISOString().slice(0, 10);

/** A real YYYY-MM-DD day; Postgres has no year 0000. */
const isDay = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  // 2999-02-31 rolls over to March, so the day must read back the same
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

/** A real YYYY-MM-DD day, today (UTC) or later. */
const isAccessDate = (value: unknown): value is string => isDay(value) && value >= today();

export { roles, AUDITOR, today, isDay, isAccessDate, memberRoles, MIN_PASSWORD_LENGTH, normalizeEmail };

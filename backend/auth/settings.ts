const roles = [{ uid: 'administrator' }, { uid: 'user' }];
const memberRoles = [{ uid: 'manager' }, { uid: 'developer' }, { uid: 'reporter' }];
const MIN_PASSWORD_LENGTH = 12;

const normalizeEmail = (email: unknown) =>
  String(email ?? '')
    .trim()
    .toLowerCase();

export { roles, memberRoles, MIN_PASSWORD_LENGTH, normalizeEmail };

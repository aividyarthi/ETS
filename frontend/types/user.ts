import { LocaleCodeType } from './locale';
import { ToastMessages } from './toast';

export type UserType = {
  id: number | null;
  email: string;
  password: string;
  username: string;
  role: number;
  avatarPath: string | null;
  locale: LocaleCodeType | null;
  isActive?: boolean;
  mustChangePassword?: boolean;
  /** YYYY-MM-DD, an auditor's last day (UTC); null for everyone else. */
  accessUntil?: string | null;
};

export type TokenProps = {
  toastMessages?: ToastMessages;
  locale?: LocaleCodeType;
  children?: React.ReactNode;
};

export type TokenType = {
  access_token: string;
  expires_at: number;
  user: UserType | null;
};

export type TokenContextType = {
  token: {
    access_token: string;
    expires_at: number;
    user: UserType | null;
  };
  isSignedIn: () => boolean;
  isAdmin: () => boolean;
  isAuditor: () => boolean;
  isProjectOwner: (projectId: number) => boolean;
  isProjectManager: (projectId: number) => boolean;
  isProjectDeveloper: (projectId: number) => boolean;
  isProjectReporter: (projectId: number) => boolean;
  refreshProjectRoles: () => void;
  setToken: (token: TokenType) => void;
  storeTokenToLocalStorage: (token: TokenType) => void;
  removeTokenFromLocalStorage: () => void;
  toastMessages: ToastMessages;
};

export type ProjectRoleType = {
  projectId: number;
  isOwner: boolean;
  isMember: boolean;
  role: number;
};

export type AuthMessages = {
  title: string;
  linkTitle: string;
  submitTitle: string;
  signInWithSso: string;
  or: string;
  email: string;
  username: string;
  password: string;
  confirmPassword: string;
  invalidEmail: string;
  invalidPassword: string;
  usernameEmpty: string;
  passwordDoesNotMatch: string;
  EmailAlreadyExist: string;
  emailNotExist: string;
  signupError: string;
  signinError: string;
  signupClosed: string;
  showPassword: string;
  expectedResult: string;
  expected: string;
  untested: string;
  passed: string;
  failed: string;
};

export type AdminMessages = {
  userManagement: string;
  avatar: string;
  id: string;
  email: string;
  username: string;
  role: string;
  noUsersFound: string;
  administrator: string;
  user: string;
  auditor: string;
  quitAdmin: string;
  quit: string;
  quitConfirm: string;
  close: string;
  roleChanged: string;
  lostAdminAuth: string;
  atLeast: string;
  resetPassword: string;
  reset: string;
  invalidPassword: string;
  passwordNotMatch: string;
  addUser: string;
  name: string;
  status: string;
  active: string;
  deactivated: string;
  deactivate: string;
  lastSignIn: string;
  reactivate: string;
  temporaryPassword: string;
  confirmPassword: string;
  add: string;
  invalidEmail: string;
  userExists: string;
  userAdded: string;
  userDeactivated: string;
  userReactivated: string;
  actionFailed: string;
  passwordReset: string;
  auditLog: string;
  administrators: string;
  users: string;
  auditors: string;
  all: string;
  searchUsers: string;
  actions: string;
  accessUntil: string;
  until: string;
  accessEnded: string;
  changeEndDate: string;
  endDateChanged: string;
  invalidAccessUntil: string;
  save: string;
};

export type AccountDropDownMessages = {
  account: string;
  profileSettings: string;
  signUp: string;
  signIn: string;
  signOut: string;
};

export type MemberType = {
  id: number | null;
  userId: number;
  projectId: number;
  role: number;
  User: UserType;
};

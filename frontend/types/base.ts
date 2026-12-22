export type PageType = {
  params: Promise<{
    locale: string;
  }>;
};

export type GlobalRoleType = {
  uid: 'administrator' | 'user' | 'auditor';
};

export type MemberRoleType = {
  uid: 'manager' | 'developer' | 'reporter';
};

export type AutomationStatusType = {
  uid: 'automated' | 'automation-not-required' | 'cannot-be-automated' | 'obsolete';
};

export type TemplateType = {
  uid: 'text' | 'step';
};

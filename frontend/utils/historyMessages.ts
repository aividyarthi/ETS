import { getTranslations } from 'next-intl/server';
import {
  automationStatus,
  priorities,
  templates,
  testRunCaseStatus,
  testRunStatus,
  testTypes,
} from '@/config/selection';
import type { HistoryMessages } from '@/types/audit';

/** Server-side: the History component's messages. */
export async function getHistoryMessages(): Promise<HistoryMessages> {
  const t = await getTranslations('History');
  const [priority, type, cases, caseT, runStatus, result] = await Promise.all([
    getTranslations('Priority'),
    getTranslations('Type'),
    getTranslations('Cases'),
    getTranslations('Case'),
    getTranslations('RunStatus'),
    getTranslations('RunCaseStatus'),
  ]);
  return {
    title: t('title'),
    noHistory: t('no_history'),
    showMore: t('show_more'),
    showLess: t('show_less'),
    by: t('by'),
    filter: t('filter'),
    person: t('person'),
    allPeople: t('all_people'),
    noMatches: t('no_matches'),
    newestOnly: t.raw('newest_only'),
    actions: t.raw('actions'),
    values: {
      priority: priorities.map(({ uid }) => priority(uid)),
      // smokeSanity is smoke_sanity in the messages
      type: testTypes.map(({ uid }) => type(uid.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`))),
      automationStatus: automationStatus.map(({ uid }) => cases(uid.replaceAll('-', '_'))),
      template: templates.map(({ uid }) => caseT(uid)),
      state: testRunStatus.map(({ uid }) => runStatus(uid)),
      status: testRunCaseStatus.map(({ uid }) => result(uid)),
    },
  };
}

import { getTranslations } from 'next-intl/server';
import type { HistoryMessages } from '@/types/audit';

/** Server-side: the History component's messages. */
export async function getHistoryMessages(): Promise<HistoryMessages> {
  const t = await getTranslations('History');
  return {
    title: t('title'),
    noHistory: t('no_history'),
    showMore: t('show_more'),
    showLess: t('show_less'),
    actions: t.raw('actions'),
  };
}

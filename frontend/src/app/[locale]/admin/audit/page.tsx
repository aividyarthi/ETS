import { getTranslations } from 'next-intl/server';
import AuditLogPage from './AuditLogPage';
import { LocaleCodeType } from '@/types/locale';
import type { AuditLogMessages } from '@/types/audit';
import { BRAND } from '@/config/brand';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'AuditLog' });
  return {
    title: `${t('audit_log')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page() {
  const t = await getTranslations('AuditLog');
  const messages: AuditLogMessages = {
    auditLog: t('audit_log'),
    from: t('from'),
    to: t('to'),
    project: t('project'),
    actor: t('actor'),
    action: t('action'),
    actionPlaceholder: t('action_placeholder'),
    time: t('time'),
    entity: t('entity'),
    requestId: t('request_id'),
    changes: t('changes'),
    viewChanges: t('view_changes'),
    before: t('before'),
    after: t('after'),
    copyRequestId: t('copy_request_id'),
    copied: t('copied'),
    copyFailed: t('copy_failed'),
    clear: t('clear'),
    close: t('close'),
    noEvents: t('no_events'),
    loadFailed: t('load_failed'),
    exportCsv: t('export_csv'),
    verifyChain: t('verify_chain'),
    // filled in on the client
    groupCount: t.raw('group_count'),
    chainIntact: t.raw('chain_intact'),
    chainBroken: t.raw('chain_broken'),
    actionFailed: t('action_failed'),
  };

  return <AuditLogPage messages={messages} />;
}

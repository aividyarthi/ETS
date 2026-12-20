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
    noEvents: t('no_events'),
    exportCsv: t('export_csv'),
    verifyChain: t('verify_chain'),
    // filled in on the client
    chainIntact: t.raw('chain_intact'),
    chainBroken: t.raw('chain_broken'),
    actionFailed: t('action_failed'),
  };

  return (
    <div className="w-full flex items-center justify-center">
      <AuditLogPage messages={messages} />
    </div>
  );
}

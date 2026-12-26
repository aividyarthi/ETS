import { getTranslations } from 'next-intl/server';
import AdminNav from './AdminNav';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('Header');
  const p = await getTranslations('Project');

  return (
    <div className="flex min-h-[calc(100vh-64px)]">
      <AdminNav
        messages={{ users: t('users'), auditLog: t('audit_log') }}
        label={t('admin')}
        toggleLabel={p('toggle_sidebar')}
      />
      <div className="min-w-0 grow">{children}</div>
    </div>
  );
}

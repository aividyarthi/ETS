import { redirect } from '@/src/i18n/routing';

// Old case links (/runs/<id>/cases/<caseId>?tab=...) open the run page's side panel.
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string; runId: string; caseId: string; locale: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { projectId, runId, caseId, locale } = await params;
  const { tab } = await searchParams;
  const query = new URLSearchParams({ case: caseId });
  if (typeof tab === 'string') query.set('tab', tab);
  redirect({ href: `/projects/${projectId}/runs/${runId}?${query}`, locale });
}

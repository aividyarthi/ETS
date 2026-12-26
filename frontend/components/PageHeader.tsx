import { Fragment, type ReactNode } from 'react';
import { Link } from '@/src/i18n/routing';

type Props = {
  title: ReactNode;
  subtitle?: string;
  chip?: ReactNode;
  crumbs?: { label: string; href?: string }[];
  actions?: ReactNode;
};

/** Top of a page. The title is the page's only h1. */
export default function PageHeader({ title, subtitle, chip, crumbs, actions }: Props) {
  return (
    <div className="mb-6 flex flex-col gap-2">
      {crumbs && (
        <nav aria-label="Breadcrumb" className="flex flex-wrap gap-x-2 text-sm text-default-500">
          {crumbs.map(({ label, href }, i) => (
            <Fragment key={i}>
              {i > 0 && <span aria-hidden="true">/</span>}
              <span className="max-w-64 truncate" title={label}>
                {href ? (
                  <Link href={href} className="hover:text-foreground hover:underline underline-offset-4">
                    {label}
                  </Link>
                ) : (
                  label
                )}
              </span>
            </Fragment>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="min-w-0 text-2xl font-bold wrap-anywhere">{title}</h1>
            {chip}
          </div>
          {subtitle && <p className="mt-1 text-sm text-default-500 wrap-anywhere">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

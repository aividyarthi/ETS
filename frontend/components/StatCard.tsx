import type { ReactNode } from 'react';
import { Card, CardBody } from '@heroui/react';

type Props = { icon: ReactNode; label: string; value: ReactNode; note?: string; children?: ReactNode };

const plain = (value: ReactNode) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;

/** One number of a page, with its name. */
export default function StatCard({ icon, label, value, note, children }: Props) {
  return (
    <Card shadow="none" className="border border-divider">
      <CardBody className="flex-row gap-3 p-4">
        <div className="shrink-0 text-default-500" aria-hidden="true">
          {icon}
        </div>
        <div className="min-w-0 grow">
          <div className="truncate text-sm text-default-500" title={label}>
            {label}
          </div>
          <div className="truncate text-xl font-semibold" title={plain(value)}>
            {value}
          </div>
          {note && (
            <div className="truncate text-xs text-default-500" title={note}>
              {note}
            </div>
          )}
          {children}
        </div>
      </CardBody>
    </Card>
  );
}

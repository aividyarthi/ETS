import type { ReactNode } from 'react';
import { Card, CardBody } from '@heroui/react';

type Props = { title: ReactNode; actions?: ReactNode; className?: string; children?: ReactNode };

/** A titled part of a page or panel. */
export default function SectionCard({ title, actions, className = '', children }: Props) {
  return (
    <Card shadow="none" className={`border border-divider ${className}`}>
      <CardBody className="gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{title}</h2>
          {actions}
        </div>
        {children}
      </CardBody>
    </Card>
  );
}

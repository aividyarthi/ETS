'use client';
import { useState, type ReactNode } from 'react';
import { Button, Tooltip } from '@heroui/react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Link, usePathname } from '@/src/i18n/routing';

export type NavItem = { key: string; label: string; href: string; icon: ReactNode };

/** Of these addresses, the most exact one that holds the path. */
export const currentOf = (hrefs: string[], pathname: string): string | undefined =>
  hrefs.filter((href) => pathname === href || pathname.startsWith(`${href}/`)).sort((a, b) => b.length - a.length)[0];

type Props = { items: NavItem[]; label: string; top?: ReactNode; toggleLabel: string };

/** Links to the sections of a part of the app. On a narrow screen the header menu shows them instead. */
export default function SideNav({ items, label, top, toggleLabel }: Props) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(true);

  const currentHref = currentOf(
    items.map(({ href }) => href),
    pathname
  );

  return (
    <div
      className={`hidden md:flex sticky top-16 h-[calc(100vh-64px)] shrink-0 flex-col gap-2 overflow-y-auto border-r p-3 ${isOpen ? 'w-60' : 'w-16'}`}
    >
      <div className={`flex ${isOpen ? 'justify-end' : 'justify-center'}`}>
        <Tooltip content={toggleLabel} placement="right">
          <Button
            size="sm"
            isIconOnly
            variant="light"
            aria-label={toggleLabel}
            aria-expanded={isOpen}
            onPress={() => setIsOpen(!isOpen)}
          >
            {isOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
          </Button>
        </Tooltip>
      </div>
      {isOpen && top}
      <nav aria-label={label} className="flex flex-col gap-1">
        {items.map(({ key, label: text, href, icon }) => {
          const isCurrent = href === currentHref;
          return (
            <Tooltip key={key} content={text} placement="right" isDisabled={isOpen}>
              <Link
                href={href}
                aria-current={isCurrent ? 'page' : undefined}
                aria-label={isOpen ? undefined : text}
                className={`relative flex h-10 items-center gap-3 rounded-medium px-2.5 text-sm transition-colors ${
                  isCurrent
                    ? 'bg-default-200/70 font-medium before:absolute before:-left-3 before:inset-y-2 before:w-1 before:rounded-r before:bg-primary'
                    : 'text-default-600 hover:bg-default-100'
                }`}
              >
                <span className={`shrink-0 ${isCurrent ? 'text-link' : ''}`}>{icon}</span>
                {isOpen && <span className="truncate">{text}</span>}
              </Link>
            </Tooltip>
          );
        })}
      </nav>
    </div>
  );
}

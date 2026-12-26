import { useEffect } from 'react';

const isIgnoredPath = (href: string, compiledPatterns: RegExp[]): boolean => {
  return compiledPatterns.some((regex) => regex.test(href));
};

// one entry per form with unsaved changes; returns false when the person chooses to stay
const guards = new Set<(href: string) => boolean>();

/** For code that navigates without a link to click: asks what a click on a link would ask. */
export const mayLeave = (href: string) => Array.from(guards).every((guard) => guard(href));

export const useFormGuard = (isDirty: boolean, confirmText: string, ignorePathPatterns?: string[]) => {
  useEffect(() => {
    const compiledPatterns: RegExp[] = (ignorePathPatterns ?? []).flatMap((pattern) => {
      try {
        return [new RegExp(pattern)];
      } catch {
        return [];
      }
    });

    // do not show confirm for ignored paths
    const guard = (href: string) => !isDirty || isIgnoredPath(href, compiledPatterns) || window.confirm(confirmText);
    guards.add(guard);

    const handleClick = (event: MouseEvent) => {
      if (!isDirty) return;

      if (event.target instanceof Element) {
        const anchor = event.target.closest('a:not([target="_blank"])');
        if (!anchor) return;

        const href = anchor.getAttribute('href');
        if (!href) return;

        if (!guard(href)) {
          event.preventDefault();
          event.stopPropagation();
        }
      }
    };

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty) {
        event.preventDefault();
        return (event.returnValue = '');
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('click', handleClick, true);

    return () => {
      guards.delete(guard);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('click', handleClick, true);
    };
  }, [confirmText, isDirty, ignorePathPatterns]);
};

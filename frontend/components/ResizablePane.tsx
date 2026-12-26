'use client';
import { useState, useRef, useEffect, useLayoutEffect, CSSProperties, ReactNode } from 'react';

type Props = {
  leftPane: ReactNode;
  rightPane: ReactNode;
  minLeftWidth?: number;
  minRightWidth?: number;
  defaultLeftWidth?: number;
  /** Keeps the left pane mounted but out of view. */
  isLeftHidden?: boolean;
  /** No right pane: the left pane takes the full width. When given and false, a narrow screen shows only the right one. */
  isRightHidden?: boolean;
};

export default function ResizablePanes({
  leftPane,
  rightPane,
  minLeftWidth = 40,
  minRightWidth = 15,
  defaultLeftWidth = 70,
  isLeftHidden = false,
  isRightHidden,
}: Props) {
  const [leftWidth, setLeftWidth] = useState(defaultLeftWidth); // default 70%
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // on a narrow screen the right pane takes the list's place: show its top, and go back to the same row after
  const rightRef = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  useLayoutEffect(() => {
    if (isRightHidden === undefined || !window.matchMedia('(max-width: 767px)').matches) return;
    if (!isRightHidden) {
      rightRef.current?.scrollIntoView();
      return;
    }
    if (listScroll.current) window.scrollTo(0, listScroll.current);
    const remember = () => {
      listScroll.current = window.scrollY;
    };
    window.addEventListener('scroll', remember);
    return () => window.removeEventListener('scroll', remember);
  }, [isRightHidden]);

  const handleMouseDown = () => {
    setIsDragging(true);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;

      const containerRect = containerRef.current.getBoundingClientRect();
      const newLeftWidth = ((e.clientX - containerRect.left) / containerRect.width) * 100;

      // Clamp the width between min and max
      const maxLeftWidth = 100 - minRightWidth;
      const clampedWidth = Math.max(minLeftWidth, Math.min(maxLeftWidth, newLeftWidth));

      setLeftWidth(clampedWidth);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, minLeftWidth, minRightWidth]);

  return (
    <div
      ref={containerRef}
      className="flex h-full flex-col md:flex-row"
      style={{ userSelect: isDragging ? 'none' : 'auto' }}
    >
      <div
        className={`w-full overflow-auto md:w-(--width) md:min-w-(--min-width) md:border-r ${isLeftHidden ? 'hidden' : isRightHidden === false ? 'max-md:hidden' : ''}`}
        style={
          {
            '--width': isRightHidden ? '100%' : `${leftWidth}%`,
            '--min-width': isRightHidden ? undefined : `${minLeftWidth}%`,
          } as CSSProperties
        }
      >
        {leftPane}
      </div>

      {!isRightHidden && (
        <>
          {!isLeftHidden && (
            <div
              className="hidden w-1 md:block cursor-col-resize hover:bg-primary/50 active:bg-primary transition-colors"
              role="separator"
              onMouseDown={handleMouseDown}
              style={{ flexShrink: 0 }}
            />
          )}

          <div
            ref={rightRef}
            className="flex-1 scroll-mt-16 overflow-auto md:min-w-(--min-width)"
            style={{ '--min-width': `${minRightWidth}%` } as CSSProperties}
          >
            {rightPane}
          </div>
        </>
      )}
    </div>
  );
}

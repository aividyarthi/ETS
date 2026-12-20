'use client';
import { useState, useRef, useEffect, ReactNode } from 'react';

type Props = {
  leftPane: ReactNode;
  rightPane: ReactNode;
  minLeftWidth?: number;
  minRightWidth?: number;
  defaultLeftWidth?: number;
  /** Keeps the left pane mounted but out of view. */
  isLeftHidden?: boolean;
  /** No right pane: the left pane takes the full width. */
  isRightHidden?: boolean;
};

export default function ResizablePanes({
  leftPane,
  rightPane,
  minLeftWidth = 40,
  minRightWidth = 15,
  defaultLeftWidth = 70,
  isLeftHidden = false,
  isRightHidden = false,
}: Props) {
  const [leftWidth, setLeftWidth] = useState(defaultLeftWidth); // default 70%
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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
    <div ref={containerRef} className="flex h-full" style={{ userSelect: isDragging ? 'none' : 'auto' }}>
      <div
        className={`border-r dark:border-neutral-700 overflow-auto ${isLeftHidden ? 'hidden' : ''}`}
        style={isRightHidden ? { width: '100%' } : { width: `${leftWidth}%`, minWidth: `${minLeftWidth}%` }}
      >
        {leftPane}
      </div>

      {!isRightHidden && (
        <>
          {!isLeftHidden && (
            <div
              className="w-1 cursor-col-resize hover:bg-primary/50 active:bg-primary transition-colors"
              role="separator"
              onMouseDown={handleMouseDown}
              style={{ flexShrink: 0 }}
            />
          )}

          <div className="flex-1 overflow-auto" style={{ minWidth: `${minRightWidth}%` }}>
            {rightPane}
          </div>
        </>
      )}
    </div>
  );
}

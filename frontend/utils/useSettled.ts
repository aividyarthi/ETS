import { useEffect, useRef, useState } from 'react';

const RELEASE_MS = 300;

/** The value, held as it was when the cursor came in until 300 ms after it leaves. */
export function useSettled<T>(value: T): { settled: T; onFocus: () => void; onBlur: () => void } {
  const [held, setHeld] = useState<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    settled: held ? held.value : value,
    onFocus: () => {
      clearTimeout(timer.current);
      setHeld((current) => current ?? { value });
    },
    // not at once: a hint that appears during a click would move the button away from it
    onBlur: () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setHeld(null), RELEASE_MS);
    },
  };
}

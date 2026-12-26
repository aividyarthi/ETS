import type { RunType } from '@/types/run';

export type RunSort = 'newest' | 'oldest' | 'name';

/** `state: null` keeps every run. `ref` gives the ID people read (HC-TR-2) from a run's number. */
export function filterRuns(
  runs: RunType[],
  { text, state, sort }: { text: string; state: number | null; sort: RunSort },
  ref: (number: number) => string
): RunType[] {
  const term = text.trim().toLowerCase();
  return runs
    .filter((run) => state === null || run.state === state)
    .filter((run) => [run.name, run.description, ref(run.number)].some((v) => (v ?? '').toLowerCase().includes(term)))
    .sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name) : sort === 'newest' ? b.number - a.number : a.number - b.number
    );
}

'use client';
import type { FailedRows, ImportMessages, ImportResult } from '@/types/caseImport';

/** The rows that can't be imported, with the reason. */
export function ImportFailures({ failures, messages }: { failures: FailedRows['failures']; messages: ImportMessages }) {
  if (failures.length === 0) return null;
  // a case's rows follow each other
  const rowsOf = (rows: number[]) => (rows.length > 1 ? `${rows[0]}–${rows[rows.length - 1]}` : String(rows[0]));
  return (
    <table className="w-full text-sm">
      <tbody>
        {failures.map(({ rows, error }) => (
          <tr key={rows[0]} className="border-t dark:border-neutral-700 align-top">
            <td className="py-1 pr-3 whitespace-nowrap text-default-500">
              {messages.row.replace('{row}', rowsOf(rows))}
            </td>
            <td className="py-1 w-full text-danger break-words">{error}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function ImportResultStep({ result, messages }: { result: ImportResult; messages: ImportMessages }) {
  const { created, updated, unchanged, leftOut, failures } = result;
  const counts = [
    messages.created.replace('{count}', String(created)),
    messages.updated.replace('{count}', String(updated)),
    messages.count_same.replace('{count}', String(unchanged)),
    messages.left_out.replace('{count}', String(leftOut)),
    messages.failed.replace('{count}', String(failures.reduce((sum, f) => sum + f.rows.length, 0))),
  ];
  return (
    <>
      <p>{counts.join(' · ')}</p>
      <ImportFailures failures={failures} messages={messages} />
    </>
  );
}

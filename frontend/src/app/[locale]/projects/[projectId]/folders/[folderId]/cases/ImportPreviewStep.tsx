'use client';
import { memo, useState } from 'react';
import { Button, Checkbox } from '@heroui/react';
import { ImportFailures } from './ImportResultStep';
import type { ImportMessages, ImportPreview, PlanItem } from '@/types/caseImport';
import { ChoiceLabels, describeChanges } from '@/utils/caseImport';

type Shared = {
  onTick: (row: number, ticked: boolean) => void;
  isDisabled: boolean;
  choiceLabels: ChoiceLabels;
  messages: ImportMessages;
  noChanges: string;
};

type Props = Shared & {
  preview: ImportPreview;
  isTicked: (item: PlanItem) => boolean;
};

// thousands of rows take many seconds to draw
const FIRST_SHOWN = 200;

// memo: a tick in a list of thousands redraws one row
const PlanRow = memo(function PlanRow({
  item,
  ticked,
  onTick,
  isDisabled,
  choiceLabels,
  messages,
}: Omit<Shared, 'noChanges'> & { item: PlanItem; ticked: boolean }) {
  return (
    <tr className="border-t dark:border-neutral-700 align-top">
      <td className="py-1 w-10">
        <Checkbox
          aria-label={[item.key, item.title].filter(Boolean).join(' ')}
          isSelected={ticked}
          isDisabled={isDisabled}
          onValueChange={(value) => onTick(item.row, value)}
        />
      </td>
      <td className="py-1 pr-3 w-1/3 break-words">
        <div className="text-default-500">
          {[item.kind === 'create' && messages.new, item.key].filter(Boolean).join(' · ')}
        </div>
        <div>{item.title}</div>
        {item.editedHere && <div className="text-warning-600">{messages.edited_here}</div>}
        {item.sameTitle && <div className="text-warning-600">{messages.same_title}</div>}
      </td>
      <td className="py-1 whitespace-pre-line break-words">
        {describeChanges(item, messages, choiceLabels).map(({ label, from, to }) => (
          <div key={label}>
            <span className="text-default-500">{label}:</span> {from === null ? to : `${from} → ${to}`}
          </div>
        ))}
      </td>
    </tr>
  );
});

/** What the import would do, case by case, before anything is saved. */
export default function ImportPreviewStep({ preview, isTicked, noChanges, ...shared }: Props) {
  const { messages } = shared;
  const [showAll, setShowAll] = useState(false);
  const { items, unchanged, newFolders, failures } = preview;
  const updates = items.filter((i) => i.kind === 'update');
  const moved = updates.filter((i) => i.changes.folder).length;
  const ticked = new Set(items.filter(isTicked).map((i) => i.row));
  // a folder is only made when a ticked case needs it
  const folders = newFolders.filter((f) => f.rows.some((row) => ticked.has(row))).length;
  const counts = [
    messages.count_new.replace('{count}', String(items.length - updates.length)),
    (moved ? messages.count_changed_moved : messages.count_changed)
      .replace('{count}', String(updates.length))
      .replace('{moved}', String(moved)),
    messages.count_same.replace('{count}', String(unchanged)),
    messages.count_errors.replace('{count}', String(failures.length)),
    messages.count_folders.replace('{count}', String(folders)),
  ];

  return (
    <>
      <p aria-live="polite">{counts.join(' · ')}</p>
      <ImportFailures failures={failures} messages={messages} />
      {items.length === 0 ? (
        <p>{noChanges}</p>
      ) : (
        <table className="w-full text-sm table-fixed">
          <tbody>
            {(showAll ? items : items.slice(0, FIRST_SHOWN)).map((item) => (
              <PlanRow key={item.row} item={item} ticked={ticked.has(item.row)} {...shared} />
            ))}
          </tbody>
        </table>
      )}
      {!showAll && items.length > FIRST_SHOWN && (
        <Button size="sm" variant="bordered" className="shrink-0 self-start" onPress={() => setShowAll(true)}>
          {messages.show_all.replace('{count}', String(items.length))}
        </Button>
      )}
    </>
  );
}

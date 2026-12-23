'use client';
import { Alert, Select, SelectItem } from '@heroui/react';
import type { ImportColumns, ImportField, ImportMessages, ImportSettings } from '@/types/caseImport';
import { ChoiceLabels, isChoice, setColumnField, unmatchedValues } from '@/utils/caseImport';

type Props = {
  columns: ImportColumns;
  settings: ImportSettings;
  onChange: (settings: ImportSettings) => void;
  onSheet: (name: string) => void;
  isDisabled: boolean;
  choiceLabels: ChoiceLabels;
  messages: ImportMessages;
};

type PickProps = {
  label: string;
  showLabel?: boolean;
  placeholder?: string;
  value: string | undefined;
  options: { key: string; label: string }[];
  disabledKeys?: string[];
  isDisabled: boolean;
  onPick: (key: string) => void;
};

function Pick({ label, showLabel, placeholder, value, options, disabledKeys, isDisabled, onPick }: PickProps) {
  return (
    <Select
      size="sm"
      variant="bordered"
      className="max-w-64"
      {...(showLabel ? { label } : { 'aria-label': label })}
      placeholder={placeholder}
      isDisabled={isDisabled}
      isInvalid={value === undefined}
      items={options}
      disabledKeys={disabledKeys}
      selectedKeys={value === undefined ? [] : [value]}
      onSelectionChange={(keys) => {
        const key = Array.from(keys)[0];
        if (key !== undefined) onPick(String(key));
      }}
    >
      {(o) => <SelectItem key={o.key}>{o.label}</SelectItem>}
    </Select>
  );
}

const NO_SPLIT = 'none';

/** Which field each column goes to, and what the values of Priority, Type and Automation status become. */
export default function ImportMatchStep({
  columns: { sheets, columns },
  settings,
  onChange,
  onSheet,
  isDisabled,
  choiceLabels,
  messages,
}: Props) {
  const used = settings.columns.map((c) => c.field);
  const fieldOptions = Object.entries(messages.fields).map(([key, label]) => ({ key, label }));

  const details = (index: number) => {
    const { header, examples, values, valueCount } = columns[index];
    const { field } = settings.columns[index];
    if (isChoice(field)) {
      const chosen = settings.values[field];
      return (
        <div className="flex flex-col gap-2">
          {values.map((text) => (
            <div key={text} className="flex items-center gap-2">
              <span className="w-1/2 break-words">{text}</span>
              <Pick
                label={text}
                placeholder={messages.choose}
                value={typeof chosen[text] === 'number' ? String(chosen[text]) : undefined}
                options={choiceLabels[field].map((label, i) => ({ key: String(i), label }))}
                isDisabled={isDisabled}
                onPick={(key) =>
                  onChange({
                    ...settings,
                    values: { ...settings.values, [field]: { ...chosen, [text]: Number(key) } },
                  })
                }
              />
            </div>
          ))}
          {valueCount > values.length && unmatchedValues(settings, columns, field) > 0 && (
            <p className="text-danger">{messages.too_many_values.replace('{count}', String(valueCount))}</p>
          )}
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-2">
        {field === 'folder' && (
          <Pick
            label={messages.split_folder}
            showLabel
            value={settings.folderSplit ?? NO_SPLIT}
            options={[
              ...[' > ', ' - ', '/'].map((split) => ({ key: split, label: `"${split}"` })),
              { key: NO_SPLIT, label: messages.no_split },
            ]}
            isDisabled={isDisabled}
            onPick={(key) =>
              onChange({ ...settings, folderSplit: key === NO_SPLIT ? null : (key as ImportSettings['folderSplit']) })
            }
          />
        )}
        {field === 'steps' && (
          <Pick
            label={messages.split_steps}
            showLabel
            value={settings.stepSplit}
            options={[
              { key: 'numbered', label: messages.split_numbered },
              { key: 'lines', label: messages.split_lines },
              { key: 'none', label: messages.no_split },
            ]}
            isDisabled={isDisabled}
            onPick={(key) => onChange({ ...settings, stepSplit: key as ImportSettings['stepSplit'] })}
          />
        )}
        {/* the same label the import gives it: parseRows in backend/services/importRows.ts */}
        {field === 'description' && header.toLowerCase() !== 'description' && (
          <p>{messages.added_as.replace('{label}', () => header.split('(')[0].trim() || header)}</p>
        )}
        <ul className="text-default-500">
          {examples.length === 0 && <li>{messages.empty}</li>}
          {examples.map((example) => (
            <li key={example} className="line-clamp-2 break-words">
              {example}
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <>
      <div className="flex items-center gap-3">
        <Pick
          label={messages.sheet}
          showLabel
          value={settings.sheet}
          options={sheets.map((s) => ({ key: s.name, label: s.name }))}
          isDisabled={isDisabled}
          onPick={onSheet}
        />
        <span className="text-sm text-default-500">
          {messages.rows.replace('{count}', String(sheets.find((s) => s.name === settings.sheet)?.rows ?? 0))}
        </span>
      </div>
      {!used.includes('key') && <Alert color="warning" title={messages.no_key} />}
      <table className="w-full text-sm table-fixed">
        <thead>
          <tr className="text-left text-default-500">
            <th className="py-1 pr-3 font-medium w-1/4">{messages.column}</th>
            <th className="py-1 pr-3 font-medium w-1/4">{messages.goes_to}</th>
            <th className="py-1 font-medium">{messages.examples}</th>
          </tr>
        </thead>
        <tbody>
          {settings.columns.map(({ header, field }, index) => (
            <tr key={header} className="border-t dark:border-neutral-700 align-top">
              <th scope="row" className="py-2 pr-3 text-left font-medium break-words">
                {header}
              </th>
              <td className="py-2 pr-3">
                <Pick
                  label={`${header}: ${messages.goes_to}`}
                  value={field}
                  options={fieldOptions}
                  // each field takes one column, except Description
                  disabledKeys={used.filter((f) => f !== field && f !== 'skip' && f !== 'description')}
                  isDisabled={isDisabled}
                  onPick={(key) => onChange(setColumnField(settings, columns, index, key as ImportField, choiceLabels))}
                />
              </td>
              <td className="py-2">{details(index)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

'use client';
import { Button, ButtonGroup, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger } from '@heroui/react';
import { ChevronDown } from 'lucide-react';
import RunCaseStatus from './RunCaseStatus';
import { testRunCaseStatus } from '@/config/selection';
import type { TestRunCaseStatusMessages } from '@/types/status';

type Props = {
  value: number;
  onChange: (status: number) => void;
  size: 'sm' | 'md';
  labels: TestRunCaseStatusMessages;
  moreLabel: string;
  isDisabled?: boolean;
};

// Blocked, Retest, Skipped, Untested: behind the Failed split button
const MORE = [5, 3, 4, 0];

/** Passed, and a Failed split button whose menu holds the other results; the current result is filled in. */
export default function ResultButtons({ value, onChange, size, labels, moreLabel, isDisabled }: Props) {
  const label = (status: number) => labels[testRunCaseStatus[status].uid];
  const inMenu = MORE.includes(value) && value !== 0;
  return (
    <div className="flex items-center gap-2">
      <Button
        size={size}
        color="success"
        variant={value === 1 ? 'solid' : 'flat'}
        aria-pressed={value === 1}
        isDisabled={isDisabled}
        onPress={() => onChange(1)}
      >
        {label(1)}
      </Button>
      <ButtonGroup size={size} isDisabled={isDisabled}>
        <Button
          color="danger"
          className={value === 2 ? '' : 'text-danger-700 dark:text-danger-600'}
          variant={value === 2 ? 'solid' : 'flat'}
          aria-pressed={value === 2}
          onPress={() => onChange(2)}
        >
          {label(2)}
        </Button>
        <Dropdown>
          <DropdownTrigger>
            <Button isIconOnly color="danger" variant="flat" aria-label={moreLabel}>
              <ChevronDown size={16} />
            </Button>
          </DropdownTrigger>
          <DropdownMenu aria-label={moreLabel} selectionMode="single" selectedKeys={[String(value)]}>
            {MORE.map((status) => (
              <DropdownItem
                key={String(status)}
                startContent={<RunCaseStatus uid={testRunCaseStatus[status].uid} />}
                onPress={() => onChange(status)}
              >
                {label(status)}
              </DropdownItem>
            ))}
          </DropdownMenu>
        </Dropdown>
      </ButtonGroup>
      {inMenu && (
        <span className="flex items-center gap-1 text-sm" data-testid="result-current">
          <RunCaseStatus uid={testRunCaseStatus[value].uid} />
          {label(value)}
        </span>
      )}
    </div>
  );
}

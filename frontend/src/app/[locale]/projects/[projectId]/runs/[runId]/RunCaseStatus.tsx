import { Circle, CircleCheck, CircleDashed, CircleX, CircleSlash2, CircleAlert } from 'lucide-react';

/** Each run-case status's colour, by status code (untested, passed, failed, retest, skipped, blocked). */
export const runCaseStatusColors = ['#d4d4d8', '#17c964', '#f31260', '#9353d3', '#a1a1aa', '#f5a524'];

type Props = {
  uid: string;
};

export default function RunCaseStatus({ uid }: Props) {
  if (uid === 'untested') {
    return <Circle size={16} color={runCaseStatusColors[0]} />;
  } else if (uid === 'passed') {
    return <CircleCheck size={16} color={runCaseStatusColors[1]} />;
  } else if (uid === 'retest') {
    return <CircleDashed size={16} color={runCaseStatusColors[3]} />;
  } else if (uid === 'failed') {
    return <CircleX size={16} color={runCaseStatusColors[2]} />;
  } else if (uid === 'skipped') {
    return <CircleSlash2 size={16} color={runCaseStatusColors[4]} />;
  } else if (uid === 'blocked') {
    return <CircleAlert size={16} color={runCaseStatusColors[5]} />;
  }
}

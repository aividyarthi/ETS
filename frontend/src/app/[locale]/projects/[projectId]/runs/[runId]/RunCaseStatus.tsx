import { Circle, CircleCheck, CircleDashed, CircleX, CircleSlash2, CircleAlert } from 'lucide-react';

const ICONS = {
  untested: { Icon: Circle, look: 'text-default-400' },
  passed: { Icon: CircleCheck, look: 'text-success-700' },
  failed: { Icon: CircleX, look: 'text-danger-600' },
  retest: { Icon: CircleDashed, look: 'text-secondary-600' },
  skipped: { Icon: CircleSlash2, look: 'text-default-500' },
  blocked: { Icon: CircleAlert, look: 'text-warning-700' },
};

export default function RunCaseStatus({ uid }: { uid: keyof typeof ICONS }) {
  const { Icon, look } = ICONS[uid];
  return <Icon size={16} className={`shrink-0 ${look}`} />;
}

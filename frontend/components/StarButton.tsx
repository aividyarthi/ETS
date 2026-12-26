import { Button } from '@heroui/react';
import { Star } from 'lucide-react';

type Props = { label: string; isStarred: boolean; onChange: (isStarred: boolean) => void };

export default function StarButton({ label, isStarred, onChange }: Props) {
  return (
    <Button
      isIconOnly
      size="sm"
      variant="light"
      aria-label={label}
      aria-pressed={isStarred}
      className="shrink-0"
      onPress={() => onChange(!isStarred)}
    >
      <Star size={16} className={isStarred ? 'fill-warning text-warning-600' : 'text-default-500'} />
    </Button>
  );
}

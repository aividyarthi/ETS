import { useState, type ComponentProps } from 'react';
import { Input } from '@heroui/react';
import { Eye, EyeOff } from 'lucide-react';

type Props = Omit<ComponentProps<typeof Input>, 'type' | 'endContent' | 'label'> & { label: string; showLabel: string };

/** A password field with a button that shows what was typed. */
export default function PasswordInput({ showLabel, ...props }: Props) {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <Input
      {...props}
      type={isVisible ? 'text' : 'password'}
      endContent={
        <button
          className="rounded-sm p-1 text-default-500"
          type="button"
          aria-label={`${showLabel}: ${props.label}`}
          aria-pressed={isVisible}
          onClick={() => setIsVisible(!isVisible)}
        >
          {isVisible ? <Eye size={18} /> : <EyeOff size={18} />}
        </button>
      }
    />
  );
}

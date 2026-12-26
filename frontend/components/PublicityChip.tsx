import { Chip } from '@heroui/react';
import { Globe, Lock } from 'lucide-react';

type Props = {
  isPublic: boolean;
  publicText: string;
  privateText: string;
};

export default function PublicityChip({ isPublic, publicText, privateText }: Props) {
  const Icon = isPublic ? Globe : Lock;
  return (
    <Chip size="sm" variant="bordered" className="border border-divider px-2" startContent={<Icon size={12} />}>
      {isPublic ? publicText : privateText}
    </Chip>
  );
}

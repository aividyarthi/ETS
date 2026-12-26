import Image from 'next/image';
import { Link, NextUiLinkClasses } from '@/src/i18n/routing';
import { LocaleCodeType } from '@/types/locale';

type Props = {
  locale: LocaleCodeType;
};

export default function Footer({ locale }: Props) {
  return (
    <div className="w-full text-center py-2 px-6 flex flex-wrap justify-center items-center gap-4 text-default-500">
      <Image src="/favicon/icon-192.png" width={32} height={32} alt="Logo" />
      <div>© 2024-present UnitTCMS contributors · Emma Test Studio, GPLv3</div>

      <Link href={'/health'} locale={locale} className={`${NextUiLinkClasses} text-default-500! hover:text-foreground`}>
        Status
      </Link>
    </div>
  );
}

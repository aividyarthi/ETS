'use client';
import { useContext, useEffect, useState, type ComponentProps } from 'react';
import { Image } from '@heroui/react';
import { TokenContext } from '@/utils/TokenProvider';
import { fetchAttachmentBlob } from '@/utils/attachmentDownload';
import { logError } from '@/utils/errorHandler';

type Props = Omit<ComponentProps<typeof Image>, 'src'> & { attachmentId: number };

// Attachments need a login, so an <img src> can't point at them; load them with the token instead.
export default function AttachmentImage({ attachmentId, ...props }: Props) {
  const jwt = useContext(TokenContext).token.access_token;
  const [src, setSrc] = useState<string>();

  useEffect(() => {
    let objectUrl: string | undefined;
    let cancelled = false;
    fetchAttachmentBlob(jwt, attachmentId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch((error: unknown) => logError('Error loading attachment preview', error));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [jwt, attachmentId]);

  return <Image {...props} src={src} />;
}

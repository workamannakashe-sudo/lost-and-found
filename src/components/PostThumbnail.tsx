import { useEffect, useState } from 'react';
import { ItemPhoto } from './ItemPhoto';
import { getSignedPostImageUrl } from '../lib/db';
import { cn } from '../lib/utils';
import type { FeedTab } from '../types';

interface PostThumbnailProps {
  path: string | null | undefined;
  showPhoto?: boolean;
  alt: string;
  kind: FeedTab;
  category: string;
  className?: string;
}

export function PostThumbnail({
  path,
  showPhoto = true,
  alt,
  kind,
  category,
  className = 'h-16 w-20 rounded-[14px]',
}: PostThumbnailProps) {
  const isDirectUrl = Boolean(
    path && (path.startsWith('/') || path.startsWith('http://') || path.startsWith('https://'))
  );
  const [url, setUrl] = useState(() => (showPhoto && isDirectUrl ? path ?? '' : ''));

  useEffect(() => {
    let active = true;
    if (!showPhoto || !path) {
      setUrl('');
      return;
    }
    if (isDirectUrl) {
      setUrl(path);
      return;
    }
    getSignedPostImageUrl(path).then((signed) => {
      if (active) setUrl(signed);
    });
    return () => {
      active = false;
    };
  }, [path, showPhoto, isDirectUrl]);

  return (
    <div className={cn('shrink-0 overflow-hidden', className)}>
      <ItemPhoto
        src={showPhoto ? url : ''}
        alt={alt}
        type={kind}
        category={category}
        aspectClass="h-full"
        className="h-full w-full rounded-[inherit]"
      />
    </div>
  );
}

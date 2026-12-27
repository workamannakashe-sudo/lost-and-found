import { useEffect, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  CreditCard,
  CupSoda,
  Gem,
  KeyRound,
  Package,
  Shirt,
  Smartphone,
  Trophy,
} from 'lucide-react';
import type { FeedTab } from '../types';
import { cn } from '../lib/utils';

interface ItemPhotoProps {
  src: string;
  alt: string;
  type: FeedTab;
  category: string;
  className?: string;
  imgClassName?: string;
  aspectClass?: string;
  onClick?: () => void;
}

function getCategoryIcon(category: string) {
  const lower = category.toLowerCase();
  if (lower.includes('card') || lower.includes('doc')) return CreditCard;
  if (lower.includes('elect')) return Smartphone;
  if (lower.includes('key')) return KeyRound;
  if (lower.includes('bag') || lower.includes('wallet')) return Briefcase;
  if (lower.includes('book') || lower.includes('note')) return BookOpen;
  if (lower.includes('bottle') || lower.includes('lunch')) return CupSoda;
  if (lower.includes('jewel') || lower.includes('access')) return Gem;
  if (lower.includes('cloth')) return Shirt;
  if (lower.includes('sport')) return Trophy;
  return Package;
}

export function ItemPhoto({
  src,
  alt,
  type,
  category,
  className,
  imgClassName,
  aspectClass = 'aspect-[4/3]',
  onClick,
}: ItemPhotoProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  const showFallback = !src || failed;
  const Icon = getCategoryIcon(category);

  const fallbackBg =
    type === 'lost'
      ? 'from-blue-100 via-sky-50 to-indigo-100 text-blue-700'
      : 'from-orange-100 via-amber-50 to-rose-100 text-orange-700';

  const content = (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-[20px] bg-gradient-to-br',
        fallbackBg,
        aspectClass,
        className
      )}
    >
      {showFallback ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-white/75 shadow-inner">
            <Icon className="h-7 w-7" aria-hidden="true" />
          </div>
          <span className="max-w-[180px] truncate text-xs font-medium text-slate-700">
            {src ? 'Photo unavailable' : 'No photo provided'}
          </span>
        </div>
      ) : (
        <>
          {!loaded && <div className="skeleton-shimmer absolute inset-0" aria-hidden="true" />}
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={cn(
              'h-full w-full object-cover transition-opacity duration-300',
              loaded ? 'opacity-100' : 'opacity-0',
              imgClassName
            )}
          />
        </>
      )}
    </div>
  );

  if (onClick && !showFallback) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="block w-full cursor-zoom-in rounded-[20px] focus-visible:outline-2 focus-visible:outline-blue-600"
        aria-label={`View larger photo of ${alt}`}
      >
        {content}
      </button>
    );
  }

  return content;
}

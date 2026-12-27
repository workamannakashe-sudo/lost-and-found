import { memo, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, Clock, MapPin, Package, Search, Sparkles } from 'lucide-react';
import { ItemPhoto } from './ItemPhoto';
import { getSignedPostImageUrl } from '../lib/db';
import { cn, formatDisplayDate, timeAgo } from '../lib/utils';
import type { FeedItem } from '../types';

interface FeedCardProps {
  item: FeedItem;
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  open: { label: 'Open', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  pending: { label: 'Pending (30d+)', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  expired: { label: 'Expired', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  returned: { label: 'Returned', className: 'bg-blue-50 text-blue-800 border-blue-200' },
  closed: { label: 'Closed', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  disposed: { label: 'Disposed', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  hidden: { label: 'Hidden', className: 'bg-red-50 text-red-800 border-red-200' },
};

export const FeedCard = memo(function FeedCard({ item }: FeedCardProps) {
  const isLost = item.kind === 'lost';
  const isDirectUrl = Boolean(
    item.image_path &&
      (item.image_path.startsWith('/') ||
        item.image_path.startsWith('http://') ||
        item.image_path.startsWith('https://'))
  );
  const [photoUrl, setPhotoUrl] = useState(() =>
    item.show_photo && isDirectUrl ? item.image_path ?? '' : ''
  );

  useEffect(() => {
    let active = true;
    if (!item.show_photo || !item.image_path) {
      setPhotoUrl('');
      return;
    }
    if (isDirectUrl) {
      setPhotoUrl(item.image_path);
      return;
    }
    getSignedPostImageUrl(item.image_path).then((url) => {
      if (active) setPhotoUrl(url);
    });
    return () => {
      active = false;
    };
  }, [item.show_photo, item.image_path, isDirectUrl]);

  const statusMeta = STATUS_META[item.status] ?? {
    label: item.status,
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <article className="clay-card flex h-full flex-col overflow-hidden p-3 transition-transform duration-200 hover:-translate-y-0.5 sm:p-3.5">
      <Link
        to={`/post/${item.id}`}
        className="group block flex-1 rounded-[18px] focus-visible:outline-2 focus-visible:outline-[#5a87b4]"
      >
        <div
          className={cn(
            'relative rounded-[20px] p-1.5',
            isLost ? 'bg-[#d8e6f4]' : 'bg-[#fce6dc]'
          )}
        >
          <ItemPhoto
            src={item.show_photo ? photoUrl : ''}
            alt={item.item_name}
            type={item.kind}
            category={item.category_name}
            className="rounded-[16px]"
          />

          <span
            className={cn(
              'absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm',
              isLost ? 'bg-[#5a87b4] text-white' : 'bg-[#f58152] text-white'
            )}
          >
            {isLost ? <Search className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
            <span>{isLost ? 'Lost' : 'Found'}</span>
          </span>

          <span
            className={cn(
              'absolute top-3 right-3 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm',
              statusMeta.className
            )}
          >
            {item.status === 'returned' ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <Clock className="h-3 w-3" />
            )}
            <span>{statusMeta.label}</span>
          </span>
        </div>

        <div className="mt-3 space-y-2 px-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 text-base font-semibold text-slate-900 group-hover:text-[#48719c]">
              {item.item_name}
            </h3>
            <span className="shrink-0 text-[11px] font-medium text-slate-500">
              {timeAgo(item.created_at)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#edf3f9] px-2.5 py-0.5 font-medium text-[#48719c]">
              <Package className="h-3 w-3" />
              {item.category_name}
            </span>
            {item.colour && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                {item.colour}
              </span>
            )}
          </div>

          <div className="space-y-1 pt-0.5 text-xs text-slate-600">
            <p className="flex items-center gap-1.5 truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#5a87b4]" />
              <span className="truncate">{item.place}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#5a87b4]" />
              <span>{formatDisplayDate(item.event_date)}</span>
            </p>
          </div>
        </div>
      </Link>
    </article>
  );
});

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  Copy,
  Loader2,
  MapPin,
  Package,
  Palette,
  Share2,
  Tag,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ItemPhoto } from '../components/ItemPhoto';
import { useToast } from '../components/ToastContext';
import { fetchPostById, getSignedPostImageUrl } from '../lib/db';
import {
  buildPostUrl,
  buildWhatsAppShareUrl,
  cn,
  copyTextToClipboard,
  formatDisplayDate,
} from '../lib/utils';
import type { FeedItem } from '../types';

export function PostDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();

  const [item, setItem] = useState<FeedItem | null>(null);
  const [photoUrl, setPhotoUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError('');

    fetchPostById(id)
      .then(async (found) => {
        if (!active) return;
        setItem(found);
        if (found?.show_photo && found.image_path) {
          const url = await getSignedPostImageUrl(found.image_path);
          if (active) setPhotoUrl(url);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load item.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const handleCopyLink = async () => {
    if (!item) return;
    const ok = await copyTextToClipboard(buildPostUrl(item.id));
    if (ok) {
      setCopied(true);
      showToast('Post link copied.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      showToast('Could not copy link.', 'error');
    }
  };

  return (
    <AppShell>
      <div className="mb-4">
        <Link
          to="/"
          className="clay-btn inline-flex min-h-[42px] items-center gap-1.5 px-4 text-xs font-semibold text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to feed</span>
        </Link>
      </div>

      {loading ? (
        <div className="clay-card flex items-center justify-center gap-2 p-10 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
          <span>Loading item details...</span>
        </div>
      ) : error ? (
        <div className="clay-card flex flex-col items-center gap-3 p-8 text-center">
          <AlertCircle className="h-8 w-8 text-red-600" />
          <p className="text-sm font-medium text-slate-800">{error}</p>
        </div>
      ) : !item ? (
        <div className="clay-card flex flex-col items-center gap-3 p-8 text-center">
          <h1 className="text-lg font-semibold text-slate-900">Item not found</h1>
          <p className="text-sm text-slate-600">
            This post may have been returned, closed, or expired.
          </p>
          <Link to="/" className="clay-btn-lost inline-flex min-h-[44px] items-center px-5 text-sm font-semibold">
            Return to Home
          </Link>
        </div>
      ) : (
        <div className="clay-card overflow-hidden p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <ItemPhoto
                src={item.show_photo ? photoUrl : ''}
                alt={item.item_name}
                type={item.kind}
                category={item.category_name}
              />
              {!item.show_photo && (
                <p className="mt-2 text-xs text-slate-500">
                  Photos are hidden for {item.category_name} items to protect personal details.
                </p>
              )}
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-semibold text-white',
                    item.kind === 'lost' ? 'bg-[#5a87b4]' : 'bg-[#f58152]'
                  )}
                >
                  {item.kind === 'lost' ? 'Lost item' : 'Found item'}
                </span>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-800 capitalize">
                  Status: {item.status}
                </span>
              </div>

              <h1 className="text-2xl font-semibold text-slate-900">{item.item_name}</h1>

              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div className="clay-soft p-3">
                  <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <Package className="h-3.5 w-3.5" />
                    Category
                  </dt>
                  <dd className="mt-1 font-medium text-slate-900">{item.category_name}</dd>
                </div>

                <div className="clay-soft p-3">
                  <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {item.kind === 'lost' ? 'Last seen place' : 'Found place'}
                  </dt>
                  <dd className="mt-1 font-medium text-slate-900">{item.place}</dd>
                </div>

                <div className="clay-soft p-3">
                  <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <Calendar className="h-3.5 w-3.5" />
                    Date
                  </dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {formatDisplayDate(item.event_date)}
                  </dd>
                </div>

                {(item.brand || item.colour) && (
                  <div className="clay-soft p-3">
                    <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                      {item.brand ? <Tag className="h-3.5 w-3.5" /> : <Palette className="h-3.5 w-3.5" />}
                      Brand / Colour
                    </dt>
                    <dd className="mt-1 font-medium text-slate-900">
                      {[item.brand, item.colour].filter(Boolean).join(' · ')}
                    </dd>
                  </div>
                )}
              </dl>

              {item.description && (
                <div className="clay-soft p-3.5">
                  <h2 className="text-xs font-semibold text-slate-500 uppercase">Description</h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                    {item.description}
                  </p>
                </div>
              )}

              {item.kind === 'found' && item.desk_name && (
                <div className="rounded-[20px] border border-orange-200 bg-orange-50 p-4">
                  <div className="flex items-start gap-2.5">
                    <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-[#e06a3b]" />
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Visit desk to claim: {item.desk_name}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-700">
                        Location: {item.desk_location}. Bring your college photo ID and be ready to
                        describe an identifying detail.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <a
                  href={buildWhatsAppShareUrl(item.item_name, item.place, buildPostUrl(item.id))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="clay-btn-success inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 px-4 text-sm font-semibold"
                >
                  <Share2 className="h-4 w-4" />
                  <span>Share on WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="clay-btn inline-flex min-h-[46px] items-center justify-center gap-1.5 px-4 text-sm font-semibold text-slate-800"
                >
                  {copied ? <Check className="h-4 w-4 text-green-700" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? 'Copied' : 'Copy link'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

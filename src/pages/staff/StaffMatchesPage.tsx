import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { PaginationControls } from '../../components/PaginationControls';
import { PostThumbnail } from '../../components/PostThumbnail';
import { useToast } from '../../components/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchMatches,
  notifyMatchOwner,
  sendNoticeEmail,
  setMatchState,
  STAFF_ADMIN_PAGE_SIZE,
  type MatchRow,
} from '../../lib/staffAdminDb';
import { cn, formatDisplayDate } from '../../lib/utils';

export function StaffMatchesPage() {
  const { isOnline } = useAuth();
  const { showToast } = useToast();

  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<'suggested' | 'confirmed' | 'rejected'>('suggested');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clipBusy, setClipBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchMatches(page, STAFF_ADMIN_PAGE_SIZE, filter);
      setMatches(res.rows);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load matches.');
    } finally {
      setLoading(false);
    }
  }, [page, filter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSetState = async (
    matchId: string,
    state: 'suggested' | 'confirmed' | 'rejected'
  ) => {
    if (!isOnline) {
      showToast('You are offline.', 'error');
      return;
    }
    setBusyId(matchId);
    try {
      await setMatchState(matchId, state);
      showToast(`Match marked as ${state}.`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update match.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleNotify = async (matchId: string) => {
    if (!isOnline) {
      showToast('You are offline.', 'error');
      return;
    }
    setBusyId(matchId);
    try {
      const res = await notifyMatchOwner(matchId);
      if (res.email_status === 'sent') {
        showToast('Owner notified and email sent.', 'success');
      } else {
        showToast('In-app notice created for owner (email skipped/failed).', 'success');
      }
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not notify owner.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRetryEmail = async (notificationId: string) => {
    setBusyId(notificationId);
    try {
      const res = await sendNoticeEmail(notificationId);
      showToast(
        res.email_status === 'sent' ? 'Email sent.' : 'Email retry failed.',
        res.email_status === 'sent' ? 'success' : 'error'
      );
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const handleComputeImageScores = async () => {
    if (!isOnline) {
      showToast('You are offline.', 'error');
      return;
    }
    setClipBusy(true);
    try {
      const [{ attachClipEmbeddingInBackground }, { getSignedPostImageUrl }] = await Promise.all([
        import('../../lib/clip'),
        import('../../lib/db'),
      ]);
      const targets = matches.slice(0, 10);
      let processed = 0;
      for (const m of targets) {
        const lostPath = m.lost_posts?.post_images?.[0]?.path;
        const foundPath = m.found_items?.post_images?.[0]?.path;
        if (lostPath) {
          const url = await getSignedPostImageUrl(lostPath);
          if (url) {
            const resp = await fetch(url);
            if (resp.ok) {
              const saved = await attachClipEmbeddingInBackground('lost', m.lost_post_id, await resp.blob());
              if (saved) processed++;
            }
          }
        }
        if (foundPath && (m.found_items?.categories?.show_photo ?? true)) {
          const url = await getSignedPostImageUrl(foundPath);
          if (url) {
            const resp = await fetch(url);
            if (resp.ok) {
              const saved = await attachClipEmbeddingInBackground('found', m.found_item_id, await resp.blob());
              if (saved) processed++;
            }
          }
        }
      }
      showToast(`Image scoring finished (${processed} photos saved).`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image model unavailable.', 'error');
    } finally {
      setClipBusy(false);
    }
  };

  const visible = matches;

  return (
    <AppShell>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Match suggestions</h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            Compare lost and found items side by side. Decisions can be changed anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleComputeImageScores}
            disabled={clipBusy || matches.length === 0}
            className="clay-btn inline-flex min-h-[40px] items-center gap-1.5 px-3.5 text-xs font-semibold text-[#48719c] disabled:opacity-60"
          >
            {clipBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{clipBusy ? 'Scoring photos...' : 'Score photos (CLIP)'}</span>
          </button>

          <div className="flex flex-wrap items-center gap-1 rounded-[16px] bg-[#edf3f9] p-1">
          {(['suggested', 'confirmed', 'rejected'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setFilter(tab);
                setPage(1);
              }}
              className={cn(
                'min-h-[38px] rounded-[12px] px-3 text-xs font-semibold capitalize',
                filter === tab ? 'bg-[#5a87b4] text-white' : 'text-slate-700'
              )}
            >
              {tab}
              {filter === tab ? ` (${total})` : ''}
            </button>
          ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="clay-card flex items-center justify-center gap-2 p-8 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
          <span>Loading matches...</span>
        </div>
      ) : error ? (
        <div className="clay-card flex flex-col items-center gap-3 p-8 text-center">
          <AlertCircle className="h-8 w-8 text-red-600" />
          <p className="text-sm text-slate-700">{error}</p>
          <button
            type="button"
            onClick={load}
            className="clay-btn-lost min-h-[44px] px-5 text-sm font-semibold"
          >
            Retry
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="clay-card flex flex-col items-center gap-2 p-8 text-center">
          <Sparkles className="h-7 w-7 text-[#5a87b4]" />
          <p className="text-sm font-medium text-slate-700">No {filter} matches.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((m) => {
            const latestNotice = m.notifications?.[0];
            const busy = busyId === m.id;
            return (
              <div key={m.id} className="clay-card p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-[#edf3f9] px-3 py-1 text-xs font-bold text-[#48719c]">
                    Match score: {m.score}
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 capitalize">
                    {m.state}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="clay-soft flex gap-3 border-l-4 border-l-[#5a87b4] p-3.5">
                    <PostThumbnail
                      path={m.lost_posts?.post_images?.[0]?.path}
                      alt={m.lost_posts?.item_name ?? 'Lost item'}
                      kind="lost"
                      category={m.lost_posts?.categories?.name ?? 'Other'}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-[#48719c] uppercase">Lost post</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {m.lost_posts?.item_name}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        Place: {m.lost_posts?.place} · Date:{' '}
                        {formatDisplayDate(m.lost_posts?.lost_date ?? '')}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        Brand/Colour:{' '}
                        {[m.lost_posts?.brand, m.lost_posts?.colour].filter(Boolean).join(' · ') ||
                          '—'}
                      </p>
                      {m.lost_posts?.lost_secrets?.hidden_detail && (
                        <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-950">
                          <strong>Private detail:</strong> {m.lost_posts.lost_secrets.hidden_detail}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="clay-soft flex gap-3 border-l-4 border-l-[#f58152] p-3.5">
                    <PostThumbnail
                      path={m.found_items?.post_images?.[0]?.path}
                      showPhoto={m.found_items?.categories?.show_photo ?? true}
                      alt={m.found_items?.item_name ?? 'Found item'}
                      kind="found"
                      category={m.found_items?.categories?.name ?? 'Other'}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-[#e06a3b] uppercase">Found item</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {m.found_items?.item_name}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        Place: {m.found_items?.place} · Date:{' '}
                        {formatDisplayDate(m.found_items?.found_date ?? '')}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        Desk: {m.found_items?.desks?.name ?? '—'} · Shelf:{' '}
                        {m.found_items?.found_private?.shelf || '—'}
                      </p>
                      {m.found_items?.found_private?.hidden_detail && (
                        <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-950">
                          <strong>Private detail:</strong>{' '}
                          {m.found_items.found_private.hidden_detail}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {m.state !== 'confirmed' && (
                    <button
                      type="button"
                      onClick={() => handleSetState(m.id, 'confirmed')}
                      disabled={busy}
                      className="clay-btn-lost inline-flex min-h-[42px] items-center gap-1.5 px-4 text-xs font-semibold"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Confirm</span>
                    </button>
                  )}

                  {m.state !== 'rejected' && (
                    <button
                      type="button"
                      onClick={() => handleSetState(m.id, 'rejected')}
                      disabled={busy}
                      className="clay-btn inline-flex min-h-[42px] items-center gap-1.5 px-4 text-xs font-semibold text-red-700"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>
                  )}

                  {m.state !== 'suggested' && (
                    <button
                      type="button"
                      onClick={() => handleSetState(m.id, 'suggested')}
                      disabled={busy}
                      className="clay-btn inline-flex min-h-[42px] items-center gap-1.5 px-4 text-xs font-semibold text-slate-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset to Suggested</span>
                    </button>
                  )}

                  {m.state === 'confirmed' && !latestNotice && (
                    <button
                      type="button"
                      onClick={() => handleNotify(m.id)}
                      disabled={busy}
                      className="clay-btn-found inline-flex min-h-[42px] items-center gap-1.5 px-4 text-xs font-semibold"
                    >
                      <Bell className="h-3.5 w-3.5" />
                      <span>Notify owner</span>
                    </button>
                  )}

                  {latestNotice && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-700">
                        Notified · Email: {latestNotice.email_status}
                      </span>
                      {latestNotice.email_status === 'failed' && (
                        <button
                          type="button"
                          onClick={() => handleRetryEmail(latestNotice.id)}
                          disabled={busyId === latestNotice.id}
                          className="clay-btn inline-flex min-h-[38px] items-center gap-1 px-3 text-xs font-semibold text-[#48719c]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Retry email</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PaginationControls
        page={page}
        total={total}
        pageSize={STAFF_ADMIN_PAGE_SIZE}
        onPageChange={setPage}
      />
    </AppShell>
  );
}

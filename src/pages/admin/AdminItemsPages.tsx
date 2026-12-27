import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { useToast } from '../../components/ToastContext';
import {
  disposeFoundItem,
  fetchAdminFoundItems,
  fetchAdminLostPosts,
  fetchAdminReturns,
  fetchMatches,
  reopenReturn,
  type AdminLostRow,
  type MatchRow,
  type ReturnRow,
  type StaffFoundRow,
} from '../../lib/staffAdminDb';
import { formatDisplayDate } from '../../lib/utils';

export function AdminLostPage() {
  const [rows, setRows] = useState<AdminLostRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchAdminLostPosts()
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminLayout title="Lost Posts" subtitle="All student lost reports.">
      {loading ? (
        <div className="clay-card flex justify-center p-8">
          <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
        </div>
      ) : error ? (
        <div className="clay-card flex items-center gap-2 p-6 text-sm text-red-700">
          <AlertCircle className="h-5 w-5" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {rows.map((r) => (
            <div key={r.id} className="clay-card flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-slate-900">{r.item_name}</p>
                <p className="text-xs text-slate-600">
                  {r.poster_name} · {r.categories?.name ?? 'Other'} · {r.place} ·{' '}
                  {formatDisplayDate(r.lost_date)}
                </p>
              </div>
              <span className="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800 capitalize">
                {r.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </AdminLayout>
  );
}

export function AdminFoundPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<StaffFoundRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [disposeTarget, setDisposeTarget] = useState<StaffFoundRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetchAdminFoundItems()
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDispose = async () => {
    if (!disposeTarget || reason.trim().length < 5) {
      showToast('Reason must be at least 5 characters.', 'error');
      return;
    }
    setBusy(true);
    try {
      await disposeFoundItem(disposeTarget.id, reason);
      showToast('Expired item marked as disposed.', 'success');
      setDisposeTarget(null);
      setReason('');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Dispose failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout title="Found Items" subtitle="Dispose expired items (60d+) with a reason.">
      {loading ? (
        <div className="clay-card flex justify-center p-8">
          <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
        </div>
      ) : error ? (
        <div className="clay-card flex items-center gap-2 p-6 text-sm text-red-700">
          <AlertCircle className="h-5 w-5" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {rows.map((r) => (
            <div key={r.id} className="clay-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-slate-900">{r.item_name}</p>
                <p className="text-xs text-slate-600">
                  {r.desks?.name} · {r.place} · {formatDisplayDate(r.found_date)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800 capitalize">
                  {r.status}
                </span>
                {r.status === 'expired' && (
                  <button
                    type="button"
                    onClick={() => {
                      setDisposeTarget(r);
                      setReason('');
                    }}
                    className="clay-btn inline-flex min-h-[40px] items-center gap-1 px-3 text-xs font-semibold text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Dispose</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {disposeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="glass-modal w-full max-w-md rounded-[28px] p-6">
            <h3 className="text-lg font-semibold text-slate-900">Dispose expired item</h3>
            <p className="mt-1 text-xs text-slate-600">{disposeTarget.item_name}</p>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Disposal reason (min 5 characters)..."
              className="clay-input mt-3 w-full p-3 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisposeTarget(null)}
                disabled={busy}
                className="clay-btn min-h-[44px] px-4 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDispose}
                disabled={busy}
                className="min-h-[44px] rounded-[20px] bg-red-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy ? 'Saving...' : 'Confirm dispose'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

export function AdminReturnedPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<ReturnRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reopenTarget, setReopenTarget] = useState<ReturnRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetchAdminReturns()
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleReopen = async () => {
    if (!reopenTarget || reason.trim().length < 5) {
      showToast('Reason must be at least 5 characters.', 'error');
      return;
    }
    setBusy(true);
    try {
      await reopenReturn(reopenTarget.id, reason);
      showToast('Return cancelled and item reopened.', 'success');
      setReopenTarget(null);
      setReason('');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Reopen failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout title="Returned Items" subtitle="Permanent return records. Admins can reopen with a reason.">
      {loading ? (
        <div className="clay-card flex justify-center p-8">
          <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
        </div>
      ) : error ? (
        <div className="clay-card flex items-center gap-2 p-6 text-sm text-red-700">
          <AlertCircle className="h-5 w-5" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {rows.map((r) => (
            <div key={r.id} className="clay-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-slate-900">
                  {r.found_items?.item_name ?? r.found_item_id} → {r.receiver_name} ({r.college_id})
                </p>
                <p className="text-xs text-slate-600">
                  {r.department} · {r.phone} · {r.email}
                </p>
                <p className="mt-1 text-xs text-slate-500">Note: {r.verification_note}</p>
                {r.cancelled_at && (
                  <p className="mt-1 text-xs font-semibold text-red-700">
                    Reopened: {r.cancel_reason}
                  </p>
                )}
              </div>
              {!r.cancelled_at && (
                <button
                  type="button"
                  onClick={() => {
                    setReopenTarget(r);
                    setReason('');
                  }}
                  className="clay-btn inline-flex min-h-[40px] shrink-0 items-center gap-1.5 px-3.5 text-xs font-semibold text-amber-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reopen</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {reopenTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="glass-modal w-full max-w-md rounded-[28px] p-6">
            <h3 className="text-lg font-semibold text-slate-900">Reopen return</h3>
            <p className="mt-1 text-xs text-slate-600">
              Enter a reason (min 5 characters). This cancels the return and reopens the item.
            </p>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for reopening..."
              className="clay-input mt-3 w-full p-3 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReopenTarget(null)}
                disabled={busy}
                className="clay-btn min-h-[44px] px-4 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReopen}
                disabled={busy}
                className="clay-btn-lost min-h-[44px] px-5 text-sm font-semibold disabled:opacity-60"
              >
                {busy ? 'Reopening...' : 'Confirm reopen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

export function AdminMatchesPage() {
  const [rows, setRows] = useState<MatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchMatches()
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminLayout title="Matches" subtitle="All suggested, confirmed, and rejected matches.">
      {loading ? (
        <div className="clay-card flex justify-center p-8">
          <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
        </div>
      ) : error ? (
        <div className="clay-card flex items-center gap-2 p-6 text-sm text-red-700">
          <AlertCircle className="h-5 w-5" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {rows.map((m) => (
            <div key={m.id} className="clay-card flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-slate-900">
                  {m.lost_posts?.item_name} ↔ {m.found_items?.item_name}
                </p>
                <p className="text-xs text-slate-600">Score: {m.score}</p>
              </div>
              <span className="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800 capitalize">
                {m.state}
              </span>
            </div>
          ))}
        </div>
      )}
    </AdminLayout>
  );
}

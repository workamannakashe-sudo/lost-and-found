import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRightLeft,
  ClipboardCheck,
  Clock,
  EyeOff,
  Loader2,
  PackagePlus,
  Sparkles,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { PaginationControls } from '../../components/PaginationControls';
import { useToast } from '../../components/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { fetchDesks } from '../../lib/db';
import {
  confirmItemTransfer,
  fetchStaffFoundItems,
  fetchSuggestedMatchesCount,
  hidePostItem,
  requestItemTransfer,
  STAFF_ADMIN_PAGE_SIZE,
  type StaffFoundRow,
} from '../../lib/staffAdminDb';
import { formatDisplayDate } from '../../lib/utils';
import type { Desk } from '../../types';

export function StaffHomePage() {
  const { user, isOnline } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<StaffFoundRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [desks, setDesks] = useState<Desk[]>([]);
  const [pendingMatchesCount, setPendingMatchesCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Transfer / Hide modal state
  const [transferTarget, setTransferTarget] = useState<StaffFoundRow | null>(null);
  const [transferDeskId, setTransferDeskId] = useState('');
  const [confirmShelf, setConfirmShelf] = useState('');
  const [hideTarget, setHideTarget] = useState<StaffFoundRow | null>(null);
  const [hideReason, setHideReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [foundRes, deskRows, suggestedCount] = await Promise.all([
        fetchStaffFoundItems(page),
        fetchDesks(),
        fetchSuggestedMatchesCount(),
      ]);
      setItems(foundRes.rows);
      setTotal(foundRes.total);
      setDesks(deskRows);
      setPendingMatchesCount(suggestedCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load staff desk data.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const oldItems = items.filter((i) => i.status === 'pending' || i.status === 'expired');

  const handleRequestTransfer = async () => {
    if (!transferTarget || !transferDeskId) return;
    if (!isOnline) {
      showToast('You are offline.', 'error');
      return;
    }
    setActionBusy(true);
    try {
      await requestItemTransfer(transferTarget.id, Number(transferDeskId));
      showToast('Transfer requested. Another staff member must confirm it.', 'success');
      setTransferTarget(null);
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Transfer failed.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmTransfer = async (item: StaffFoundRow) => {
    if (!isOnline) {
      showToast('You are offline.', 'error');
      return;
    }
    setActionBusy(true);
    try {
      await confirmItemTransfer(item.id, confirmShelf.trim());
      showToast('Transfer confirmed.', 'success');
      setTransferTarget(null);
      setConfirmShelf('');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not confirm transfer.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleHide = async () => {
    if (!hideTarget) return;
    if (hideReason.trim().length < 5) {
      showToast('Enter a reason of at least 5 characters.', 'error');
      return;
    }
    setActionBusy(true);
    try {
      await hidePostItem('found', hideTarget.id, hideReason);
      showToast('Item hidden.', 'success');
      setHideTarget(null);
      setHideReason('');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not hide item.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <AppShell>
      {pendingMatchesCount > 0 && (
        <Link
          to="/staff/matches"
          className="mb-4 flex items-center justify-between gap-3 rounded-[20px] border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-950 transition-colors hover:bg-orange-100/80"
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 shrink-0 text-[#e06a3b]" />
            <span>
              <strong>
                {pendingMatchesCount} {pendingMatchesCount === 1 ? 'match' : 'matches'}
              </strong>{' '}
              found and waiting for staff review.
            </span>
          </div>
          <span className="shrink-0 text-xs font-semibold text-[#e06a3b]">Review →</span>
        </Link>
      )}

      {/* Two big action buttons */}
      <section className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Link
          to="/staff/intake"
          className="clay-btn-found flex min-h-[76px] items-center justify-between rounded-[24px] p-5"
        >
          <div>
            <p className="text-xs font-medium text-white/85">Desk intake</p>
            <p className="text-lg font-semibold">Add found item</p>
          </div>
          <PackagePlus className="h-7 w-7 shrink-0" />
        </Link>

        <a
          href="#staff-found-list"
          className="clay-btn-lost flex min-h-[76px] items-center justify-between rounded-[24px] p-5"
        >
          <div>
            <p className="text-xs font-medium text-white/85">Owner at desk</p>
            <p className="text-lg font-semibold">Return item</p>
          </div>
          <ClipboardCheck className="h-7 w-7 shrink-0" />
        </a>
      </section>

      {/* Summary strip: Pending matches & Old items */}
      <section className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Link to="/staff/matches" className="clay-card flex items-center justify-between p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-[16px] bg-[#edf3f9] text-[#48719c]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">Pending matches</p>
              <p className="text-xs text-slate-600">Review side-by-side suggestions</p>
            </div>
          </div>
          <span className="rounded-full bg-[#5a87b4] px-3 py-1 text-sm font-bold text-white">
            {pendingMatchesCount}
          </span>
        </Link>

        <div className="clay-card flex items-center justify-between p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-[16px] bg-amber-50 text-amber-700">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">Old items (30d+ / 60d+)</p>
              <p className="text-xs text-slate-600">Pending or expired, still returnable</p>
            </div>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-900">
            {oldItems.length}
          </span>
        </div>
      </section>

      {/* Found items desk list */}
      <section id="staff-found-list" className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Items at desks</h2>

        {loading ? (
          <div className="clay-card flex items-center justify-center gap-2 p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
            <span>Loading desk items...</span>
          </div>
        ) : error ? (
          <div className="clay-card flex flex-col items-center gap-3 p-8 text-center">
            <AlertCircle className="h-8 w-8 text-red-600" />
            <p className="text-sm text-slate-700">{error}</p>
            <button type="button" onClick={load} className="clay-btn-lost min-h-[44px] px-5 text-sm font-semibold">
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="clay-card p-8 text-center text-sm text-slate-600">
            No open, pending, or expired found items right now.
          </div>
        ) : (
          items.map((item) => {
            const pendingTransfer = Boolean(item.found_private?.transfer_to);
            const canConfirmTransfer =
              pendingTransfer && item.found_private?.transfer_by !== user?.id;
            return (
              <div key={item.id} className="clay-card p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800 capitalize">
                        Status: {item.status}
                      </span>
                      {item.found_private?.receipt_no && (
                        <span className="rounded-full bg-[#edf3f9] px-2.5 py-0.5 text-xs font-semibold text-[#48719c]">
                          Receipt #{item.found_private.receipt_no}
                        </span>
                      )}
                      {pendingTransfer && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                          Transfer pending
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{item.item_name}</h3>
                    <p className="text-xs text-slate-600">
                      {item.desks?.name ?? 'Desk'} · Shelf: {item.found_private?.shelf || '—'} ·
                      Found {formatDisplayDate(item.found_date)} at {item.place}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/staff/return/${item.id}`}
                      className="clay-btn-lost inline-flex min-h-[42px] items-center gap-1.5 px-4 text-xs font-semibold"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      <span>Return</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        setTransferTarget(item);
                        setTransferDeskId(String(desks[0]?.id ?? ''));
                        setConfirmShelf('');
                      }}
                      className="clay-btn inline-flex min-h-[42px] items-center gap-1.5 px-3.5 text-xs font-semibold text-slate-800"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      <span>{canConfirmTransfer ? 'Confirm transfer' : 'Transfer'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHideTarget(item);
                        setHideReason('');
                      }}
                      className="clay-btn inline-flex min-h-[42px] items-center gap-1.5 px-3.5 text-xs font-semibold text-red-700"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>Hide</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}

        <PaginationControls
          page={page}
          total={total}
          pageSize={STAFF_ADMIN_PAGE_SIZE}
          onPageChange={setPage}
        />
      </section>

      {/* Transfer modal */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="glass-modal w-full max-w-md rounded-[28px] p-6">
            <h3 className="text-lg font-semibold text-slate-900">
              {transferTarget.found_private?.transfer_to
                ? 'Confirm desk transfer'
                : 'Request desk transfer'}
            </h3>
            <p className="mt-1 text-xs text-slate-600">{transferTarget.item_name}</p>

            {transferTarget.found_private?.transfer_to ? (
              transferTarget.found_private.transfer_by === user?.id ? (
                <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                  You requested this transfer. Another staff member must confirm it at the receiving desk.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      New shelf at receiving desk
                    </label>
                    <input
                      type="text"
                      value={confirmShelf}
                      onChange={(e) => setConfirmShelf(e.target.value)}
                      placeholder="e.g. Shelf B2"
                      className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setTransferTarget(null)}
                      disabled={actionBusy}
                      className="clay-btn min-h-[44px] px-4 text-sm font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmTransfer(transferTarget)}
                      disabled={actionBusy}
                      className="clay-btn-lost min-h-[44px] px-5 text-sm font-semibold disabled:opacity-60"
                    >
                      {actionBusy ? 'Confirming...' : 'Confirm transfer'}
                    </button>
                  </div>
                </div>
              )
            ) : (
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Destination desk
                  </label>
                  <select
                    value={transferDeskId}
                    onChange={(e) => setTransferDeskId(e.target.value)}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  >
                    {desks.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name} ({d.location})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setTransferTarget(null)}
                    disabled={actionBusy}
                    className="clay-btn min-h-[44px] px-4 text-sm font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleRequestTransfer}
                    disabled={actionBusy}
                    className="clay-btn-lost min-h-[44px] px-5 text-sm font-semibold disabled:opacity-60"
                  >
                    {actionBusy ? 'Requesting...' : 'Request transfer'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Hide modal */}
      {hideTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="glass-modal w-full max-w-md rounded-[28px] p-6">
            <h3 className="text-lg font-semibold text-slate-900">Hide item</h3>
            <p className="mt-1 text-xs text-slate-600">
              Provide a reason (minimum 5 characters) for the audit log.
            </p>
            <textarea
              rows={3}
              value={hideReason}
              onChange={(e) => setHideReason(e.target.value)}
              placeholder="Reason for hiding..."
              className="clay-input mt-3 w-full p-3 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHideTarget(null)}
                disabled={actionBusy}
                className="clay-btn min-h-[44px] px-4 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleHide}
                disabled={actionBusy}
                className="min-h-[44px] rounded-[20px] bg-red-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {actionBusy ? 'Hiding...' : 'Confirm hide'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

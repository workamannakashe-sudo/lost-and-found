import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, Edit3, EyeOff, Loader2, RotateCcw, X } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { PaginationControls } from '../../components/PaginationControls';
import { PostThumbnail } from '../../components/PostThumbnail';
import { useToast } from '../../components/ToastContext';
import { fetchCategories, updateLostPost } from '../../lib/db';
import {
  disposeFoundItem,
  fetchAdminFoundItems,
  fetchAdminLostPosts,
  fetchAdminReturns,
  fetchMatches,
  hidePostItem,
  reopenReturn,
  setMatchState,
  STAFF_ADMIN_PAGE_SIZE,
  updateFoundItem,
  type AdminLostRow,
  type MatchRow,
  type ReturnRow,
  type StaffFoundRow,
} from '../../lib/staffAdminDb';
import { formatDisplayDate, getTodayInputDate } from '../../lib/utils';
import type { Category } from '../../types';

export function AdminLostPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<AdminLostRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editTarget, setEditTarget] = useState<AdminLostRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editColour, setEditColour] = useState('');
  const [editPlace, setEditPlace] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editSecret, setEditSecret] = useState('');
  const [editSecretTouched, setEditSecretTouched] = useState(false);

  const [hideTarget, setHideTarget] = useState<AdminLostRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([fetchAdminLostPosts(page), fetchCategories()])
      .then(([lostRes, cats]) => {
        setRows(lostRes.rows);
        setTotal(lostRes.total);
        setCategories(cats);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const openEdit = (r: AdminLostRow) => {
    setEditTarget(r);
    setEditName(r.item_name);
    setEditCategory(String(r.category_id));
    setEditBrand(r.brand);
    setEditColour(r.colour);
    setEditPlace(r.place);
    setEditDate(r.lost_date);
    setEditDesc(r.description);
    const sec = Array.isArray(r.lost_secrets)
      ? r.lost_secrets[0]?.hidden_detail ?? ''
      : r.lost_secrets?.hidden_detail ?? '';
    setEditSecret(sec);
    setEditSecretTouched(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || editName.trim().length < 2) return;
    setBusy(true);
    try {
      await updateLostPost({
        id: editTarget.id,
        item_name: editName,
        category_id: Number(editCategory),
        brand: editBrand,
        colour: editColour,
        description: editDesc,
        place: editPlace,
        lost_date: editDate,
        ...(editSecretTouched ? { hidden_detail: editSecret } : {}),
      });
      showToast('Lost post updated.', 'success');
      setEditTarget(null);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleHide = async () => {
    if (!hideTarget || reason.trim().length < 5) {
      showToast('Reason must be at least 5 characters.', 'error');
      return;
    }
    setBusy(true);
    try {
      await hidePostItem('lost', hideTarget.id, reason);
      showToast('Lost post hidden.', 'success');
      setHideTarget(null);
      setReason('');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Hide failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout title="Lost Posts" subtitle="Edit or hide student lost reports with a reason.">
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
          {rows.map((r) => {
            const canEdit = r.status === 'open' || r.status === 'expired';
            const canHide = r.status === 'open' || r.status === 'expired' || r.status === 'closed';
            return (
              <div key={r.id} className="clay-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <PostThumbnail
                    path={r.post_images?.[0]?.path}
                    showPhoto={r.categories?.show_photo ?? true}
                    alt={r.item_name}
                    kind="lost"
                    category={r.categories?.name ?? 'Other'}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{r.item_name}</p>
                    <p className="text-xs text-slate-600">
                      {r.poster_name} · {r.categories?.name ?? 'Other'} · {r.place} ·{' '}
                      {formatDisplayDate(r.lost_date)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800 capitalize">
                    {r.status}
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      className="clay-btn inline-flex min-h-[38px] items-center gap-1 px-3 text-xs font-semibold text-slate-800"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                  {canHide && (
                    <button
                      type="button"
                      onClick={() => {
                        setHideTarget(r);
                        setReason('');
                      }}
                      className="clay-btn inline-flex min-h-[38px] items-center gap-1 px-3 text-xs font-semibold text-red-700"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>Hide</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <PaginationControls
            page={page}
            total={total}
            pageSize={STAFF_ADMIN_PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="glass-modal max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[28px] p-6">
            <h3 className="text-lg font-semibold text-slate-900">Edit lost post</h3>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Item name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Date</label>
                  <input
                    type="date"
                    max={getTodayInputDate()}
                    value={editDate}
                    onChange={(e) => {
                      const today = getTodayInputDate();
                      const val = e.target.value;
                      setEditDate(val && val > today ? today : val || today);
                    }}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Brand</label>
                  <input
                    type="text"
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Colour</label>
                  <input
                    type="text"
                    value={editColour}
                    onChange={(e) => setEditColour(e.target.value)}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Place</label>
                <input
                  type="text"
                  value={editPlace}
                  onChange={(e) => setEditPlace(e.target.value)}
                  className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="clay-input mt-1 w-full p-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Private detail</label>
                <textarea
                  rows={2}
                  value={editSecret}
                  onChange={(e) => {
                    setEditSecret(e.target.value);
                    setEditSecretTouched(true);
                  }}
                  placeholder="Leave unchanged to keep existing hidden detail"
                  className="clay-input mt-1 w-full p-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  disabled={busy}
                  className="clay-btn min-h-[44px] px-4 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="clay-btn-lost min-h-[44px] px-5 text-sm font-semibold disabled:opacity-60"
                >
                  {busy ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {hideTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="glass-modal w-full max-w-md rounded-[28px] p-6">
            <h3 className="text-lg font-semibold text-slate-900">Hide lost post?</h3>
            <p className="mt-1 text-xs text-slate-600">
              Hides <strong>{hideTarget.item_name}</strong> and removes suggested matches. Enter a reason (min 5 chars).
            </p>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for hiding..."
              className="clay-input mt-3 w-full p-3 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHideTarget(null)}
                disabled={busy}
                className="clay-btn min-h-[44px] px-4 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleHide}
                disabled={busy}
                className="min-h-[44px] rounded-[20px] bg-red-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy ? 'Hiding...' : 'Hide post'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

export function AdminFoundPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<StaffFoundRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editTarget, setEditTarget] = useState<StaffFoundRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editColour, setEditColour] = useState('');
  const [editPlace, setEditPlace] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editShelf, setEditShelf] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editSecret, setEditSecret] = useState('');

  const [disposeTarget, setDisposeTarget] = useState<StaffFoundRow | null>(null);
  const [hideTarget, setHideTarget] = useState<StaffFoundRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([fetchAdminFoundItems(page), fetchCategories()])
      .then(([itemsRes, cats]) => {
        setRows(itemsRes.rows);
        setTotal(itemsRes.total);
        setCategories(cats);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const openEdit = (r: StaffFoundRow) => {
    setEditTarget(r);
    setEditName(r.item_name);
    setEditCategory(String(r.category_id));
    setEditBrand(r.brand);
    setEditColour(r.colour);
    setEditPlace(r.place);
    setEditDate(r.found_date);
    setEditShelf(r.found_private?.shelf ?? '');
    setEditDesc(r.description);
    setEditSecret(r.found_private?.hidden_detail ?? '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || editName.trim().length < 2) return;
    setBusy(true);
    try {
      await updateFoundItem({
        id: editTarget.id,
        item_name: editName,
        category_id: Number(editCategory),
        brand: editBrand,
        colour: editColour,
        description: editDesc,
        place: editPlace,
        found_date: editDate,
        shelf: editShelf,
        hidden_detail: editSecret,
      });
      showToast('Found item updated.', 'success');
      setEditTarget(null);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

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

  const handleHide = async () => {
    if (!hideTarget || reason.trim().length < 5) {
      showToast('Reason must be at least 5 characters.', 'error');
      return;
    }
    setBusy(true);
    try {
      await hidePostItem('found', hideTarget.id, reason);
      showToast('Found item hidden.', 'success');
      setHideTarget(null);
      setReason('');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Hide failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout title="Found Items" subtitle="Edit, dispose expired items, or hide found items with a reason.">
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
          {rows.map((r) => {
            const canEdit = r.status === 'open' || r.status === 'pending' || r.status === 'expired';
            const canHide = r.status === 'open' || r.status === 'pending' || r.status === 'expired';
            return (
              <div key={r.id} className="clay-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <PostThumbnail
                    path={r.post_images?.[0]?.path}
                    showPhoto={r.categories?.show_photo ?? true}
                    alt={r.item_name}
                    kind="found"
                    category={r.categories?.name ?? 'Other'}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{r.item_name}</p>
                    <p className="text-xs text-slate-600">
                      {r.desks?.name} · Shelf: {r.found_private?.shelf || '—'} · {r.place} ·{' '}
                      {formatDisplayDate(r.found_date)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800 capitalize">
                    {r.status}
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      className="clay-btn inline-flex min-h-[38px] items-center gap-1 px-3 text-xs font-semibold text-slate-800"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                  {r.status === 'expired' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDisposeTarget(r);
                        setReason('');
                      }}
                      className="clay-btn inline-flex min-h-[38px] items-center gap-1 px-3 text-xs font-semibold text-amber-800"
                    >
                      <span>Dispose</span>
                    </button>
                  )}
                  {canHide && (
                    <button
                      type="button"
                      onClick={() => {
                        setHideTarget(r);
                        setReason('');
                      }}
                      className="clay-btn inline-flex min-h-[38px] items-center gap-1 px-3 text-xs font-semibold text-red-700"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>Hide</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <PaginationControls
            page={page}
            total={total}
            pageSize={STAFF_ADMIN_PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="glass-modal max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[28px] p-6">
            <h3 className="text-lg font-semibold text-slate-900">Edit found item</h3>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Item name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Found date</label>
                  <input
                    type="date"
                    max={getTodayInputDate()}
                    value={editDate}
                    onChange={(e) => {
                      const today = getTodayInputDate();
                      const val = e.target.value;
                      setEditDate(val && val > today ? today : val || today);
                    }}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Brand</label>
                  <input
                    type="text"
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Colour</label>
                  <input
                    type="text"
                    value={editColour}
                    onChange={(e) => setEditColour(e.target.value)}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Place</label>
                  <input
                    type="text"
                    value={editPlace}
                    onChange={(e) => setEditPlace(e.target.value)}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Shelf</label>
                  <input
                    type="text"
                    value={editShelf}
                    onChange={(e) => setEditShelf(e.target.value)}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="clay-input mt-1 w-full p-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Private detail</label>
                <textarea
                  rows={2}
                  value={editSecret}
                  onChange={(e) => setEditSecret(e.target.value)}
                  className="clay-input mt-1 w-full p-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  disabled={busy}
                  className="clay-btn min-h-[44px] px-4 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="clay-btn-lost min-h-[44px] px-5 text-sm font-semibold disabled:opacity-60"
                >
                  {busy ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {hideTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="glass-modal w-full max-w-md rounded-[28px] p-6">
            <h3 className="text-lg font-semibold text-slate-900">Hide found item?</h3>
            <p className="mt-1 text-xs text-slate-600">
              Hides <strong>{hideTarget.item_name}</strong> and removes suggested matches. Enter a reason (min 5 chars).
            </p>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for hiding..."
              className="clay-input mt-3 w-full p-3 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHideTarget(null)}
                disabled={busy}
                className="clay-btn min-h-[44px] px-4 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleHide}
                disabled={busy}
                className="min-h-[44px] rounded-[20px] bg-red-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy ? 'Hiding...' : 'Hide item'}
              </button>
            </div>
          </div>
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
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reopenTarget, setReopenTarget] = useState<ReturnRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetchAdminReturns(page)
      .then((res) => {
        setRows(res.rows);
        setTotal(res.total);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [page]);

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
          <PaginationControls
            page={page}
            total={total}
            pageSize={STAFF_ADMIN_PAGE_SIZE}
            onPageChange={setPage}
          />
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
  const { showToast } = useToast();
  const [rows, setRows] = useState<MatchRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    fetchMatches(page)
      .then((res) => {
        setRows(res.rows);
        setTotal(res.total);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleState = async (
    matchId: string,
    state: 'suggested' | 'confirmed' | 'rejected'
  ) => {
    setBusyId(matchId);
    try {
      await setMatchState(matchId, state);
      showToast(`Match marked as ${state}.`, 'success');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminLayout title="Matches" subtitle="All suggested, confirmed, and rejected matches (editable anytime).">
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
            <div key={m.id} className="clay-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-slate-900">
                  {m.lost_posts?.item_name} ↔ {m.found_items?.item_name}
                </p>
                <p className="text-xs text-slate-600">Score: {m.score}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800 capitalize">
                  {m.state}
                </span>
                {m.state !== 'confirmed' && (
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => handleState(m.id, 'confirmed')}
                    className="clay-btn inline-flex min-h-[36px] items-center gap-1 px-3 text-xs font-semibold text-[#48719c]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Confirm</span>
                  </button>
                )}
                {m.state !== 'rejected' && (
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => handleState(m.id, 'rejected')}
                    className="clay-btn inline-flex min-h-[36px] items-center gap-1 px-3 text-xs font-semibold text-red-700"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Reject</span>
                  </button>
                )}
                {m.state !== 'suggested' && (
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => handleState(m.id, 'suggested')}
                    className="clay-btn inline-flex min-h-[36px] items-center gap-1 px-3 text-xs font-semibold text-slate-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>
          ))}
          <PaginationControls
            page={page}
            total={total}
            pageSize={STAFF_ADMIN_PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}
    </AdminLayout>
  );
}

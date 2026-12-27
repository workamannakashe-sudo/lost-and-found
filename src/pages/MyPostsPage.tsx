import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Edit3,
  Loader2,
  MapPin,
  PlusCircle,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchCategories,
  fetchMyLostPosts,
  setLostPostStatus,
  updateLostPost,
} from '../lib/db';
import { formatDisplayDate, getTodayInputDate } from '../lib/utils';
import type { Category, LostPost } from '../types';

export function MyPostsPage() {
  const { user, isOnline } = useAuth();
  const { showToast } = useToast();

  const [posts, setPosts] = useState<LostPost[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [closeTarget, setCloseTarget] = useState<LostPost | null>(null);
  const [editingPost, setEditingPost] = useState<LostPost | null>(null);

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editColour, setEditColour] = useState('');
  const [editPlace, setEditPlace] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editSecret, setEditSecret] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const loadPosts = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError('');
    try {
      const [myPosts, cats] = await Promise.all([
        fetchMyLostPosts(user.id),
        fetchCategories(),
      ]);
      setPosts(myPosts);
      setCategories(cats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your posts.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const openEdit = (post: LostPost) => {
    setEditingPost(post);
    setEditName(post.item_name);
    setEditCategory(String(post.category_id));
    setEditBrand(post.brand);
    setEditColour(post.colour);
    setEditPlace(post.place);
    setEditDate(post.lost_date);
    setEditDesc(post.description);
    const sec = Array.isArray(post.lost_secrets)
      ? post.lost_secrets[0]?.hidden_detail ?? ''
      : post.lost_secrets?.hidden_detail ?? '';
    setEditSecret(sec);
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost) return;
    setEditError('');
    if (!isOnline) {
      setEditError('You are offline.');
      return;
    }
    if (editName.trim().length < 2) {
      setEditError('Item name must be at least 2 characters.');
      return;
    }
    setSavingEdit(true);
    try {
      await updateLostPost({
        id: editingPost.id,
        item_name: editName,
        category_id: Number(editCategory),
        brand: editBrand,
        colour: editColour,
        description: editDesc,
        place: editPlace,
        lost_date: editDate,
        hidden_detail: editSecret,
      });
      showToast('Post updated.', 'success');
      setEditingPost(null);
      await loadPosts();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update post.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRenew = async (post: LostPost) => {
    if (!isOnline) {
      showToast('You are offline.', 'error');
      return;
    }
    setBusyId(post.id);
    try {
      await setLostPostStatus(post.id, 'renew');
      showToast('Post renewed for 60 days.', 'success');
      await loadPosts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not renew post.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmClose = async () => {
    if (!closeTarget) return;
    setBusyId(closeTarget.id);
    try {
      await setLostPostStatus(closeTarget.id, 'close');
      showToast('Post closed.', 'success');
      setCloseTarget(null);
      await loadPosts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not close post.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">My lost posts</h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            Edit details, renew before 60-day expiry, or close when found.
          </p>
        </div>
        <Link
          to="/lost/new"
          className="clay-btn-lost inline-flex min-h-[44px] items-center gap-1.5 px-4 text-sm font-semibold"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Report lost</span>
        </Link>
      </div>

      {loading ? (
        <div className="clay-card flex items-center justify-center gap-2 p-8 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
          <span>Loading your posts...</span>
        </div>
      ) : error ? (
        <div className="clay-card flex flex-col items-center gap-3 p-8 text-center">
          <AlertCircle className="h-8 w-8 text-red-600" />
          <p className="text-sm text-slate-700">{error}</p>
          <button
            type="button"
            onClick={loadPosts}
            className="clay-btn-lost min-h-[44px] px-5 text-sm font-semibold"
          >
            Try again
          </button>
        </div>
      ) : posts.length === 0 ? (
        <div className="clay-card flex flex-col items-center gap-3 p-8 text-center">
          <h2 className="text-base font-semibold text-slate-900">No lost posts yet</h2>
          <p className="text-sm text-slate-600">
            If you lost something on campus, file a report so staff can match it.
          </p>
          <Link
            to="/lost/new"
            className="clay-btn-lost inline-flex min-h-[44px] items-center gap-1.5 px-5 text-sm font-semibold"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Report lost item</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => {
            const canAct = post.status === 'open' || post.status === 'expired';
            const busy = busyId === post.id;
            return (
              <div key={post.id} className="clay-card p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-800 capitalize">
                        Status: {post.status}
                      </span>
                      <span className="rounded-full bg-[#edf3f9] px-2.5 py-0.5 text-xs font-semibold text-[#48719c]">
                        {post.categories?.name ?? 'Other'}
                      </span>
                    </div>
                    <Link
                      to={`/post/${post.id}`}
                      className="block text-base font-semibold text-slate-900 hover:text-[#48719c]"
                    >
                      {post.item_name}
                    </Link>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {post.place}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        Lost {formatDisplayDate(post.lost_date)}
                      </span>
                    </div>
                  </div>

                  {canAct && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(post)}
                        disabled={busy}
                        className="clay-btn inline-flex min-h-[42px] items-center gap-1.5 px-3.5 text-xs font-semibold text-slate-800"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRenew(post)}
                        disabled={busy}
                        className="clay-btn inline-flex min-h-[42px] items-center gap-1.5 px-3.5 text-xs font-semibold text-[#48719c]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Renew</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCloseTarget(post)}
                        disabled={busy}
                        className="clay-btn inline-flex min-h-[42px] items-center gap-1.5 px-3.5 text-xs font-semibold text-red-700"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Close</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit modal */}
      {editingPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-modal max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[28px] p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-slate-900">Edit lost post</h2>
            {editError && (
              <div className="mt-3 rounded-[14px] border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {editError}
              </div>
            )}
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
                <label className="block text-xs font-semibold text-slate-700">
                  Private identifying detail
                </label>
                <textarea
                  rows={2}
                  value={editSecret}
                  onChange={(e) => setEditSecret(e.target.value)}
                  className="clay-input mt-1 w-full p-3 text-sm"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPost(null)}
                  disabled={savingEdit}
                  className="clay-btn min-h-[44px] px-4 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="clay-btn-lost min-h-[44px] px-5 text-sm font-semibold disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(closeTarget)}
        title="Close this lost post?"
        description="Closing marks this post as closed and removes it from active matching."
        confirmLabel="Close post"
        destructive
        busy={Boolean(busyId)}
        onCancel={() => setCloseTarget(null)}
        onConfirm={handleConfirmClose}
      />
    </AppShell>
  );
}

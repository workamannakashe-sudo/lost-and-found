import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, Plus } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { useToast } from '../../components/ToastContext';
import {
  fetchAllCategories,
  fetchAllDesks,
  upsertCategory,
  upsertDesk,
} from '../../lib/staffAdminDb';
import type { Category, Desk } from '../../types';

export function AdminCatalogPage() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [desks, setDesks] = useState<Desk[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [catName, setCatName] = useState('');
  const [catPhoto, setCatPhoto] = useState(true);
  const [deskName, setDeskName] = useState('');
  const [deskLoc, setDeskLoc] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([fetchAllCategories(), fetchAllDesks()])
      .then(([c, d]) => {
        setCategories(c);
        setDesks(d);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load catalog.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (catName.trim().length < 2) return;
    setBusy(true);
    try {
      await upsertCategory({ id: null, name: catName, show_photo: catPhoto, active: true });
      showToast('Category added.', 'success');
      setCatName('');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Requires migration 002.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCategory = async (c: Category) => {
    setBusy(true);
    try {
      await upsertCategory({
        id: c.id,
        name: c.name,
        show_photo: c.show_photo,
        active: !c.active,
      });
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddDesk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deskName.trim().length < 2 || deskLoc.trim().length < 2) return;
    setBusy(true);
    try {
      await upsertDesk({ id: null, name: deskName, location: deskLoc, active: true });
      showToast('Desk added.', 'success');
      setDeskName('');
      setDeskLoc('');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Requires migration 002.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDesk = async (d: Desk) => {
    setBusy(true);
    try {
      await upsertDesk({
        id: d.id,
        name: d.name,
        location: d.location,
        active: !d.active,
      });
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout
      title="Categories & Desks"
      subtitle="Add or retire categories and campus desks (requires migration 002)."
    >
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
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Categories */}
          <section className="clay-card space-y-4 p-5">
            <h2 className="text-base font-semibold text-slate-900">Categories</h2>
            <form onSubmit={handleAddCategory} className="space-y-2.5">
              <input
                type="text"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="New category name"
                className="clay-input min-h-[44px] w-full px-3 text-sm"
              />
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={catPhoto}
                  onChange={(e) => setCatPhoto(e.target.checked)}
                />
                <span>Allow public photos</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="clay-btn-lost inline-flex min-h-[42px] items-center gap-1.5 px-4 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add category</span>
              </button>
            </form>

            <div className="space-y-2 pt-2">
              {categories.map((c) => (
                <div key={c.id} className="clay-soft flex items-center justify-between p-3 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    <p className="text-slate-600">
                      {c.show_photo ? 'Photos shown' : 'Photos hidden'} ·{' '}
                      {c.active ? 'Active' : 'Retired'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleCategory(c)}
                    className="clay-btn min-h-[36px] px-3 font-semibold"
                  >
                    {c.active ? 'Retire' : 'Restore'}
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Desks */}
          <section className="clay-card space-y-4 p-5">
            <h2 className="text-base font-semibold text-slate-900">Desks</h2>
            <form onSubmit={handleAddDesk} className="space-y-2.5">
              <input
                type="text"
                value={deskName}
                onChange={(e) => setDeskName(e.target.value)}
                placeholder="Desk name (e.g. Library Desk)"
                className="clay-input min-h-[44px] w-full px-3 text-sm"
              />
              <input
                type="text"
                value={deskLoc}
                onChange={(e) => setDeskLoc(e.target.value)}
                placeholder="Location (e.g. Ground Floor Lobby)"
                className="clay-input min-h-[44px] w-full px-3 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="clay-btn-lost inline-flex min-h-[42px] items-center gap-1.5 px-4 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add desk</span>
              </button>
            </form>

            <div className="space-y-2 pt-2">
              {desks.map((d) => (
                <div key={d.id} className="clay-soft flex items-center justify-between p-3 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{d.name}</p>
                    <p className="text-slate-600">
                      {d.location} · {d.active ? 'Active' : 'Retired'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleDesk(d)}
                    className="clay-btn min-h-[36px] px-3 font-semibold"
                  >
                    {d.active ? 'Retire' : 'Restore'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </AdminLayout>
  );
}

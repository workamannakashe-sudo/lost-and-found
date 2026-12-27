import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, Loader2, Lock, PackagePlus, Trash2 } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { CameraCapture } from '../../components/CameraCapture';
import { useToast } from '../../components/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { CAMPUS_LOCATION_SUGGESTIONS } from '../../lib/constants';
import { fetchCategories, fetchDesks } from '../../lib/db';
import { createFoundItem } from '../../lib/staffAdminDb';
import { attachClipEmbeddingInBackground } from '../../lib/clip';
import { getTodayInputDate, type EncodedPhotoBlob } from '../../lib/utils';
import type { Category, Desk } from '../../types';

export function StaffIntakePage() {
  const { user, isOnline } = useAuth();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [desks, setDesks] = useState<Desk[]>([]);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const [itemName, setItemName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brand, setBrand] = useState('');
  const [colour, setColour] = useState('');
  const [place, setPlace] = useState('');
  const [foundDate, setFoundDate] = useState(getTodayInputDate());
  const [deskId, setDeskId] = useState('');
  const [shelf, setShelf] = useState('');
  const [description, setDescription] = useState('');
  const [hiddenDetail, setHiddenDetail] = useState('');
  const [photo, setPhoto] = useState<EncodedPhotoBlob | null>(null);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedReceipt, setSavedReceipt] = useState<{ itemId: string; receipt: number } | null>(null);

  useEffect(() => {
    Promise.all([fetchCategories(), fetchDesks()])
      .then(([cats, dks]) => {
        setCategories(cats);
        setDesks(dks);
        if (cats.length > 0) setCategoryId(String(cats[0].id));
        if (dks.length > 0) setDeskId(String(dks[0].id));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load form options.'));
  }, []);

  const selectedCategory = categories.find((c) => String(c.id) === categoryId);
  const allowPhoto = selectedCategory?.show_photo ?? true;

  useEffect(() => {
    if (!allowPhoto && photo) {
      URL.revokeObjectURL(photo.previewUrl);
      setPhoto(null);
    }
  }, [allowPhoto, photo]);

  const handleResetForNext = () => {
    setSavedReceipt(null);
    setRequestId(crypto.randomUUID());
    setItemName('');
    setBrand('');
    setColour('');
    setPlace('');
    setFoundDate(getTodayInputDate());
    setShelf('');
    setDescription('');
    setHiddenDetail('');
    setPhoto(null);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isOnline) {
      setError('You are offline. Reconnect to save found item.');
      return;
    }
    if (!user) {
      setError('Session expired. Sign in again.');
      return;
    }
    if (itemName.trim().length < 2 || itemName.trim().length > 80) {
      setError('Item name must be between 2 and 80 characters.');
      return;
    }
    if (!categoryId || !deskId) {
      setError('Select both a category and a desk.');
      return;
    }
    if (!place.trim()) {
      setError('Enter the place where the item was found.');
      return;
    }
    if (!foundDate || foundDate > getTodayInputDate()) {
      setError('Found date cannot be in the future.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createFoundItem({
        userId: user.id,
        requestId,
        item_name: itemName,
        category_id: Number(categoryId),
        brand,
        colour,
        description,
        place,
        found_date: foundDate,
        desk_id: Number(deskId),
        shelf,
        hidden_detail: hiddenDetail,
        showPhoto: allowPhoto,
        photoBlob: allowPhoto ? photo?.blob ?? null : null,
      });
      setSavedReceipt(res);
      if (allowPhoto && photo?.blob && res.itemId) {
        void attachClipEmbeddingInBackground('found', res.itemId, photo.blob);
      }
      showToast(`Found item saved. Receipt #${res.receipt}`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save found item.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        {savedReceipt ? (
          <div className="clay-card space-y-4 p-6 text-center sm:p-8">
            <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
            <h1 className="text-xl font-semibold text-slate-900">Found item recorded</h1>
            <div className="clay-soft mx-auto max-w-xs p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase">Finder Receipt Number</p>
              <p className="mt-1 text-3xl font-bold text-[#48719c]">#{savedReceipt.receipt}</p>
            </div>
            <p className="text-sm text-slate-600">
              Give this receipt number to the finder and place the item on the assigned shelf.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleResetForNext}
                className="clay-btn-found min-h-[46px] px-5 text-sm font-semibold"
              >
                Add another item
              </button>
              <Link
                to="/staff"
                className="clay-btn inline-flex min-h-[46px] items-center px-5 text-sm font-semibold text-slate-800"
              >
                Back to Staff Desk
              </Link>
            </div>
          </div>
        ) : (
          <div className="clay-card p-5 sm:p-7">
            <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Add found item</h1>
            <p className="mt-1 text-sm text-slate-600">
              Log an item handed in at a campus desk. A receipt number is generated on save.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-[16px] border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Item name *</label>
                <input
                  type="text"
                  maxLength={80}
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. Blue Water Bottle"
                  className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Category *</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="clay-input mt-1.5 min-h-[46px] w-full px-3 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Date found *</label>
                  <input
                    type="date"
                    max={getTodayInputDate()}
                    value={foundDate}
                    onChange={(e) => {
                      const today = getTodayInputDate();
                      const val = e.target.value;
                      setFoundDate(val && val > today ? today : val || today);
                    }}
                    className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Brand</label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Colour</label>
                  <input
                    type="text"
                    value={colour}
                    onChange={(e) => setColour(e.target.value)}
                    className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Place found *</label>
                <input
                  type="text"
                  list="campus-places-found"
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm"
                />
                <datalist id="campus-places-found">
                  {CAMPUS_LOCATION_SUGGESTIONS.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Desk *</label>
                  <select
                    value={deskId}
                    onChange={(e) => setDeskId(e.target.value)}
                    className="clay-input mt-1.5 min-h-[46px] w-full px-3 text-sm"
                  >
                    {desks.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name} ({d.location})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Shelf</label>
                  <input
                    type="text"
                    value={shelf}
                    onChange={(e) => setShelf(e.target.value)}
                    placeholder="e.g. Rack A-3"
                    className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="clay-input mt-1.5 w-full p-3.5 text-sm"
                />
              </div>

              <div className="rounded-[20px] border border-amber-200 bg-amber-50/70 p-4">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Private identifying detail (staff only)</span>
                </label>
                <textarea
                  rows={2}
                  value={hiddenDetail}
                  onChange={(e) => setHiddenDetail(e.target.value)}
                  placeholder="Detail only the real owner would know"
                  className="clay-input mt-2 w-full p-3 text-sm"
                />
              </div>

              {allowPhoto ? (
                <div>
                  <span className="mb-2 block text-xs font-semibold text-slate-700">
                    Item photo (camera)
                  </span>
                  {photo ? (
                    <div className="clay-soft flex items-center gap-3 p-3">
                      <img
                        src={photo.previewUrl}
                        alt="Captured found item"
                        className="h-16 w-16 rounded-xl object-cover"
                      />
                      <div className="flex-1 text-xs text-slate-600">
                        {photo.width}×{photo.height} · {photo.sizeKB} KB JPEG
                      </div>
                      <button
                        type="button"
                        onClick={() => setPhoto(null)}
                        className="clay-btn flex min-h-[40px] items-center gap-1 px-3 text-xs font-semibold text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Retake</span>
                      </button>
                    </div>
                  ) : (
                    <CameraCapture
                      accent="found"
                      onCapture={setPhoto}
                      onError={(msg) => setError(msg)}
                    />
                  )}
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-[16px] border border-blue-200 bg-blue-50 p-3 text-xs text-blue-950">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#48719c]" />
                  <span>
                    Photo upload is disabled for <strong>{selectedCategory?.name}</strong> to protect
                    sensitive card/ID details.
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="clay-btn-found flex min-h-[50px] w-full items-center justify-center gap-2 px-5 text-sm font-semibold disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <PackagePlus className="h-4 w-4" />
                    <span>Save found item</span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}

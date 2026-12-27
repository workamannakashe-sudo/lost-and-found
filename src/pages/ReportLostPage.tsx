import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Camera, Info, Loader2, Lock, Send, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { CAMPUS_LOCATION_SUGGESTIONS, PHONE_REGEX } from '../lib/constants';
import { createLostPost, fetchCategories } from '../lib/db';
import { getTodayInputDate, resizeImageToJpegBlob, type EncodedPhotoBlob } from '../lib/utils';
import type { Category } from '../types';

export function ReportLostPage() {
  const { user, profile, refreshAuth, isOnline } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [categories, setCategories] = useState<Category[]>([]);
  const [requestId] = useState(() => crypto.randomUUID());

  const [posterName, setPosterName] = useState(() => profile?.name ?? '');
  const [studentId, setStudentId] = useState(() => profile?.college_id ?? '');
  const [phone, setPhone] = useState(() => profile?.phone ?? '');
  const ownerEmail = profile?.email ?? user?.email ?? '';

  const [itemName, setItemName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brand, setBrand] = useState('');
  const [colour, setColour] = useState('');
  const [place, setPlace] = useState('');
  const [lostDate, setLostDate] = useState(getTodayInputDate());
  const [description, setDescription] = useState('');
  const [hiddenDetail, setHiddenDetail] = useState('');
  const [photo, setPhoto] = useState<EncodedPhotoBlob | null>(null);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchCategories()
      .then((cats) => {
        setCategories(cats);
        if (cats.length > 0) setCategoryId(String(cats[0].id));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load categories.'));
  }, []);

  useEffect(() => {
    return () => {
      if (photo?.previewUrl) URL.revokeObjectURL(photo.previewUrl);
    };
  }, [photo]);

  const selectedCategory = categories.find((cat) => String(cat.id) === categoryId);
  const canUploadPhoto = selectedCategory?.show_photo ?? true;

  useEffect(() => {
    if (!canUploadPhoto && photo) {
      URL.revokeObjectURL(photo.previewUrl);
      setPhoto(null);
    }
  }, [canUploadPhoto, photo]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    if (!canUploadPhoto) {
      setError('Photos are disabled for this category to protect sensitive information.');
      e.target.value = '';
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const encoded = await resizeImageToJpegBlob(file);
      if (photo?.previewUrl) URL.revokeObjectURL(photo.previewUrl);
      setPhoto(encoded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process photo.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isOnline) {
      setError('You are offline. Reconnect to submit your report.');
      return;
    }
    if (!user) {
      setError('Your session expired. Sign in again to submit.');
      return;
    }
    if (posterName.trim().length < 2) {
      setError('Enter your full name so staff know whose item was lost.');
      return;
    }
    if (!studentId.trim()) {
      setError('Enter your Student ID.');
      return;
    }
    if (phone.trim() && !PHONE_REGEX.test(phone.trim())) {
      setError('Phone number must be 10 digits (or leave it blank).');
      return;
    }
    if (itemName.trim().length < 2 || itemName.trim().length > 80) {
      setError('Item name must be between 2 and 80 characters.');
      return;
    }
    if (!categoryId) {
      setError('Select a category.');
      return;
    }
    if (!place.trim()) {
      setError('Enter the place where you last saw the item.');
      return;
    }
    if (!lostDate || lostDate > getTodayInputDate()) {
      setError('Lost date cannot be in the future.');
      return;
    }
    if (description.trim().length > 500) {
      setError('Description must be 500 characters or fewer.');
      return;
    }
    if (!hiddenDetail.trim()) {
      setError('Enter a private identifying detail so desk staff can verify ownership.');
      return;
    }

    setSubmitting(true);
    try {
      const postId = await createLostPost({
        userId: user.id,
        requestId,
        poster_name: posterName,
        college_id: studentId,
        phone,
        item_name: itemName,
        category_id: Number(categoryId),
        brand,
        colour,
        description,
        place,
        lost_date: lostDate,
        hidden_detail: hiddenDetail,
        photoBlob: canUploadPhoto ? photo?.blob ?? null : null,
      });
      await refreshAuth();
      showToast('Lost item report posted.', 'success');
      navigate(`/post/${postId}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your lost post.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <div className="clay-card p-5 sm:p-7">
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Report lost item</h1>
          <p className="mt-1 text-sm text-slate-600">
            Staff and students can see public details. Keep your secret identifying detail private.
          </p>

          <div className="mt-4 flex items-start gap-2.5 rounded-[18px] border border-blue-200 bg-blue-50 p-3.5 text-xs leading-relaxed text-blue-950">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#48719c]" />
            <span>
              <strong>Public fields:</strong> Item name, category, brand, colour, description, place,
              date, and optional photo are visible on the campus feed. Never put personal phone
              numbers or ID numbers in public fields.
            </span>
          </div>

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
            {/* Owner identity & private contact */}
            <div className="clay-soft space-y-3 p-4">
              <p className="text-xs font-semibold text-slate-800 uppercase">
                Owner details
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="lost-owner-name" className="block text-xs font-semibold text-slate-700">
                    Your full name * (only first name shown publicly)
                  </label>
                  <input
                    id="lost-owner-name"
                    type="text"
                    value={posterName}
                    onChange={(e) => setPosterName(e.target.value)}
                    placeholder="e.g. Aman Nakashe"
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="lost-student-id" className="block text-xs font-semibold text-slate-700">
                    Student ID * (staff only)
                  </label>
                  <input
                    id="lost-student-id"
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="e.g. 24BT1042"
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="lost-owner-email" className="block text-xs font-semibold text-slate-700">
                    Email * (staff only)
                  </label>
                  <input
                    id="lost-owner-email"
                    type="email"
                    value={ownerEmail}
                    readOnly
                    className="clay-input mt-1 min-h-[44px] w-full bg-slate-100 px-3 text-sm text-slate-600"
                  />
                </div>
                <div>
                  <label htmlFor="lost-owner-phone" className="block text-xs font-semibold text-slate-700">
                    Phone number (optional, staff only)
                  </label>
                  <input
                    id="lost-owner-phone"
                    type="tel"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit number"
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm text-slate-900"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="lost-name" className="block text-xs font-semibold text-slate-700">
                Item name *
              </label>
              <input
                id="lost-name"
                type="text"
                maxLength={80}
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Black Casio Calculator"
                className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="lost-cat" className="block text-xs font-semibold text-slate-700">
                  Category *
                </label>
                <select
                  id="lost-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="clay-input mt-1.5 min-h-[46px] w-full px-3 text-sm text-slate-900"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={String(cat.id)}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="lost-date" className="block text-xs font-semibold text-slate-700">
                  Date lost *
                </label>
                <input
                  id="lost-date"
                  type="date"
                  max={getTodayInputDate()}
                  value={lostDate}
                  onChange={(e) => {
                    const today = getTodayInputDate();
                    const val = e.target.value;
                    setLostDate(val && val > today ? today : val || today);
                  }}
                  className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="lost-brand" className="block text-xs font-semibold text-slate-700">
                  Brand
                </label>
                <input
                  id="lost-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Casio, Apple"
                  className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="lost-colour" className="block text-xs font-semibold text-slate-700">
                  Colour
                </label>
                <input
                  id="lost-colour"
                  type="text"
                  value={colour}
                  onChange={(e) => setColour(e.target.value)}
                  placeholder="e.g. Matte black"
                  className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm text-slate-900"
                />
              </div>
            </div>

            <div>
              <label htmlFor="lost-place" className="block text-xs font-semibold text-slate-700">
                Place last seen *
              </label>
              <input
                id="lost-place"
                type="text"
                list="campus-places-lost"
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                placeholder="e.g. Main Library 2nd floor"
                className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm text-slate-900"
              />
              <datalist id="campus-places-lost">
                {CAMPUS_LOCATION_SUGGESTIONS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="lost-desc" className="block text-xs font-semibold text-slate-700">
                Public description (max 500 chars)
              </label>
              <textarea
                id="lost-desc"
                rows={3}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="General appearance, case colour, etc."
                className="clay-input mt-1.5 w-full p-3.5 text-sm text-slate-900"
              />
            </div>

            {/* Private identifying detail */}
            <div className="rounded-[20px] border border-amber-200 bg-amber-50/70 p-4">
              <label
                htmlFor="lost-secret"
                className="flex items-center gap-1.5 text-xs font-semibold text-amber-950"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Private identifying detail * (only you &amp; staff see this)</span>
              </label>
              <textarea
                id="lost-secret"
                rows={2}
                value={hiddenDetail}
                onChange={(e) => setHiddenDetail(e.target.value)}
                placeholder="e.g. Sticker inside the lid, initials scratched on back, wallpaper description"
                className="clay-input mt-2 w-full p-3 text-sm text-slate-900"
              />
            </div>

            {/* Optional photo */}
            <div>
              <span className="block text-xs font-semibold text-slate-700">
                Optional photo (resized under 300 KB, location data stripped)
              </span>
              {!canUploadPhoto ? (
                <div className="mt-2 flex items-center gap-2 rounded-[16px] border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>
                    Photos are disabled for {selectedCategory?.name ?? 'this category'} to protect
                    personal details.
                  </span>
                </div>
              ) : photo ? (
                <div className="clay-soft mt-2 flex items-center gap-3 p-3">
                  <img
                    src={photo.previewUrl}
                    alt="Selected item preview"
                    className="h-16 w-16 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1 text-xs text-slate-600">
                    <p className="font-semibold text-slate-900">Ready to upload</p>
                    <p>
                      {photo.width}×{photo.height} · {photo.sizeKB} KB JPEG
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPhoto(null)}
                    aria-label="Remove photo"
                    className="clay-btn flex min-h-[40px] items-center gap-1 px-3 text-xs font-semibold text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              ) : (
                <label className="clay-btn mt-2 flex min-h-[48px] cursor-pointer items-center justify-center gap-2 px-4 text-sm font-semibold text-slate-800">
                  <Camera className="h-4 w-4 text-[#5a87b4]" />
                  <span>Choose photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoChange}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="clay-btn-lost flex min-h-[50px] w-full items-center justify-center gap-2 px-5 text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Submitting report...</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Submit lost report</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}

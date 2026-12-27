import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Trash2 } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { CameraCapture } from '../../components/CameraCapture';
import { useToast } from '../../components/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { PHONE_REGEX } from '../../lib/constants';
import { completeItemReturn, fetchReturnContext, type StaffFoundRow } from '../../lib/staffAdminDb';
import { isValidEmail, type EncodedPhotoBlob } from '../../lib/utils';

export function StaffReturnPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isOnline } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [item, setItem] = useState<StaffFoundRow | null>(null);
  const [lostPosts, setLostPosts] = useState<
    Array<{ id: string; item_name: string; poster_name: string; place: string; lost_date: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [step1Checked, setStep1Checked] = useState(false);
  const [photo, setPhoto] = useState<EncodedPhotoBlob | null>(null);

  const [receiverName, setReceiverName] = useState('');
  const [department, setDepartment] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [linkedLostId, setLinkedLostId] = useState('');
  const [consent, setConsent] = useState(false);
  const [ownerConfirmed, setOwnerConfirmed] = useState(false);

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    fetchReturnContext(id)
      .then((res) => {
        setItem(res.item);
        setLostPosts(res.openLostPosts);
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Could not load item.'))
      .finally(() => setLoading(false));
  }, [id]);

  const validateStep3 = (): boolean => {
    setFormError('');
    if (!receiverName.trim() || !department.trim() || !collegeId.trim()) {
      setFormError('Fill in receiver name, department, and college ID.');
      return false;
    }
    if (!PHONE_REGEX.test(phone.trim())) {
      setFormError('Enter a valid 10-digit phone number.');
      return false;
    }
    if (!isValidEmail(email)) {
      setFormError('Enter a valid email address.');
      return false;
    }
    if (note.trim().length < 10) {
      setFormError('Verification note must be at least 10 characters.');
      return false;
    }
    if (!consent || !ownerConfirmed) {
      setFormError('Both confirmation checkboxes must be checked.');
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!item || !photo || !user) return;
    setFormError('');
    if (!isOnline) {
      setFormError('You are offline. Reconnect to complete the return.');
      return;
    }
    setSubmitting(true);
    try {
      await completeItemReturn({
        userId: user.id,
        found_item_id: item.id,
        lost_post_id: linkedLostId || null,
        receiver_name: receiverName,
        college_id: collegeId,
        department,
        phone,
        email,
        verification_note: note,
        consent,
        owner_confirmed: ownerConfirmed,
        photoBlob: photo.blob,
      });
      showToast('Return completed and recorded.', 'success');
      navigate('/staff', { replace: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not complete return.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="mb-4">
        <Link
          to="/staff"
          className="clay-btn inline-flex min-h-[42px] items-center gap-1.5 px-4 text-xs font-semibold text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Staff Desk</span>
        </Link>
      </div>

      {loading ? (
        <div className="clay-card flex items-center justify-center gap-2 p-8 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
          <span>Loading return wizard...</span>
        </div>
      ) : loadError || !item ? (
        <div className="clay-card flex flex-col items-center gap-3 p-8 text-center">
          <AlertCircle className="h-8 w-8 text-red-600" />
          <p className="text-sm text-slate-700">{loadError || 'Item not found.'}</p>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl">
          <div className="clay-card p-5 sm:p-7">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[#48719c] uppercase">
                  Step {step} of 4
                </p>
                <h1 className="text-xl font-semibold text-slate-900">Return: {item.item_name}</h1>
              </div>
              {item.found_private?.receipt_no && (
                <span className="rounded-full bg-[#edf3f9] px-3 py-1 text-xs font-semibold text-[#48719c]">
                  Receipt #{item.found_private.receipt_no}
                </span>
              )}
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-[16px] border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Step 1: Check hidden detail &amp; photo ID
                </h2>
                <div className="clay-soft space-y-2 p-4 text-sm">
                  <p>
                    <strong>Desk / Shelf:</strong> {item.desks?.name} ·{' '}
                    {item.found_private?.shelf || 'No shelf'}
                  </p>
                  <p className="rounded-xl bg-amber-50 p-3 text-amber-950">
                    <strong>Private identifying detail:</strong>{' '}
                    {item.found_private?.hidden_detail || 'None recorded'}
                  </p>
                </div>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#f6f9fc] p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={step1Checked}
                    onChange={(e) => setStep1Checked(e.target.checked)}
                    className="mt-1 h-4 w-4"
                  />
                  <span>
                    I checked the owner&apos;s photo ID and verified the hidden detail matches.
                  </span>
                </label>
                <button
                  type="button"
                  disabled={!step1Checked}
                  onClick={() => setStep(2)}
                  className="clay-btn-lost min-h-[48px] w-full text-sm font-semibold disabled:opacity-50"
                >
                  Continue to live photo
                </button>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Step 2: Take a live photo of the receiver
                </h2>
                {photo ? (
                  <div className="clay-soft flex items-center gap-3 p-3">
                    <img
                      src={photo.previewUrl}
                      alt="Receiver live photo"
                      className="h-20 w-20 rounded-xl object-cover"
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
                    accent="lost"
                    autoStart
                    onCapture={setPhoto}
                    onError={(msg) => setFormError(msg)}
                  />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="clay-btn min-h-[48px] px-5 text-sm font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={!photo}
                    onClick={() => setStep(3)}
                    className="clay-btn-lost min-h-[48px] flex-1 text-sm font-semibold disabled:opacity-50"
                  >
                    Continue to receiver details
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-3.5">
                <h2 className="text-base font-semibold text-slate-900">
                  Step 3: Receiver details &amp; verification note
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Receiver full name *
                    </label>
                    <input
                      type="text"
                      value={receiverName}
                      onChange={(e) => setReceiverName(e.target.value)}
                      className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">College ID *</label>
                    <input
                      type="text"
                      value={collegeId}
                      onChange={(e) => setCollegeId(e.target.value)}
                      className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Department *</label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      10-digit phone *
                    </label>
                    <input
                      type="tel"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Email *</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Verification note * (min 10 characters)
                  </label>
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="What proof or hidden detail did the receiver provide?"
                    className="clay-input mt-1 w-full p-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Link to lost post (optional)
                  </label>
                  <select
                    value={linkedLostId}
                    onChange={(e) => setLinkedLostId(e.target.value)}
                    className="clay-input mt-1 min-h-[44px] w-full px-3 text-sm"
                  >
                    <option value="">None</option>
                    {lostPosts.map((lp) => (
                      <option key={lp.id} value={lp.id}>
                        {lp.item_name} — {lp.poster_name} ({lp.place})
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>Receiver consents to photo and return record retention for 90 days.</span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={ownerConfirmed}
                    onChange={(e) => setOwnerConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>I confirm this item is being handed over to the verified owner.</span>
                </label>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="clay-btn min-h-[48px] px-5 text-sm font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (validateStep3()) setStep(4);
                    }}
                    className="clay-btn-lost min-h-[48px] flex-1 text-sm font-semibold"
                  >
                    Review &amp; submit
                  </button>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Step 4: Review &amp; submit return
                </h2>
                <div className="clay-soft space-y-1.5 p-4 text-sm text-slate-800">
                  <p>
                    <strong>Item:</strong> {item.item_name}
                  </p>
                  <p>
                    <strong>Receiver:</strong> {receiverName} ({collegeId}, {department})
                  </p>
                  <p>
                    <strong>Contact:</strong> {phone} · {email}
                  </p>
                  <p>
                    <strong>Verification note:</strong> {note}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    disabled={submitting}
                    className="clay-btn min-h-[48px] px-5 text-sm font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="clay-btn-success flex min-h-[48px] flex-1 items-center justify-center gap-2 text-sm font-semibold disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Complete return</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, Upload, UserCheck, UserPlus, UserX } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { MIN_PASSWORD_LENGTH } from '../../lib/constants';
import {
  createStaffWithPassword,
  fetchPeople,
  setUserActive,
  uploadStaffCsvRows,
  type PersonRow,
} from '../../lib/staffAdminDb';
import { isValidEmail } from '../../lib/utils';

export function AdminPeoplePage() {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [people, setPeople] = useState<PersonRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [addingStaff, setAddingStaff] = useState(false);
  const [addError, setAddError] = useState('');

  const [previewRows, setPreviewRows] = useState<Array<{ name: string; email: string }>>([]);
  const [uploading, setUploading] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<PersonRow | null>(null);
  const [toggling, setToggling] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetchPeople()
      .then(setPeople)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load people.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddSingleStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    const cleanName = staffName.trim();
    const cleanEmail = staffEmail.trim().toLowerCase();
    if (!cleanName) {
      setAddError('Enter the staff member name.');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setAddError('Enter a valid email address.');
      return;
    }
    if (staffPassword && staffPassword.length < MIN_PASSWORD_LENGTH) {
      setAddError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters (or leave blank).`);
      return;
    }
    setAddingStaff(true);
    try {
      if (staffPassword) {
        await createStaffWithPassword({
          name: cleanName,
          email: cleanEmail,
          password: staffPassword,
        });
        showToast(`Created staff account for ${cleanEmail}.`, 'success');
      } else {
        const count = await uploadStaffCsvRows([{ name: cleanName, email: cleanEmail }]);
        if (count > 0) {
          showToast(`Added ${cleanEmail} as staff.`, 'success');
        } else {
          showToast(`${cleanEmail} is already in the list.`, 'info');
        }
      }
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      load();
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Could not add staff member.');
    } finally {
      setAddingStaff(false);
    }
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: Array<{ name: string; email: string }> = [];
    for (const line of lines) {
      const [col1 = '', col2 = ''] = line.split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
      if (col1.toLowerCase() === 'name' && col2.toLowerCase() === 'email') continue;
      if (col1 && isValidEmail(col2)) {
        parsed.push({ name: col1, email: col2.toLowerCase() });
      }
    }
    setPreviewRows(parsed);
    e.target.value = '';
  };

  const handleUploadConfirm = async () => {
    if (previewRows.length === 0) return;
    setUploading(true);
    try {
      const count = await uploadStaffCsvRows(previewRows);
      showToast(`Added ${count} new staff entries.`, 'success');
      setPreviewRows([]);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      await setUserActive(toggleTarget.email, !toggleTarget.active);
      showToast(
        toggleTarget.active ? 'User disabled.' : 'User enabled.',
        'success'
      );
      setToggleTarget(null);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setToggling(false);
    }
  };

  return (
    <AdminLayout title="People & Staff" subtitle="Add staff directly, upload staff CSV (name,email), or disable accounts.">
      {/* Direct Add Staff */}
      <section className="clay-card mb-5 p-5">
        <h2 className="text-base font-semibold text-slate-900">Add staff member</h2>
        <p className="mt-1 text-xs text-slate-600">
          Add a staff email directly. If they already signed in as a student, their role upgrades to staff.
        </p>
        {addError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-[14px] border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{addError}</span>
          </div>
        )}
        <form onSubmit={handleAddSingleStaff} className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-4" noValidate>
          <input
            type="text"
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            placeholder="Full name"
            aria-label="Staff full name"
            className="clay-input min-h-[44px] px-3.5 text-sm text-slate-900"
          />
          <input
            type="email"
            value={staffEmail}
            onChange={(e) => setStaffEmail(e.target.value)}
            placeholder="staff@example.com"
            aria-label="Staff email"
            className="clay-input min-h-[44px] px-3.5 text-sm text-slate-900"
          />
          <div className="relative">
            <input
              type={showStaffPassword ? 'text' : 'password'}
              value={staffPassword}
              onChange={(e) => setStaffPassword(e.target.value)}
              placeholder={`Password (optional, ${MIN_PASSWORD_LENGTH}+ chars)`}
              aria-label="Staff password"
              className="clay-input min-h-[44px] w-full pr-10 pl-3.5 text-sm text-slate-900"
            />
            <button
              type="button"
              onClick={() => setShowStaffPassword((v) => !v)}
              aria-label={showStaffPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 hover:text-slate-800"
            >
              {showStaffPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <button
            type="submit"
            disabled={addingStaff}
            className="clay-btn-lost inline-flex min-h-[44px] items-center justify-center gap-2 px-4 text-sm font-semibold disabled:opacity-60"
          >
            {addingStaff ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            <span>{addingStaff ? 'Adding...' : 'Add staff'}</span>
          </button>
        </form>
      </section>

      {/* CSV Upload */}
      <section className="clay-card mb-5 p-5">
        <h2 className="text-base font-semibold text-slate-900">Upload staff CSV</h2>
        <p className="mt-1 text-xs text-slate-600">
          Format: <code>name,email</code> (one per line). You will see a preview before saving.
        </p>
        <label className="clay-btn mt-3 inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-4 text-sm font-semibold">
          <Upload className="h-4 w-4 text-[#5a87b4]" />
          <span>Choose CSV file</span>
          <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="sr-only" />
        </label>

        {previewRows.length > 0 && (
          <div className="mt-4 space-y-3">
            <p className="text-xs font-semibold text-slate-700">
              Preview ({previewRows.length} valid rows):
            </p>
            <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              {previewRows.map((r) => (
                <div key={r.email} className="flex justify-between border-b border-slate-200/60 py-1.5 last:border-0">
                  <span className="font-medium text-slate-900">{r.name}</span>
                  <span className="text-slate-600">{r.email}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPreviewRows([])}
                disabled={uploading}
                className="clay-btn min-h-[42px] px-4 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUploadConfirm}
                disabled={uploading}
                className="clay-btn-lost min-h-[42px] px-5 text-xs font-semibold disabled:opacity-60"
              >
                {uploading ? 'Uploading...' : `Confirm upload (${previewRows.length})`}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* People list */}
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
          {people.map((p) => {
            const isSelf = p.email === profile?.email;
            return (
              <div key={p.email} className="clay-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-slate-900">{p.name}</p>
                  <p className="text-xs text-slate-600">
                    {p.email} · Role: <strong className="capitalize">{p.role}</strong> ·{' '}
                    {p.active ? 'Active' : 'Disabled'}
                  </p>
                </div>
                {!isSelf && (
                  <button
                    type="button"
                    onClick={() => setToggleTarget(p)}
                    className="clay-btn inline-flex min-h-[40px] w-fit items-center gap-1.5 px-3.5 text-xs font-semibold"
                  >
                    {p.active ? (
                      <>
                        <UserX className="h-3.5 w-3.5 text-red-700" />
                        <span className="text-red-700">Disable</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5 text-green-700" />
                        <span className="text-green-700">Enable</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.active ? 'Disable user?' : 'Enable user?'}
        description={
          toggleTarget?.active
            ? `Disabling ${toggleTarget.email} blocks them from accessing the app.`
            : `Re-enabling ${toggleTarget?.email} restores their access.`
        }
        confirmLabel={toggleTarget?.active ? 'Disable' : 'Enable'}
        destructive={Boolean(toggleTarget?.active)}
        busy={toggling}
        onCancel={() => setToggleTarget(null)}
        onConfirm={handleConfirmToggle}
      />
    </AdminLayout>
  );
}

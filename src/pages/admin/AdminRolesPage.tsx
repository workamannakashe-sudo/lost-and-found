import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, Shield } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { fetchPeople, setUserRole, type PersonRow } from '../../lib/staffAdminDb';
import type { AppRole } from '../../types';

export function AdminRolesPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [people, setPeople] = useState<PersonRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingChange, setPendingChange] = useState<{
    email: string;
    role: AppRole;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetchPeople()
      .then((rows) => setPeople(rows.filter((r) => r.role !== 'student')))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load staff/admins.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleConfirm = async () => {
    if (!pendingChange) return;
    setSaving(true);
    try {
      await setUserRole(pendingChange.email, pendingChange.role);
      showToast(`Role updated to ${pendingChange.role}.`, 'success');
      setPendingChange(null);
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Role update failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="Admins & Roles"
      subtitle="Super admin only. Promote staff to admin or super_admin."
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
        <div className="space-y-2.5">
          {people.map((p) => {
            const isSelf = p.email === profile?.email;
            return (
              <div
                key={p.email}
                className="clay-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <Shield className="h-5 w-5 shrink-0 text-[#5a87b4]" />
                  <div>
                    <p className="font-semibold text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-600">{p.email}</p>
                  </div>
                </div>

                <select
                  disabled={isSelf}
                  value={p.role}
                  onChange={(e) =>
                    setPendingChange({ email: p.email, role: e.target.value as AppRole })
                  }
                  aria-label={`Role for ${p.email}`}
                  className="clay-input min-h-[42px] px-3 text-xs font-semibold disabled:opacity-60"
                >
                  <option value="staff">staff</option>
                  <option value="admin">admin</option>
                  <option value="super_admin">super_admin</option>
                </select>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingChange)}
        title="Change user role?"
        description={
          pendingChange
            ? `Change ${pendingChange.email} to ${pendingChange.role}?`
            : ''
        }
        confirmLabel="Update role"
        busy={saving}
        onCancel={() => setPendingChange(null)}
        onConfirm={handleConfirm}
      />
    </AdminLayout>
  );
}

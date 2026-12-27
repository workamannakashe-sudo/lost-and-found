import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Bell, Check, Loader2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { fetchNotifications, markNotificationRead } from '../lib/db';
import { cn, timeAgo } from '../lib/utils';
import type { NotificationItem } from '../types';

export function AlertsPage() {
  const { user, isOnline } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchNotifications(user.id);
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load alerts.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkRead = async (id: string) => {
    if (!isOnline) {
      showToast('You are offline.', 'error');
      return;
    }
    setBusyId(id);
    try {
      await markNotificationRead(id);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not mark read.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell>
      <div className="mb-4">
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Alerts</h1>
        <p className="text-xs text-slate-600 sm:text-sm">
          Match notices from campus desks appear here with the desk location to visit.
        </p>
      </div>

      {loading ? (
        <div className="clay-card flex items-center justify-center gap-2 p-8 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
          <span>Loading alerts...</span>
        </div>
      ) : error ? (
        <div className="clay-card flex flex-col items-center gap-3 p-8 text-center">
          <AlertCircle className="h-8 w-8 text-red-600" />
          <p className="text-sm text-slate-700">{error}</p>
          <button
            type="button"
            onClick={load}
            className="clay-btn-lost min-h-[44px] px-5 text-sm font-semibold"
          >
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="clay-card flex flex-col items-center gap-3 p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-[18px] bg-[#edf3f9] text-[#5a87b4]">
            <Bell className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">No alerts yet</h2>
          <p className="text-sm text-slate-600">
            When desk staff confirm a possible match for your lost item, you will see it here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={cn(
                'clay-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between',
                !n.read && 'border-[#5a87b4]/50 bg-[#f6fafe]'
              )}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                      n.read ? 'bg-slate-100 text-slate-600' : 'bg-[#5a87b4] text-white'
                    )}
                  >
                    {n.read ? 'Read' : 'New'}
                  </span>
                  <span className="text-xs text-slate-500">{timeAgo(n.created_at)}</span>
                </div>
                <p className="text-sm font-medium text-slate-900">{n.message}</p>
              </div>

              {!n.read && (
                <button
                  type="button"
                  onClick={() => handleMarkRead(n.id)}
                  disabled={busyId === n.id}
                  className="clay-btn inline-flex min-h-[42px] shrink-0 items-center gap-1.5 px-3.5 text-xs font-semibold text-slate-800"
                >
                  <Check className="h-3.5 w-3.5 text-green-700" />
                  <span>Mark read</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}

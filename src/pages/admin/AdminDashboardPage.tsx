import { useEffect, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { fetchAdminDashboard } from '../../lib/staffAdminDb';

export function AdminDashboardPage() {
  const [stats, setStats] = useState<Awaited<ReturnType<typeof fetchAdminDashboard>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchAdminDashboard()
      .then(setStats)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  const cards = stats
    ? [
        { label: 'Open Lost Posts', value: stats.lostOpen },
        { label: 'Open Found Items', value: stats.foundOpen },
        { label: 'Pending Found (30d+)', value: stats.foundPending },
        { label: 'Expired Found (60d+)', value: stats.foundExpired },
        { label: 'Completed Returns', value: stats.returnsActive },
        { label: 'Suggested Matches', value: stats.matchesSuggested },
      ]
    : [];

  return (
    <AdminLayout title="Admin Dashboard" subtitle="Live overview across campus desks.">
      {loading ? (
        <div className="clay-card flex items-center justify-center gap-2 p-8 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
          <span>Loading stats...</span>
        </div>
      ) : error ? (
        <div className="clay-card flex items-center gap-2 p-6 text-sm text-red-700">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => (
            <div key={c.label} className="clay-card p-5">
              <p className="text-xs font-semibold text-slate-500 uppercase">{c.label}</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{c.value}</p>
            </div>
          ))}
        </div>
      )}
    </AdminLayout>
  );
}

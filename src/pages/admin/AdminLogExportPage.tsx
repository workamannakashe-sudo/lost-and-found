import { useEffect, useState } from 'react';
import { AlertCircle, Download, Loader2 } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { PaginationControls } from '../../components/PaginationControls';
import { useToast } from '../../components/ToastContext';
import {
  exportCsvViaEdge,
  fetchAuditLog,
  STAFF_ADMIN_PAGE_SIZE,
  type AuditLogRow,
} from '../../lib/staffAdminDb';
import { timeAgo } from '../../lib/utils';

export function AdminLogExportPage() {
  const { showToast } = useToast();
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchAuditLog(page)
      .then((res) => {
        setLogs(res.rows);
        setTotal(res.total);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load audit log.'))
      .finally(() => setLoading(false));
  }, [page]);

  const handleExport = async (kind: 'lost' | 'found' | 'returns' | 'audit') => {
    setExporting(kind);
    try {
      const csv = await exportCsvViaEdge(kind);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lost-found-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Exported ${kind} CSV.`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Export Edge Function not deployed yet.',
        'error'
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <AdminLayout title="Activity Log & Export" subtitle="Permanent audit trail and formula-safe CSV exports.">
      <section className="clay-card mb-5 p-5">
        <h2 className="text-base font-semibold text-slate-900">CSV Export</h2>
        <p className="mt-1 text-xs text-slate-600">
          Downloads via the <code>export</code> Edge Function and logs each export to the audit log.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['lost', 'found', 'returns', 'audit'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport(kind)}
              className="clay-btn inline-flex min-h-[42px] items-center gap-1.5 px-4 text-xs font-semibold capitalize"
            >
              <Download className="h-3.5 w-3.5 text-[#5a87b4]" />
              <span>{exporting === kind ? 'Exporting...' : `Export ${kind}`}</span>
            </button>
          ))}
        </div>
      </section>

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
        <div className="space-y-2">
          {logs.map((l) => (
            <div key={l.id} className="clay-card flex flex-col gap-1 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs">
                <span className="font-bold text-[#48719c]">{l.action}</span>
                {l.target && <span className="text-slate-600"> · {l.target}</span>}
                {l.reason && <p className="mt-0.5 text-slate-700">Reason: {l.reason}</p>}
              </div>
              <span className="text-[11px] text-slate-500">{timeAgo(l.at)}</span>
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

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ChevronLeft, ChevronRight, PlusCircle, RefreshCw, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { FeedCard } from '../components/FeedCard';
import { FilterBar } from '../components/FilterBar';
import { SkeletonCard } from '../components/SkeletonCard';
import { useAuth } from '../contexts/AuthContext';
import { PAGE_SIZE } from '../lib/constants';
import { fetchCategories, fetchFeedItems } from '../lib/db';
import { getGreeting } from '../lib/utils';
import type { Category, FeedFilters, FeedItem } from '../types';

const INITIAL_FILTERS: FeedFilters = {
  tab: 'found',
  search: '',
  categoryId: '',
  place: '',
  date: '',
};

export function HomePage() {
  const { profile, isOnline } = useAuth();
  const [filters, setFilters] = useState<FeedFilters>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch(() => {
        // Non-fatal; filter select will just show All categories
      });
  }, []);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchFeedItems(filters, page);
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load items.');
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const handleFilterChange = (patch: Partial<FeedFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const handleReset = () => {
    setFilters((prev) => ({ ...INITIAL_FILTERS, tab: prev.tab }));
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <AppShell>
      {/* Hero header */}
      <section className="hero-steel-header mb-4 rounded-[28px] p-5 text-white sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-white/80">
              {getGreeting()}
              {profile?.name ? `, ${profile.name.split(' ')[0]}` : ''}
            </p>
            <h1 className="mt-0.5 text-xl font-semibold sm:text-2xl">
              Campus Lost &amp; Found
            </h1>
            <p className="mt-1 text-xs text-white/85 sm:text-sm">
              Browse items turned in at campus desks, or file a lost item report.
            </p>
          </div>
          <Link
            to="/lost/new"
            className="clay-btn-found inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 !rounded-full px-5 text-sm font-semibold"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Report lost item</span>
          </Link>
        </div>
      </section>

      {/* Filter bar */}
      <section aria-label="Search and filter items" className="mb-4">
        <FilterBar
          filters={filters}
          categories={categories}
          onChange={handleFilterChange}
          onReset={handleReset}
        />
      </section>

      {/* Feed grid */}
      <section aria-label="Items list">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
        ) : error ? (
          <div className="clay-card flex flex-col items-center gap-3 p-8 text-center">
            <AlertCircle className="h-8 w-8 text-red-600" />
            <h2 className="text-base font-semibold text-slate-900">Could not load items</h2>
            <p className="max-w-md text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={loadFeed}
              disabled={!isOnline}
              className="clay-btn-lost inline-flex min-h-[44px] items-center gap-2 px-5 text-sm font-semibold disabled:opacity-60"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Try again</span>
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="clay-card flex flex-col items-center gap-3 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-[18px] bg-[#edf3f9] text-[#5a87b4]">
              <Search className="h-6 w-6" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              No {filters.tab} items match right now
            </h2>
            <p className="max-w-md text-sm text-slate-600">
              Try clearing your filters, or report a lost item so staff can match it for you.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleReset}
                className="clay-btn min-h-[44px] px-4 text-sm font-semibold text-slate-800"
              >
                Clear filters
              </button>
              <Link
                to="/lost/new"
                className="clay-btn-lost inline-flex min-h-[44px] items-center gap-1.5 px-4 text-sm font-semibold"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Report lost item</span>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between px-1 text-xs font-medium text-slate-600">
              <span>
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}{' '}
                {filters.tab} items
              </span>
              <span>
                Page {page} of {totalPages}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <FeedCard key={`${item.kind}-${item.id}`} item={item} />
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="clay-btn inline-flex min-h-[44px] items-center gap-1 px-4 text-sm font-semibold disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </button>
                <span className="text-xs font-semibold text-slate-700">
                  Page {page} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="clay-btn inline-flex min-h-[44px] items-center gap-1 px-4 text-sm font-semibold disabled:opacity-50"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </AppShell>
  );
}

import { useState } from 'react';
import { Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { CAMPUS_LOCATION_SUGGESTIONS } from '../lib/constants';
import { cn, getTodayInputDate } from '../lib/utils';
import type { Category, FeedFilters, FeedTab } from '../types';

interface FilterBarProps {
  filters: FeedFilters;
  categories: Category[];
  onChange: (patch: Partial<FeedFilters>) => void;
  onReset: () => void;
}

export function FilterBar({ filters, categories, onChange, onReset }: FilterBarProps) {
  const [showMore, setShowMore] = useState(false);

  const activeExtras =
    (filters.categoryId ? 1 : 0) +
    (filters.place.trim() ? 1 : 0) +
    (filters.date ? 1 : 0);

  const tabs: Array<{ value: FeedTab; label: string; icon: typeof Sparkles }> = [
    { value: 'found', label: 'Found items', icon: Sparkles },
    { value: 'lost', label: 'Lost items', icon: Search },
  ];

  return (
    <div className="glass-surface rounded-[22px] p-3 sm:p-3.5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        {/* Found items / Lost items tabs */}
        <div
          role="tablist"
          aria-label="Browse found or lost items"
          className="grid grid-cols-2 gap-1 rounded-[16px] bg-[#edf3f9] p-1 sm:w-auto sm:shrink-0"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = filters.tab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChange({ tab: tab.value })}
                className={cn(
                  'flex min-h-[42px] items-center justify-center gap-1.5 rounded-[12px] px-3.5 text-xs font-semibold transition-all sm:text-sm',
                  active
                    ? tab.value === 'found'
                      ? 'bg-[#f58152] text-white shadow-sm'
                      : 'bg-[#5a87b4] text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-900'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search + Filter toggle */}
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.search}
              onChange={(e) => onChange({ search: e.target.value })}
              placeholder="Search item, brand, colour, place..."
              aria-label="Search items"
              className="clay-input min-h-[44px] w-full pr-3.5 pl-10 text-sm text-slate-900"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            aria-expanded={showMore}
            className={cn(
              'clay-btn flex min-h-[44px] shrink-0 items-center gap-1.5 px-3.5 text-xs font-semibold',
              activeExtras > 0 && 'border-[#5a87b4] text-[#48719c]'
            )}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Filters</span>
            {activeExtras > 0 && (
              <span className="rounded-full bg-[#5a87b4] px-1.5 py-0.5 text-[10px] text-white">
                {activeExtras}
              </span>
            )}
          </button>
        </div>
      </div>

      {showMore && (
        <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-200/70 pt-3 sm:grid-cols-3">
          <div>
            <label htmlFor="filter-category" className="block text-[11px] font-semibold text-slate-600">
              Category
            </label>
            <select
              id="filter-category"
              value={filters.categoryId}
              onChange={(e) => onChange({ categoryId: e.target.value })}
              className="clay-input mt-1 min-h-[42px] w-full px-3 text-sm text-slate-900"
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-place" className="block text-[11px] font-semibold text-slate-600">
              Place
            </label>
            <input
              id="filter-place"
              type="text"
              list="campus-places-filter"
              value={filters.place}
              onChange={(e) => onChange({ place: e.target.value })}
              placeholder="e.g. Main Library"
              className="clay-input mt-1 min-h-[42px] w-full px-3 text-sm text-slate-900"
            />
            <datalist id="campus-places-filter">
              {CAMPUS_LOCATION_SUGGESTIONS.map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="filter-date" className="block text-[11px] font-semibold text-slate-600">
              Date
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id="filter-date"
                type="date"
                max={getTodayInputDate()}
                value={filters.date}
                onChange={(e) => {
                  const today = getTodayInputDate();
                  const val = e.target.value;
                  onChange({ date: val && val > today ? today : val });
                }}
                className="clay-input min-h-[42px] w-full px-3 text-sm text-slate-900"
              />
              {(activeExtras > 0 || filters.search) && (
                <button
                  type="button"
                  onClick={onReset}
                  aria-label="Reset all filters"
                  className="clay-btn flex min-h-[42px] shrink-0 items-center gap-1 px-3 text-xs font-semibold text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

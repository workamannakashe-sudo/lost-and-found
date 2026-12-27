import React from 'react';
import { NavLink } from 'react-router-dom';
import { AppShell } from '../../components/AppShell';
import { useAuth } from '../../contexts/AuthContext';
import { cn } from '../../lib/utils';

export function AdminLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { effectiveRank } = useAuth();

  const tabs = [
    { to: '/admin', label: 'Dashboard', end: true },
    { to: '/admin/lost', label: 'Lost' },
    { to: '/admin/found', label: 'Found' },
    { to: '/admin/returned', label: 'Returned' },
    { to: '/admin/matches', label: 'Matches' },
    { to: '/admin/people', label: 'People' },
    ...(effectiveRank >= 4 ? [{ to: '/admin/admins', label: 'Admins' }] : []),
    { to: '/admin/catalog', label: 'Categories & Desks' },
    { to: '/admin/log', label: 'Log & Export' },
  ];

  return (
    <AppShell>
      <div className="mb-4">
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="text-xs text-slate-600 sm:text-sm">{subtitle}</p>}
      </div>

      <nav
        aria-label="Admin sections"
        className="no-scrollbar mb-5 flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cn(
                'flex min-h-[40px] shrink-0 items-center rounded-[14px] px-3.5 text-xs font-semibold transition-colors',
                isActive
                  ? 'bg-[#5a87b4] text-white shadow-sm'
                  : 'glass-surface text-slate-800 hover:bg-white'
              )
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      {children}
    </AppShell>
  );
}

import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  ClipboardCheck,
  FileText,
  Home,
  LogOut,
  PackagePlus,
  PlusCircle,
  Shield,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import {
  CollegeMasthead,
  CompactCollegeBrand,
  useScrollHeaderProgress,
} from './CollegeHeader';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { cn } from '../lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, effectiveRank, isOnline, signOut } = useAuth();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const { mastheadRef, headerRef, isScrolled } = useScrollHeaderProgress();
  const [suggestedMatchesCount, setSuggestedMatchesCount] = useState(0);

  useEffect(() => {
    if (!profile?.id) return;
    let active = true;
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', profile.id)
      .eq('read', false)
      .then(({ count }) => {
        if (active && typeof count === 'number') setUnreadCount(count);
      });

    if (effectiveRank >= 2) {
      supabase
        .from('matches')
        .select('id', { count: 'exact', head: true })
        .eq('state', 'suggested')
        .then(({ count }) => {
          if (active && typeof count === 'number') setSuggestedMatchesCount(count);
        });
    }
    return () => {
      active = false;
    };
  }, [profile?.id, effectiveRank]);

  const studentNav: NavItem[] = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/lost/new', label: 'Report lost', icon: PlusCircle },
    { to: '/me', label: 'My posts', icon: FileText },
    { to: '/alerts', label: 'Alerts', icon: Bell, badge: unreadCount },
  ];

  const staffNav: NavItem[] =
    effectiveRank >= 2
      ? [
          { to: '/staff/intake', label: 'Add found', icon: PackagePlus },
          { to: '/staff/matches', label: 'Matches', icon: Sparkles, badge: suggestedMatchesCount },
          { to: '/staff', label: 'Return', icon: ClipboardCheck },
        ]
      : [];

  const isAdminAccount =
    profile?.role === 'admin' || profile?.role === 'super_admin' || effectiveRank >= 3;
  const adminNav: NavItem[] = isAdminAccount
    ? [{ to: '/admin', label: 'Admin', icon: Shield }]
    : [];

  const allNav = [...studentNav, ...staffNav, ...adminNav];

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const roleLabel =
    profile?.role === 'super_admin'
      ? 'Super Admin'
      : profile?.role === 'admin'
      ? 'Admin'
      : profile?.role === 'staff'
      ? 'Staff'
      : 'Student';

  return (
    <div className="relative min-h-dvh pb-24 lg:pb-10">
      <div className="campus-backdrop" aria-hidden="true">
        <div className="campus-blob campus-blob-sky" />
        <div className="campus-blob campus-blob-coral" />
        <div className="campus-blob campus-blob-blue" />
      </div>

      {/* SIPNA College Masthead (animates smoothly upward on scroll) */}
      <CollegeMasthead mastheadRef={mastheadRef} isScrolled={isScrolled} />

      {/* Sticky Compact College Brand + Navigation Bar */}
      <header
        ref={headerRef}
        data-scrolled={isScrolled ? 'true' : 'false'}
        className="sipna-sticky-header sticky top-0 z-40"
      >
        <div className="sipna-sticky-inner mx-auto flex items-center justify-between px-3 sm:px-6">
          <CompactCollegeBrand isScrolled={isScrolled} />

          <div className="sipna-nav-pill glass-surface flex items-center justify-between gap-2 rounded-full px-3.5 py-2 sm:px-5">
            <Link
              to="/"
              className="sipna-brandmark-wrap flex shrink-0 items-center gap-2 rounded-xl focus-visible:outline-2"
            >
              <BrandMark variant="blue" size="sm" />
            </Link>

            {/* Desktop navigation */}
            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-0.5 lg:flex xl:gap-1"
            >
              {allNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/' || item.to === '/staff'}
                    className={({ isActive }) =>
                      cn(
                        'relative flex min-h-[38px] shrink-0 items-center gap-1 rounded-full px-2 text-[11.5px] font-semibold whitespace-nowrap transition-colors xl:gap-1.5 xl:px-3 xl:text-xs',
                        isActive
                          ? 'bg-[#2164ab] text-white shadow-sm'
                          : 'text-[#152847] hover:bg-[#edf3f9] hover:text-[#122544]'
                      )
                    }
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 xl:h-4 xl:w-4" />
                    <span>{item.label}</span>
                    {item.badge ? (
                      <span className="ml-0.5 rounded-full bg-[#f58152] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {item.badge}
                      </span>
                    ) : null}
                  </NavLink>
                );
              })}
            </nav>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <span className="hidden max-w-[165px] truncate rounded-full bg-[#e4effc] px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap text-[#1e5c9e] sm:inline-block lg:hidden xl:inline-block">
                {profile?.name ? `${profile.name} · ` : ''}
                {roleLabel}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                className="clay-btn flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap text-[#152847] sm:px-3.5"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="sipna-signout-label">Sign out</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile secondary staff/admin strip if staff/admin */}
        {(staffNav.length > 0 || adminNav.length > 0) && (
          <nav
            aria-label="Staff and admin shortcuts"
            className="no-scrollbar mx-auto mt-1.5 flex max-w-6xl items-center gap-1.5 overflow-x-auto px-3 pb-1.5 sm:px-6 lg:hidden"
          >
            {[...staffNav, ...adminNav].map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/staff'}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-colors',
                      isActive
                        ? 'bg-[#f58152] text-white shadow-sm'
                        : 'glass-surface text-slate-800'
                    )
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  {item.badge ? (
                    <span className="rounded-full bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-[#e06a3b]">
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </nav>
        )}
      </header>

      {/* Offline banner */}
      {!isOnline && (
        <div className="relative z-30 mx-auto mt-3 max-w-6xl px-3 sm:px-6">
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-[18px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>You are offline. Showing cached view; submissions are paused.</span>
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="relative z-10 mx-auto mt-4 w-full max-w-6xl px-3 sm:px-6">
        {children}
      </main>

      {/* Mobile bottom navigation bar (Student core 4 items, 360px friendly) */}
      <nav
        aria-label="Mobile navigation"
        className="glass-surface pb-safe fixed inset-x-2 bottom-2 z-40 grid grid-cols-4 gap-1 rounded-[22px] p-1.5 lg:hidden"
      >
        {studentNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-1 text-[11px] font-semibold transition-colors',
                  isActive
                    ? 'bg-[#5a87b4] text-white shadow-sm'
                    : 'text-slate-700 hover:bg-[#edf3f9]'
                )
              }
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.label}</span>
              {item.badge ? (
                <span className="absolute top-1.5 right-2.5 rounded-full bg-[#f58152] px-1.5 text-[10px] font-bold text-white">
                  {item.badge}
                </span>
              ) : null}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

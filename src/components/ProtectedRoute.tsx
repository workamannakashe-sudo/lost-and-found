import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AlertCircle, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { BrandMark } from './BrandMark';

interface ProtectedRouteProps {
  children: React.ReactNode;
  minRank?: number;
}

export function ProtectedRoute({ children, minRank = 1 }: ProtectedRouteProps) {
  const { user, profile, loading, aal, effectiveRank, authError, refreshAuth, signOut } =
    useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="relative flex min-h-dvh flex-col items-center justify-center px-4">
        <div className="campus-backdrop" aria-hidden="true">
          <div className="campus-blob campus-blob-sky" />
          <div className="campus-blob campus-blob-blue" />
        </div>
        <div className="clay-card relative z-10 flex flex-col items-center gap-4 px-8 py-7">
          <BrandMark variant="blue" size="lg" />
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-[#5a87b4]" />
            <span>Checking your session...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Account signed in via Supabase Auth, but no active profile row yet (prevents "/" redirect loop)
  if (!profile || effectiveRank === 0) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center px-4">
        <div className="campus-backdrop" aria-hidden="true">
          <div className="campus-blob campus-blob-sky" />
          <div className="campus-blob campus-blob-blue" />
        </div>
        <div className="clay-card relative z-10 w-full max-w-md space-y-4 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-amber-600" />
          <h1 className="text-lg font-semibold text-slate-900">Account profile not ready</h1>
          <p className="text-sm text-slate-600">
            Signed in as <strong className="text-slate-900">{user.email}</strong>, but your
            profile is not active in <code className="text-xs">public.profiles</code> yet.
          </p>
          {authError && (
            <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {authError}
            </p>
          )}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => refreshAuth()}
              className="clay-btn-lost inline-flex min-h-[44px] items-center justify-center gap-2 px-5 text-sm font-semibold"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={() => signOut()}
              className="clay-btn inline-flex min-h-[44px] items-center justify-center gap-2 px-5 text-sm font-semibold text-slate-800"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // If the user is an admin/super_admin but hasn't completed aal2 MFA yet
  if (
    minRank >= 3 &&
    (profile.role === 'admin' || profile.role === 'super_admin') &&
    aal !== 'aal2'
  ) {
    return <Navigate to="/mfa" state={{ from: location }} replace />;
  }

  if (effectiveRank < minRank) {
    if (location.pathname !== '/') {
      return <Navigate to="/" replace />;
    }
  }

  return <>{children}</>;
}

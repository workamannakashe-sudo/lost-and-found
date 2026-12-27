import React from 'react';
import { WifiOff } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { useAuth } from '../../contexts/AuthContext';

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const { isOnline } = useAuth();

  return (
    <div className="relative flex min-h-dvh flex-col justify-center px-4 py-8">
      <div className="campus-backdrop" aria-hidden="true">
        <div className="campus-blob campus-blob-sky" />
        <div className="campus-blob campus-blob-coral" />
        <div className="campus-blob campus-blob-blue" />
      </div>

      <main className="relative z-10 mx-auto w-full max-w-md">
        <div className="hero-steel-header mb-5 flex items-center justify-between rounded-[26px] px-6 py-5 text-white">
          <BrandMark variant="light" size="md" />
          <div className="text-right">
            <p className="text-xs font-medium tracking-wide text-white/80 uppercase">Campus</p>
            <p className="text-sm font-semibold">Lost &amp; Found</p>
          </div>
        </div>

        {!isOnline && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2.5 rounded-[18px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>You are offline. Reconnect to sign in or update your account.</span>
          </div>
        )}

        <div className="clay-card p-6 sm:p-7">
          <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </div>
      </main>
    </div>
  );
}

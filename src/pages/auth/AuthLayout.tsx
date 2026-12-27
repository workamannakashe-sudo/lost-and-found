import React from 'react';
import { Search, WifiOff } from 'lucide-react';
import { CollegeMasthead } from '../../components/CollegeHeader';
import { useAuth } from '../../contexts/AuthContext';

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const { isOnline } = useAuth();

  return (
    <div className="sipna-auth-shell relative flex min-h-dvh flex-col overflow-x-clip">
      {/* Full-bleed SIPNA campus photo background + sky fade + bottom waves */}
      <div className="sipna-auth-bg" aria-hidden="true">
        <img
          src="/sipna-campus.jpg"
          alt=""
          decoding="async"
          fetchPriority="high"
          className="sipna-auth-bg-img"
        />
        <div className="sipna-auth-scrim" />
        <svg
          className="sipna-auth-waves"
          viewBox="0 0 1440 240"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0,132 C240,210 480,55 760,148 C1040,235 1260,120 1440,56 L1440,240 L0,240 Z"
            fill="rgba(164, 206, 248, 0.55)"
          />
          <path
            d="M0,168 C290,90 560,232 880,170 C1140,120 1300,62 1440,98 L1440,240 L0,240 Z"
            fill="rgba(195, 224, 253, 0.72)"
          />
          <path
            d="M0,202 C310,164 620,238 960,192 C1190,162 1340,136 1440,152 L1440,240 L0,240 Z"
            fill="rgba(232, 243, 255, 0.92)"
          />
        </svg>
      </div>

      {/* Top Official SIPNA College Header */}
      <div className="sipna-auth-header relative z-20 pt-1.5 sm:pt-2.5">
        <CollegeMasthead />
      </div>

      {/* Centered Auth Card */}
      <main className="relative z-20 mx-auto flex w-full max-w-[464px] flex-1 flex-col justify-center px-4 pt-3 pb-7 sm:pt-4 sm:pb-9">
        {!isOnline && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/95 px-4 py-3 text-sm font-medium text-amber-900 shadow-sm"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>You are offline. Reconnect to sign in or update your account.</span>
          </div>
        )}

        <div className="sipna-auth-card-wrap">
          {/* Deep cobalt rounded top banner */}
          <div className="sipna-auth-card-top flex items-center justify-between px-6 py-4 text-white sm:px-7">
            <div className="flex items-center gap-3.5">
              <div className="flex items-center gap-2.5">
                <Search className="h-6 w-6 shrink-0 text-white" strokeWidth={2.2} />
                <div className="leading-[1.08] font-semibold tracking-tight">
                  <div className="text-[15px] sm:text-[16px]">Lost &amp;</div>
                  <div className="text-[15px] sm:text-[16px]">Found</div>
                </div>
              </div>
              <span className="h-9 w-[1.5px] rounded-full bg-white/50" aria-hidden="true" />
            </div>

            <div className="text-right leading-tight">
              <p className="text-[10px] font-semibold tracking-[0.08em] text-white/85 uppercase">
                Campus
              </p>
              <p className="text-[15px] font-semibold sm:text-[16px]">Lost &amp; Found</p>
            </div>
          </div>

          {/* White form card */}
          <div className="sipna-auth-card-body px-6 pt-5 pb-6 sm:px-7 sm:pt-6 sm:pb-7">
            <h1 className="text-[22px] font-bold tracking-tight text-[#122544] sm:text-[25px]">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 text-[13.5px] text-slate-600">{subtitle}</p>
            )}
            <div className="mt-4 sm:mt-5">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}

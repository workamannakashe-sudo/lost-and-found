import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { clearSignedPostImageCache } from '../lib/db';
import type { Profile } from '../types';

export const BLOCKED_EMAIL_MESSAGE = 'This email is not allowed. Use your college email.';

export function mapAuthErrorMessage(raw: string): string {
  const lower = raw.toLowerCase();
  if (
    lower.includes('email not allowed') ||
    lower.includes('database error saving new user') ||
    lower.includes('signup_disabled')
  ) {
    return BLOCKED_EMAIL_MESSAGE;
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address before signing in.';
  }
  return raw;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  aal: 'aal1' | 'aal2';
  hasTotpFactor: boolean;
  effectiveRank: number;
  authError: string;
  isOnline: boolean;
  clearAuthError: () => void;
  refreshAuth: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function computeRank(profile: Profile | null, aal: 'aal1' | 'aal2'): number {
  if (!profile || !profile.active) return 0;
  if (profile.role === 'super_admin') return aal === 'aal2' ? 4 : 2;
  if (profile.role === 'admin') return aal === 'aal2' ? 3 : 2;
  if (profile.role === 'staff') return 2;
  return 1;
}

function readOAuthRedirectError(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const raw =
      params.get('error_description') ||
      hashParams.get('error_description') ||
      params.get('error') ||
      hashParams.get('error') ||
      '';
    if (!raw) return '';
    return mapAuthErrorMessage(decodeURIComponent(raw.replace(/\+/g, ' ')));
  } catch {
    return '';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [aal, setAal] = useState<'aal1' | 'aal2'>('aal1');
  const [hasTotpFactor, setHasTotpFactor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(() => readOAuthRedirectError());
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const loadUserDetails = useCallback(async (activeSession: Session | null) => {
    if (!activeSession?.user) {
      setProfile(null);
      setAal('aal1');
      setHasTotpFactor(false);
      return;
    }

    try {
      const [{ data: prof, error: profError }, { data: aalData }, { data: factorsData }] =
        await Promise.all([
          supabase
            .from('profiles')
            .select('*')
            .eq('id', activeSession.user.id)
            .maybeSingle(),
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
          supabase.auth.mfa.listFactors(),
        ]);

      if (profError) {
        setAuthError(profError.message);
        setProfile(null);
        return;
      }

      const typedProfile = (prof as Profile | null) ?? null;
      if (typedProfile && !typedProfile.active) {
        try {
          await supabase.auth.signOut();
        } catch {
          // Ignore network error when forcing local sign-out for disabled user.
        }
        clearSignedPostImageCache();
        setSession(null);
        setProfile(null);
        setAuthError('Your account has been disabled. Contact an administrator.');
        return;
      }

      setProfile(typedProfile);
      setAal(aalData?.currentLevel === 'aal2' ? 'aal2' : 'aal1');
      const verifiedTotp = (factorsData?.totp ?? []).some((f) => f.status === 'verified');
      setHasTotpFactor(verifiedTotp);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not verify your session.');
      setProfile(null);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data.session ?? null);
    await loadUserDetails(data.session ?? null);
  }, [loadUserDetails]);

  useEffect(() => {
    let mounted = true;
    let deferredTimer: number | null = null;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        await loadUserDetails(data.session ?? null);
      })
      .catch((err) => {
        if (mounted) {
          setAuthError(err instanceof Error ? err.message : 'Could not restore session.');
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (!mounted) return;
      setSession(newSession ?? null);
      if (event === 'SIGNED_OUT') {
        clearSignedPostImageCache();
        setProfile(null);
        setAal('aal1');
        setHasTotpFactor(false);
        setLoading(false);
        return;
      }

      // Defer DB/MFA calls outside the auth callback to avoid supabase-js v2 lock stalls.
      if (deferredTimer !== null) window.clearTimeout(deferredTimer);
      deferredTimer = window.setTimeout(() => {
        deferredTimer = null;
        if (!mounted) return;
        void loadUserDetails(newSession ?? null).finally(() => {
          if (mounted) setLoading(false);
        });
      }, 0);
    });

    return () => {
      mounted = false;
      if (deferredTimer !== null) window.clearTimeout(deferredTimer);
      listener.subscription.unsubscribe();
    };
  }, [loadUserDetails]);

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // Clear local session state even if the network request fails.
    } finally {
      clearSignedPostImageCache();
      setSession(null);
      setProfile(null);
      setAal('aal1');
      setHasTotpFactor(false);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(''), []);

  const effectiveRank = computeRank(profile, aal);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        aal,
        hasTotpFactor,
        effectiveRank,
        authError,
        isOnline,
        clearAuthError,
        refreshAuth,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

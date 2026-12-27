import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';

export function MfaPage() {
  const { user, aal, refreshAuth, isOnline } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/admin';

  const [loadingFactor, setLoadingFactor] = useState(true);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user) {
      navigate('/login', { replace: true });
      return;
    }
    if (aal === 'aal2') {
      navigate(from, { replace: true });
      return;
    }

    let cancelled = false;
    (async () => {
      setLoadingFactor(true);
      setError('');
      const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
      if (cancelled) return;
      if (listErr) {
        setError(listErr.message);
        setLoadingFactor(false);
        return;
      }

      const verified = (factors?.totp ?? []).find((f) => f.status === 'verified');
      if (verified) {
        setFactorId(verified.id);
        setLoadingFactor(false);
        return;
      }

      // Enroll a new TOTP factor for admin/super_admin
      const { data: enrolled, error: enrollErr } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `Campus Lost & Found (${new Date().toISOString().slice(0, 10)})`,
      });
      if (cancelled) return;
      if (enrollErr || !enrolled) {
        setError(enrollErr?.message ?? 'Could not start authenticator setup.');
        setLoadingFactor(false);
        return;
      }
      setFactorId(enrolled.id);
      setQrCode(enrolled.totp.qr_code);
      setSecret(enrolled.totp.secret);
      setLoadingFactor(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [user, aal, from, navigate]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isOnline) {
      setError('You are offline. Reconnect to verify your authenticator code.');
      return;
    }
    const cleanCode = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    if (!factorId) {
      setError('Authenticator factor is not ready. Reload the page.');
      return;
    }

    setSubmitting(true);
    const { data: challenge, error: challengeErr } = await supabase.auth.mfa.challenge({
      factorId,
    });
    if (challengeErr || !challenge) {
      setSubmitting(false);
      setError(challengeErr?.message ?? 'Could not create verification challenge.');
      return;
    }

    const { error: verifyErr } = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code: cleanCode,
    });
    if (verifyErr) {
      setSubmitting(false);
      setError(verifyErr.message);
      return;
    }

    await refreshAuth();
    setSubmitting(false);
    navigate(from, { replace: true });
  };

  return (
    <AuthLayout
      title="Admin authenticator"
      subtitle="Admins must verify with a 6-digit authenticator code to unlock admin actions."
    >
      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-[16px] border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loadingFactor ? (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#5a87b4]" />
          <span>Preparing authenticator...</span>
        </div>
      ) : (
        <form onSubmit={handleVerify} className="space-y-4" noValidate>
          {qrCode && (
            <div className="clay-soft space-y-3 p-4 text-center">
              <p className="text-xs font-medium text-slate-700">
                Scan this QR code in Google Authenticator, Authy, or 1Password:
              </p>
              <img
                src={qrCode}
                alt="Authenticator QR code"
                className="mx-auto h-44 w-44 rounded-xl bg-white p-2 shadow-sm"
              />
              {secret && (
                <p className="break-all text-[11px] font-mono text-slate-600">
                  Manual key: {secret}
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="mfa-code" className="block text-xs font-semibold text-slate-700">
              6-digit authenticator code
            </label>
            <input
              id="mfa-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="clay-input mt-1.5 min-h-[48px] w-full px-3.5 text-center text-lg font-semibold tracking-[0.3em] text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !factorId}
            className="clay-btn-lost flex min-h-[48px] w-full items-center justify-center gap-2 px-4 text-sm font-semibold disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                <span>Verify code</span>
              </>
            )}
          </button>

          <p className="text-center text-sm text-slate-600">
            <Link to="/" className="font-semibold text-[#48719c] hover:underline">
              Continue with staff view only
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}

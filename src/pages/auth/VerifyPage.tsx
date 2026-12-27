import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, Mail } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';

export function VerifyPage() {
  const { user, isOnline } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const email = (location.state as { email?: string } | null)?.email ?? '';

  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.email_confirmed_at) {
      navigate('/', { replace: true });
    }
  }, [user, navigate]);

  const handleResend = async () => {
    setError('');
    setMessage('');
    if (!isOnline) {
      setError('You are offline. Reconnect to resend the verification email.');
      return;
    }
    if (!email) {
      setError('Return to Sign In or Register to enter your email address.');
      return;
    }
    setResending(true);
    const { error: resendErr } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${window.location.origin}/verify` },
    });
    setResending(false);
    if (resendErr) {
      setError(resendErr.message);
      return;
    }
    setMessage('Verification email sent again. Check your inbox and spam folder.');
  };

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Open the confirmation link sent to your college inbox."
    >
      <div className="clay-soft flex items-start gap-3 p-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[#d8e6f4] text-[#48719c]">
          <Mail className="h-5 w-5" />
        </div>
        <div className="text-sm text-slate-700">
          {email ? (
            <p>
              We sent a verification link to <strong className="text-slate-900">{email}</strong>.
              Click it to activate your account.
            </p>
          ) : (
            <p>Check your college email inbox and click the verification link to continue.</p>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-[16px] border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-[16px] border border-green-200 bg-green-50 px-3.5 py-3 text-sm text-green-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="mt-5 space-y-3">
        {email && (
          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="clay-btn flex min-h-[46px] w-full items-center justify-center gap-2 px-4 text-sm font-semibold text-slate-800 disabled:opacity-60"
          >
            {resending && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{resending ? 'Sending...' : 'Resend verification email'}</span>
          </button>
        )}

        <Link
          to="/login"
          className="clay-btn-lost flex min-h-[48px] w-full items-center justify-center px-4 text-sm font-semibold"
        >
          Back to Sign in
        </Link>
      </div>
    </AuthLayout>
  );
}

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { isValidEmail } from '../../lib/utils';

const GENERIC_RESET_MESSAGE =
  'If an account exists for that email, a password reset link has been sent.';

export function ForgotPasswordPage() {
  const { isOnline } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isOnline) {
      setError('You are offline. Connect to the internet to request a reset link.');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    // Intentionally ignore whether the email exists so the same message is always shown
    await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/reset`,
    });
    setSubmitting(false);
    setSubmitted(true);
  };

  return (
    <AuthLayout
      title="Forgot password"
      subtitle="Enter your email to receive a one-time reset link."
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

      {submitted ? (
        <div className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[16px] border border-green-200 bg-green-50 px-4 py-3.5 text-sm text-green-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{GENERIC_RESET_MESSAGE}</span>
          </div>
          <Link
            to="/login"
            className="clay-btn-lost flex min-h-[48px] w-full items-center justify-center px-4 text-sm font-semibold"
          >
            Back to Sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="forgot-email" className="block text-xs font-semibold text-slate-700">
              Email
            </label>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="clay-input mt-1.5 min-h-[46px] w-full px-3.5 text-sm text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="clay-btn-lost flex min-h-[48px] w-full items-center justify-center gap-2 px-4 text-sm font-semibold disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{submitting ? 'Sending...' : 'Send reset link'}</span>
          </button>

          <p className="text-center text-sm text-slate-600">
            Remembered it?{' '}
            <Link to="/login" className="font-semibold text-[#48719c] hover:underline">
              Back to Sign in
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Phone, Mail, ShieldCheck, ArrowLeft, Lock } from 'lucide-react';
import { TurnstileField } from '@/components/auth/TurnstileField';
import { safeNextPath } from '@/lib/security/safe-next';

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get('next'));

  const [tab, setTab] = useState<'phone' | 'email'>('phone');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailMode, setEmailMode] = useState<'otp' | 'password'>('otp');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [turnstileToken, setTurnstileToken] = useState(
    process.env.NODE_ENV === 'development' ? 'dev-turnstile-bypass' : ''
  );
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  // Verifiers/admins go through two-factor first; the API answers 403 for everyone else
  const continueAfterLogin = async () => {
    const res = await fetch('/api/auth/mfa').catch(() => null);
    const status = res?.ok ? ((await res.json()) as { aal: string | null }) : null;
    router.push(
      status && status.aal !== 'aal2' ? `/login/mfa?next=${encodeURIComponent(nextPath)}` : nextPath
    );
    router.refresh();
  };

  const phoneE164 = `+91${phoneDigits.replace(/\D/g, '').slice(0, 10)}`;

  const handlePhoneSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneE164, turnstileToken: turnstileToken || 'pending' }),
      });
      const data = (await res.json()) as { error?: string; retryAfterSec?: number };
      if (!res.ok) {
        if (data.retryAfterSec) setCooldown(data.retryAfterSec);
        throw new Error(data.error || 'Could not send SMS OTP');
      }
      setOtpSent(true);
      setCooldown(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setCaptchaAttempt((n) => n + 1);
      setLoading(false);
    }
  };

  const handlePhoneVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneE164, token: otp.trim() }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Invalid OTP');
      await continueAfterLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setCaptchaAttempt((n) => n + 1);
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (emailMode === 'password') {
        const res = await fetch('/api/auth/email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'password',
            email,
            password,
            turnstileToken: turnstileToken || 'pending',
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(data.error || 'Invalid credentials');
        await continueAfterLogin();
        return;
      }

      if (!otpSent) {
        const res = await fetch('/api/auth/email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'magic_otp',
            email,
            turnstileToken: turnstileToken || 'pending',
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(data.error || 'Could not send email code');
        setOtpSent(true);
        setCooldown(60);
      } else {
        const res = await fetch('/api/auth/email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'verify_otp', email, token: otp.trim() }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(data.error || 'Invalid code');
        await continueAfterLogin();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setCaptchaAttempt((n) => n + 1);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#111827]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Telangana Map
        </Link>

        <div className="rounded-2xl plotu-floating p-6 space-y-5">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-display text-xl font-bold tracking-tight text-[#111827]">
                plotu
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#D1FAE5] px-2.5 py-0.5 text-[10px] font-semibold text-[#047857]">
                <ShieldCheck className="h-3 w-3" /> Zero-Trust Auth
              </span>
            </div>
            <h1 className="text-base font-bold text-[#111827]">Sign in to Plotu</h1>
            <p className="text-xs text-[#475569]">
              Verified Open Plots & Agricultural Land in Telangana · Free for buyers
            </p>
          </div>

          {/* Phone vs Email Tab Switcher */}
          <div className="grid grid-cols-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setTab('phone');
                setOtpSent(false);
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition-colors ${
                tab === 'phone' ? 'bg-[#111827] text-white' : 'text-[#475569]'
              }`}
            >
              <Phone className="h-3.5 w-3.5" /> Phone (+91)
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('email');
                setOtpSent(false);
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition-colors ${
                tab === 'email' ? 'bg-[#111827] text-white' : 'text-[#475569]'
              }`}
            >
              <Mail className="h-3.5 w-3.5" /> Email
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
              {error}
            </div>
          )}

          {tab === 'phone' ? (
            !otpSent ? (
              <form onSubmit={handlePhoneSend} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Indian Mobile Number (+91)
                  </label>
                  <div className="flex items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5">
                    <span className="text-sm font-semibold text-[#111827] mr-2 tabular-nums">
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={phoneDigits}
                      onChange={(e) => setPhoneDigits(e.target.value.replace(/\D/g, ''))}
                      placeholder="98480 12345"
                      className="w-full bg-transparent text-sm text-[#111827] focus:outline-none tabular-nums"
                    />
                  </div>
                </div>

                <TurnstileField onToken={setTurnstileToken} resetKey={captchaAttempt} />

                <button
                  type="submit"
                  disabled={loading || cooldown > 0}
                  className="w-full rounded-xl bg-[#111827] py-2.5 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-50"
                >
                  {loading ? 'Sending OTP…' : cooldown > 0 ? `Wait ${cooldown}s` : 'Send SMS OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handlePhoneVerify} className="space-y-3">
                <p className="text-xs text-[#475569]">
                  Enter the 6-digit SMS code sent to{' '}
                  <strong className="text-[#111827] tabular-nums">{phoneE164}</strong>
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit OTP"
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-center text-base font-bold tracking-[0.3em] tabular-nums"
                />
                <button
                  type="submit"
                  disabled={loading || otp.length !== 6}
                  className="w-full rounded-xl bg-[#111827] py-2.5 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-50"
                >
                  {loading ? 'Verifying…' : 'Verify & Continue'}
                </button>
              </form>
            )
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#475569]">Email sign-in method</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode('otp');
                      setOtpSent(false);
                    }}
                    className={emailMode === 'otp' ? 'font-bold text-[#111827] underline' : 'text-[#475569]'}
                  >
                    6-Digit Code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode('password');
                      setOtpSent(false);
                    }}
                    className={emailMode === 'password' ? 'font-bold text-[#111827] underline' : 'text-[#475569]'}
                  >
                    Password
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs text-[#111827]"
                />
              </div>

              {emailMode === 'password' && (
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Password (min 10 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={10}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••"
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs text-[#111827]"
                  />
                  <Link href="/login/reset" className="mt-1 block text-right text-xs text-[#475569] underline">
                    Forgot password?
                  </Link>
                </div>
              )}

              {emailMode === 'otp' && otpSent && (
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit email code"
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-center text-base font-bold tracking-[0.3em] tabular-nums"
                />
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#111827] py-2.5 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-50"
              >
                {loading
                  ? 'Please wait…'
                  : emailMode === 'password'
                  ? 'Sign In with Email'
                  : otpSent
                  ? 'Verify Email Code'
                  : 'Send 6-Digit Email Code'}
              </button>
            </form>
          )}

          <div className="flex items-center gap-2 border-t border-[#E2E8F0] pt-3 text-[11px] text-[#475569]">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#047857]" />
            <span>
              Protected by Turnstile anti-pumping, RLS, and AAL2 MFA for verifier/admin accounts.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { TurnstileField } from '@/components/auth/TurnstileField';

export default function ResetPasswordPage() {
  const [step, setStep] = useState<'email' | 'code' | 'password' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [value, setValue] = useState('');
  const [captcha, setCaptcha] = useState(process.env.NODE_ENV === 'development' ? 'dev-turnstile-bypass' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const [url, body, next] =
      step === 'email'
        ? (['/api/auth/email', { mode: 'magic_otp', email, turnstileToken: captcha }, 'code'] as const)
        : step === 'code'
          ? (['/api/auth/email', { mode: 'verify_otp', email, token: value.trim() }, 'password'] as const)
          : (['/api/auth/password', { password: value }, 'done'] as const);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setValue('');
      setStep(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm';

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-md space-y-3 rounded-2xl plotu-floating p-6">
        <h1 className="text-base font-bold text-[#111827]">Reset password</h1>
        {error && <p role="alert" className="text-xs text-[#B91C1C]">{error}</p>}
        {step === 'done' ? (
          <p className="text-sm text-[#047857]">Your password is changed and you are signed in.</p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            {step === 'email' && (
              <>
                <input type="email" required aria-label="Email" placeholder="Your email" value={email}
                  onChange={(e) => setEmail(e.target.value)} className={input} />
                <TurnstileField onToken={setCaptcha} resetKey={0} />
              </>
            )}
            {step === 'code' && (
              <input inputMode="numeric" required maxLength={6} aria-label="Email code" placeholder="6-digit code from your email"
                value={value} onChange={(e) => setValue(e.target.value)} className={input} />
            )}
            {step === 'password' && (
              <input type="password" required minLength={10} autoComplete="new-password" aria-label="New password"
                placeholder="New password (10+ characters)" value={value} onChange={(e) => setValue(e.target.value)} className={input} />
            )}
            <button type="submit" disabled={busy || (step === 'email' && !captcha)}
              className="w-full rounded-xl bg-[#111827] py-2.5 text-xs font-semibold text-white disabled:opacity-50">
              {busy ? 'Please wait…' : step === 'email' ? 'Send code' : step === 'code' ? 'Verify code' : 'Save password'}
            </button>
          </form>
        )}
        <Link href={step === 'done' ? '/' : '/login'} className="block text-center text-xs text-[#475569] underline">
          {step === 'done' ? 'Go to the map' : 'Back to sign in'}
        </Link>
      </div>
    </div>
  );
}

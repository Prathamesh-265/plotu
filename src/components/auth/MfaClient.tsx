'use client';

import React, { useEffect, useRef, useState } from 'react';

interface Setup {
  qr: string;
  secret: string;
}

export function MfaClient({ next }: { next: string }) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const post = async (body: object) => {
    const res = await fetch('/api/auth/mfa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  };

  useEffect(() => {
    if (started.current) return; // Strict Mode runs effects twice; enroll only once
    started.current = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/mfa');
        const status = await res.json();
        if (!res.ok) throw new Error(status.error);
        if (status.factorId) return setFactorId(status.factorId);
        const data = await post({ action: 'enroll' });
        setSetup({ qr: data.qr, secret: data.secret });
        setFactorId(data.factorId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load two-factor login.');
      }
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post({ action: 'verify', factorId, code });
      window.location.assign(next); // full load so the server sees the AAL2 cookies
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
      setCode('');
      setBusy(false);
    }
  };

  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.assign('/login');
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl plotu-floating p-6">
        <h1 className="text-base font-bold text-[#111827]">
          {setup ? 'Set up two-factor login' : 'Enter your authenticator code'}
        </h1>

        {setup && (
          <div className="space-y-2 text-xs text-[#475569]">
            <p>Scan this with Google Authenticator, Microsoft Authenticator or a similar app.</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qr} alt="QR code for your authenticator app" className="mx-auto h-44 w-44" />
            <p>
              Can’t scan? Type this key: <code className="break-all text-[#111827]">{setup.secret}</code>
            </p>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs text-[#B91C1C]">
            {error}
          </p>
        )}

        <form onSubmit={submit} className="space-y-3">
          <input
            aria-label="6-digit code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="6-digit code"
            className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-center text-base font-bold tracking-[0.3em] tabular-nums"
          />
          <button
            type="submit"
            disabled={busy || !factorId || code.length !== 6}
            className="w-full rounded-xl bg-[#111827] py-2.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Verifying…' : 'Verify'}
          </button>
        </form>

        <button type="button" onClick={signOut} className="text-xs text-[#475569] underline">
          Sign out
        </button>
      </div>
    </div>
  );
}

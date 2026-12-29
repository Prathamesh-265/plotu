'use client';

import React, { useState } from 'react';
import Link from 'next/link';

export function AccountActions() {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const request = async (type: 'export' | 'delete') => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/dpdp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request_type: type }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (type === 'export') {
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
        );
        const a = document.createElement('a');
        a.href = url;
        a.download = 'plotu-my-data.json';
        a.click();
        URL.revokeObjectURL(url);
        setMessage('Your data file has been downloaded.');
      } else {
        setConfirming(false);
        setMessage('Your deletion request is recorded.');
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.assign('/');
  };

  const button = 'w-full rounded-xl border border-[#E2E8F0] py-2.5 text-xs font-semibold disabled:opacity-50';

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-md space-y-3 rounded-2xl plotu-floating p-6">
        <h1 className="text-base font-bold text-[#111827]">Your account</h1>
        {message && <p role="status" className="text-xs text-[#475569]">{message}</p>}
        <button type="button" disabled={busy} onClick={() => request('export')} className={button}>
          Download my data
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => (confirming ? request('delete') : setConfirming(true))}
          className={`${button} text-[#B91C1C]`}
        >
          {confirming ? 'Confirm: request account deletion' : 'Request account deletion'}
        </button>
        <button type="button" onClick={signOut} className={button}>
          Sign out
        </button>
        <Link href="/" className="block text-center text-xs text-[#475569] underline">
          Back to map
        </Link>
      </div>
    </div>
  );
}

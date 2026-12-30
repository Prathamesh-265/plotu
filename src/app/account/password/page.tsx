'use client';

import { useState } from 'react';

export default function PasswordPage() {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  const save = async () => {
    const res = await fetch('/api/auth/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
    const json = await res.json().catch(() => ({}));
    setMessage(res.ok ? 'Password changed.' : json.error ?? 'Something went wrong');
  };

  return (
    <main className="mx-auto max-w-sm space-y-3 p-6">
      <h1 className="text-lg font-bold">Set a new password</h1>
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password (10+ characters)" className="w-full rounded-lg border p-2 text-sm" />
      <button type="button" onClick={save} className="rounded-lg bg-[#111827] px-4 py-2 text-sm text-white">Save</button>
      <p role="status" className="text-sm">{message}</p>
    </main>
  );
}

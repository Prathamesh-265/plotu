'use client';

import React, { useState, useEffect } from 'react';
import { X, ShieldCheck, Phone } from 'lucide-react';
import { DICTIONARY, type Locale } from '@/lib/i18n/dictionary';
import { TurnstileField } from '@/components/auth/TurnstileField';

interface OtpGateModalProps {
  locale: Locale;
  onClose: () => void;
  onVerified: (phoneE164: string) => void;
}

export function OtpGateModal({ locale, onClose, onVerified }: OtpGateModalProps) {
  const t = DICTIONARY[locale];
  const [phoneDigits, setPhoneDigits] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [cooldown, setCooldown] = useState(0);
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState(
    process.env.NODE_ENV === 'development' ? 'dev-turnstile-bypass' : ''
  );

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const phoneE164 = `+91${phoneDigits.replace(/\D/g, '').slice(0, 10)}`;

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\+91[6-9]\d{9}$/.test(phoneE164)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneE164, turnstileToken: turnstileToken || 'turnstile-pending' }),
      });
      const data = (await res.json()) as { error?: string; retryAfterSec?: number };
      if (!res.ok) {
        if (data.retryAfterSec) setCooldown(data.retryAfterSec);
        throw new Error(data.error || 'Could not send OTP');
      }
      setStep('otp');
      setCooldown(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setCaptchaAttempt((n) => n + 1);
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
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
      onVerified(phoneE164);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setCaptchaAttempt((n) => n + 1);
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-2xl plotu-floating p-5">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#047857]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#111827]">{t.otpGateTitle}</h2>
              <p className="text-xs text-[#475569]">{t.otpGateSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#475569] hover:bg-[#F8FAFC]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
            {error}
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handleSendOtp} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Indian Mobile Number (+91 only)
              </label>
              <div className="flex items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <Phone className="h-4 w-4 text-[#475569] mr-2" />
                <span className="text-sm font-semibold text-[#111827] mr-1.5 tabular-nums">+91</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phoneDigits}
                  onChange={(e) => setPhoneDigits(e.target.value.replace(/\D/g, ''))}
                  placeholder="98480 12345"
                  className="w-full bg-transparent text-sm text-[#111827] focus:outline-none tabular-nums"
                  required
                />
              </div>
            </div>

            <TurnstileField onToken={setTurnstileToken} resetKey={captchaAttempt} />

            <button
              type="submit"
              disabled={loading || cooldown > 0}
              className="w-full rounded-xl bg-[#111827] py-2.5 text-sm font-semibold text-white hover:bg-[#1F2937] disabled:opacity-50"
            >
              {loading ? 'Sending OTP…' : cooldown > 0 ? `Wait ${cooldown}s` : 'Send Free SMS OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3">
            <p className="text-xs text-[#475569]">
              Enter the 6-digit code sent to <strong className="text-[#111827] tabular-nums">{phoneE164}</strong>
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              placeholder="6-digit OTP"
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-center text-base font-bold tracking-[0.3em] tabular-nums focus:border-[#111827] focus:outline-none"
              required
            />
            <div className="flex items-center justify-between text-xs text-[#475569]">
              <button type="button" onClick={() => setStep('phone')} className="underline">
                Change number
              </button>
              <span className="tabular-nums">
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Ready to resend'}
              </span>
            </div>
            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="w-full rounded-xl bg-[#111827] py-2.5 text-sm font-semibold text-white hover:bg-[#1F2937] disabled:opacity-50"
            >
              {loading ? 'Verifying…' : 'Verify & Unlock'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

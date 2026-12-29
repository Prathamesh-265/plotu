'use client';

import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

interface RazorpayCheckoutButtonProps {
  listingId: string;
  serviceCode?: string;
  amountLabel?: string;
  onSuccess: () => void;
  onError?: (msg: string) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function RazorpayCheckoutButton({
  listingId,
  serviceCode = 'tier_2_remote_screening',
  amountLabel = '₹3,500',
  onSuccess,
  onError,
}: RazorpayCheckoutButtonProps) {
  const [busy, setBusy] = useState(false);

  const handlePay = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/payments/razorpay/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listing_id: listingId, service_code: serviceCode }),
      });
      const data = (await res.json()) as {
        order?: { razorpay_order_id: string; amount_paise: number; currency: string };
        razorpayKeyId?: string | null;
        error?: string;
      };
      if (!res.ok || !data.order) {
        throw new Error(data.error || 'Unable to initiate Razorpay order');
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay || !data.razorpayKeyId) {
        throw new Error('Razorpay Checkout could not be initialized. Check NEXT_PUBLIC_RAZORPAY_KEY_ID.');
      }

      const rzp = new window.Razorpay({
        key: data.razorpayKeyId,
        amount: data.order.amount_paise,
        currency: data.order.currency,
        name: 'Plotu (plotu.in)',
        description: 'Tier 2 Remote Document Screening + Verified Land Card PDF',
        order_id: data.order.razorpay_order_id,
        theme: { color: '#111827' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch('/api/payments/razorpay/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(response),
          });
          if (!verifyRes.ok) {
            onError?.('Payment signature verification failed. Please contact support.');
            return;
          }
          onSuccess();
        },
        modal: {
          ondismiss: () => setBusy(false),
        },
      });
      rzp.open();
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Payment error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handlePay}
      className="flex items-center justify-center gap-1.5 rounded-xl bg-[#047857] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
    >
      <ShieldCheck className="h-4 w-4" />
      <span>{busy ? 'Opening Razorpay…' : `Pay ${amountLabel} via UPI / Card (Razorpay)`}</span>
    </button>
  );
}

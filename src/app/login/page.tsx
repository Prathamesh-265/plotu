import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { LoginClient } from '@/components/auth/LoginClient';

export const metadata: Metadata = {
  title: 'Sign In — Phone or Email',
  description: 'Sign in to Plotu (plotu.in) using Indian +91 Mobile OTP or Email.',
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <LoginClient />
    </Suspense>
  );
}

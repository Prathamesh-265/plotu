import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { requireAdminMfa, requireRole, AuthError } from '@/lib/security/auth';
import { VerifierWorkbench } from '@/components/admin/VerifierWorkbench';

export const dynamic = 'force-dynamic';

export default async function AdminVerifyPage() {
  // redirect() throws, so it has to stay outside the try/catch below
  const staff = await requireRole(['verifier', 'admin']).catch(() => null);
  if (staff && staff.aal !== 'aal2') redirect('/login/mfa?next=/admin/verify');

  try {
    const actor = await requireAdminMfa(['verifier', 'admin']);
    return (
      <div className="min-h-screen bg-[#F8FAFC]">
        <VerifierWorkbench verifierRole={actor.role} />
      </div>
    );
  } catch (err) {
    const message =
      err instanceof AuthError
        ? err.message
        : 'Verifier/Admin role with AAL2 MFA is required to access /admin/verify.';

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="max-w-md rounded-2xl plotu-floating p-6 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEE2E2] text-[#B91C1C]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-base font-bold text-[#111827]">Zero-Trust Access Denied</h1>
          <p className="text-xs text-[#475569]">{message}</p>
          <Link
            href="/"
            className="inline-block rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white"
          >
            Return to Plotu Map
          </Link>
        </div>
      </div>
    );
  }
}

import { redirect } from 'next/navigation';
import { requireRole, type VerifiedActor } from '@/lib/security/auth';
import { safeNextPath } from '@/lib/security/safe-next';
import { MfaClient } from '@/components/auth/MfaClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Two-factor login', robots: { index: false } };

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next, '/admin/verify');

  let actor: VerifiedActor;
  try {
    actor = await requireRole(['verifier', 'admin']);
  } catch {
    // /admin/verify explains the refusal for signed-in non-staff; guests are sent to /login
    redirect('/admin/verify');
  }
  if (actor.aal === 'aal2') redirect(next);

  return <MfaClient next={next} />;
}

import { redirect } from 'next/navigation';
import { requireAuth } from '@/lib/security/auth';
import { AccountActions } from '@/components/auth/AccountActions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your account', robots: { index: false } };

export default async function AccountPage() {
  const actor = await requireAuth().catch(() => null);
  if (!actor) redirect('/login?next=/account');
  return <AccountActions />;
}

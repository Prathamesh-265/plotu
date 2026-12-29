import 'server-only';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export type PlotuRole = 'buyer' | 'seller' | 'verifier' | 'admin';

export interface VerifiedActor {
  userId: string;
  phoneE164: string | null;
  role: PlotuRole;
  aal: 'aal1' | 'aal2' | null;
}

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly statusCode: 401 | 403 = 401
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/**
 * Verifies Supabase session JWT server-side and resolves role strictly from
 * server-controlled `app_metadata` or `public.users` — NEVER `user_metadata`.
 */
export async function requireAuth(): Promise<VerifiedActor> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new AuthError('Authentication required', 401);
  }

  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const aal = (aalData?.currentLevel as 'aal1' | 'aal2' | null) ?? null;

  // Resolve role strictly from server-controlled app_metadata or protected public.users
  const appMetaRole = user.app_metadata?.plotu_role as PlotuRole | undefined;
  let role: PlotuRole = 'buyer';

  if (appMetaRole && ['buyer', 'seller', 'verifier', 'admin'].includes(appMetaRole)) {
    role = appMetaRole;
  } else {
    const admin = createAdminSupabaseClient();
    const { data: profile } = await admin
      .from('users')
      .select('role, phone_e164')
      .eq('id', user.id)
      .maybeSingle();

    if (profile?.role && ['buyer', 'seller', 'verifier', 'admin'].includes(profile.role)) {
      role = profile.role as PlotuRole;
    }
  }

  return {
    userId: user.id,
    phoneE164: user.phone ?? null,
    role,
    aal,
  };
}

/**
 * Enforces RBAC role membership inside every Route Handler / Server Action.
 */
export async function requireRole(allowedRoles: PlotuRole[]): Promise<VerifiedActor> {
  const actor = await requireAuth();
  if (!allowedRoles.includes(actor.role)) {
    throw new AuthError('Forbidden: insufficient role privileges', 403);
  }
  return actor;
}

/**
 * Enforces both role (`verifier` or `admin`) AND AAL2 MFA for `/admin/verify` and `/admin/audit`.
 */
export async function requireAdminMfa(
  allowedRoles: PlotuRole[] = ['verifier', 'admin']
): Promise<VerifiedActor> {
  const actor = await requireRole(allowedRoles);
  if (actor.aal !== 'aal2') {
    throw new AuthError('MFA verification (AAL2) required for admin/verifier routes', 403);
  }
  return actor;
}

/**
 * Verifies resource ownership (or admin override) on a target listing.
 */
export async function verifyListingOwnership(listingId: string, actor: VerifiedActor): Promise<void> {
  if (actor.role === 'admin' && actor.aal === 'aal2') {
    return;
  }
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from('listings')
    .select('owner_id')
    .eq('id', listingId)
    .maybeSingle();

  if (error || !data || data.owner_id !== actor.userId) {
    throw new AuthError('Forbidden: you do not own this listing', 403);
  }
}

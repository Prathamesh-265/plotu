import 'server-only';
import { requireAuth, verifyListingOwnership, AuthError, type VerifiedActor } from '@/lib/security/auth';
import type { DocTypeName } from '@/lib/uploads/shared';

/** Proof-of-check is verifier-only (AAL2); every other document needs listing ownership. */
export async function authorizeUpload(listingId: string, docType: DocTypeName): Promise<VerifiedActor> {
  const actor = await requireAuth();
  if (docType !== 'proof_of_check') {
    await verifyListingOwnership(listingId, actor);
  } else if (!['verifier', 'admin'].includes(actor.role) || actor.aal !== 'aal2') {
    throw new AuthError('MFA verifier role required for proof-of-check uploads', 403);
  }
  return actor;
}

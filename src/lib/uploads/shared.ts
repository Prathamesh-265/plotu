import { z } from 'zod';

export const PRIVATE_DOC_TYPES = ['ror_1b_passbook', 'ec_igrs', 'lp_rera', 'consent_video', 'proof_of_check'] as const;
export const DocType = z.enum(PRIVATE_DOC_TYPES);
export type DocTypeName = z.infer<typeof DocType>;

export const bucketFor = (t: DocTypeName) =>
  t === 'proof_of_check' ? 'private-verification-proofs' : 'private-kyc-docs';

export const mimesFor = (t: DocTypeName) =>
  t === 'consent_video'
    ? (['video/mp4'] as const)
    : (['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const);

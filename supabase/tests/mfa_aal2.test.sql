BEGIN;
SELECT plan(2);

-- A verifier whose session has only passed the first factor
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '44444444-4444-4444-8444-444444444444',
  'aal', 'aal1',
  'app_metadata', json_build_object('plotu_role', 'verifier')
)::text, true);

SELECT is(private_auth.is_aal2_mfa(), FALSE, 'aal1 session is not treated as two-factor');
SELECT throws_ok(
  $$ SELECT public.claim_next_verification_ticket() $$,
  'Unauthorized: verifier/admin role with AAL2 MFA required',
  'verifier without AAL2 cannot claim a ticket'
);

SELECT * FROM finish();
ROLLBACK;

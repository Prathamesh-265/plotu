# Plotu (`https://plotu.in`)

**Verified Open Plots & Agricultural Land in Telangana**

Ultra-minimal, 95% full-bleed map-first real estate marketplace built with Next.js 15 (App Router, strict TypeScript), Supabase + PostGIS + `pg_trgm`, MapLibre GL JS, Turf.js, Razorpay, and `@react-pdf/renderer`.

## Product Rules & Pricing
- **Tier 1 (Free — ₹0):** Unverified listings strictly display an offset **500m approximate buffer location only** (exact coordinates and boundary polygons are never exposed publicly or via unlock).
- **Tier 2 (Paid Remote Verification — ₹3,500 via Razorpay):** Full document screening (Bhu Bharati ROR-1B, Section 22-A, IGRS EC 1983–present, HMDA/DTCP LP/RERA, Master Plan/FTL, Approach Road), exact verified location & indicative boundary, road-corridor tagging (e.g., **Ratan Tata Greenfield Road**), and downloadable Plotu Verified Land Card PDF.
- **Buyers:** Free (`₹0`) with Turnstile-protected OTP unlock (capped at 15 unlocks/day).

## Zero-Trust Security Architecture
1. **Database & PostGIS (`supabase/migrations/`):**
   - 100% RLS enabled on all `public` tables + `trg_auto_enable_rls_on_new_table` event trigger.
   - Server-controlled RBAC via `app_metadata` / `public.users` (never `user_metadata`).
   - `public_listings_view WITH (security_invoker = true)` masks unverified `pin_geom` (deterministic ~500m offset) and hides `display_boundary_geom`.
   - `supabase/tests/rls_security.test.sql`: 12-assertion pgTAP security suite.
2. **Authentication & Middleware (`src/middleware.ts`, `src/app/login/`, `src/app/api/auth/`):**
   - Dedicated `/login` page supporting **Phone (+91 SMS OTP)** and **Email (6-digit OTP or Password)** with Cloudflare Turnstile CAPTCHA, 60s resend cooldown, and sliding-window rate limits.
   - Strict CSRF `Origin` validation on all mutating `/api/*` routes (exempting HMAC-verified `/api/webhooks/*` and Bearer-protected `/api/cron/*`).
   - AAL2 MFA enforcement on `/admin/verify` and `/admin/audit`.
3. **Razorpay Payment Gateway (`src/app/api/payments/razorpay/`, `src/app/api/webhooks/razorpay/`, `src/components/payments/RazorpayCheckoutButton.tsx`):**
   - Server-side Razorpay order creation priced strictly from `service_catalog` (`350000` paise / ₹3,500) — never trusting client amounts.
   - Timing-safe HMAC-SHA256 verification on both `/api/payments/razorpay/verify` and `/api/webhooks/razorpay` before idempotently activating `service_orders` and queuing `verification_tickets`.
4. **Uploads, DPDP Rules 2025 & CERT-In Compliance:**
   - Magic-byte file validation (JPEG/PNG/WebP/PDF/MP4; blocks SVG/HTML/executables), `sharp` EXIF stripping, `<5m` signed URLs for private documents.
   - Itemized EN/TE DPDP consents (never pre-ticked), `/api/dpdp/request` export/deletion, 30-day post-expiry raw KYC purging cron, and immutable 365-day audit logs.

## Local Setup

```bash
cp .env.example .env.local
npm install
supabase start
supabase db reset
supabase test db
npm run dev
```

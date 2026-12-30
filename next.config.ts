import type { NextConfig } from 'next';

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
  : 'https://*.supabase.co';

const ContentSecurityPolicy = [
  "default-src 'self'",
  // The local dev server (without Turbopack) needs eval; the live site does not
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''} https://challenges.cloudflare.com https://checkout.razorpay.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  `img-src 'self' data: blob: ${supabaseHost} https://tiles.openfreemap.org https://server.arcgisonline.com https://tile.openstreetmap.org`,
  `connect-src 'self' ${supabaseHost} wss://*.supabase.co https://tiles.openfreemap.org https://server.arcgisonline.com https://tile.openstreetmap.org https://challenges.cloudflare.com https://api.razorpay.com https://lumberjack.razorpay.com`,
  "worker-src 'self' blob:",
  "child-src 'self' blob: https://challenges.cloudflare.com https://api.razorpay.com",
  "frame-src 'self' https://challenges.cloudflare.com https://api.razorpay.com https://checkout.razorpay.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: ContentSecurityPolicy },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(self), payment=(self)',
  },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    unoptimized: false,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
      // Test page only: allow the Mappls map to load (the last matching rule wins)
      {
        source: '/mappls-test.html',
        headers: [{ key: 'Content-Security-Policy', value: "default-src 'self' https://*.mappls.com; script-src 'unsafe-inline' 'unsafe-eval' blob: https://*.mappls.com; style-src 'unsafe-inline' https:; img-src data: blob: https:; connect-src https://*.mappls.com; font-src data: https:; worker-src blob:" }],
      },
    ];
  },
};

export default nextConfig;
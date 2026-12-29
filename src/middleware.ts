import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isSameOriginAllowed(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true; // Non-browser clients / server-to-server webhooks handled by HMAC/Bearer
  const host = request.headers.get('host');
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  try {
    const originHost = new URL(origin).host;
    if (host && originHost === host) return true;
    if (siteUrl && originHost === new URL(siteUrl).host) return true;
  } catch {
    return false;
  }
  return false;
}

/**
 * Defense-in-depth Next.js Middleware:
 * 1. Enforces strict CSRF Origin validation on mutating /api/* routes (exempting HMAC webhooks & Bearer crons).
 * 2. Refreshes Supabase SSR auth cookies.
 * 3. Redirects unauthenticated requests to /admin/* toward /login (every handler STILL independently checks JWT + RBAC + AAL2 MFA).
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. CSRF Origin protection on mutating API endpoints
  if (
    pathname.startsWith('/api/') &&
    MUTATING_METHODS.has(request.method) &&
    !pathname.startsWith('/api/webhooks/') &&
    !pathname.startsWith('/api/cron/')
  ) {
    if (!isSameOriginAllowed(request)) {
      return NextResponse.json(
        { error: 'CSRF protection: cross-origin state mutation blocked.' },
        { status: 403 }
      );
    }
  }

  let response = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnon) {
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 2. Guard /admin/* UI routes (handlers & server components STILL verify AAL2 MFA + role)
  if (pathname.startsWith('/admin') && !user) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|brand/).*)'],
};

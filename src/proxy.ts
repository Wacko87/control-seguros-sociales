import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifySessionToken, AUTH_COOKIE_NAME } from '@/lib/auth-token';

function buildCsp(nonce: string): string {
  const isProd = process.env.NODE_ENV === 'production';
  const hasTurnstile = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  const turnstileOrigin = hasTurnstile ? ' https://challenges.cloudflare.com' : '';
  const scriptSrc = isProd
    ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${turnstileOrigin}`
    : `script-src 'self' 'nonce-${nonce}' 'unsafe-eval'${turnstileOrigin}`;

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://raw.githubusercontent.com",
    "font-src 'self' data:",
    `connect-src 'self'${turnstileOrigin}`,
    ...(hasTurnstile ? ["frame-src https://challenges.cloudflare.com"] : []),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; ');
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);

  const nextWithCsp = () => {
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set('Content-Security-Policy', csp);
    return res;
  };

  if (!pathname.startsWith('/api/') && request.method !== 'GET' && request.method !== 'HEAD') {
    return new NextResponse('Method Not Allowed', { status: 405 });
  }

  const isStaticAsset =
    !pathname.startsWith('/api/') &&
    Boolean(pathname.match(/\.(png|jpg|jpeg|svg|webp|ico|css|js|woff|woff2|ttf|webmanifest|json)$/));

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/auth') ||
    pathname === '/api/health' ||
    pathname === '/login' ||
    pathname === '/privacidad' ||
    pathname === '/robots.txt' ||
    pathname === '/favicon.ico' ||
    isStaticAsset
  ) {
    if (pathname === '/login') {
      const sessionCookie = request.cookies.get(AUTH_COOKIE_NAME)?.value;
      if (sessionCookie) {
        const check = await verifySessionToken(sessionCookie);
        if (check.valid) {
          return NextResponse.redirect(new URL('/', request.url));
        }
      }
    }
    return nextWithCsp();
  }

  const sessionCookie = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const check = sessionCookie ? await verifySessionToken(sessionCookie) : { valid: false };

  if (!check.valid) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { success: false, error: 'Sesión no iniciada o caducada. Por favor, inicia sesión.' },
        { status: 401 }
      );
    }

    const loginUrl = new URL('/login', request.url);
    if (pathname !== '/') {
      loginUrl.searchParams.set('from', pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return nextWithCsp();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

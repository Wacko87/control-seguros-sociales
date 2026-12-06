import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, bumpUserTokenVersion, getSessionUser } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req).catch(() => null);
  if (user) {
    bumpUserTokenVersion(user.id);
  }

  const isHttps =
    req.headers.get('x-forwarded-proto') === 'https' || req.nextUrl.protocol === 'https:';

  const res = NextResponse.json({ success: true });
  res.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}

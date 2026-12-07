import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  createSessionToken,
  getSessionUser,
  getUserByUsername,
  updateUser,
  verifyPassword,
} from '@/lib/auth';
import { updateSelfSchema } from '@/lib/validation';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({ authenticated: true, user });
}

export async function PATCH(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  if (!sessionUser) {
    return NextResponse.json({ success: false, error: 'No autenticado' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = updateSelfSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      );
    }

    const { display_name, currentPassword = '', newPassword = '' } = parsed.data;

    if (newPassword) {
      const fullUser = getUserByUsername(sessionUser.username);
      if (!fullUser || !verifyPassword(currentPassword, fullUser.password_hash, fullUser.password_salt)) {
        return NextResponse.json(
          { success: false, error: 'La contraseña actual no es correcta.' },
          { status: 400 }
        );
      }
    }

    const result = updateUser(sessionUser.id, {
      display_name: display_name || undefined,
      password: newPassword || undefined,
    });

    if (!result.user) {
      return NextResponse.json(
        { success: false, error: result.error || 'Error al actualizar el perfil.' },
        { status: 400 }
      );
    }

    const response = NextResponse.json({ success: true, user: result.user });

    // Re-issue session cookie if token_version changed (password update)
    if (result.user.token_version !== sessionUser.token_version) {
      const newToken = await createSessionToken(
        result.user.username,
        24 * 60 * 60,
        result.user.token_version
      );
      const isHttps =
        process.env.FORCE_HTTPS_COOKIE === '1' ||
        req.headers.get('x-forwarded-proto') === 'https' ||
        req.nextUrl.protocol === 'https:';

      response.cookies.set({
        name: AUTH_COOKIE_NAME,
        value: newToken,
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: 24 * 60 * 60,
      });
    }

    return response;
  } catch (err) {
    console.error('Error en PATCH /api/auth/me:', err);
    return NextResponse.json({ success: false, error: 'Error al actualizar el perfil.' }, { status: 500 });
  }
}

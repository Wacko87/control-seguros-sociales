import { NextRequest, NextResponse } from 'next/server';
import {
  getUserByUsername,
  verifyPassword,
  upgradeUserPasswordHashIfNeeded,
  createSessionToken,
  AUTH_COOKIE_NAME,
} from '@/lib/auth';
import { logAudit } from '@/lib/db';
import { checkLoginRateLimit, recordFailedLogin, resetLoginRateLimit } from '@/lib/rate-limit';
import { loginSchema } from '@/lib/validation';

function getClientIp(req: NextRequest): string {
  // 1. Trust CF-Connecting-IP only when explicitly running behind Cloudflare
  if (process.env.TRUST_CLOUDFLARE === '1') {
    const cfIp = req.headers.get('cf-connecting-ip');
    if (cfIp && cfIp.trim()) return cfIp.trim();
  }

  // 2. Trust proxy headers only when explicitly running behind a trusted reverse proxy (TRUST_PROXY=1)
  if (process.env.TRUST_PROXY === '1') {
    const realIp = req.headers.get('x-real-ip');
    if (realIp && realIp.trim()) return realIp.trim();

    const fwd = req.headers.get('x-forwarded-for');
    if (fwd) {
      const parts = fwd.split(',').map((p) => p.trim()).filter(Boolean);
      if (parts.length > 0) return parts[0];
    }
  }

  return 'local-client';
}

async function verifyTurnstileIfConfigured(token: unknown, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;
  if (typeof token !== 'string' || !token.trim()) return false;

  try {
    const form = new URLSearchParams({ secret, response: token.trim() });
    if (ip && ip !== 'local-client') form.set('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data?.success);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Datos de acceso inválidos.' },
        { status: 400 }
      );
    }

    const { username, password } = parsed.data;
    const clientIp = getClientIp(req);
    const turnstileOk = await verifyTurnstileIfConfigured((body as any)?.turnstileToken, clientIp);
    if (!turnstileOk) {
      return NextResponse.json(
        { success: false, error: 'Verificación anti-bot fallida. Recarga e inténtalo de nuevo.' },
        { status: 403 }
      );
    }

    const rateKey = `${clientIp}:${username.toLowerCase()}`;
    const rateCheck = checkLoginRateLimit(rateKey, clientIp, username);

    if (!rateCheck.allowed) {
      logAudit({
        accion: 'LOGIN_BLOQUEADO',
        detalle: `IP: ${clientIp} bloqueada por exceso de intentos (${rateCheck.reason === 'ip' ? 'límite global de IP' : `usuario "${username}"`}).`,
        user_nombre: username,
      });

      return NextResponse.json(
        {
          success: false,
          error: `Demasiados intentos fallidos. Espera ${rateCheck.retryAfterSeconds || 60} segundos.`,
        },
        { status: 429 }
      );
    }

    const user = getUserByUsername(username);
    const valid = Boolean(
      user && user.active && verifyPassword(password, user.password_hash, user.password_salt)
    );

    if (!valid || !user) {
      const failInfo = recordFailedLogin(rateKey, clientIp, username);
      const extra = failInfo.isBlocked
        ? ` Acceso bloqueado temporalmente (${failInfo.retryAfterSeconds}s).`
        : '';

      logAudit({
        accion: failInfo.isBlocked ? 'LOGIN_BLOQUEADO' : 'LOGIN_FALLIDO',
        detalle: `IP: ${clientIp} | Intento fallido para usuario: "${username}"${
          failInfo.isBlocked ? ` (bloqueo rate-limit ${failInfo.reason || 'user'})` : ''
        }`,
        user_id: user?.id ?? null,
        user_nombre: username,
      });

      return NextResponse.json(
        { success: false, error: `Usuario o contraseña incorrectos.${extra}` },
        { status: 401 }
      );
    }

    resetLoginRateLimit(rateKey, username);
    upgradeUserPasswordHashIfNeeded(user.id, password, user.password_hash);

    logAudit({
      accion: 'LOGIN_EXITOSO',
      detalle: `IP: ${clientIp} | Inicio de sesión correcto`,
      user_id: user.id,
      user_nombre: user.display_name,
    });

    const token = await createSessionToken(user.username, 24 * 60 * 60, user.token_version);
    const isHttps =
      process.env.FORCE_HTTPS_COOKIE === '1' ||
      req.headers.get('x-forwarded-proto') === 'https' ||
      req.nextUrl.protocol === 'https:';

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        role: user.role,
        color: user.color,
      },
    });

    response.cookies.set({
      name: AUTH_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60,
    });

    return response;
  } catch (err) {
    console.error('Error en /api/auth/login:', err);
    return NextResponse.json(
      { success: false, error: 'Error interno al iniciar sesión.' },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from './auth';
import { getEmpresaById } from './db';
import type { AppUser, Empresa } from './types';

export function isOscarUser(user: Pick<AppUser, 'username'>): boolean {
  return user.username.toLowerCase() === 'oscar';
}

export async function requireAuth(
  req: NextRequest
): Promise<{ user: AppUser; response: null } | { user: null; response: NextResponse }> {
  const user = await getSessionUser(req);
  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 }),
    };
  }
  return { user, response: null };
}

export function requireWritable(
  user: AppUser,
  message = 'El perfil de solo lectura (supervisión) no tiene permisos para realizar modificaciones.'
): NextResponse | null {
  if (user.role === 'lector') {
    return NextResponse.json({ success: false, error: message }, { status: 403 });
  }
  return null;
}

export function requireAdmin(
  user: AppUser,
  message = 'Solo el Administrador puede realizar esta acción.'
): NextResponse | null {
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: message }, { status: 403 });
  }
  return null;
}

export function requireOscar(
  user: AppUser,
  message = 'Acceso restringido al administrador principal.'
): NextResponse | null {
  if (!isOscarUser(user)) {
    return NextResponse.json({ success: false, error: message }, { status: 403 });
  }
  return null;
}

export function requireEmpresaOwnership(
  user: AppUser,
  empresaId: number,
  options?: {
    allowNotFound?: boolean;
    forbiddenMessage?: string;
    notFoundMessage?: string;
  }
): { empresa: Empresa; response: null } | { empresa: null; response: NextResponse } {
  const empresa = getEmpresaById(empresaId);
  if (!empresa) {
    if (options?.allowNotFound) {
      return {
        empresa: null,
        response: NextResponse.json(
          { success: false, error: options.notFoundMessage || 'Empresa no encontrada.' },
          { status: 404 }
        ),
      };
    }
    return {
      empresa: null,
      response: NextResponse.json(
        {
          success: false,
          error: options?.forbiddenMessage || 'No tienes acceso a esta empresa.',
        },
        { status: 403 }
      ),
    };
  }

  if (user.role !== 'admin' && empresa.trabajadora_id !== user.id) {
    return {
      empresa: null,
      response: NextResponse.json(
        {
          success: false,
          error:
            options?.forbiddenMessage ||
            'Solo puedes operar sobre empresas asignadas a tu cartera.',
        },
        { status: 403 }
      ),
    };
  }

  return { empresa, response: null };
}

export function requireEmpresasBatchOwnership(
  user: AppUser,
  empresaIds: number[],
  forbiddenMessage = 'Solo puedes modificar empresas asignadas a tu cartera.'
): NextResponse | null {
  if (user.role === 'admin') return null;
  for (const id of empresaIds) {
    const check = requireEmpresaOwnership(user, id, { forbiddenMessage });
    if (check.response) return check.response;
  }
  return null;
}

export function requireUserMutationAccess(
  actor: AppUser,
  targetUser: AppUser | null | undefined
): NextResponse | null {
  if (targetUser && isOscarUser(targetUser) && !isOscarUser(actor)) {
    return NextResponse.json({ success: false, error: 'Usuario no encontrado.' }, { status: 404 });
  }
  return null;
}

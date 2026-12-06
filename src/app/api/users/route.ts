import { NextRequest, NextResponse } from 'next/server';
import {
  createUser,
  getAllUsers,
  getPublicWorkers,
  getSessionUser,
  getUserByUsername,
} from '@/lib/auth';
import { createUserSchema } from '@/lib/validation';

export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  if (!sessionUser) {
    return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  }
  const users = sessionUser.role === 'admin' ? getAllUsers(sessionUser.username) : getPublicWorkers();
  return NextResponse.json({ success: true, users });
}

export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  if (!sessionUser) {
    return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  }
  if (sessionUser.role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Solo el perfil Administrador puede crear nuevos usuarios.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      );
    }

    const username = parsed.data.username.toLowerCase();
    if (getUserByUsername(username)) {
      return NextResponse.json(
        { success: false, error: `Ya existe un perfil con el usuario "${username}".` },
        { status: 409 }
      );
    }

    const user = createUser({
      username,
      display_name: parsed.data.display_name,
      password: parsed.data.password,
      role: parsed.data.role,
      color: parsed.data.color,
    });
    return NextResponse.json({ success: true, user }, { status: 201 });
  } catch (err) {
    console.error('Error en POST /api/users:', err);
    return NextResponse.json({ success: false, error: 'Error al crear el perfil.' }, { status: 500 });
  }
}

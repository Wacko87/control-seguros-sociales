import { NextRequest, NextResponse } from 'next/server';
import { deleteUser, getSessionUser, getUserById, updateUser } from '@/lib/auth';
import { updateUserSchema } from '@/lib/validation';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sessionUser = await getSessionUser(req);
  if (!sessionUser) {
    return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  }
  if (sessionUser.role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Solo el Administrador puede modificar perfiles.' },
      { status: 403 }
    );
  }

  try {
    const { id: idStr } = await context.params;
    const id = parseInt(idStr, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ success: false, error: 'ID inválido' }, { status: 400 });
    }

    const targetUser = getUserById(id);
    if (targetUser && targetUser.username.toLowerCase() === 'oscar' && sessionUser.username.toLowerCase() !== 'oscar') {
      return NextResponse.json({ success: false, error: 'Usuario no encontrado' }, { status: 404 });
    }

    const body = await req.json().catch(() => null);
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      );
    }

    const result = updateUser(id, {
      username: parsed.data.username,
      display_name: parsed.data.display_name,
      role: parsed.data.role,
      color: parsed.data.color,
      active: parsed.data.active,
      password: parsed.data.password || undefined,
    });

    if (!result.user) {
      return NextResponse.json(
        { success: false, error: result.error || 'Usuario no encontrado' },
        { status: result.error?.includes('único Administrador') ? 400 : 404 }
      );
    }

    return NextResponse.json({ success: true, user: result.user });
  } catch (err: any) {
    if (String(err?.message || '').includes('UNIQUE')) {
      return NextResponse.json({ success: false, error: 'Ese nombre de usuario ya existe.' }, { status: 409 });
    }
    console.error('Error en PUT /api/users/[id]:', err);
    return NextResponse.json({ success: false, error: 'Error al actualizar el usuario.' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sessionUser = await getSessionUser(req);
  if (!sessionUser) {
    return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  }
  if (sessionUser.role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Solo el Administrador puede eliminar perfiles.' },
      { status: 403 }
    );
  }

  const { id: idStr } = await context.params;
  const id = parseInt(idStr, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ success: false, error: 'ID inválido' }, { status: 400 });
  }
  if (id === sessionUser.id) {
    return NextResponse.json({ success: false, error: 'No puedes eliminar tu propio usuario activo.' }, { status: 400 });
  }

  const targetUser = getUserById(id);
  if (targetUser && targetUser.username.toLowerCase() === 'oscar' && sessionUser.username.toLowerCase() !== 'oscar') {
    return NextResponse.json({ success: false, error: 'Usuario no encontrado' }, { status: 404 });
  }

  const res = deleteUser(id);
  if (!res.ok) {
    return NextResponse.json({ success: false, error: res.error }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}

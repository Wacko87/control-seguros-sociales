import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { deleteConvenio, updateConvenio } from '@/lib/db';
import { updateConvenioSchema } from '@/lib/validation';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  }
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Solo Administrador' }, { status: 403 });
  }

  try {
    const { id: idStr } = await context.params;
    const id = parseInt(idStr, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ success: false, error: 'ID inválido' }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    const parsed = updateConvenioSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      );
    }

    const updated = updateConvenio(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Convenio no encontrado' }, { status: 404 });
    }
    return NextResponse.json({ success: true, convenio: updated });
  } catch (err: any) {
    if (String(err?.message || '').includes('UNIQUE')) {
      return NextResponse.json({ success: false, error: 'Ya existe otro convenio con ese nombre.' }, { status: 409 });
    }
    console.error('Error en PUT /api/convenios/[id]:', err);
    return NextResponse.json({ success: false, error: 'Error al actualizar el convenio.' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  }
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Solo Administrador' }, { status: 403 });
  }

  const { id: idStr } = await context.params;
  const id = parseInt(idStr, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ success: false, error: 'ID inválido' }, { status: 400 });
  }

  const res = deleteConvenio(id);
  if (!res.ok) {
    return NextResponse.json({ success: false, error: res.error }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}

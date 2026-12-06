import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  deleteEmpresa,
  getEmpresaById,
  updateEmpresa,
  validateForeignKeysForEmpresa,
} from '@/lib/db';
import { updateEmpresaSchema } from '@/lib/validation';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  if (user.role === 'lector') {
    return NextResponse.json(
      { success: false, error: 'El perfil de solo lectura no tiene permisos para modificar empresas.' },
      { status: 403 }
    );
  }

  try {
    const { id: idStr } = await context.params;
    const id = parseInt(idStr, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ success: false, error: 'ID inválido' }, { status: 400 });
    }

    const existing = getEmpresaById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Empresa no encontrada' }, { status: 404 });
    }

    const body = await req.json().catch(() => null);
    const parsed = updateEmpresaSchema.safeParse({
      ...body,
      trabajadora_id:
        body?.trabajadora_id === '' ? null : body?.trabajadora_id,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      );
    }

    // Strict RBAC: trabajadoras can only update basic details/notes of their own assigned companies,
    // and only Admin can reassign trabajadora_id, change convenio_id, or toggle activa.
    if (user.role !== 'admin') {
      if (existing.trabajadora_id !== user.id) {
        return NextResponse.json(
          { success: false, error: 'Solo puedes editar empresas asignadas a tu cartera.' },
          { status: 403 }
        );
      }
      if (
        (parsed.data.trabajadora_id !== undefined && parsed.data.trabajadora_id !== existing.trabajadora_id) ||
        (parsed.data.convenio_id !== undefined && parsed.data.convenio_id !== existing.convenio_id) ||
        (parsed.data.activa !== undefined && parsed.data.activa !== existing.activa)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Solo el Administrador puede reasignar trabajadora, cambiar de convenio o dar de baja.',
          },
          { status: 403 }
        );
      }
    }

    const fkError = validateForeignKeysForEmpresa(
      parsed.data.convenio_id,
      parsed.data.trabajadora_id
    );
    if (fkError) {
      return NextResponse.json({ success: false, error: fkError }, { status: 400 });
    }

    const updated = updateEmpresa(id, parsed.data);
    return NextResponse.json({ success: true, empresa: updated });
  } catch (err) {
    console.error('Error en PUT /api/empresas/[id]:', err);
    return NextResponse.json({ success: false, error: 'Error al actualizar la empresa.' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  if (user.role === 'lector') {
    return NextResponse.json(
      { success: false, error: 'El perfil de solo lectura no tiene permisos para modificar empresas.' },
      { status: 403 }
    );
  }
  if (user.role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Solo el Administrador puede eliminar empresas.' },
      { status: 403 }
    );
  }

  const { id: idStr } = await context.params;
  const id = parseInt(idStr, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ success: false, error: 'ID inválido' }, { status: 400 });
  }

  deleteEmpresa(id);
  return NextResponse.json({ success: true });
}

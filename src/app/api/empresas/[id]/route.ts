import { NextRequest, NextResponse } from 'next/server';
import {
  requireAdmin,
  requireAuth,
  requireEmpresaOwnership,
  requireWritable,
} from '@/lib/authz';
import {
  deleteEmpresa,
  updateEmpresa,
  validateForeignKeysForEmpresa,
} from '@/lib/db';
import { updateEmpresaSchema } from '@/lib/validation';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, response } = await requireAuth(req);
  if (response) return response;
  const writableErr = requireWritable(
    user,
    'El perfil de solo lectura no tiene permisos para modificar empresas.'
  );
  if (writableErr) return writableErr;

  try {
    const { id: idStr } = await context.params;
    const id = parseInt(idStr, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ success: false, error: 'ID inválido' }, { status: 400 });
    }

    const { empresa: existing, response: ownershipErr } = requireEmpresaOwnership(user, id, {
      allowNotFound: true,
      forbiddenMessage: 'Solo puedes editar empresas asignadas a tu cartera.',
    });
    if (ownershipErr) return ownershipErr;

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
  const { user, response } = await requireAuth(req);
  if (response) return response;
  const writableErr = requireWritable(
    user,
    'El perfil de solo lectura no tiene permisos para modificar empresas.'
  );
  if (writableErr) return writableErr;
  const adminErr = requireAdmin(user, 'Solo el Administrador puede eliminar empresas.');
  if (adminErr) return adminErr;

  const { id: idStr } = await context.params;
  const id = parseInt(idStr, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ success: false, error: 'ID inválido' }, { status: 400 });
  }

  deleteEmpresa(id);
  return NextResponse.json({ success: true });
}

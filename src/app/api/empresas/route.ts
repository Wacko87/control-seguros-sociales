import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  bulkUpdateEmpresas,
  clearAllEmpresasAndLogs,
  createConsistentBackup,
  createEmpresa,
  getAllEmpresas,
  validateForeignKeysForEmpresa,
} from '@/lib/db';
import { bulkEmpresaPatchSchema, createEmpresaSchema, modalidadPagoSchema } from '@/lib/validation';
import type { ModalidadPago } from '@/lib/types';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  const sp = req.nextUrl.searchParams;
  const search = sp.get('search') || undefined;
  const convenioIdRaw = sp.get('convenioId');
  const trabajadoraIdRaw = sp.get('trabajadoraId');
  const modalidadRaw = sp.get('modalidadPago');
  const onlyActive = sp.get('onlyActive') === '1';
  const page = sp.get('page') ? Math.max(1, parseInt(sp.get('page')!, 10) || 1) : undefined;
  const limit = sp.get('limit') ? Math.min(1000, Math.max(1, parseInt(sp.get('limit')!, 10) || 50)) : undefined;

  const convenioId = convenioIdRaw ? parseInt(convenioIdRaw, 10) : undefined;
  let trabajadoraId: number | 'unassigned' | undefined;
  if (trabajadoraIdRaw === 'unassigned') {
    trabajadoraId = 'unassigned';
  } else if (trabajadoraIdRaw) {
    const parsed = parseInt(trabajadoraIdRaw, 10);
    if (Number.isFinite(parsed)) trabajadoraId = parsed;
  }

  let modalidadPago: ModalidadPago | undefined;
  if (modalidadRaw && modalidadPagoSchema.safeParse(modalidadRaw).success) {
    modalidadPago = modalidadRaw as ModalidadPago;
  }

  const { empresas, total } = getAllEmpresas({
    search,
    convenioId: Number.isFinite(convenioId) ? convenioId : undefined,
    trabajadoraId,
    modalidadPago,
    onlyActive,
    page,
    limit,
  });

  return NextResponse.json({ success: true, empresas, total });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  if (user.role === 'lector') {
    return NextResponse.json(
      { success: false, error: 'El perfil de solo lectura no tiene permisos para crear empresas.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = createEmpresaSchema.safeParse({
      ...body,
      trabajadora_id:
        body?.trabajadora_id === '' || body?.trabajadora_id === undefined
          ? null
          : body.trabajadora_id,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      );
    }

    // Trabajadora can only assign newly created companies to herself
    const trabajadoraId =
      user.role === 'admin' ? parsed.data.trabajadora_id ?? null : user.id;

    const fkError = validateForeignKeysForEmpresa(parsed.data.convenio_id, trabajadoraId);
    if (fkError) {
      return NextResponse.json({ success: false, error: fkError }, { status: 400 });
    }

    const empresa = createEmpresa({
      ...parsed.data,
      trabajadora_id: trabajadoraId,
    });

    return NextResponse.json({ success: true, empresa }, { status: 201 });
  } catch (err) {
    console.error('Error en POST /api/empresas:', err);
    return NextResponse.json({ success: false, error: 'Error al crear la empresa.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Solo el Administrador puede reasignar empresas en bloque.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = bulkEmpresaPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      );
    }

    const { ids, trabajadora_id, convenio_id, modalidad_pago, activa } = parsed.data;
    const fkError = validateForeignKeysForEmpresa(convenio_id, trabajadora_id);
    if (fkError) {
      return NextResponse.json({ success: false, error: fkError }, { status: 400 });
    }

    const updatedCount = bulkUpdateEmpresas(ids, {
      trabajadora_id,
      convenio_id,
      modalidad_pago,
      activa,
    });
    return NextResponse.json({ success: true, updatedCount });
  } catch (err) {
    console.error('Error en PATCH /api/empresas:', err);
    return NextResponse.json({ success: false, error: 'Error en la actualización masiva.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Solo Administrador' }, { status: 403 });
  }

  const isOscar = user.username.toLowerCase() === 'oscar';
  if (!isOscar) {
    return NextResponse.json(
      { success: false, error: 'Acceso denegado: únicamente Oscar tiene autorización para vaciar la base de datos.' },
      { status: 403 }
    );
  }

  if (req.nextUrl.searchParams.get('scope') !== 'all') {
    return NextResponse.json({ success: false, error: 'Parámetro scope inválido' }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  if (body?.confirm !== 'VACIAR') {
    return NextResponse.json(
      { success: false, error: 'Confirmación requerida: envía confirm="VACIAR".' },
      { status: 400 }
    );
  }

  await createConsistentBackup();
  clearAllEmpresasAndLogs(user.id, user.display_name);
  return NextResponse.json({ success: true });
}

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  requireAdmin,
  requireAuth,
  requireEmpresaOwnership,
  requireEmpresasBatchOwnership,
  requireWritable,
} from '@/lib/authz';
import {
  cerrarPeriodoMensual,
  getDashboardMensual,
  getPeriodChecksum,
  reabrirPeriodoMensual,
  saveNotaMensual,
  toggleBatchControlMensual,
  toggleControlMensual,
  toggleEmpresaCompletaMensual,
} from '@/lib/db';
import { getPeriodoEnPresentacion } from '@/lib/constants';
import { periodoSchema } from '@/lib/validation';

function parseStrictPeriodo(anioRaw: unknown, mesRaw: unknown): { ok: true; anio: number; mes: number } | { ok: false; error: string } {
  if (anioRaw === null && mesRaw === null) {
    const def = getPeriodoEnPresentacion();
    return { ok: true, ...def };
  }
  const parsed = periodoSchema.safeParse({ anio: anioRaw, mes: mesRaw });
  if (!parsed.success) {
    return { ok: false, error: 'Periodo (año/mes) inválido. Debe ser un entero entre 2020-2100 y 1-12.' };
  }
  return { ok: true, anio: parsed.data.anio, mes: parsed.data.mes };
}

const togglePostSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('single').optional().default('single'),
    empresa_id: z.coerce.number().int().positive(),
    control_id: z.coerce.number().int().positive(),
    anio: z.coerce.number().int().min(2020).max(2100),
    mes: z.coerce.number().int().min(1).max(12),
    completado: z.boolean(),
  }),
  z.object({
    mode: z.literal('all'),
    empresa_id: z.coerce.number().int().positive(),
    anio: z.coerce.number().int().min(2020).max(2100),
    mes: z.coerce.number().int().min(1).max(12),
    completado: z.boolean(),
  }),
  z.object({
    mode: z.literal('batch'),
    empresa_ids: z.array(z.coerce.number().int().positive()).min(1).max(500),
    control_id: z.coerce.number().int().positive(),
    anio: z.coerce.number().int().min(2020).max(2100),
    mes: z.coerce.number().int().min(1).max(12),
    completado: z.boolean(),
  }),
]);

const notePutSchema = z.object({
  empresa_id: z.coerce.number().int().positive(),
  anio: z.coerce.number().int().min(2020).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
  nota: z.string().max(1000).optional(),
  sin_movimiento: z.boolean().optional(),
  expected_actualizado_en: z.string().nullable().optional(),
});

const periodoActionSchema = z.object({
  action: z.enum(['cerrar', 'reabrir']),
  anio: z.coerce.number().int().min(2020).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
});

export async function GET(req: NextRequest) {
  const { user, response } = await requireAuth(req);
  if (response) return response;

  const sp = req.nextUrl.searchParams;
  const p = parseStrictPeriodo(sp.get('anio'), sp.get('mes'));
  if (!p.ok) {
    return NextResponse.json({ success: false, error: p.error }, { status: 400 });
  }

  const checksum = getPeriodChecksum(p.anio, p.mes);
  const etag = `"${checksum}"`;
  const ifNoneMatch = req.headers.get('if-none-match');

  if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === `W/${etag}`)) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        'Cache-Control': 'no-cache',
      },
    });
  }

  const data = getDashboardMensual(p.anio, p.mes);
  return NextResponse.json(
    { success: true, ...data },
    {
      headers: {
        ETag: etag,
        'Cache-Control': 'no-cache',
      },
    }
  );
}

export async function POST(req: NextRequest) {
  const { user, response } = await requireAuth(req);
  if (response) return response;
  const writableErr = requireWritable(
    user,
    'El perfil de solo lectura (supervisión) no tiene permisos para marcar controles.'
  );
  if (writableErr) return writableErr;

  try {
    const raw = await req.json().catch(() => null);
    const normalized = raw && typeof raw === 'object' && !('mode' in raw) ? { ...raw, mode: 'single' } : raw;
    const parsed = togglePostSchema.safeParse(normalized);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const ownershipErr =
      body.mode === 'batch'
        ? requireEmpresasBatchOwnership(
            user,
            body.empresa_ids,
            'Solo puedes modificar controles de empresas asignadas a tu cartera.'
          )
        : requireEmpresaOwnership(user, body.empresa_id, {
            forbiddenMessage: 'Solo puedes modificar controles de empresas asignadas a tu cartera.',
          }).response;
    if (ownershipErr) return ownershipErr;

    if (body.mode === 'all') {
      const result = toggleEmpresaCompletaMensual({
        empresa_id: body.empresa_id,
        anio: body.anio,
        mes: body.mes,
        completado: body.completado,
        user_id: user.id,
        user_display_name: user.display_name,
      });
      if (!result.ok) {
        return NextResponse.json({ success: false, error: result.error }, { status: 400 });
      }
      return NextResponse.json({
        success: true,
        completado: body.completado,
        completado_por: body.completado ? user.id : null,
        completado_por_nombre: body.completado ? user.display_name : null,
        completado_en: body.completado ? new Date().toISOString() : null,
      });
    }

    if (body.mode === 'batch') {
      const result = toggleBatchControlMensual({
        empresa_ids: body.empresa_ids,
        control_id: body.control_id,
        anio: body.anio,
        mes: body.mes,
        completado: body.completado,
        user_id: user.id,
        user_display_name: user.display_name,
      });
      if (!result.ok) {
        return NextResponse.json({ success: false, error: result.error }, { status: 400 });
      }
      return NextResponse.json({ success: true, updated: result.updated });
    }

    const result = toggleControlMensual({
      empresa_id: body.empresa_id,
      control_id: body.control_id,
      anio: body.anio,
      mes: body.mes,
      completado: body.completado,
      user_id: user.id,
      user_display_name: user.display_name,
    });

    if (!result.ok) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    console.error('Error en POST /api/controles-mensuales:', err);
    return NextResponse.json({ success: false, error: 'Error al actualizar el control.' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const { user, response } = await requireAuth(req);
  if (response) return response;
  const writableErr = requireWritable(
    user,
    'El perfil de solo lectura (supervisión) no tiene permisos para modificar notas ni estados.'
  );
  if (writableErr) return writableErr;

  try {
    const raw = await req.json().catch(() => null);
    const parsed = notePutSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      );
    }

    const { response: ownershipErr } = requireEmpresaOwnership(user, parsed.data.empresa_id, {
      forbiddenMessage: 'Solo puedes modificar notas de empresas asignadas a tu cartera.',
    });
    if (ownershipErr) return ownershipErr;

    const saved = saveNotaMensual({
      ...parsed.data,
      user_id: user.id,
      user_display_name: user.display_name,
    });

    if (!saved.ok) {
      return NextResponse.json(
        { success: false, error: saved.error, conflict: saved.conflict },
        { status: saved.conflict ? 409 : 400 }
      );
    }

    return NextResponse.json({ success: true, ...saved });
  } catch (err) {
    console.error('Error en PUT /api/controles-mensuales:', err);
    return NextResponse.json({ success: false, error: 'Error al guardar la nota.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, response } = await requireAuth(req);
  if (response) return response;
  const adminErr = requireAdmin(user, 'Solo el Administrador puede cerrar o reabrir meses.');
  if (adminErr) return adminErr;

  const raw = await req.json().catch(() => null);
  const parsed = periodoActionSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: 'Datos inválidos.' }, { status: 400 });
  }

  if (parsed.data.action === 'cerrar') {
    const res = cerrarPeriodoMensual({
      anio: parsed.data.anio,
      mes: parsed.data.mes,
      user_id: user.id,
      user_display_name: user.display_name,
    });
    if (!res.ok) return NextResponse.json({ success: false, error: res.error }, { status: 400 });
  } else {
    reabrirPeriodoMensual({
      anio: parsed.data.anio,
      mes: parsed.data.mes,
      user_id: user.id,
      user_display_name: user.display_name,
    });
  }

  return NextResponse.json({ success: true });
}

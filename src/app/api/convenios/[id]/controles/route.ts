import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  addConvenioControl,
  deleteConvenioControl,
  reorderConvenioControls,
  updateConvenioControl,
} from '@/lib/db';
import { addControlSchema, updateControlSchema } from '@/lib/validation';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  if (user.role !== 'admin') return NextResponse.json({ success: false, error: 'Solo Administrador' }, { status: 403 });

  const { id: idStr } = await context.params;
  const convenioId = parseInt(idStr, 10);
  if (!Number.isFinite(convenioId) || convenioId <= 0) {
    return NextResponse.json({ success: false, error: 'ID inválido' }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = addControlSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
      { status: 400 }
    );
  }

  const control = addConvenioControl(convenioId, parsed.data);
  if (!control) {
    return NextResponse.json({ success: false, error: 'Convenio no encontrado' }, { status: 404 });
  }
  return NextResponse.json({ success: true, control }, { status: 201 });
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  if (user.role !== 'admin') return NextResponse.json({ success: false, error: 'Solo Administrador' }, { status: 403 });

  const { id: idStr } = await context.params;
  const convenioId = parseInt(idStr, 10);
  if (!Number.isFinite(convenioId) || convenioId <= 0) {
    return NextResponse.json({ success: false, error: 'ID inválido' }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateControlSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
      { status: 400 }
    );
  }

  if ('orderedIds' in parsed.data) {
    const ok = reorderConvenioControls(convenioId, parsed.data.orderedIds);
    if (!ok) {
      return NextResponse.json({ success: false, error: 'Convenio no encontrado' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  }

  const { controlId, ...rest } = parsed.data;
  const updated = updateConvenioControl(convenioId, controlId, rest);

  if (!updated) {
    return NextResponse.json(
      { success: false, error: 'Control no encontrado en este convenio' },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true, control: updated });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  if (user.role !== 'admin') return NextResponse.json({ success: false, error: 'Solo Administrador' }, { status: 403 });

  const { id: idStr } = await context.params;
  const convenioId = parseInt(idStr, 10);
  const controlId = Number(req.nextUrl.searchParams.get('controlId'));
  if (!Number.isFinite(convenioId) || convenioId <= 0 || !Number.isFinite(controlId) || controlId <= 0) {
    return NextResponse.json({ success: false, error: 'Parámetros inválidos' }, { status: 400 });
  }

  const res = deleteConvenioControl(convenioId, controlId);
  if (!res.ok) {
    return NextResponse.json({ success: false, error: res.error }, { status: 404 });
  }
  return NextResponse.json({ success: true, archived: res.archived });
}

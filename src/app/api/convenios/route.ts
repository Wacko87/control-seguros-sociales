import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { createConvenio, getAllConvenios } from '@/lib/db';
import { createConvenioSchema } from '@/lib/validation';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  }
  const convenios = getAllConvenios(true);
  return NextResponse.json({ success: true, convenios });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  }
  if (user.role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Solo el perfil Administrador puede crear o modificar convenios.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = createConvenioSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      );
    }

    const convenio = createConvenio(parsed.data);
    return NextResponse.json({ success: true, convenio }, { status: 201 });
  } catch (err: any) {
    if (String(err?.message || '').includes('UNIQUE')) {
      return NextResponse.json({ success: false, error: 'Ya existe un convenio con ese nombre.' }, { status: 409 });
    }
    console.error('Error en POST /api/convenios:', err);
    return NextResponse.json({ success: false, error: 'Error al crear el convenio.' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getSetting, setSetting } from '@/lib/db';
import {
  DEFAULT_WHATSAPP_TEMPLATE_CONVENIO,
  DEFAULT_WHATSAPP_TEMPLATE_JORNADAS,
} from '@/lib/constants';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  const phone = getSetting('whatsapp_sender_phone', '');
  const gatewayUrl = getSetting('whatsapp_gateway_url', '');
  const templateConvenio = getSetting(
    'whatsapp_template_convenio',
    DEFAULT_WHATSAPP_TEMPLATE_CONVENIO
  );
  const templateJornadas = getSetting(
    'whatsapp_template_jornadas',
    DEFAULT_WHATSAPP_TEMPLATE_JORNADAS
  );
  const status = phone ? 'assigned' : 'pending_assignment';

  return NextResponse.json({
    success: true,
    config: {
      phone,
      gatewayUrl,
      status, // 'pending_assignment' | 'assigned'
      templateConvenio,
      templateJornadas,
      defaultTemplateConvenio: DEFAULT_WHATSAPP_TEMPLATE_CONVENIO,
      defaultTemplateJornadas: DEFAULT_WHATSAPP_TEMPLATE_JORNADAS,
    },
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Solo administradores' }, { status: 403 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    if (typeof body.phone === 'string') {
      setSetting('whatsapp_sender_phone', body.phone.trim());
    }
    if (typeof body.gatewayUrl === 'string') {
      setSetting('whatsapp_gateway_url', body.gatewayUrl.trim());
    }
    if (typeof body.templateConvenio === 'string') {
      setSetting('whatsapp_template_convenio', body.templateConvenio.trim());
    }
    if (typeof body.templateJornadas === 'string') {
      setSetting('whatsapp_template_jornadas', body.templateJornadas.trim());
    }

    const phone = getSetting('whatsapp_sender_phone', '');
    const gatewayUrl = getSetting('whatsapp_gateway_url', '');
    const templateConvenio = getSetting(
      'whatsapp_template_convenio',
      DEFAULT_WHATSAPP_TEMPLATE_CONVENIO
    );
    const templateJornadas = getSetting(
      'whatsapp_template_jornadas',
      DEFAULT_WHATSAPP_TEMPLATE_JORNADAS
    );

    return NextResponse.json({
      success: true,
      config: {
        phone,
        gatewayUrl,
        status: phone ? 'assigned' : 'pending_assignment',
        templateConvenio,
        templateJornadas,
        defaultTemplateConvenio: DEFAULT_WHATSAPP_TEMPLATE_CONVENIO,
        defaultTemplateJornadas: DEFAULT_WHATSAPP_TEMPLATE_JORNADAS,
      },
    });
  } catch (err: any) {
    console.error('Error en POST /api/whatsapp:', err);
    return NextResponse.json({ success: false, error: 'Error al guardar la configuración.' }, { status: 500 });
  }
}

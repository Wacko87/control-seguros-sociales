import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import { getSessionUser } from '@/lib/auth';
import { importEmpresasBulk, ImportEmpresaRow } from '@/lib/db';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_IMPORT_ROWS = 2500;

const jsonImportSchema = z.object({
  rows: z.array(z.record(z.string(), z.any())).min(1).max(MAX_IMPORT_ROWS),
  updateExisting: z.boolean().optional(),
  createConvenios: z.boolean().optional(),
});

function normalizeHeader(key: string): string {
  return key
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_\-./]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function mapSpreadsheetRow(raw: Record<string, any>): ImportEmpresaRow {
  const normalized: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    normalized[normalizeHeader(k)] = v !== null && v !== undefined ? String(v).trim() : '';
  }

  const nombre =
    normalized['nombre'] ||
    normalized['nombre empresa'] ||
    normalized['empresa'] ||
    normalized['razon social'] ||
    normalized['cliente'] ||
    '';

  const cif = normalized['cif'] || normalized['nif'] || normalized['cif nif'] || '';
  const ccc =
    normalized['ccc'] ||
    normalized['cuenta cotizacion'] ||
    normalized['codigo cuenta cotizacion'] ||
    normalized['ccc seg social'] ||
    '';
  const telefono =
    normalized['telefono'] ||
    normalized['tel'] ||
    normalized['tlf'] ||
    normalized['telefono contacto'] ||
    normalized['movil'] ||
    normalized['phone'] ||
    '';
  const convenio = normalized['convenio'] || normalized['convenio colectivo'] || '';
  const trabajadora =
    normalized['trabajadora'] ||
    normalized['responsable'] ||
    normalized['gestora'] ||
    normalized['asignada'] ||
    normalized['usuario'] ||
    '';
  const modalidad_pago =
    normalized['modalidad pago'] ||
    normalized['modalidad de pago'] ||
    normalized['forma de pago'] ||
    normalized['pago'] ||
    '';
  const notas_fijas =
    normalized['notas'] || normalized['notas fijas'] || normalized['observaciones'] || '';

  return { nombre, cif, ccc, telefono, convenio, trabajadora, modalidad_pago, notas_fijas };
}

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  const sampleRows = [
    {
      Nombre: 'Ejemplo Restaurante Norte S.L.',
      CIF: 'B99887766',
      CCC: '08123456789',
      Telefono: '952123456',
      Convenio: 'Hosteleria',
      Trabajadora: 'Laura G.',
      Modalidad_Pago: 'Domiciliación',
      Notas: 'Domiciliación bancaria habitual',
    },
    {
      Nombre: 'Ejemplo Comercio Centro S.L.',
      CIF: 'B11223344',
      CCC: '28987654321',
      Telefono: '952654321',
      Convenio: 'Comercio de Malaga',
      Trabajadora: 'Marta R.',
      Modalidad_Pago: 'Electrónico',
      Notas: '',
    },
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [{ wch: 32 }, { wch: 14 }, { wch: 16 }, { wch: 28 }, { wch: 18 }, { wch: 18 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Empresas');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="plantilla_importacion_empresas.xlsx"',
    },
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Solo el Administrador puede realizar importaciones masivas.' },
      { status: 403 }
    );
  }

  try {
    const contentType = req.headers.get('content-type') || '';
    let parsedRows: ImportEmpresaRow[] = [];
    let updateExistingByCifOrName = true;
    let createMissingConvenios = true;

    if (contentType.includes('multipart/form-data')) {
      const contentLength = Number(req.headers.get('content-length') || '0');
      if (Number.isFinite(contentLength) && contentLength > MAX_FILE_BYTES + 1024 * 1024) {
        return NextResponse.json(
          { success: false, error: 'El archivo supera el límite máximo permitido de 5 MB.' },
          { status: 413 }
        );
      }

      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ success: false, error: 'No se ha adjuntado ningún archivo.' }, { status: 400 });
      }
      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { success: false, error: 'El archivo supera el límite máximo permitido de 5 MB.' },
          { status: 413 }
        );
      }
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (!['xlsx', 'xls', 'csv'].includes(ext)) {
        return NextResponse.json(
          { success: false, error: 'Formato no admitido. Usa .xlsx, .xls o .csv.' },
          { status: 400 }
        );
      }

      updateExistingByCifOrName = formData.get('updateExisting') !== 'false';
      createMissingConvenios = formData.get('createConvenios') !== 'false';

      const arrayBuffer = await file.arrayBuffer();
      const buf = Buffer.from(arrayBuffer);
      if (ext === 'xlsx') {
        const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05);
        if (!isZip) {
          return NextResponse.json({ success: false, error: 'El archivo .xlsx no es un paquete ZIP válido.' }, { status: 400 });
        }
      } else if (ext === 'xls') {
        const isOle2 = buf.length >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
        if (!isOle2) {
          return NextResponse.json({ success: false, error: 'El archivo .xls no tiene una cabecera OLE2 válida.' }, { status: 400 });
        }
      } else if (ext === 'csv' && buf.includes(0)) {
        return NextResponse.json({ success: false, error: 'El archivo .csv contiene bytes binarios no válidos.' }, { status: 400 });
      }

      const wb = XLSX.read(arrayBuffer, { type: 'array', sheetRows: MAX_IMPORT_ROWS + 2 });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        return NextResponse.json({ success: false, error: 'El archivo Excel está vacío.' }, { status: 400 });
      }
      // raw: false preserves formatted strings (leading zeros in CCC)
      const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[firstSheet], {
        defval: '',
        raw: false,
      });
      if (rawJson.length > MAX_IMPORT_ROWS) {
        return NextResponse.json(
          { success: false, error: `Máximo ${MAX_IMPORT_ROWS} filas por importación.` },
          { status: 400 }
        );
      }
      parsedRows = rawJson.map(mapSpreadsheetRow);
    } else {
      const body = await req.json().catch(() => null);
      const parsed = jsonImportSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { success: false, error: parsed.error.issues[0]?.message || 'Formato de importación no válido.' },
          { status: 400 }
        );
      }
      parsedRows = parsed.data.rows.map(mapSpreadsheetRow);
      updateExistingByCifOrName = parsed.data.updateExisting !== false;
      createMissingConvenios = parsed.data.createConvenios !== false;
    }

    if (parsedRows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No se encontraron filas con datos en el archivo.' },
        { status: 400 }
      );
    }

    const result = importEmpresasBulk(parsedRows, {
      updateExistingByCifOrName,
      createMissingConvenios,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    console.error('Error en POST /api/empresas/import:', err);
    return NextResponse.json({ success: false, error: 'Error al procesar el archivo Excel/CSV.' }, { status: 500 });
  }
}

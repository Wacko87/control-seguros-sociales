import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { getSessionUser } from '@/lib/auth';
import { getDashboardMensual } from '@/lib/db';
import { MESES, MODALIDAD_PAGO_LABELS, sanitizeSpreadsheetCell } from '@/lib/constants';
import { periodoSchema } from '@/lib/validation';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  const sp = req.nextUrl.searchParams;
  const now = new Date();
  const parsedPeriodo = periodoSchema.safeParse({
    anio: sp.get('anio') || now.getFullYear(),
    mes: sp.get('mes') || now.getMonth() + 1,
  });

  if (!parsedPeriodo.success) {
    return NextResponse.json({ success: false, error: 'Periodo inválido' }, { status: 400 });
  }

  const { anio, mes } = parsedPeriodo.data;
  const convenioIdRaw = sp.get('convenioId');
  const trabajadoraIdRaw = sp.get('trabajadoraId');
  const estadoFilter = sp.get('estado') || '';
  const modalidadFilter = sp.get('modalidadPago') || '';
  const searchFilter = (sp.get('search') || '').trim().toLowerCase();

  const data = getDashboardMensual(anio, mes);
  let rows = data.empresas;

  if (convenioIdRaw && convenioIdRaw !== 'all') {
    const cid = Number(convenioIdRaw);
    if (Number.isInteger(cid)) rows = rows.filter((e) => e.convenio_id === cid);
  }
  if (trabajadoraIdRaw === 'unassigned') {
    rows = rows.filter((e) => e.trabajadora_id === null);
  } else if (trabajadoraIdRaw && trabajadoraIdRaw !== 'all') {
    const tid = Number(trabajadoraIdRaw);
    if (Number.isInteger(tid)) rows = rows.filter((e) => e.trabajadora_id === tid);
  }
  if (estadoFilter && estadoFilter !== 'all') {
    if (estadoFilter === 'solo_pendientes') {
      rows = rows.filter((e) => e.estado !== 'completada' && e.estado !== 'sin_movimiento');
    } else {
      rows = rows.filter((e) => e.estado === estadoFilter);
    }
  }
  if (modalidadFilter && modalidadFilter !== 'all') {
    rows = rows.filter((e) => e.modalidad_pago === modalidadFilter);
  }
  if (searchFilter) {
    rows = rows.filter(
      (e) =>
        e.nombre.toLowerCase().includes(searchFilter) ||
        e.cif.toLowerCase().includes(searchFilter) ||
        e.ccc.toLowerCase().includes(searchFilter) ||
        e.nota_mensual.toLowerCase().includes(searchFilter) ||
        e.notas_fijas.toLowerCase().includes(searchFilter)
    );
  }

  const estadoLabel = (e: string) => {
    if (e === 'completada') return 'Hecho';
    if (e === 'en_progreso') return 'En progreso';
    if (e === 'sin_movimiento') return 'Sin movimiento';
    return 'Pendiente';
  };

  const fechaEmision = new Date().toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // Hoja 1: Membrete oficial + Datos del Control Mensual
  const mainHeaders = [
    'Empresa / Razón Social',
    'CIF',
    'CCC (Código Cuenta Cotización)',
    'Teléfono',
    'Convenio Colectivo',
    'Trabajadora Responsable',
    'Modalidad de Pago',
    'Estado Liquidación',
    'Progreso Controles',
    'Detalle de Controles Efectuados',
    'Nota Mensual',
    'Notas Fijas',
  ];

  const mainAoa: (string | number)[][] = [
    ['ASESORÍA LABORAL CALLEJÓN S.L.P.'],
    ['Control y Seguimiento Mensual de Seguros Sociales por Convenios Colectivos (Sistema RED / SILTRA)'],
    [
      'Periodo de Liquidación:',
      `${MESES[mes - 1]} ${anio}`,
      'Fecha de Emisión:',
      fechaEmision,
      'Total Empresas Auditadas:',
      rows.length,
      'Generado por:',
      user.display_name,
    ],
    [], // Fila en blanco de separación
    mainHeaders,
    ...rows.map((e) => [
      sanitizeSpreadsheetCell(e.nombre),
      sanitizeSpreadsheetCell(e.cif),
      sanitizeSpreadsheetCell(e.ccc),
      sanitizeSpreadsheetCell(e.telefono || ''),
      sanitizeSpreadsheetCell(e.convenio_nombre),
      sanitizeSpreadsheetCell(e.trabajadora_nombre || 'Sin asignar'),
      sanitizeSpreadsheetCell(MODALIDAD_PAGO_LABELS[e.modalidad_pago] || e.modalidad_pago),
      estadoLabel(e.estado),
      e.estado === 'sin_movimiento' ? 'N/A' : `${e.completados_controles}/${e.total_controles}`,
      sanitizeSpreadsheetCell(
        e.controles
          .map(
            (c) =>
              `${c.completado ? '[OK]' : '[PEND]'} ${c.nombre}${
                c.completado_por_nombre ? ` (${c.completado_por_nombre})` : ''
              }`
          )
          .join(' | ')
      ),
      sanitizeSpreadsheetCell(e.nota_mensual || ''),
      sanitizeSpreadsheetCell(e.notas_fijas || ''),
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(mainAoa);

  // Anchos de columna optimizados para legibilidad
  ws['!cols'] = [
    { wch: 38 }, // Empresa
    { wch: 14 }, // CIF
    { wch: 22 }, // CCC
    { wch: 15 }, // Telefono
    { wch: 28 }, // Convenio
    { wch: 22 }, // Trabajadora
    { wch: 20 }, // Modalidad Pago
    { wch: 16 }, // Estado
    { wch: 18 }, // Progreso
    { wch: 60 }, // Detalle Controles
    { wch: 32 }, // Nota Mensual
    { wch: 30 }, // Notas Fijas
  ];

  XLSX.utils.book_append_sheet(wb, ws, `${MESES[mes - 1]} ${anio}`);

  // Hoja 2: Resumen del Equipo con Membrete Corporativo
  const workerAgg = new Map<
    string,
    { total: number; hechas: number; progreso: number; pendientes: number; sinMov: number }
  >();
  for (const r of rows) {
    const key = r.trabajadora_nombre || 'Sin asignar';
    const cur = workerAgg.get(key) || { total: 0, hechas: 0, progreso: 0, pendientes: 0, sinMov: 0 };
    cur.total++;
    if (r.estado === 'completada') cur.hechas++;
    else if (r.estado === 'en_progreso') cur.progreso++;
    else if (r.estado === 'sin_movimiento') cur.sinMov++;
    else cur.pendientes++;
    workerAgg.set(key, cur);
  }

  const resumenHeaders = [
    'Trabajadora Responsable',
    'Total Asignadas',
    'Completadas (Hecho)',
    'En Progreso',
    'Pendientes',
    'Sin Movimiento',
    'Porcentaje de Cumplimiento',
  ];

  const resumenAoa: (string | number)[][] = [
    ['ASESORÍA LABORAL CALLEJÓN S.L.P. — INFORME DE AVANCE DEL EQUIPO'],
    ['Periodo Liquidado:', `${MESES[mes - 1]} ${anio}`, 'Fecha Informe:', fechaEmision],
    [],
    resumenHeaders,
    ...Array.from(workerAgg.entries()).map(([name, st]) => {
      const liq = st.total - st.sinMov;
      const pct = liq > 0 ? `${Math.round((st.hechas / liq) * 100)}%` : '0%';
      return [
        sanitizeSpreadsheetCell(name),
        st.total,
        st.hechas,
        st.progreso,
        st.pendientes,
        st.sinMov,
        pct,
      ];
    }),
  ];

  const resumenWs = XLSX.utils.aoa_to_sheet(resumenAoa);
  resumenWs['!cols'] = [
    { wch: 28 }, // Trabajadora
    { wch: 18 }, // Total
    { wch: 22 }, // Hechas
    { wch: 16 }, // En progreso
    { wch: 16 }, // Pendientes
    { wch: 18 }, // Sin movimiento
    { wch: 26 }, // Porcentaje
  ];

  XLSX.utils.book_append_sheet(wb, resumenWs, 'Resumen Trabajadoras');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const mesStr = String(mes).padStart(2, '0');
  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="Asesoria_Callejon_Seguros_Sociales_${anio}_${mesStr}.xlsx"`,
    },
  });
}

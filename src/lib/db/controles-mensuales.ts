import crypto from 'crypto';
import type Database from 'better-sqlite3';
import { getDb, getCachedStatement } from './client';
import type {
  DbEmpresaDashboardRow,
  DbControlDashboardRow,
  DbCheckDashboardRow,
  DbNotaDashboardRow,
} from './client';
import { logAudit } from './audit';
import type {
  ConvenioResumen,
  ControlEstado,
  DashboardMensualResponse,
  EmpresaControlMensual,
  EstadoLiquidacion,
  ModalidadPago,
  TrabajadoraResumen,
} from '../types';

function getPreviousPeriodo(anio: number, mes: number): { anio: number; mes: number } {
  if (mes === 1) return { anio: anio - 1, mes: 12 };
  return { anio, mes: mes - 1 };
}

export function isPeriodoCerrado(anio: number, mes: number): boolean {
  const db = getDb();
  const row = getCachedStatement(db, 'SELECT 1 FROM periodos_cierre WHERE anio = ? AND mes = ?').get(anio, mes);
  return Boolean(row);
}

/**
 * Calculates a blazing-fast (<1ms) cryptographic checksum for the given period.
 * Incorporates active companies, checks, monthly notes, period closures, and user versions.
 * Used for HTTP ETag (304 Not Modified) to eliminate polling network overhead.
 */
export function getPeriodChecksum(anio: number, mes: number): string {
  const db = getDb();
  const sql = `
    SELECT 
      (SELECT COUNT(*) || '-' || COALESCE(MAX(completado_en), '0') FROM control_mensual WHERE anio = ? AND mes = ?) as c1,
      (SELECT COUNT(*) || '-' || COALESCE(MAX(actualizado_en), '0') FROM empresa_notas_mensuales WHERE anio = ? AND mes = ?) as c2,
      (SELECT COUNT(*) || '-' || COALESCE(MAX(actualizado_en), '0') FROM empresas WHERE activa = 1) as c3,
      (SELECT COALESCE(cerrado_en, '0') FROM periodos_cierre WHERE anio = ? AND mes = ?) as c4,
      (SELECT COUNT(*) || '-' || COALESCE(MAX(actualizado_en), '0') FROM empresa_notas_mensuales WHERE anio = ? AND mes = ? AND sin_movimiento = 1) as c5,
      (SELECT COUNT(*) || '-' || COALESCE(MAX(token_version), '1') FROM users WHERE active = 1) as c6,
      (SELECT COUNT(*) || '-' || COALESCE(MAX(creado_en), '0') || '-' || COALESCE(SUM(LENGTH(nombre) + orden + activo), 0) FROM convenios) as c7,
      (SELECT COUNT(*) || '-' || COALESCE(MAX(creado_en), '0') || '-' || COALESCE(SUM(LENGTH(nombre) + orden + activo), 0) FROM convenio_controles) as c8
  `;
  const stmt = getCachedStatement(db, sql);
  const row = stmt.get(anio, mes, anio, mes, anio, mes, anio, mes) as {
    c1: string;
    c2: string;
    c3: string;
    c4: string;
    c5: string;
    c6: string;
    c7: string;
    c8: string;
  };

  const raw = `${row.c1}|${row.c2}|${row.c3}|${row.c4}|${row.c5}|${row.c6}|${row.c7}|${row.c8}`;
  return crypto.createHash('md5').update(raw).digest('hex');
}

function buildSummariesAndResponse(params: {
  anio: number;
  mes: number;
  cerrado: boolean;
  cerrado_por_nombre: string | null;
  cerrado_en: string | null;
  empresas: EmpresaControlMensual[];
  workers: { id: number; username: string; display_name: string; color: string }[];
  conveniosCatalog: { id: number; nombre: string; codigo: string; color: string; controles_count: number }[];
}): DashboardMensualResponse {
  const workerStatsMap = new Map<number, TrabajadoraResumen>();
  for (const w of params.workers) {
    workerStatsMap.set(w.id, {
      id: w.id,
      display_name: w.display_name,
      username: w.username,
      color: w.color,
      total_empresas: 0,
      completadas: 0,
      en_progreso: 0,
      pendientes: 0,
      sin_movimiento: 0,
      porcentaje: 0,
    });
  }

  const convStatsMap = new Map<number, ConvenioResumen>();
  for (const cv of params.conveniosCatalog) {
    convStatsMap.set(cv.id, {
      id: cv.id,
      nombre: cv.nombre,
      codigo: cv.codigo,
      color: cv.color,
      total_empresas: 0,
      completadas: 0,
      en_progreso: 0,
      pendientes: 0,
      sin_movimiento: 0,
      porcentaje: 0,
      controles_count: cv.controles_count,
    });
  }

  let totalCompletadas = 0;
  let totalEnProgreso = 0;
  let totalPendientes = 0;
  let totalSinMovimiento = 0;
  let totalChecks = 0;
  let totalChecksCompletados = 0;

  for (const emp of params.empresas) {
    if (emp.estado === 'sin_movimiento') {
      totalSinMovimiento++;
    } else {
      totalChecks += emp.total_controles;
      totalChecksCompletados += emp.completados_controles;
      if (emp.estado === 'completada') totalCompletadas++;
      else if (emp.estado === 'en_progreso') totalEnProgreso++;
      else totalPendientes++;
    }

    if (emp.trabajadora_id) {
      if (!workerStatsMap.has(emp.trabajadora_id) && emp.trabajadora_nombre) {
        workerStatsMap.set(emp.trabajadora_id, {
          id: emp.trabajadora_id,
          display_name: emp.trabajadora_nombre,
          username: '',
          color: emp.trabajadora_color || '#64748b',
          total_empresas: 0,
          completadas: 0,
          en_progreso: 0,
          pendientes: 0,
          sin_movimiento: 0,
          porcentaje: 0,
        });
      }
      const ws = workerStatsMap.get(emp.trabajadora_id);
      if (ws) {
        ws.total_empresas++;
        if (emp.estado === 'completada') ws.completadas++;
        else if (emp.estado === 'en_progreso') ws.en_progreso++;
        else if (emp.estado === 'sin_movimiento') ws.sin_movimiento++;
        else ws.pendientes++;
      }
    }

    if (!convStatsMap.has(emp.convenio_id)) {
      convStatsMap.set(emp.convenio_id, {
        id: emp.convenio_id,
        nombre: emp.convenio_nombre,
        codigo: '',
        color: emp.convenio_color || '#0284c7',
        total_empresas: 0,
        completadas: 0,
        en_progreso: 0,
        pendientes: 0,
        sin_movimiento: 0,
        porcentaje: 0,
        controles_count: emp.total_controles,
      });
    }
    const cs = convStatsMap.get(emp.convenio_id)!;
    cs.total_empresas++;
    if (emp.estado === 'completada') cs.completadas++;
    else if (emp.estado === 'en_progreso') cs.en_progreso++;
    else if (emp.estado === 'sin_movimiento') cs.sin_movimiento++;
    else cs.pendientes++;
  }

  const por_trabajadora = Array.from(workerStatsMap.values()).map((ws) => {
    const liquidables = ws.total_empresas - ws.sin_movimiento;
    return {
      ...ws,
      porcentaje: liquidables > 0 ? Math.round((ws.completadas / liquidables) * 100) : 0,
    };
  });

  const por_convenio = Array.from(convStatsMap.values())
    .filter((cs) => cs.total_empresas > 0 || cs.controles_count > 0)
    .map((cs) => {
      const liquidables = cs.total_empresas - cs.sin_movimiento;
      return {
        ...cs,
        porcentaje: liquidables > 0 ? Math.round((cs.completadas / liquidables) * 100) : 0,
      };
    });

  const liquidablesGlobal = params.empresas.length - totalSinMovimiento;

  return {
    anio: params.anio,
    mes: params.mes,
    cerrado: params.cerrado,
    cerrado_por_nombre: params.cerrado_por_nombre,
    cerrado_en: params.cerrado_en,
    resumen_global: {
      total_empresas: params.empresas.length,
      completadas: totalCompletadas,
      en_progreso: totalEnProgreso,
      pendientes: totalPendientes,
      sin_movimiento: totalSinMovimiento,
      total_checks: totalChecks,
      checks_completados: totalChecksCompletados,
      porcentaje_empresas: liquidablesGlobal > 0 ? Math.round((totalCompletadas / liquidablesGlobal) * 100) : 0,
      porcentaje_checks: totalChecks > 0 ? Math.round((totalChecksCompletados / totalChecks) * 100) : 0,
    },
    por_trabajadora,
    por_convenio,
    empresas: params.empresas,
  };
}

export function getDashboardMensual(anio: number, mes: number): DashboardMensualResponse {
  const db = getDb();

  const workers = getCachedStatement(
    db,
    "SELECT id, username, display_name, color FROM users WHERE active = 1 AND role != 'lector' AND LOWER(username) != 'oscar' ORDER BY CASE WHEN username = 'encarni' THEN 0 ELSE 1 END, display_name COLLATE NOCASE ASC"
  ).all() as { id: number; username: string; display_name: string; color: string }[];

  // 1. If period is closed, return immutable snapshot
  const cierreRow = getCachedStatement(
    db,
    'SELECT cerrado_por_nombre, cerrado_en, snapshot_json FROM periodos_cierre WHERE anio = ? AND mes = ?'
  ).get(anio, mes) as { cerrado_por_nombre: string | null; cerrado_en: string | null; snapshot_json: string } | undefined;

  if (cierreRow) {
    const empresasSnapshot = JSON.parse(cierreRow.snapshot_json) as EmpresaControlMensual[];
    return buildSummariesAndResponse({
      anio,
      mes,
      cerrado: true,
      cerrado_por_nombre: cierreRow.cerrado_por_nombre,
      cerrado_en: cierreRow.cerrado_en,
      empresas: empresasSnapshot,
      workers,
      conveniosCatalog: [],
    });
  }

  // 2. Open period: read live companies & controls (plus archived controls that have marks this month)
  const empresasRows = getCachedStatement(
    db,
    `SELECT e.id, e.nombre, e.cif, e.ccc, e.telefono, e.convenio_id, e.trabajadora_id, e.modalidad_pago, e.notas_fijas,
            c.nombre as convenio_nombre, c.codigo as convenio_codigo, c.color as convenio_color,
            u.display_name as trabajadora_nombre, u.color as trabajadora_color
     FROM empresas e
     JOIN convenios c ON c.id = e.convenio_id
     LEFT JOIN users u ON u.id = e.trabajadora_id
     WHERE e.activa = 1
     ORDER BY c.orden ASC, c.nombre ASC, e.nombre COLLATE NOCASE ASC`
  ).all() as DbEmpresaDashboardRow[];

  const controlsRows = getCachedStatement(
    db,
    `SELECT cc.id, cc.convenio_id, cc.nombre, cc.descripcion, cc.orden, cc.activo
     FROM convenio_controles cc
     WHERE cc.activo = 1
        OR EXISTS (
          SELECT 1 FROM control_mensual cm
          WHERE cm.control_id = cc.id AND cm.anio = ? AND cm.mes = ? AND cm.completado = 1
        )
     ORDER BY cc.orden ASC, cc.id ASC`
  ).all(anio, mes) as DbControlDashboardRow[];

  const controlsByConvenio = new Map<number, DbControlDashboardRow[]>();
  for (const ctrl of controlsRows) {
    const list = controlsByConvenio.get(ctrl.convenio_id) || [];
    list.push(ctrl);
    controlsByConvenio.set(ctrl.convenio_id, list);
  }

  const checksRows = getCachedStatement(
    db,
    `SELECT empresa_id, control_id, completado, completado_por, completado_por_nombre, completado_en
     FROM control_mensual
     WHERE anio = ? AND mes = ? AND completado = 1`
  ).all(anio, mes) as DbCheckDashboardRow[];

  const checkMap = new Map<string, DbCheckDashboardRow>();
  for (const chk of checksRows) {
    checkMap.set(`${chk.empresa_id}:${chk.control_id}`, chk);
  }

  const notesRows = getCachedStatement(
    db,
    `SELECT empresa_id, nota, sin_movimiento, actualizado_por, actualizado_en
     FROM empresa_notas_mensuales
     WHERE anio = ? AND mes = ?`
  ).all(anio, mes) as DbNotaDashboardRow[];

  const noteMap = new Map<number, DbNotaDashboardRow>();
  for (const n of notesRows) {
    noteMap.set(n.empresa_id, n);
  }

  const prev = getPreviousPeriodo(anio, mes);
  const prevSinMovRows = getCachedStatement(
    db,
    `SELECT empresa_id FROM empresa_notas_mensuales WHERE anio = ? AND mes = ? AND sin_movimiento = 1`
  ).all(prev.anio, prev.mes) as { empresa_id: number }[];
  const prevSinMovSet = new Set(prevSinMovRows.map((r) => r.empresa_id));

  const allConvenios = getCachedStatement(
    db,
    'SELECT id, nombre, codigo, color FROM convenios ORDER BY orden ASC, nombre ASC'
  ).all() as { id: number; nombre: string; codigo: string; color: string }[];

  const empresas: EmpresaControlMensual[] = empresasRows.map((e) => {
    const convControls = controlsByConvenio.get(e.convenio_id) || [];
    const noteObj = noteMap.get(e.id);
    const sinMovimiento = Boolean(noteObj && noteObj.sin_movimiento === 1);

    let completedCount = 0;
    const controles: ControlEstado[] = convControls.map((c) => {
      const hit = checkMap.get(`${e.id}:${c.id}`);
      const isDone = Boolean(hit);
      if (isDone) completedCount++;
      return {
        control_id: c.id,
        nombre: c.nombre,
        descripcion: c.descripcion || '',
        orden: c.orden,
        completado: isDone,
        completado_por: hit ? hit.completado_por : null,
        completado_por_nombre: hit ? hit.completado_por_nombre : null,
        completado_en: hit ? hit.completado_en : null,
      };
    });

    const totalCtrl = controles.length;
    let estado: EstadoLiquidacion = 'pendiente';
    if (sinMovimiento) {
      estado = 'sin_movimiento';
    } else if (totalCtrl > 0 && completedCount === totalCtrl) {
      estado = 'completada';
    } else if (completedCount > 0) {
      estado = 'en_progreso';
    }

    return {
      empresa_id: e.id,
      nombre: e.nombre,
      cif: e.cif || '',
      ccc: e.ccc || '',
      telefono: e.telefono || '',
      convenio_id: e.convenio_id,
      convenio_nombre: e.convenio_nombre,
      convenio_color: e.convenio_color || '#0284c7',
      trabajadora_id: e.trabajadora_id ?? null,
      trabajadora_nombre: e.trabajadora_nombre ?? null,
      trabajadora_color: e.trabajadora_color ?? null,
      modalidad_pago: (e.modalidad_pago || 'sin_especificar') as ModalidadPago,
      notas_fijas: e.notas_fijas || '',
      nota_mensual: noteObj ? noteObj.nota : '',
      nota_actualizada_por: noteObj ? noteObj.actualizado_por : null,
      nota_actualizada_en: noteObj ? noteObj.actualizado_en : null,
      sin_movimiento: sinMovimiento,
      prev_sin_movimiento: prevSinMovSet.has(e.id),
      controles,
      total_controles: totalCtrl,
      completados_controles: completedCount,
      estado,
    };
  });

  return buildSummariesAndResponse({
    anio,
    mes,
    cerrado: false,
    cerrado_por_nombre: null,
    cerrado_en: null,
    empresas,
    workers,
    conveniosCatalog: allConvenios.map((c) => ({
      ...c,
      controles_count: (controlsByConvenio.get(c.id) || []).length,
    })),
  });
}

function upsertControlStmt(db: Database.Database) {
  return getCachedStatement(
    db,
    `INSERT INTO control_mensual (empresa_id, control_id, anio, mes, completado, completado_por, completado_por_nombre, completado_en)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?)
     ON CONFLICT(empresa_id, control_id, anio, mes)
     DO UPDATE SET completado = 1, completado_por = excluded.completado_por, completado_por_nombre = excluded.completado_por_nombre, completado_en = excluded.completado_en`
  );
}

export function toggleControlMensual(params: {
  empresa_id: number;
  control_id: number;
  anio: number;
  mes: number;
  completado: boolean;
  user_id: number;
  user_display_name: string;
}): {
  ok: boolean;
  error?: string;
  completado?: boolean;
  completado_por?: number | null;
  completado_por_nombre?: string | null;
  completado_en?: string | null;
} {
  const db = getDb();
  if (isPeriodoCerrado(params.anio, params.mes)) {
    return { ok: false, error: 'Este mes está cerrado. Un Administrador debe reabrirlo para modificar marcas.' };
  }

  const empresa = db
    .prepare('SELECT id, nombre, convenio_id, activa FROM empresas WHERE id = ?')
    .get(params.empresa_id) as { id: number; nombre: string; convenio_id: number; activa: number } | undefined;
  if (!empresa || empresa.activa !== 1) {
    return { ok: false, error: 'Empresa no encontrada o inactiva.' };
  }

  const control = db
    .prepare('SELECT id, nombre, convenio_id FROM convenio_controles WHERE id = ?')
    .get(params.control_id) as { id: number; nombre: string; convenio_id: number } | undefined;
  if (!control || control.convenio_id !== empresa.convenio_id) {
    return { ok: false, error: 'El control no pertenece al convenio actual de la empresa.' };
  }

  const nowIso = new Date().toISOString();

  const tx = db.transaction(() => {
    if (params.completado) {
      upsertControlStmt(db).run(
        params.empresa_id,
        params.control_id,
        params.anio,
        params.mes,
        params.user_id,
        params.user_display_name,
        nowIso
      );
      logAudit({
        anio: params.anio,
        mes: params.mes,
        empresa_id: params.empresa_id,
        control_id: params.control_id,
        accion: 'CHECK_OK',
        detalle: `${control.nombre}`,
        user_id: params.user_id,
        user_nombre: params.user_display_name,
      });
    } else {
      db.prepare(
        `DELETE FROM control_mensual WHERE empresa_id = ? AND control_id = ? AND anio = ? AND mes = ?`
      ).run(params.empresa_id, params.control_id, params.anio, params.mes);
      logAudit({
        anio: params.anio,
        mes: params.mes,
        empresa_id: params.empresa_id,
        control_id: params.control_id,
        accion: 'CHECK_UNDO',
        detalle: `Desmarcado: ${control.nombre}`,
        user_id: params.user_id,
        user_nombre: params.user_display_name,
      });
    }
  });

  tx();

  if (params.completado) {
    return {
      ok: true,
      completado: true,
      completado_por: params.user_id,
      completado_por_nombre: params.user_display_name,
      completado_en: nowIso,
    };
  } else {
    return {
      ok: true,
      completado: false,
      completado_por: null,
      completado_por_nombre: null,
      completado_en: null,
    };
  }
}

export function toggleEmpresaCompletaMensual(params: {
  empresa_id: number;
  anio: number;
  mes: number;
  completado: boolean;
  user_id: number;
  user_display_name: string;
}): { ok: boolean; error?: string } {
  const db = getDb();
  if (isPeriodoCerrado(params.anio, params.mes)) {
    return { ok: false, error: 'Este mes está cerrado.' };
  }

  const empresa = db
    .prepare('SELECT convenio_id, activa FROM empresas WHERE id = ?')
    .get(params.empresa_id) as { convenio_id: number; activa: number } | undefined;
  if (!empresa || empresa.activa !== 1) {
    return { ok: false, error: 'Empresa no encontrada o inactiva.' };
  }

  const controls = db
    .prepare('SELECT id FROM convenio_controles WHERE convenio_id = ? AND activo = 1')
    .all(empresa.convenio_id) as { id: number }[];

  const nowIso = new Date().toISOString();
  const tx = db.transaction(() => {
    if (params.completado) {
      const stmt = upsertControlStmt(db);
      for (const c of controls) {
        stmt.run(params.empresa_id, c.id, params.anio, params.mes, params.user_id, params.user_display_name, nowIso);
      }
      logAudit({
        anio: params.anio,
        mes: params.mes,
        empresa_id: params.empresa_id,
        accion: 'CHECK_ALL_OK',
        detalle: `Marcados ${controls.length} controles`,
        user_id: params.user_id,
        user_nombre: params.user_display_name,
      });
    } else {
      db.prepare('DELETE FROM control_mensual WHERE empresa_id = ? AND anio = ? AND mes = ?').run(
        params.empresa_id,
        params.anio,
        params.mes
      );
      logAudit({
        anio: params.anio,
        mes: params.mes,
        empresa_id: params.empresa_id,
        accion: 'CHECK_ALL_UNDO',
        detalle: 'Desmarcados todos los controles',
        user_id: params.user_id,
        user_nombre: params.user_display_name,
      });
    }
  });
  tx.immediate();
  return { ok: true };
}

export function toggleBatchControlMensual(params: {
  empresa_ids: number[];
  control_id: number;
  anio: number;
  mes: number;
  completado: boolean;
  user_id: number;
  user_display_name: string;
}): { ok: boolean; updated: number; error?: string } {
  const db = getDb();
  if (isPeriodoCerrado(params.anio, params.mes)) {
    return { ok: false, updated: 0, error: 'Este mes está cerrado.' };
  }

  const control = db
    .prepare('SELECT id, nombre, convenio_id FROM convenio_controles WHERE id = ?')
    .get(params.control_id) as { id: number; nombre: string; convenio_id: number } | undefined;
  if (!control) {
    return { ok: false, updated: 0, error: 'Control no encontrado.' };
  }

  const nowIso = new Date().toISOString();
  let updated = 0;

  const tx = db.transaction(() => {
    const stmtUpsert = upsertControlStmt(db);
    const stmtDelete = db.prepare(
      'DELETE FROM control_mensual WHERE empresa_id = ? AND control_id = ? AND anio = ? AND mes = ?'
    );
    const stmtCheckEmp = db.prepare('SELECT id, convenio_id, activa FROM empresas WHERE id = ?');

    for (const empId of params.empresa_ids) {
      const emp = stmtCheckEmp.get(empId) as { id: number; convenio_id: number; activa: number } | undefined;
      if (!emp || emp.activa !== 1 || emp.convenio_id !== control.convenio_id) continue;

      if (params.completado) {
        stmtUpsert.run(empId, params.control_id, params.anio, params.mes, params.user_id, params.user_display_name, nowIso);
      } else {
        stmtDelete.run(empId, params.control_id, params.anio, params.mes);
      }
      updated++;
    }

    logAudit({
      anio: params.anio,
      mes: params.mes,
      control_id: params.control_id,
      accion: params.completado ? 'BATCH_CHECK_OK' : 'BATCH_CHECK_UNDO',
      detalle: `${control.nombre} en ${updated} empresa(s)`,
      user_id: params.user_id,
      user_nombre: params.user_display_name,
    });
  });

  tx.immediate();
  return { ok: true, updated };
}

export function saveNotaMensual(params: {
  empresa_id: number;
  anio: number;
  mes: number;
  nota?: string;
  sin_movimiento?: boolean;
  expected_actualizado_en?: string | null;
  user_id: number;
  user_display_name: string;
}): {
  ok: boolean;
  conflict?: boolean;
  error?: string;
  nota?: string;
  sin_movimiento?: boolean;
  actualizado_por?: string;
  actualizado_en?: string;
} {
  const db = getDb();
  if (isPeriodoCerrado(params.anio, params.mes)) {
    return { ok: false, error: 'Este mes está cerrado.' };
  }

  const nowIso = new Date().toISOString();
  let nextNota = '';
  let nextSinMov = false;

  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT nota, sin_movimiento, actualizado_en, actualizado_por FROM empresa_notas_mensuales WHERE empresa_id = ? AND anio = ? AND mes = ?')
      .get(params.empresa_id, params.anio, params.mes) as
      | { nota: string; sin_movimiento: number; actualizado_en: string; actualizado_por: string }
      | undefined;

    if (
      params.expected_actualizado_en !== undefined &&
      existing &&
      existing.actualizado_en &&
      params.expected_actualizado_en !== existing.actualizado_en
    ) {
      throw new Error(`CONFLICT_NOTA:Esta nota fue modificada por ${existing.actualizado_por || 'otra compañera'} mientras la editabas.`);
    }

    nextNota = params.nota !== undefined ? params.nota.trim() : existing?.nota || '';
    nextSinMov =
      params.sin_movimiento !== undefined
        ? params.sin_movimiento
        : Boolean(existing && existing.sin_movimiento === 1);

    if (!nextNota && !nextSinMov) {
      db.prepare('DELETE FROM empresa_notas_mensuales WHERE empresa_id = ? AND anio = ? AND mes = ?').run(
        params.empresa_id,
        params.anio,
        params.mes
      );
    } else {
      db.prepare(
        `INSERT INTO empresa_notas_mensuales (empresa_id, anio, mes, nota, sin_movimiento, actualizado_por, actualizado_en)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(empresa_id, anio, mes)
         DO UPDATE SET nota = excluded.nota, sin_movimiento = excluded.sin_movimiento, actualizado_por = excluded.actualizado_por, actualizado_en = excluded.actualizado_en`
      ).run(params.empresa_id, params.anio, params.mes, nextNota, nextSinMov ? 1 : 0, params.user_display_name, nowIso);
    }

    if (params.sin_movimiento !== undefined) {
      logAudit({
        anio: params.anio,
        mes: params.mes,
        empresa_id: params.empresa_id,
        accion: nextSinMov ? 'SIN_MOVIMIENTO_ON' : 'SIN_MOVIMIENTO_OFF',
        detalle: nextSinMov ? 'Marcada sin movimiento este mes' : 'Reactivada para liquidación',
        user_id: params.user_id,
        user_nombre: params.user_display_name,
      });
    }
  });

  try {
    tx.immediate();
  } catch (err: any) {
    if (err?.message?.startsWith('CONFLICT_NOTA:')) {
      return {
        ok: false,
        conflict: true,
        error: err.message.replace('CONFLICT_NOTA:', ''),
      };
    }
    throw err;
  }

  return {
    ok: true,
    nota: nextNota,
    sin_movimiento: nextSinMov,
    actualizado_por: params.user_display_name,
    actualizado_en: nowIso,
  };
}

export function cerrarPeriodoMensual(params: {
  anio: number;
  mes: number;
  user_id: number;
  user_display_name: string;
}): { ok: boolean; error?: string } {
  const db = getDb();
  if (isPeriodoCerrado(params.anio, params.mes)) {
    return { ok: false, error: 'Este periodo ya estaba cerrado.' };
  }

  const currentData = getDashboardMensual(params.anio, params.mes);
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO periodos_cierre (anio, mes, cerrado_por, cerrado_por_nombre, cerrado_en, snapshot_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(params.anio, params.mes, params.user_id, params.user_display_name, nowIso, JSON.stringify(currentData.empresas));

  logAudit({
    anio: params.anio,
    mes: params.mes,
    accion: 'CERRAR_MES',
    detalle: `Snapshot congelado (${currentData.empresas.length} empresas, ${currentData.resumen_global.completadas} completadas)`,
    user_id: params.user_id,
    user_nombre: params.user_display_name,
  });

  return { ok: true };
}

export function reabrirPeriodoMensual(params: {
  anio: number;
  mes: number;
  user_id: number;
  user_display_name: string;
}): void {
  const db = getDb();
  db.prepare('DELETE FROM periodos_cierre WHERE anio = ? AND mes = ?').run(params.anio, params.mes);
  logAudit({
    anio: params.anio,
    mes: params.mes,
    accion: 'REABRIR_MES',
    detalle: 'Periodo reabierto para edición',
    user_id: params.user_id,
    user_nombre: params.user_display_name,
  });
}


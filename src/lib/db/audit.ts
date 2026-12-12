import { getDb, getCachedStatement } from './client';
import type { AuditLogEntry } from '../types';

export function logAudit(params: {
  anio?: number | null;
  mes?: number | null;
  empresa_id?: number | null;
  control_id?: number | null;
  accion: string;
  detalle?: string;
  user_id?: number | null;
  user_nombre: string;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_log (anio, mes, empresa_id, control_id, accion, detalle, user_id, user_nombre)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.anio ?? null,
    params.mes ?? null,
    params.empresa_id ?? null,
    params.control_id ?? null,
    params.accion,
    params.detalle || '',
    params.user_id ?? null,
    params.user_nombre
  );
}

export function getRecentAuditLogs(limit = 50): AuditLogEntry[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT a.*, e.nombre as empresa_nombre
       FROM audit_log a
       LEFT JOIN empresas e ON e.id = a.empresa_id
       ORDER BY a.id DESC
       LIMIT ?`
    )
    .all(limit) as any[];

  return rows.map((r) => ({
    id: r.id,
    anio: r.anio ?? null,
    mes: r.mes ?? null,
    empresa_id: r.empresa_id ?? null,
    empresa_nombre: r.empresa_nombre ?? null,
    control_id: r.control_id ?? null,
    accion: r.accion,
    detalle: r.detalle || '',
    user_id: r.user_id ?? null,
    user_nombre: r.user_nombre || '',
    creado_en: r.creado_en,
  }));
}

export function getEmpresaAuditLogs(empresaId: number, limit = 50): AuditLogEntry[] {
  const db = getDb();
  const rows = getCachedStatement(
    db,
    `SELECT a.*, e.nombre as empresa_nombre
     FROM audit_log a
     LEFT JOIN empresas e ON e.id = a.empresa_id
     WHERE a.empresa_id = ?
     ORDER BY a.id DESC
     LIMIT ?`
  ).all(empresaId, limit) as any[];

  return rows.map((r) => ({
    id: r.id,
    anio: r.anio ?? null,
    mes: r.mes ?? null,
    empresa_id: r.empresa_id ?? null,
    empresa_nombre: r.empresa_nombre ?? null,
    control_id: r.control_id ?? null,
    accion: r.accion,
    detalle: r.detalle || '',
    user_id: r.user_id ?? null,
    user_nombre: r.user_nombre || '',
    creado_en: r.creado_en,
  }));
}

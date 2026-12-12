import { getDb } from './client';
import { getControlesForConvenio } from '../constants';
import type { Convenio, ConvenioControl } from '../types';

function mapControlRow(row: any): ConvenioControl {
  return {
    id: row.id,
    convenio_id: row.convenio_id,
    nombre: row.nombre,
    descripcion: row.descripcion || '',
    orden: row.orden,
    activo: row.activo === 1,
    creado_en: row.creado_en,
  };
}

export function getAllConvenios(includeInactive = true): Convenio[] {
  const db = getDb();
  const where = includeInactive ? '' : 'WHERE c.activo = 1';
  const convenios = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM empresas e WHERE e.convenio_id = c.id AND e.activa = 1) as empresas_count
       FROM convenios c
       ${where}
       ORDER BY c.orden ASC, c.nombre ASC`
    )
    .all() as any[];

  const controles = db
    .prepare('SELECT * FROM convenio_controles ORDER BY orden ASC, id ASC')
    .all() as any[];

  const ctrlMap = new Map<number, ConvenioControl[]>();
  for (const ctrl of controles) {
    const arr = ctrlMap.get(ctrl.convenio_id) || [];
    arr.push(mapControlRow(ctrl));
    ctrlMap.set(ctrl.convenio_id, arr);
  }

  return convenios.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    codigo: c.codigo || '',
    descripcion: c.descripcion || '',
    color: c.color || '#0284c7',
    activo: c.activo === 1,
    orden: c.orden,
    creado_en: c.creado_en,
    empresas_count: c.empresas_count || 0,
    controles: ctrlMap.get(c.id) || [],
  }));
}

export function getConvenioById(id: number): Convenio | null {
  const db = getDb();
  const c = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM empresas e WHERE e.convenio_id = c.id AND e.activa = 1) as empresas_count
       FROM convenios c WHERE c.id = ?`
    )
    .get(id) as any;
  if (!c) return null;

  const controles = db
    .prepare('SELECT * FROM convenio_controles WHERE convenio_id = ? ORDER BY orden ASC, id ASC')
    .all(id) as any[];

  return {
    id: c.id,
    nombre: c.nombre,
    codigo: c.codigo || '',
    descripcion: c.descripcion || '',
    color: c.color || '#0284c7',
    activo: c.activo === 1,
    orden: c.orden,
    creado_en: c.creado_en,
    empresas_count: c.empresas_count || 0,
    controles: controles.map(mapControlRow),
  };
}

export function createConvenio(data: {
  nombre: string;
  codigo?: string;
  descripcion?: string;
  color?: string;
  controles?: { nombre: string; descripcion?: string }[];
}): Convenio {
  const db = getDb();
  const maxOrden = (db.prepare('SELECT COALESCE(MAX(orden), 0) as m FROM convenios').get() as { m: number }).m;

  const tx = db.transaction(() => {
    const res = db
      .prepare('INSERT INTO convenios (nombre, codigo, descripcion, color, activo, orden) VALUES (?, ?, ?, ?, 1, ?)')
      .run(
        data.nombre.trim(),
        (data.codigo || '').trim(),
        (data.descripcion || '').trim(),
        data.color || '#0284c7',
        maxOrden + 1
      );
    const convId = Number(res.lastInsertRowid);

    const controlesList =
      data.controles && data.controles.length > 0
        ? data.controles
        : getControlesForConvenio(data.nombre);

    const insCtrl = db.prepare(
      'INSERT INTO convenio_controles (convenio_id, nombre, descripcion, orden, activo) VALUES (?, ?, ?, ?, 1)'
    );
    controlesList.forEach((ctrl, idx) => {
      if (ctrl.nombre.trim()) {
        insCtrl.run(convId, ctrl.nombre.trim(), (ctrl.descripcion || '').trim(), idx + 1);
      }
    });

    return convId;
  });

  const convId = tx();
  return getConvenioById(convId)!;
}

export function updateConvenio(
  id: number,
  data: { nombre?: string; codigo?: string; descripcion?: string; color?: string; activo?: boolean }
): Convenio | null {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM convenios WHERE id = ?').get(id) as any;
  if (!existing) return null;

  db.prepare(
    `UPDATE convenios SET nombre = ?, codigo = ?, descripcion = ?, color = ?, activo = ? WHERE id = ?`
  ).run(
    data.nombre !== undefined ? data.nombre.trim() : existing.nombre,
    data.codigo !== undefined ? data.codigo.trim() : existing.codigo,
    data.descripcion !== undefined ? data.descripcion.trim() : existing.descripcion,
    data.color !== undefined ? data.color : existing.color,
    data.activo !== undefined ? (data.activo ? 1 : 0) : existing.activo,
    id
  );

  return getConvenioById(id);
}

export function deleteConvenio(id: number): { ok: boolean; error?: string } {
  const db = getDb();
  const count = (db.prepare('SELECT COUNT(*) as c FROM empresas WHERE convenio_id = ?').get(id) as { c: number }).c;
  if (count > 0) {
    return {
      ok: false,
      error: `No se puede eliminar: hay ${count} empresa(s) asignadas a este convenio. Reasígnalas primero.`,
    };
  }
  const hasMarks = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM control_mensual cm
         JOIN convenio_controles cc ON cc.id = cm.control_id
         WHERE cc.convenio_id = ?`
      )
      .get(id) as { c: number }
  ).c;
  if (hasMarks > 0) {
    return {
      ok: false,
      error: 'Este convenio tiene historial de liquidaciones registradas. Desactívalo en lugar de borrarlo.',
    };
  }
  db.prepare('DELETE FROM convenios WHERE id = ?').run(id);
  return { ok: true };
}

export function addConvenioControl(
  convenioId: number,
  data: { nombre: string; descripcion?: string }
): ConvenioControl | null {
  const db = getDb();
  const convExists = db.prepare('SELECT id FROM convenios WHERE id = ?').get(convenioId);
  if (!convExists) return null;

  const maxOrden = (
    db
      .prepare('SELECT COALESCE(MAX(orden), 0) as m FROM convenio_controles WHERE convenio_id = ?')
      .get(convenioId) as { m: number }
  ).m;

  const res = db
    .prepare('INSERT INTO convenio_controles (convenio_id, nombre, descripcion, orden, activo) VALUES (?, ?, ?, ?, 1)')
    .run(convenioId, data.nombre.trim(), (data.descripcion || '').trim(), maxOrden + 1);

  const row = db.prepare('SELECT * FROM convenio_controles WHERE id = ?').get(Number(res.lastInsertRowid)) as any;
  return mapControlRow(row);
}

export function updateConvenioControl(
  convenioId: number,
  controlId: number,
  data: { nombre?: string; descripcion?: string; orden?: number; activo?: boolean }
): ConvenioControl | null {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM convenio_controles WHERE id = ? AND convenio_id = ?')
    .get(controlId, convenioId) as any;
  if (!existing) return null;

  db.prepare(
    'UPDATE convenio_controles SET nombre = ?, descripcion = ?, orden = ?, activo = ? WHERE id = ? AND convenio_id = ?'
  ).run(
    data.nombre !== undefined ? data.nombre.trim() : existing.nombre,
    data.descripcion !== undefined ? data.descripcion.trim() : existing.descripcion,
    data.orden !== undefined ? data.orden : existing.orden,
    data.activo !== undefined ? (data.activo ? 1 : 0) : existing.activo,
    controlId,
    convenioId
  );

  const row = db.prepare('SELECT * FROM convenio_controles WHERE id = ?').get(controlId) as any;
  return mapControlRow(row);
}

export function reorderConvenioControls(convenioId: number, orderedIds: number[]): boolean {
  const db = getDb();
  const convExists = db.prepare('SELECT id FROM convenios WHERE id = ?').get(convenioId);
  if (!convExists) return false;

  const stmt = db.prepare('UPDATE convenio_controles SET orden = ? WHERE id = ? AND convenio_id = ?');
  const tx = db.transaction(() => {
    orderedIds.forEach((cid, idx) => {
      stmt.run(idx + 1, cid, convenioId);
    });
  });
  tx();
  return true;
}

export function deleteConvenioControl(
  convenioId: number,
  controlId: number
): { ok: boolean; archived: boolean; error?: string } {
  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM convenio_controles WHERE id = ? AND convenio_id = ?')
    .get(controlId, convenioId);
  if (!existing) {
    return { ok: false, archived: false, error: 'Control no encontrado en este convenio.' };
  }

  const marksCount = (
    db.prepare('SELECT COUNT(*) as c FROM control_mensual WHERE control_id = ?').get(controlId) as { c: number }
  ).c;

  if (marksCount > 0) {
    // Protect historical integrity: soft-archive instead of cascading delete
    db.prepare('UPDATE convenio_controles SET activo = 0 WHERE id = ? AND convenio_id = ?').run(controlId, convenioId);
    return { ok: true, archived: true };
  }

  db.prepare('DELETE FROM convenio_controles WHERE id = ? AND convenio_id = ?').run(controlId, convenioId);
  return { ok: true, archived: false };
}

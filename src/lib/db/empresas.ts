import { getDb } from './client';
import { logAudit } from './audit';
import { getControlesForConvenio } from '../constants';
import type { Empresa, ModalidadPago } from '../types';

function mapEmpresaRow(r: any): Empresa {
  return {
    id: r.id,
    nombre: r.nombre,
    cif: r.cif || '',
    ccc: r.ccc || '',
    telefono: r.telefono || '',
    convenio_id: r.convenio_id,
    convenio_nombre: r.convenio_nombre,
    convenio_color: r.convenio_color,
    trabajadora_id: r.trabajadora_id ?? null,
    trabajadora_nombre: r.trabajadora_nombre ?? null,
    trabajadora_color: r.trabajadora_color ?? null,
    modalidad_pago: (r.modalidad_pago || 'sin_especificar') as ModalidadPago,
    activa: r.activa === 1,
    notas_fijas: r.notas_fijas || '',
    creado_en: r.creado_en,
    actualizado_en: r.actualizado_en,
  };
}

export function getEmpresaById(id: number): Empresa | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT e.*,
              c.nombre as convenio_nombre,
              c.color as convenio_color,
              u.display_name as trabajadora_nombre,
              u.color as trabajadora_color
       FROM empresas e
       JOIN convenios c ON c.id = e.convenio_id
       LEFT JOIN users u ON u.id = e.trabajadora_id
       WHERE e.id = ?`
    )
    .get(id) as any;
  return row ? mapEmpresaRow(row) : null;
}

export function getAllEmpresas(filters?: {
  search?: string;
  convenioId?: number;
  trabajadoraId?: number | 'unassigned';
  modalidadPago?: ModalidadPago;
  onlyActive?: boolean;
  page?: number;
  limit?: number;
}): { empresas: Empresa[]; total: number } {
  const db = getDb();
  const clauses: string[] = [];
  const params: any[] = [];

  if (filters?.onlyActive) {
    clauses.push('e.activa = 1');
  }
  if (filters?.convenioId) {
    clauses.push('e.convenio_id = ?');
    params.push(filters.convenioId);
  }
  if (filters?.trabajadoraId === 'unassigned') {
    clauses.push('e.trabajadora_id IS NULL');
  } else if (typeof filters?.trabajadoraId === 'number') {
    clauses.push('e.trabajadora_id = ?');
    params.push(filters.trabajadoraId);
  }
  if (filters?.modalidadPago) {
    clauses.push('e.modalidad_pago = ?');
    params.push(filters.modalidadPago);
  }
  if (filters?.search && filters.search.trim()) {
    const q = `%${filters.search.trim()}%`;
    clauses.push('(e.nombre LIKE ? OR e.cif LIKE ? OR e.ccc LIKE ? OR e.telefono LIKE ? OR e.notas_fijas LIKE ?)');
    params.push(q, q, q, q, q);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const totalRow = db
    .prepare(`SELECT COUNT(*) as c FROM empresas e ${where}`)
    .get(...params) as { c: number };

  let limitClause = '';
  const queryParams = [...params];
  if (filters?.limit && filters.limit > 0) {
    const safeLimit = Math.min(1000, filters.limit);
    const safePage = Math.max(1, filters.page || 1);
    const offset = (safePage - 1) * safeLimit;
    limitClause = 'LIMIT ? OFFSET ?';
    queryParams.push(safeLimit, offset);
  }

  const rows = db
    .prepare(
      `SELECT e.*,
              c.nombre as convenio_nombre,
              c.color as convenio_color,
              u.display_name as trabajadora_nombre,
              u.color as trabajadora_color
       FROM empresas e
       JOIN convenios c ON c.id = e.convenio_id
       LEFT JOIN users u ON u.id = e.trabajadora_id
       ${where}
       ORDER BY e.nombre COLLATE NOCASE ASC
       ${limitClause}`
    )
    .all(...queryParams) as any[];

  return {
    empresas: rows.map(mapEmpresaRow),
    total: totalRow.c,
  };
}

export function validateForeignKeysForEmpresa(convenioId?: number, trabajadoraId?: number | null): string | null {
  const db = getDb();
  if (convenioId !== undefined) {
    const conv = db.prepare('SELECT id FROM convenios WHERE id = ?').get(convenioId);
    if (!conv) return 'El convenio seleccionado no existe.';
  }
  if (trabajadoraId !== undefined && trabajadoraId !== null) {
    const usr = db.prepare("SELECT id, active, role FROM users WHERE id = ?").get(trabajadoraId) as
      | { id: number; active: number; role: string }
      | undefined;
    if (!usr || usr.active !== 1 || usr.role === 'lector') {
      return 'La trabajadora seleccionada no es válida o está inactiva.';
    }
  }
  return null;
}

export function createEmpresa(data: {
  nombre: string;
  cif?: string;
  ccc?: string;
  telefono?: string;
  convenio_id: number;
  trabajadora_id?: number | null;
  modalidad_pago?: ModalidadPago;
  activa?: boolean;
  notas_fijas?: string;
}): Empresa {
  const db = getDb();
  const res = db
    .prepare(
      `INSERT INTO empresas (nombre, cif, ccc, telefono, convenio_id, trabajadora_id, modalidad_pago, activa, notas_fijas)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      data.nombre.trim(),
      (data.cif || '').trim().toUpperCase(),
      (data.ccc || '').trim(),
      (data.telefono || '').trim(),
      data.convenio_id,
      data.trabajadora_id ?? null,
      data.modalidad_pago || 'domiciliacion',
      data.activa !== false ? 1 : 0,
      (data.notas_fijas || '').trim()
    );

  return getEmpresaById(Number(res.lastInsertRowid))!;
}

export function updateEmpresa(
  id: number,
  data: {
    nombre?: string;
    cif?: string;
    ccc?: string;
    telefono?: string;
    convenio_id?: number;
    trabajadora_id?: number | null;
    modalidad_pago?: ModalidadPago;
    activa?: boolean;
    notas_fijas?: string;
  }
): Empresa | null {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM empresas WHERE id = ?').get(id) as any;
  if (!existing) return null;

  db.prepare(
    `UPDATE empresas
     SET nombre = ?, cif = ?, ccc = ?, telefono = ?, convenio_id = ?, trabajadora_id = ?, modalidad_pago = ?, activa = ?, notas_fijas = ?, actualizado_en = CURRENT_TIMESTAMP
     WHERE id = ?`
  ).run(
    data.nombre !== undefined ? data.nombre.trim() : existing.nombre,
    data.cif !== undefined ? data.cif.trim().toUpperCase() : existing.cif,
    data.ccc !== undefined ? data.ccc.trim() : existing.ccc,
    data.telefono !== undefined ? data.telefono.trim() : existing.telefono || '',
    data.convenio_id !== undefined ? data.convenio_id : existing.convenio_id,
    data.trabajadora_id !== undefined ? data.trabajadora_id : existing.trabajadora_id,
    data.modalidad_pago !== undefined ? data.modalidad_pago : existing.modalidad_pago || 'sin_especificar',
    data.activa !== undefined ? (data.activa ? 1 : 0) : existing.activa,
    data.notas_fijas !== undefined ? data.notas_fijas.trim() : existing.notas_fijas,
    id
  );

  return getEmpresaById(id);
}

export function bulkUpdateEmpresas(
  ids: number[],
  patch: {
    trabajadora_id?: number | null;
    convenio_id?: number;
    modalidad_pago?: ModalidadPago;
    activa?: boolean;
  }
): number {
  if (ids.length === 0) return 0;
  const db = getDb();
  const sets: string[] = ['actualizado_en = CURRENT_TIMESTAMP'];
  const params: any[] = [];

  if (patch.trabajadora_id !== undefined) {
    sets.push('trabajadora_id = ?');
    params.push(patch.trabajadora_id);
  }
  if (patch.convenio_id !== undefined) {
    sets.push('convenio_id = ?');
    params.push(patch.convenio_id);
  }
  if (patch.modalidad_pago !== undefined) {
    sets.push('modalidad_pago = ?');
    params.push(patch.modalidad_pago);
  }
  if (patch.activa !== undefined) {
    sets.push('activa = ?');
    params.push(patch.activa ? 1 : 0);
  }

  const placeholders = ids.map(() => '?').join(',');
  const info = db
    .prepare(`UPDATE empresas SET ${sets.join(', ')} WHERE id IN (${placeholders})`)
    .run(...params, ...ids);
  return info.changes;
}

export function deleteEmpresa(id: number): void {
  const db = getDb();
  db.prepare('DELETE FROM empresas WHERE id = ?').run(id);
}

export interface ImportEmpresaRow {
  nombre: string;
  cif?: string;
  ccc?: string;
  telefono?: string;
  convenio: string;
  trabajadora?: string;
  modalidad_pago?: string;
  notas_fijas?: string;
}

function parseModalidadPago(raw?: string): ModalidadPago | null {
  if (!raw || !raw.trim()) return null;
  const norm = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  if (norm.includes('domicil')) return 'domiciliacion';
  if (norm.includes('electr') || norm.includes('cargo') || norm.includes('transfer')) return 'electronico';
  return null;
}

export function importEmpresasBulk(
  rows: ImportEmpresaRow[],
  options: { updateExistingByCifOrName?: boolean; createMissingConvenios?: boolean } = {}
): {
  created: number;
  updated: number;
  skipped: number;
  createdConvenios: string[];
  errors: string[];
} {
  const db = getDb();
  const { updateExistingByCifOrName = true, createMissingConvenios = true } = options;

  function stripAccents(str: string): string {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  const existingConvenios = db.prepare('SELECT id, nombre FROM convenios').all() as { id: number; nombre: string }[];
  const convByName = new Map<string, number>();
  for (const c of existingConvenios) {
    convByName.set(c.nombre.trim().toLowerCase(), c.id);
    convByName.set(stripAccents(c.nombre), c.id);
  }

  const existingUsers = db
    .prepare("SELECT id, username, display_name FROM users WHERE active = 1 AND LOWER(username) != 'oscar'")
    .all() as {
    id: number;
    username: string;
    display_name: string;
  }[];
  const userLookup = new Map<string, number>();
  for (const u of existingUsers) {
    userLookup.set(u.username.trim().toLowerCase(), u.id);
    userLookup.set(stripAccents(u.username), u.id);
    userLookup.set(u.display_name.trim().toLowerCase(), u.id);
    userLookup.set(stripAccents(u.display_name), u.id);
    const plainName = stripAccents(u.display_name.replace(/[^\p{L}\p{N}\s]/gu, '')).trim();
    if (plainName) userLookup.set(plainName, u.id);
  }
  const encarniId = userLookup.get('encarni');
  if (encarniId) userLookup.set('admin', encarniId);
  const beaId = userLookup.get('bea');
  if (beaId) userLookup.set('beatriz', beaId);

  const existingEmpresas = db
    .prepare('SELECT id, nombre, cif, ccc, telefono, trabajadora_id, modalidad_pago, notas_fijas FROM empresas')
    .all() as {
    id: number;
    nombre: string;
    cif: string;
    ccc: string;
    telefono: string;
    trabajadora_id: number | null;
    modalidad_pago: string;
    notas_fijas: string;
  }[];

  const empById = new Map<number, (typeof existingEmpresas)[number]>();
  const empByCif = new Map<string, number>();
  const empByName = new Map<string, number>();
  for (const e of existingEmpresas) {
    empById.set(e.id, e);
    if (e.cif && e.cif.trim()) empByCif.set(e.cif.trim().toUpperCase(), e.id);
    empByName.set(e.nombre.trim().toLowerCase(), e.id);
  }

  let created = 0;
  let updated = 0;
  let skipped = 0;
  const createdConvenios: string[] = [];
  const errors: string[] = [];

  const colors = ['#0284c7', '#7c3aed', '#059669', '#d97706', '#e11d48', '#0d9488', '#4f46e5'];

  const tx = db.transaction(() => {
    const insConv = db.prepare(
      'INSERT INTO convenios (nombre, codigo, descripcion, color, activo, orden) VALUES (?, ?, ?, ?, 1, ?)'
    );
    const insCtrl = db.prepare(
      'INSERT INTO convenio_controles (convenio_id, nombre, descripcion, orden, activo) VALUES (?, ?, ?, ?, 1)'
    );
    const insEmp = db.prepare(
      `INSERT INTO empresas (nombre, cif, ccc, telefono, convenio_id, trabajadora_id, modalidad_pago, activa, notas_fijas)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
    );
    const updEmp = db.prepare(
      `UPDATE empresas
       SET nombre = ?, cif = ?, ccc = ?, telefono = ?, convenio_id = ?, trabajadora_id = ?, modalidad_pago = ?, notas_fijas = ?, actualizado_en = CURRENT_TIMESTAMP
       WHERE id = ?`
    );

    rows.forEach((raw, idx) => {
      const lineNum = idx + 1;
      const nombre = (raw.nombre || '').trim();
      const cif = (raw.cif || '').trim().toUpperCase();
      const ccc = (raw.ccc || '').trim();
      const telefono = (raw.telefono || '').trim();
      const convName = (raw.convenio || '').trim();
      const trabName = (raw.trabajadora || '').trim();
      const notasFijas = (raw.notas_fijas || '').trim();
      const parsedPago = parseModalidadPago(raw.modalidad_pago);

      // Ignore completely blank rows
      if (!nombre && !cif && !ccc && !telefono && !convName && !trabName && !notasFijas) {
        return;
      }

      if (!nombre) {
        errors.push(`Fila ${lineNum}: falta el nombre de la empresa.`);
        skipped++;
        return;
      }
      if (!convName) {
        errors.push(`Fila ${lineNum} (${nombre}): falta el convenio.`);
        skipped++;
        return;
      }

      let convId = convByName.get(convName.toLowerCase()) || convByName.get(stripAccents(convName));
      if (!convId) {
        if (!createMissingConvenios) {
          errors.push(`Fila ${lineNum} (${nombre}): el convenio "${convName}" no existe.`);
          skipped++;
          return;
        }
        const color = colors[(convByName.size + 1) % colors.length];
        const resC = insConv.run(convName, '', 'Creado desde importación Excel', color, convByName.size + 1);
        convId = Number(resC.lastInsertRowid);
        convByName.set(convName.toLowerCase(), convId);
        convByName.set(stripAccents(convName), convId);
        createdConvenios.push(convName);

        const controlesList = getControlesForConvenio(convName);
        controlesList.forEach((sc, sIdx) => {
          insCtrl.run(convId, sc.nombre, sc.descripcion, sIdx + 1);
        });
      }

      let matchedTrabId: number | undefined;
      if (trabName) {
        matchedTrabId = userLookup.get(trabName.toLowerCase()) || userLookup.get(stripAccents(trabName));
        if (!matchedTrabId) {
          errors.push(`Fila ${lineNum} (${nombre}): trabajadora "${trabName}" no encontrada; se mantiene asignación previa o sin asignar.`);
        }
      }

      // Priority match: CIF first (definitive), then name only when no CIF is provided.
      // Previously the ternary always fell through to name lookup even when CIF was present,
      // which could cause the wrong record to be matched if names are similar.
      const existingId = (cif && empByCif.get(cif)) ||
        (!cif && empByName.get(nombre.toLowerCase())) ||
        undefined;

      if (existingId) {
        if (updateExistingByCifOrName) {
          const prev = empById.get(existingId)!;
          const nextCif = cif || prev.cif;
          const nextCcc = ccc || prev.ccc;
          const nextTel = telefono || prev.telefono || '';
          const nextTrab = matchedTrabId !== undefined ? matchedTrabId : prev.trabajadora_id;
          const nextPago = parsedPago || (prev.modalidad_pago as ModalidadPago) || 'sin_especificar';
          const nextNotas = notasFijas || prev.notas_fijas;

          updEmp.run(nombre, nextCif, nextCcc, nextTel, convId, nextTrab, nextPago, nextNotas, existingId);
          empById.set(existingId, {
            ...prev,
            nombre,
            cif: nextCif,
            ccc: nextCcc,
            telefono: nextTel,
            trabajadora_id: nextTrab,
            modalidad_pago: nextPago,
            notas_fijas: nextNotas,
          });
          if (nextCif) empByCif.set(nextCif, existingId);
          empByName.set(nombre.toLowerCase(), existingId);
          updated++;
        } else {
          skipped++;
        }
      } else {
        const finalPago = parsedPago || 'sin_especificar';
        const resE = insEmp.run(nombre, cif, ccc, telefono, convId, matchedTrabId ?? null, finalPago, notasFijas);
        const newId = Number(resE.lastInsertRowid);
        empById.set(newId, {
          id: newId,
          nombre,
          cif,
          ccc,
          telefono,
          trabajadora_id: matchedTrabId ?? null,
          modalidad_pago: finalPago,
          notas_fijas: notasFijas,
        });
        if (cif) empByCif.set(cif, newId);
        empByName.set(nombre.toLowerCase(), newId);
        created++;
      }
    });
  });

  tx();
  return { created, updated, skipped, createdConvenios, errors };
}

export function clearAllEmpresasAndLogs(userId: number, userDisplayName: string): void {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM control_mensual').run();
    db.prepare('DELETE FROM empresa_notas_mensuales').run();
    db.prepare('DELETE FROM periodos_cierre').run();
    db.prepare('DELETE FROM empresas').run();
    logAudit({
      accion: 'VACIAR_EMPRESAS',
      detalle: 'Limpieza total de empresas y registros mensuales',
      user_id: userId,
      user_nombre: userDisplayName,
    });
  });
  tx.immediate();
}

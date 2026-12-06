import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { hashPassword } from './password';
import { getSecret } from './auth-token';
import { CONVENIOS_CATALOG, CONTROLES_ESTANDAR, getControlesForConvenio } from './constants';
import type {
  AuditLogEntry,
  Convenio,
  ConvenioControl,
  ConvenioResumen,
  ControlEstado,
  DashboardMensualResponse,
  Empresa,
  EmpresaControlMensual,
  EstadoLiquidacion,
  ModalidadPago,
  TrabajadoraResumen,
} from './types';

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'seguros.sqlite');

const globalForDb = globalThis as unknown as { dbInstance: Database.Database | undefined };

export function getDb(): Database.Database {
  if (!globalForDb.dbInstance) {
    const dbDir = path.dirname(DB_PATH);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
      try { fs.chmodSync(dbDir, 0o700); } catch {}
    }
    const db = new Database(DB_PATH);
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ DB_PATH)) fs.chmodSync(/*turbopackIgnore: true*/ DB_PATH, 0o600);
    } catch {}
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    db.pragma('busy_timeout = 10000');
    db.pragma('synchronous = NORMAL');
    db.pragma('cache_size = -16000');
    db.pragma('wal_autocheckpoint = 1000');
    initTablesAndMigrations(db);
    seedInitialDataIfNeeded(db);

    try {
      if (fs.existsSync(`${DB_PATH}-wal`)) fs.chmodSync(`${DB_PATH}-wal`, 0o600);
      if (fs.existsSync(`${DB_PATH}-shm`)) fs.chmodSync(`${DB_PATH}-shm`, 0o600);
    } catch {}

    globalForDb.dbInstance = db;
  }
  return globalForDb.dbInstance;
}

// Global LRU-style statement cache to prevent re-parsing SQL on repeated queries
const statementCache = new Map<string, Database.Statement>();
export function getCachedStatement(db: Database.Database, sql: string): Database.Statement {
  let stmt = statementCache.get(sql);
  if (!stmt) {
    stmt = db.prepare(sql);
    statementCache.set(sql, stmt);
  }
  return stmt;
}

// Strongly-typed database row representations
export interface DbEmpresaDashboardRow {
  id: number;
  nombre: string;
  cif: string;
  ccc: string;
  telefono: string;
  convenio_id: number;
  trabajadora_id: number | null;
  modalidad_pago: ModalidadPago;
  notas_fijas: string;
  convenio_nombre: string;
  convenio_codigo: string;
  convenio_color: string;
  trabajadora_nombre: string | null;
  trabajadora_color: string | null;
}

export interface DbControlDashboardRow {
  id: number;
  convenio_id: number;
  nombre: string;
  descripcion: string;
  orden: number;
  activo: number;
}

export interface DbCheckDashboardRow {
  empresa_id: number;
  control_id: number;
  completado: number;
  completado_por: number | null;
  completado_por_nombre: string | null;
  completado_en: string | null;
}

export interface DbNotaDashboardRow {
  empresa_id: number;
  nota: string;
  sin_movimiento: number;
  actualizado_por: string | null;
  actualizado_en: string;
}

function tableHasColumn(db: Database.Database, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return cols.some((c) => c.name === column);
}

function initTablesAndMigrations(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL COLLATE NOCASE,
      display_name TEXT NOT NULL,
      role TEXT CHECK(role IN ('admin', 'trabajadora', 'lector')) NOT NULL DEFAULT 'trabajadora',
      color TEXT NOT NULL DEFAULT '#0284c7',
      active INTEGER NOT NULL DEFAULT 1,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      token_version INTEGER NOT NULL DEFAULT 1,
      creado_en TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);

    CREATE TABLE IF NOT EXISTS convenios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT UNIQUE NOT NULL COLLATE NOCASE,
      codigo TEXT NOT NULL DEFAULT '',
      descripcion TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#0284c7',
      activo INTEGER NOT NULL DEFAULT 1,
      orden INTEGER NOT NULL DEFAULT 0,
      creado_en TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS convenio_controles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      convenio_id INTEGER NOT NULL,
      nombre TEXT NOT NULL,
      descripcion TEXT NOT NULL DEFAULT '',
      orden INTEGER NOT NULL DEFAULT 0,
      activo INTEGER NOT NULL DEFAULT 1,
      creado_en TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(convenio_id) REFERENCES convenios(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_controles_convenio ON convenio_controles(convenio_id, orden);

    CREATE TABLE IF NOT EXISTS empresas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      cif TEXT NOT NULL DEFAULT '',
      ccc TEXT NOT NULL DEFAULT '',
      telefono TEXT NOT NULL DEFAULT '',
      convenio_id INTEGER NOT NULL,
      trabajadora_id INTEGER,
      modalidad_pago TEXT NOT NULL DEFAULT 'sin_especificar',
      activa INTEGER NOT NULL DEFAULT 1,
      notas_fijas TEXT NOT NULL DEFAULT '',
      creado_en TEXT DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(convenio_id) REFERENCES convenios(id) ON DELETE RESTRICT,
      FOREIGN KEY(trabajadora_id) REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_empresas_convenio ON empresas(convenio_id);
    CREATE INDEX IF NOT EXISTS idx_empresas_trabajadora ON empresas(trabajadora_id);
    CREATE INDEX IF NOT EXISTS idx_empresas_activa ON empresas(activa);
    CREATE INDEX IF NOT EXISTS idx_empresas_nombre ON empresas(nombre);
    CREATE INDEX IF NOT EXISTS idx_empresas_cif ON empresas(cif);
    CREATE INDEX IF NOT EXISTS idx_empresas_ccc ON empresas(ccc);

    CREATE TABLE IF NOT EXISTS control_mensual (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER NOT NULL,
      control_id INTEGER NOT NULL,
      anio INTEGER NOT NULL,
      mes INTEGER NOT NULL CHECK(mes >= 1 AND mes <= 12),
      completado INTEGER NOT NULL DEFAULT 0,
      completado_por INTEGER,
      completado_por_nombre TEXT,
      completado_en TEXT,
      FOREIGN KEY(empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
      FOREIGN KEY(control_id) REFERENCES convenio_controles(id) ON DELETE CASCADE,
      FOREIGN KEY(completado_por) REFERENCES users(id) ON DELETE SET NULL,
      UNIQUE(empresa_id, control_id, anio, mes)
    );
    CREATE INDEX IF NOT EXISTS idx_control_mensual_periodo ON control_mensual(anio, mes, empresa_id);
    CREATE INDEX IF NOT EXISTS idx_control_mensual_control ON control_mensual(control_id);

    CREATE TABLE IF NOT EXISTS empresa_notas_mensuales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER NOT NULL,
      anio INTEGER NOT NULL,
      mes INTEGER NOT NULL CHECK(mes >= 1 AND mes <= 12),
      nota TEXT NOT NULL DEFAULT '',
      sin_movimiento INTEGER NOT NULL DEFAULT 0,
      actualizado_por TEXT,
      actualizado_en TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
      UNIQUE(empresa_id, anio, mes)
    );
    CREATE INDEX IF NOT EXISTS idx_notas_mensuales_periodo ON empresa_notas_mensuales(anio, mes, empresa_id);

    CREATE TABLE IF NOT EXISTS periodos_cierre (
      anio INTEGER NOT NULL,
      mes INTEGER NOT NULL CHECK(mes >= 1 AND mes <= 12),
      cerrado_por INTEGER,
      cerrado_por_nombre TEXT,
      cerrado_en TEXT DEFAULT CURRENT_TIMESTAMP,
      snapshot_json TEXT NOT NULL,
      PRIMARY KEY(anio, mes)
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      anio INTEGER,
      mes INTEGER,
      empresa_id INTEGER,
      control_id INTEGER,
      accion TEXT NOT NULL,
      detalle TEXT NOT NULL DEFAULT '',
      user_id INTEGER,
      user_nombre TEXT NOT NULL DEFAULT '',
      creado_en TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_audit_log_fecha ON audit_log(creado_en DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_log_empresa ON audit_log(empresa_id);
  `);

  const userVersion = db.pragma('user_version', { simple: true }) as number;
  if (userVersion < 2) {
    if (!tableHasColumn(db, 'empresas', 'modalidad_pago')) {
      db.exec("ALTER TABLE empresas ADD COLUMN modalidad_pago TEXT NOT NULL DEFAULT 'sin_especificar'");
    }
    if (!tableHasColumn(db, 'empresa_notas_mensuales', 'sin_movimiento')) {
      db.exec('ALTER TABLE empresa_notas_mensuales ADD COLUMN sin_movimiento INTEGER NOT NULL DEFAULT 0');
    }
    db.pragma('user_version = 2');
  }

  if (userVersion < 3) {
    // 1. Rename existing demo convenios to their matching real ones so FKs in empresas remain intact
    const legacyRenames: [string, string, string, string, string][] = [
      ['Hostelería y Restauración', 'Hosteleria', 'CONV-HOST', 'Bares, cafeterías, restaurantes, hoteles y establecimientos hosteleros', '#ea580c'],
      ['Comercio General', 'Comercio de Malaga', 'CONV-COMMAL', 'Comercio general, tiendas minoristas y distribución de Málaga', '#059669'],
      ['Construcción y Metal', 'Construccion', 'CONV-CONST', 'Edificación, obras, reformas, albañilería y subcontratas', '#d97706'],
      ['Oficinas y Despachos', 'Oficinas y despachos', 'CONV-OFIC', 'Despachos profesionales, asesorías, consultorías y servicios de oficina', '#7c3aed'],
    ];

    for (const [oldName, newName, cod, desc, col] of legacyRenames) {
      db.prepare(`
        UPDATE convenios
        SET nombre = ?, codigo = ?, descripcion = ?, color = ?
        WHERE LOWER(TRIM(nombre)) = LOWER(?)
      `).run(newName, cod, desc, col, oldName);
    }

    const getConvByName = db.prepare('SELECT id FROM convenios WHERE LOWER(TRIM(nombre)) = LOWER(?)');
    const insertConv = db.prepare(`
      INSERT INTO convenios (nombre, codigo, descripcion, color, activo, orden)
      VALUES (?, ?, ?, ?, 1, ?)
    `);
    const updateConvOrder = db.prepare(`
      UPDATE convenios
      SET codigo = ?, descripcion = ?, color = ?, orden = ?, activo = 1
      WHERE id = ?
    `);

    for (let idx = 0; idx < CONVENIOS_CATALOG.length; idx++) {
      const c = CONVENIOS_CATALOG[idx];
      const orden = idx + 1;
      const existing = getConvByName.get(c.nombre) as { id: number } | undefined;
      let convId: number;

      if (existing) {
        convId = existing.id;
        updateConvOrder.run(c.codigo, c.descripcion, c.color, orden, convId);
      } else {
        const res = insertConv.run(c.nombre, c.codigo, c.descripcion, c.color, orden);
        convId = Number(res.lastInsertRowid);
      }

      // Ensure exactly the 3 standard controls (Liquidacion, Confirmacion, CRA) exist for this convenio
      const currentControls = db
        .prepare('SELECT id, orden, nombre FROM convenio_controles WHERE convenio_id = ? ORDER BY orden ASC, id ASC')
        .all(convId) as { id: number; orden: number; nombre: string }[];

      for (let cIdx = 0; cIdx < CONTROLES_ESTANDAR.length; cIdx++) {
        const sc = CONTROLES_ESTANDAR[cIdx];
        const targetOrden = cIdx + 1;
        if (cIdx < currentControls.length) {
          db.prepare(`
            UPDATE convenio_controles
            SET nombre = ?, descripcion = ?, orden = ?, activo = 1
            WHERE id = ?
          `).run(sc.nombre, sc.descripcion, targetOrden, currentControls[cIdx].id);
        } else {
          db.prepare(`
            INSERT INTO convenio_controles (convenio_id, nombre, descripcion, orden, activo)
            VALUES (?, ?, ?, ?, 1)
          `).run(convId, sc.nombre, sc.descripcion, targetOrden);
        }
      }

      // Clean up any extra legacy controls (> 3)
      if (currentControls.length > CONTROLES_ESTANDAR.length) {
        const excess = currentControls.slice(CONTROLES_ESTANDAR.length);
        const excessIds = excess.map((x) => x.id);
        const placeholders = excessIds.map(() => '?').join(',');
        db.prepare(`DELETE FROM control_mensual WHERE control_id IN (${placeholders})`).run(...excessIds);
        db.prepare(`DELETE FROM convenio_controles WHERE id IN (${placeholders})`).run(...excessIds);
      }
    }

    db.pragma('user_version = 3');
  }

  if (userVersion < 4) {
    // Migrate users to Encarni (admin), Maria, Andrea, Bea
    const userUpdates = [
      { oldUsername: 'admin', newUsername: 'encarni', newDisplayName: 'Encarni', role: 'admin', color: '#0f172a' },
      { oldUsername: 'laura', newUsername: 'maria', newDisplayName: 'María', role: 'trabajadora', color: '#0284c7' },
      { oldUsername: 'marta', newUsername: 'andrea', newDisplayName: 'Andrea', role: 'trabajadora', color: '#7c3aed' },
      { oldUsername: 'ana', newUsername: 'bea', newDisplayName: 'Bea', role: 'trabajadora', color: '#c2410c' },
    ];

    for (const u of userUpdates) {
      const existingNew = db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(u.newUsername) as { id: number } | undefined;
      const existingOld = db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(u.oldUsername) as { id: number } | undefined;

      if (!existingNew && existingOld) {
        db.prepare(`
          UPDATE users
          SET username = ?, display_name = ?, role = ?, color = ?, active = 1
          WHERE id = ?
        `).run(u.newUsername, u.newDisplayName, u.role, u.color, existingOld.id);
      } else if (existingNew) {
        db.prepare(`
          UPDATE users
          SET display_name = ?, role = ?, color = ?, active = 1
          WHERE id = ?
        `).run(u.newDisplayName, u.role, u.color, existingNew.id);
      } else {
        const { hash, salt } = hashPassword(u.role === 'admin' ? 'admin' : '1234');
        db.prepare(`
          INSERT INTO users (username, display_name, role, color, active, password_hash, password_salt, token_version)
          VALUES (?, ?, ?, ?, 1, ?, ?, 1)
        `).run(u.newUsername, u.newDisplayName, u.role, u.color, hash, salt);
      }
    }

    // Reassign any leftover demo user ('carmen') and clean up
    const carmenUser = db.prepare("SELECT id FROM users WHERE LOWER(username) = 'carmen'").get() as { id: number } | undefined;
    const encarniUser = db.prepare("SELECT id FROM users WHERE LOWER(username) = 'encarni'").get() as { id: number } | undefined;
    if (carmenUser && encarniUser) {
      db.prepare('UPDATE empresas SET trabajadora_id = ? WHERE trabajadora_id = ?').run(encarniUser.id, carmenUser.id);
      db.prepare('DELETE FROM users WHERE id = ?').run(carmenUser.id);
    }

    db.pragma('user_version = 4');
  }

  if (userVersion < 5) {
    // 1. Agricultura: Add "Jornadas reales" before "Liquidacion"
    const agri = db
      .prepare("SELECT id FROM convenios WHERE LOWER(TRIM(nombre)) LIKE '%agricultura%'")
      .get() as { id: number } | undefined;

    if (agri) {
      const existingJornadas = db
        .prepare("SELECT id FROM convenio_controles WHERE convenio_id = ? AND LOWER(TRIM(nombre)) = 'jornadas reales'")
        .get(agri.id);

      if (!existingJornadas) {
        db.prepare('UPDATE convenio_controles SET orden = orden + 1 WHERE convenio_id = ?').run(agri.id);
        db.prepare(`
          INSERT INTO convenio_controles (convenio_id, nombre, descripcion, orden, activo)
          VALUES (?, 'Jornadas reales', 'Declaración y comunicación de jornadas reales trabajadas', 1, 1)
        `).run(agri.id);
      }
    }

    // 2. Construcción: Add "Plan de Pensiones" before "Liquidacion"
    const constr = db
      .prepare("SELECT id FROM convenios WHERE LOWER(TRIM(nombre)) LIKE '%construccion%' OR LOWER(TRIM(nombre)) LIKE '%construcción%'")
      .get() as { id: number } | undefined;

    if (constr) {
      const existingPlan = db
        .prepare("SELECT id FROM convenio_controles WHERE convenio_id = ? AND LOWER(TRIM(nombre)) LIKE '%plan de pensiones%'")
        .get(constr.id);

      if (!existingPlan) {
        db.prepare('UPDATE convenio_controles SET orden = orden + 1 WHERE convenio_id = ?').run(constr.id);
        db.prepare(`
          INSERT INTO convenio_controles (convenio_id, nombre, descripcion, orden, activo)
          VALUES (?, 'Plan de Pensiones', 'Aportaciones y gestión del Plan de Pensiones de la Construcción', 1, 1)
        `).run(constr.id);
      }
    }

    db.pragma('user_version = 5');
  }

  if (userVersion < 6) {
    // 1. Create missing index on audit_log(empresa_id) for fast per-company audit queries
    db.exec(`CREATE INDEX IF NOT EXISTS idx_audit_log_empresa ON audit_log(empresa_id)`);

    // 2. Create a composite index on control_mensual for faster "all marks for a period" scans
    db.exec(`CREATE INDEX IF NOT EXISTS idx_control_mensual_completado ON control_mensual(anio, mes, completado)`);

    // 3. Fix typo in convenio names (display only — does not break any FK)
    db.prepare(`
      UPDATE convenios SET nombre = 'Peluquerías y Gimnasios'
      WHERE LOWER(TRIM(nombre)) = 'peluqerias y gimnasios'
    `).run();
    db.prepare(`
      UPDATE convenios SET nombre = 'Maquinaria Industrial de Sevilla'
      WHERE LOWER(TRIM(nombre)) = 'maquinaria industrial de sevilla'
    `).run();

    db.pragma('user_version = 6');
  }

  if (userVersion < 7) {
    if (!tableHasColumn(db, 'empresas', 'telefono')) {
      db.exec("ALTER TABLE empresas ADD COLUMN telefono TEXT NOT NULL DEFAULT ''");
    }
    db.exec("CREATE INDEX IF NOT EXISTS idx_empresas_telefono ON empresas(telefono)");

    // Clean emojis from user display names (Encarni, Bea)
    db.prepare("UPDATE users SET display_name = 'Encarni' WHERE LOWER(username) = 'encarni'").run();
    db.prepare("UPDATE users SET display_name = 'Bea' WHERE LOWER(username) = 'bea'").run();

    db.pragma('user_version = 7');
  }

  if (userVersion < 8) {
    // Elevate all 4 team members to admin for full mutual coverage
    db.prepare("UPDATE users SET role = 'admin' WHERE LOWER(username) IN ('encarni', 'maria', 'andrea', 'bea')").run();
    db.pragma('user_version = 8');
  }

  if (userVersion < 9) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE users_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL COLLATE NOCASE,
        display_name TEXT NOT NULL,
        role TEXT CHECK(role IN ('admin', 'trabajadora', 'lector')) NOT NULL DEFAULT 'trabajadora',
        color TEXT NOT NULL DEFAULT '#0284c7',
        active INTEGER NOT NULL DEFAULT 1,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        token_version INTEGER NOT NULL DEFAULT 1,
        creado_en TEXT DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO users_new (id, username, display_name, role, color, active, password_hash, password_salt, token_version, creado_en)
        SELECT id, username, display_name, role, color, active, password_hash, password_salt, token_version, creado_en FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
      CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
      PRAGMA foreign_keys = ON;
    `);

    db.pragma('user_version = 9');
  }

  if (userVersion < 10) {
    // Purge all demo companies, monthly checks, notes, snapshots and test audit logs
    db.exec(`
      DELETE FROM control_mensual;
      DELETE FROM empresa_notas_mensuales;
      DELETE FROM periodos_cierre;
      DELETE FROM audit_log;
      DELETE FROM empresas;
      DELETE FROM sqlite_sequence WHERE name IN ('empresas', 'control_mensual', 'empresa_notas_mensuales', 'audit_log');
    `);
    db.pragma('user_version = 10');
  }

  if (userVersion < 11) {
    db.pragma('user_version = 11');
  }

  if (userVersion < 12) {
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_empresas_ccc ON empresas(ccc);
    `);
    db.pragma('user_version = 12');
  }

  if (userVersion < 13) {
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_empresas_nombre_nocase ON empresas(nombre COLLATE NOCASE);
    `);
    db.pragma('user_version = 13');
  }
}

function seedInitialDataIfNeeded(db: Database.Database) {
  const tx = db.transaction(() => {
    const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
    if (userCount === 0) {
      const initialPassword =
        process.env.INITIAL_ADMIN_PASSWORD?.trim() || crypto.randomBytes(12).toString('base64url');
      const { hash, salt } = hashPassword(initialPassword);
      db.prepare(`
        INSERT INTO users (username, display_name, role, color, active, password_hash, password_salt, token_version)
        VALUES ('admin', 'Administrador', 'admin', '#0f172a', 1, ?, ?, 1)
      `).run(hash, salt);

      if (!process.env.INITIAL_ADMIN_PASSWORD?.trim()) {
        console.warn(`[INIT] Usuario inicial 'admin' creado con contraseña temporal: ${initialPassword}`);
      }
    }

    const alreadySeeded = db
      .prepare("SELECT value FROM settings WHERE key = 'initial_seed_done'")
      .get() as { value: string } | undefined;
    if (alreadySeeded?.value === '1') return;

    const convCount = (db.prepare('SELECT COUNT(*) as c FROM convenios').get() as { c: number }).c;
    if (convCount === 0) {
      const trabajadoras = db
        .prepare("SELECT id, display_name FROM users WHERE role = 'trabajadora' ORDER BY id ASC")
        .all() as { id: number; display_name: string }[];

      const insertConv = db.prepare(
        'INSERT INTO convenios (nombre, codigo, descripcion, color, activo, orden) VALUES (?, ?, ?, ?, 1, ?)'
      );
      const insertControl = db.prepare(
        'INSERT INTO convenio_controles (convenio_id, nombre, descripcion, orden, activo) VALUES (?, ?, ?, ?, 1)'
      );

      const convMap = new Map<string, { id: number; controles: number[] }>();

      CONVENIOS_CATALOG.forEach((c, idx) => {
        const res = insertConv.run(c.nombre, c.codigo, c.descripcion, c.color, idx + 1);
        const convId = Number(res.lastInsertRowid);
        const controlIds: number[] = [];
        const controlesList = getControlesForConvenio(c.nombre);
        controlesList.forEach((ctrl, cIdx) => {
          const cRes = insertControl.run(convId, ctrl.nombre, ctrl.descripcion, cIdx + 1);
          controlIds.push(Number(cRes.lastInsertRowid));
        });
        convMap.set(c.codigo, { id: convId, controles: controlIds });
      });
    }

    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('initial_seed_done', '1')").run();
  });

  tx.immediate();
}

export function getSetting(key: string, defaultValue = ''): string {
  const db = getDb();
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : defaultValue;
}

export function setSetting(key: string, value: string): void {
  const db = getDb();
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
}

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

// ==========================================
// CONVENIOS Y CONTROLES
// ==========================================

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

// ==========================================
// EMPRESAS
// ==========================================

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

// ==========================================
// CONTROL MENSUAL, SNAPSHOTS & DASHBOARD
// ==========================================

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

function rotateOldBackups(backupDir: string, maxKeep = 15): void {
  try {
    if (!fs.existsSync(backupDir)) return;
    const files = fs
      .readdirSync(backupDir)
      .filter((f) => f.startsWith('seguros_backup_') && (f.endsWith('.sqlite') || f.endsWith('.enc')))
      .map((f) => {
        const fullPath = path.join(backupDir, f);
        const stats = fs.statSync(fullPath);
        return { path: fullPath, mtime: stats.mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime);

    if (files.length > maxKeep) {
      const toDelete = files.slice(maxKeep);
      for (const item of toDelete) {
        try {
          fs.unlinkSync(item.path);
        } catch {}
      }
    }
  } catch (err) {
    console.error('Error al rotar copias de seguridad antiguas:', err);
  }
}

export async function createConsistentBackup(): Promise<string> {
  const db = getDb();
  const backupDir = path.join(path.dirname(DB_PATH), 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
    try { fs.chmodSync(backupDir, 0o700); } catch {}
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const targetPath = path.join(backupDir, `seguros_backup_${stamp}.sqlite`);
  await db.backup(targetPath);
  try { fs.chmodSync(targetPath, 0o600); } catch {}
  rotateOldBackups(backupDir, 15);
  return targetPath;
}

export async function createEncryptedBackup(): Promise<{ encPath: string; filename: string }> {
  const sqliteBackupPath = await createConsistentBackup();
  try {
    const rawData = fs.readFileSync(sqliteBackupPath);

    // Derivation of 256-bit key from AUTH_SECRET using PBKDF2 (100,000 iterations)
    const secret = getSecret();
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12); // Standard 96-bit IV for AES-GCM
    const key = crypto.pbkdf2Sync(secret, salt, 100000, 32, 'sha256');

    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(rawData), cipher.final()]);
    const tag = cipher.getAuthTag(); // 16 bytes

    // File structure:
    // MAGIC HEADER: "SEGUROS_ENC_V1\n" (15 bytes)
    // SALT: 16 bytes
    // IV: 12 bytes
    // AUTH TAG: 16 bytes
    // CIPHERTEXT: rest of payload
    const header = Buffer.from('SEGUROS_ENC_V1\n', 'utf8');
    const payload = Buffer.concat([header, salt, iv, tag, encrypted]);

    const encPath = `${sqliteBackupPath}.enc`;
    fs.writeFileSync(encPath, payload, { mode: 0o600 });
    try { fs.chmodSync(encPath, 0o600); } catch {}

    const filename = path.basename(encPath);
    rotateOldBackups(path.dirname(encPath), 15);
    return { encPath, filename };
  } finally {
    // Crucial: remove unencrypted temporary .sqlite snapshot from disk immediately
    try {
      if (fs.existsSync(sqliteBackupPath)) {
        fs.unlinkSync(sqliteBackupPath);
      }
    } catch (cleanupErr) {
      console.error('Error limpiando snapshot temporal sin cifrar:', cleanupErr);
    }
  }
}

export function decryptBackupBuffer(payload: Buffer, userSecret?: string): Buffer {
  const secret = userSecret || getSecret();
  const header = payload.subarray(0, 15).toString('utf8');
  if (header !== 'SEGUROS_ENC_V1\n') {
    throw new Error('Cabecera de backup cifrado no válida o versión no soportada');
  }
  const salt = payload.subarray(15, 31);
  const iv = payload.subarray(31, 43);
  const tag = payload.subarray(43, 59);
  const ciphertext = payload.subarray(59);

  const key = crypto.pbkdf2Sync(secret, salt, 100000, 32, 'sha256');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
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

export function getDbDiagnostics(): {
  sizeBytes: number;
  sizeFormatted: string;
  walSizeBytes: number;
  walSizeFormatted: string;
  integrity: string;
  totalEmpresas: number;
  totalMarcas: number;
  totalUsuarios: number;
  journalMode: string;
} {
  const db = getDb();
  let sizeBytes = 0;
  let walSizeBytes = 0;
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ DB_PATH)) {
      sizeBytes = fs.statSync(/*turbopackIgnore: true*/ DB_PATH).size;
    }
    const walPath = `${DB_PATH}-wal`;
    if (fs.existsSync(/*turbopackIgnore: true*/ walPath)) {
      walSizeBytes = fs.statSync(/*turbopackIgnore: true*/ walPath).size;
    }
  } catch {}

  const integrityRow = db.prepare('PRAGMA quick_check').get() as { quick_check?: string } | undefined;
  const integrity = integrityRow?.quick_check || 'ok';
  const journalMode = (db.prepare('PRAGMA journal_mode').get() as any)?.journal_mode || 'wal';

  const totalEmpresas = (db.prepare('SELECT COUNT(*) as c FROM empresas').get() as any)?.c || 0;
  const totalMarcas = (db.prepare('SELECT COUNT(*) as c FROM control_mensual').get() as any)?.c || 0;
  const totalUsuarios = (db.prepare('SELECT COUNT(*) as c FROM users WHERE active = 1').get() as any)?.c || 0;

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  return {
    sizeBytes,
    sizeFormatted: formatBytes(sizeBytes),
    walSizeBytes,
    walSizeFormatted: formatBytes(walSizeBytes),
    integrity,
    totalEmpresas,
    totalMarcas,
    totalUsuarios,
    journalMode,
  };
}

export function optimizeDatabase(userId: number, userDisplayName: string): { ok: boolean; message: string } {
  const db = getDb();
  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.exec('VACUUM');
    db.exec('ANALYZE');
    statementCache.clear();
    logAudit({
      accion: 'OPTIMIZAR_BD',
      detalle: 'Mantenimiento preventivo ejecutado: wal_checkpoint(TRUNCATE) + VACUUM + ANALYZE',
      user_id: userId,
      user_nombre: userDisplayName,
    });
    return { ok: true, message: 'Base de datos optimizada y desfragmentada con éxito.' };
  } catch (err: any) {
    console.error('Error al optimizar BD:', err);
    throw new Error(err?.message || 'Error al optimizar la base de datos');
  }
}

export async function restoreDatabaseFromFile(
  tempFilePath: string,
  userId: number,
  userDisplayName: string
): Promise<{ ok: boolean; message: string }> {
  // 1. Verify candidate database using temporary connection
  let tempDb: Database.Database | null = null;
  try {
    tempDb = new Database(tempFilePath, { readonly: true });
    const check = tempDb.prepare('PRAGMA quick_check').get() as any;
    const checkVal = Object.values(check || {})[0];
    if (checkVal !== 'ok') {
      throw new Error(`Integridad inválida en el archivo: ${checkVal}`);
    }
    // Verify essential tables exist
    const tables = tempDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[];
    const tableNames = new Set(tables.map((t) => t.name));
    const required = ['users', 'empresas', 'convenios', 'control_mensual'];
    for (const req of required) {
      if (!tableNames.has(req)) {
        throw new Error(`El archivo de respaldo no es válido (falta la tabla requerida: "${req}")`);
      }
    }
  } finally {
    if (tempDb) {
      try {
        tempDb.close();
      } catch {}
    }
  }

  // 2. Perform a safe backup of the current database before replacing
  await createConsistentBackup();

  // 3. Close the active database connection
  if (globalForDb.dbInstance) {
    try {
      statementCache.clear();
      globalForDb.dbInstance.pragma('wal_checkpoint(TRUNCATE)');
      globalForDb.dbInstance.close();
    } catch (err) {
      console.warn('Advertencia cerrando db anterior:', err);
    }
    globalForDb.dbInstance = undefined;
  }

  // 4. Overwrite main sqlite file atomically and clean up wal/shm
  fs.copyFileSync(tempFilePath, DB_PATH);
  try {
    if (fs.existsSync(`${DB_PATH}-wal`)) fs.unlinkSync(`${DB_PATH}-wal`);
  } catch {}
  try {
    if (fs.existsSync(`${DB_PATH}-shm`)) fs.unlinkSync(`${DB_PATH}-shm`);
  } catch {}
  try {
    fs.chmodSync(DB_PATH, 0o600);
  } catch {}

  // 5. Reinitialize the database connection
  getDb();

  // 6. Record audit log
  logAudit({
    accion: 'RESTAURAR_BD',
    detalle: 'Restauración completa de base de datos desde archivo .sqlite',
    user_id: userId,
    user_nombre: userDisplayName,
  });

  return { ok: true, message: 'Base de datos restaurada correctamente.' };
}

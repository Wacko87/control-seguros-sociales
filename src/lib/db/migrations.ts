import Database from 'better-sqlite3';
import crypto from 'crypto';
import { hashPassword } from '../password';
import { CONVENIOS_CATALOG, CONTROLES_ESTANDAR, getControlesForConvenio } from '../constants';

function tableHasColumn(db: Database.Database, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return cols.some((c) => c.name === column);
}

export function initTablesAndMigrations(db: Database.Database) {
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

  if (userVersion < 14) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 0,
        first_attempt_at INTEGER NOT NULL,
        blocked_until INTEGER NOT NULL DEFAULT 0
      );
    `);
    db.pragma('user_version = 14');
  }
}

export function seedInitialDataIfNeeded(db: Database.Database) {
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

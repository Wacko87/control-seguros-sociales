import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { initTablesAndMigrations, seedInitialDataIfNeeded } from './migrations';
import type { ModalidadPago } from '../types';

export const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'seguros.sqlite');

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

export function clearStatementCache(): void {
  statementCache.clear();
}

export function closeDbAndClearCache(): void {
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

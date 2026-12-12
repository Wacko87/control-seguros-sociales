import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { getSecret } from '../auth-token';
import { DB_PATH, getDb, clearStatementCache, closeDbAndClearCache } from './client';
import { logAudit } from './audit';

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
    clearStatementCache();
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
  closeDbAndClearCache();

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


import { NextRequest } from 'next/server';
import { getDb } from './db';
import { hashPassword, verifyPassword, needsPasswordRehash } from './password';
import { createSessionToken, verifySessionToken, AUTH_COOKIE_NAME } from './auth-token';
import type { AppUser, UserRole } from './types';

export {
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
  createSessionToken,
  verifySessionToken,
  AUTH_COOKIE_NAME,
};

export function getAllUsers(currentUsername?: string): AppUser[] {
  const db = getDb();
  const isOscar = currentUsername?.toLowerCase() === 'oscar';
  const filterClause = isOscar ? '' : "WHERE LOWER(u.username) != 'oscar'";
  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.role, u.color, u.active, u.token_version, u.creado_en,
              (SELECT COUNT(*) FROM empresas e WHERE e.trabajadora_id = u.id AND e.activa = 1) as empresas_count
       FROM users u
       ${filterClause}
       ORDER BY CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END, u.display_name COLLATE NOCASE ASC`
    )
    .all() as any[];

  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    display_name: r.display_name,
    role: r.role as UserRole,
    color: r.color || '#0284c7',
    active: r.active === 1,
    token_version: r.token_version,
    creado_en: r.creado_en,
    empresas_count: r.empresas_count || 0,
  }));
}

export function getPublicWorkers(): Pick<
  AppUser,
  'id' | 'username' | 'display_name' | 'role' | 'color' | 'active' | 'empresas_count'
>[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.role, u.color, u.active,
              (SELECT COUNT(*) FROM empresas e WHERE e.trabajadora_id = u.id AND e.activa = 1) as empresas_count
       FROM users u
       WHERE u.active = 1 AND LOWER(u.username) != 'oscar'
       ORDER BY CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END, u.display_name COLLATE NOCASE ASC`
    )
    .all() as any[];

  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    display_name: r.display_name,
    role: r.role as UserRole,
    color: r.color || '#0284c7',
    active: r.active === 1,
    empresas_count: r.empresas_count || 0,
  }));
}

export function getUserByUsername(
  username: string
): (AppUser & { password_hash: string; password_salt: string }) | null {
  const db = getDb();
  const clean = username.trim();
  const row = db
    .prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE')
    .get(clean) as any;

  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    role: row.role as UserRole,
    color: row.color || '#0284c7',
    active: row.active === 1,
    token_version: row.token_version,
    creado_en: row.creado_en,
    password_hash: row.password_hash,
    password_salt: row.password_salt,
  };
}

export function upgradeUserPasswordHashIfNeeded(userId: number, plainPassword: string, storedHash: string): void {
  if (!needsPasswordRehash(storedHash)) return;
  const db = getDb();
  const { hash, salt } = hashPassword(plainPassword);
  db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?').run(hash, salt, userId);
}

export function getUserById(id: number): AppUser | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.role, u.color, u.active, u.token_version, u.creado_en,
              (SELECT COUNT(*) FROM empresas e WHERE e.trabajadora_id = u.id AND e.activa = 1) as empresas_count
       FROM users u WHERE u.id = ?`
    )
    .get(id) as any;
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    role: row.role as UserRole,
    color: row.color || '#0284c7',
    active: row.active === 1,
    token_version: row.token_version,
    creado_en: row.creado_en,
    empresas_count: row.empresas_count || 0,
  };
}

export function createUser(data: {
  username: string;
  display_name: string;
  password: string;
  role: UserRole;
  color?: string;
}): AppUser {
  const db = getDb();
  const { hash, salt } = hashPassword(data.password);
  const res = db
    .prepare(
      `INSERT INTO users (username, display_name, role, color, active, password_hash, password_salt, token_version)
       VALUES (?, ?, ?, ?, 1, ?, ?, 1)`
    )
    .run(
      data.username.trim().toLowerCase(),
      data.display_name.trim(),
      data.role,
      data.color || '#0284c7',
      hash,
      salt
    );
  return getUserById(Number(res.lastInsertRowid))!;
}

export function updateUser(
  id: number,
  data: {
    username?: string;
    display_name?: string;
    role?: UserRole;
    color?: string;
    active?: boolean;
    password?: string;
  }
): { user: AppUser | null; error?: string } {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
  if (!existing) return { user: null, error: 'Usuario no encontrado' };

  const nextRole: UserRole = data.role !== undefined ? data.role : (existing.role as UserRole);
  const nextActive: boolean = data.active !== undefined ? data.active : existing.active === 1;

  // Prevent locking out the last active admin
  if (existing.role === 'admin' && existing.active === 1 && (nextRole !== 'admin' || !nextActive)) {
    const adminCount = (
      db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin' AND active = 1").get() as { c: number }
    ).c;
    if (adminCount <= 1) {
      return {
        user: null,
        error: 'No puedes desactivar ni quitar permisos al único Administrador activo.',
      };
    }
  }

  let hash = existing.password_hash;
  let salt = existing.password_salt;
  let tokenVersion = existing.token_version;

  if (data.password && data.password.trim().length > 0) {
    const hashed = hashPassword(data.password.trim());
    hash = hashed.hash;
    salt = hashed.salt;
    tokenVersion += 1;
  }

  if (
    (data.active !== undefined && !nextActive && existing.active === 1) ||
    (data.role !== undefined && data.role !== existing.role) ||
    (data.username !== undefined && data.username.trim().toLowerCase() !== existing.username.toLowerCase())
  ) {
    tokenVersion += 1;
  }

  db.prepare(
    `UPDATE users
     SET username = ?, display_name = ?, role = ?, color = ?, active = ?, password_hash = ?, password_salt = ?, token_version = ?
     WHERE id = ?`
  ).run(
    data.username !== undefined ? data.username.trim().toLowerCase() : existing.username,
    data.display_name !== undefined ? data.display_name.trim() : existing.display_name,
    nextRole,
    data.color !== undefined ? data.color : existing.color,
    nextActive ? 1 : 0,
    hash,
    salt,
    tokenVersion,
    id
  );

  return { user: getUserById(id) };
}

export function bumpUserTokenVersion(id: number): void {
  const db = getDb();
  db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(id);
}

export function deleteUser(id: number): { ok: boolean; error?: string } {
  const db = getDb();
  const existing = db.prepare('SELECT id, role, active FROM users WHERE id = ?').get(id) as
    | { id: number; role: string; active: number }
    | undefined;
  if (!existing) return { ok: false, error: 'Usuario no encontrado' };

  if (existing.role === 'admin' && existing.active === 1) {
    const adminCount = (
      db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin' AND active = 1").get() as { c: number }
    ).c;
    if (adminCount <= 1) {
      return { ok: false, error: 'No puedes eliminar el único usuario Administrador activo.' };
    }
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  return { ok: true };
}

export async function verifyTokenToUser(token?: string | null): Promise<AppUser | null> {
  if (!token) return null;
  const check = await verifySessionToken(token);
  if (!check.valid || !check.payload?.u) return null;

  const user = getUserByUsername(check.payload.u);
  if (!user || !user.active) return null;
  if (check.payload.v !== user.token_version) return null;

  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    role: user.role,
    color: user.color,
    active: user.active,
    token_version: user.token_version,
    creado_en: user.creado_en,
  };
}

export async function getSessionUser(request: NextRequest): Promise<AppUser | null> {
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  return verifyTokenToUser(token);
}

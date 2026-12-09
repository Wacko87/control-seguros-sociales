import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { getSessionUser } from '@/lib/auth';
import {
  createConsistentBackup,
  createEncryptedBackup,
  getEmpresaById,
  getRecentAuditLogs,
  getEmpresaAuditLogs,
  getDbDiagnostics,
  optimizeDatabase,
  restoreDatabaseFromFile,
} from '@/lib/db';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  const action = req.nextUrl.searchParams.get('action');

  // Authenticated users can view history for a specific empresa; trabajadoras only for their own portfolio
  if (action === 'empresa') {
    const empresaId = Number(req.nextUrl.searchParams.get('empresaId'));
    if (!empresaId || isNaN(empresaId)) {
      return NextResponse.json({ success: false, error: 'ID de empresa inválido' }, { status: 400 });
    }
    if (user.role === 'trabajadora') {
      const emp = getEmpresaById(empresaId);
      if (!emp || emp.trabajadora_id !== user.id) {
        return NextResponse.json(
          { success: false, error: 'Solo puedes consultar el historial de empresas de tu cartera.' },
          { status: 403 }
        );
      }
    }
    const limit = Math.min(100, Math.max(5, Number(req.nextUrl.searchParams.get('limit')) || 30));
    const logs = getEmpresaAuditLogs(empresaId, limit);
    return NextResponse.json({ success: true, logs });
  }

  // Operaciones a nivel de sistema (auditoría general, diagnósticos, backup) restringidas exclusivamente a Oscar
  const isOscar = user.username.toLowerCase() === 'oscar';
  if (!isOscar) {
    return NextResponse.json(
      { success: false, error: 'Acceso restringido: únicamente Oscar tiene autorización para consultar auditoría, diagnósticos y copias de seguridad.' },
      { status: 403 }
    );
  }

  // Diagnostics check
  if (action === 'diagnostics') {
    const diagnostics = getDbDiagnostics();
    return NextResponse.json({ success: true, diagnostics });
  }

  // Backup generation is restricted to POST to prevent cross-site GET CSRF
  if (action === 'backup' || action === 'backup_encrypted') {
    return NextResponse.json(
      { success: false, error: 'Usa el método POST para generar copias de seguridad.' },
      { status: 405, headers: { Allow: 'POST' } }
    );
  }

  const limit = Math.min(200, Math.max(10, Number(req.nextUrl.searchParams.get('limit')) || 50));
  const logs = getRecentAuditLogs(limit);
  return NextResponse.json({ success: true, logs });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  // Operaciones de mantenimiento, optimización y restauración restringidas exclusivamente a Oscar
  const isOscar = user.username.toLowerCase() === 'oscar';
  if (!isOscar) {
    return NextResponse.json(
      { success: false, error: 'Acceso restringido: únicamente Oscar tiene autorización para realizar operaciones de mantenimiento y restauración.' },
      { status: 403 }
    );
  }

  const action = req.nextUrl.searchParams.get('action');

  // Backup generation & download (POST-only to prevent GET CSRF)
  const isEncrypted =
    req.nextUrl.searchParams.get('encrypted') === '1' || req.nextUrl.searchParams.get('encrypted') === 'true';

  if (action === 'backup' || action === 'backup_encrypted') {
    if (isEncrypted || action === 'backup_encrypted') {
      const { encPath, filename } = await createEncryptedBackup();
      const fileBuf = fs.readFileSync(encPath);
      return new NextResponse(fileBuf, {
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'X-Backup-Encryption': 'AES-256-GCM',
        },
      });
    }

    const backupPath = await createConsistentBackup();
    const fileBuf = fs.readFileSync(backupPath);
    const filename = backupPath.split('/').pop() || 'seguros_backup.sqlite';
    return new NextResponse(fileBuf, {
      headers: {
        'Content-Type': 'application/x-sqlite3',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  }

  // Database optimization (VACUUM + WAL truncate)
  if (action === 'optimize') {
    try {
      const result = optimizeDatabase(user.id, user.display_name);
      return NextResponse.json({ success: true, message: result.message });
    } catch (err: any) {
      console.error('Error al optimizar BD:', err);
      return NextResponse.json({ success: false, error: 'Error al optimizar la base de datos.' }, { status: 500 });
    }
  }

  // Database restore from uploaded .sqlite file
  if (action === 'restore') {
    try {
      const MAX_RESTORE_BYTES = 50 * 1024 * 1024;
      const contentLength = Number(req.headers.get('content-length') || '0');
      if (Number.isFinite(contentLength) && contentLength > MAX_RESTORE_BYTES + 2 * 1024 * 1024) {
        return NextResponse.json(
          { success: false, error: 'El archivo de respaldo supera el límite máximo permitido (50 MB).' },
          { status: 413 }
        );
      }

      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ success: false, error: 'No se ha adjuntado ningún archivo.' }, { status: 400 });
      }

      // Check file extension
      const fileName = file.name || '';
      if (!fileName.toLowerCase().endsWith('.sqlite') && !fileName.toLowerCase().endsWith('.db')) {
        return NextResponse.json(
          { success: false, error: 'El archivo debe ser una base de datos SQLite (.sqlite o .db)' },
          { status: 400 }
        );
      }

      // Limit upload size to 50 MB to prevent memory exhaustion
      if (file.size > MAX_RESTORE_BYTES) {
        return NextResponse.json(
          { success: false, error: 'El archivo de respaldo supera el límite máximo permitido (50 MB).' },
          { status: 413 }
        );
      }

      // Verify SQLite magic bytes ("SQLite format 3\0") before writing to temp disk
      const bytes = await file.arrayBuffer();
      const buf = Buffer.from(bytes);
      const sqliteMagic = Buffer.from('SQLite format 3\0', 'ascii');
      if (buf.length < 100 || !buf.subarray(0, 16).equals(sqliteMagic)) {
        return NextResponse.json(
          { success: false, error: 'El archivo no tiene una cabecera SQLite válida.' },
          { status: 400 }
        );
      }

      // Save buffer to temporary location
      const tempPath = path.join(os.tmpdir(), `restore_${Date.now()}_${Math.random().toString(36).slice(2)}.sqlite`);
      fs.writeFileSync(tempPath, buf);

      try {
        const result = await restoreDatabaseFromFile(tempPath, user.id, user.display_name);
        return NextResponse.json({ success: true, message: result.message });
      } finally {
        try {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        } catch {}
      }
    } catch (err: any) {
      console.error('Error al restaurar base de datos:', err);
      return NextResponse.json(
        { success: false, error: 'Error durante la restauración de la base de datos.' },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ success: false, error: 'Acción no válida' }, { status: 400 });
}

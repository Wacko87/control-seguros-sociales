'use client';

import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useToast } from '@/components/AppProviders';
import { ConfirmModal, Modal } from '@/components/Modal';
import { api, ApiError, type DbDiagnostics } from '@/lib/api-client';
import type { AuditLogEntry } from '@/lib/types';

interface AdminMaintenancePanelProps {
  auditLogs: AuditLogEntry[];
  dbDiagnostics: (DbDiagnostics & { sizeFormatted?: string }) | null;
  loadingDiagnostics: boolean;
  onRefreshDiagnostics: () => Promise<void>;
  onReloadAll: () => Promise<void>;
}

export function AdminMaintenancePanel({
  auditLogs,
  dbDiagnostics,
  loadingDiagnostics,
  onRefreshDiagnostics,
  onReloadAll,
}: AdminMaintenancePanelProps) {
  const toast = useToast();

  const [optimizingDb, setOptimizingDb] = useState(false);
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoringDb, setRestoringDb] = useState(false);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingDemo, setClearingDemo] = useState(false);

  const handleDownloadBackup = async (encrypted: boolean) => {
    try {
      const { blob, contentDisposition } = await api.audit.downloadBackup(encrypted);
      const match = (contentDisposition || '').match(/filename="([^"]+)"/);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = match?.[1] || (encrypted ? 'seguros_backup.sqlite.enc' : 'seguros_backup.sqlite');
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo descargar el backup.');
    }
  };

  const handleOptimizeDb = async () => {
    setOptimizingDb(true);
    try {
      const data = await api.audit.optimize();
      toast.success(data.message || 'Base de datos optimizada correctamente.');
      await onRefreshDiagnostics();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Error de conexión al optimizar base de datos.'
      );
    } finally {
      setOptimizingDb(false);
    }
  };

  const handleRestoreDb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreFile) {
      toast.error('Por favor, selecciona un archivo .sqlite de respaldo.');
      return;
    }
    setRestoringDb(true);
    try {
      const fd = new FormData();
      fd.append('file', restoreFile);
      await api.audit.restoreBackup(fd);
      toast.success('¡Base de datos restaurada correctamente! Reiniciando vista...');
      setRestoreModalOpen(false);
      setRestoreFile(null);
      setTimeout(() => {
        window.location.reload();
      }, 1200);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Error de red al subir la copia de seguridad.'
      );
    } finally {
      setRestoringDb(false);
    }
  };

  const handleClearEmpresas = async () => {
    setClearingDemo(true);
    try {
      await api.empresas.clearAll();
      setConfirmClearOpen(false);
      toast.success(
        'Se ha creado un backup automático y se han vaciado las empresas. Ya puedes importar tu Excel.'
      );
      await onReloadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error al vaciar empresas.');
    } finally {
      setClearingDemo(false);
    }
  };

  return (
    <>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600 shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Copia de Seguridad y Restauración (SQLite)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Descarga un snapshot íntegro consolidando el WAL activo, o restaura un backup previo con verificación automática de integridad.
            </p>
          </div>
        </div>
        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleDownloadBackup(false)}
            className="px-3 py-2 rounded-xl text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-center transition-colors cursor-pointer"
            title="Snapshot nativo SQLite listo para inspección directa o restauración"
          >
            Descargar .sqlite
          </button>
          <button
            type="button"
            onClick={() => handleDownloadBackup(true)}
            className="px-3 py-2 rounded-xl text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-center flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Snapshot cifrado con AES-256-GCM y clave derivada de AUTH_SECRET (100k PBKDF2) para almacenamiento externo seguro"
          >
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            Descargar Cifrado (.enc)
          </button>
          <button
            type="button"
            onClick={() => setRestoreModalOpen(true)}
            className="px-3 py-2 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-center flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Subir y restaurar un archivo de respaldo .sqlite con verificación de integridad"
          >
            <Upload className="w-3.5 h-3.5 text-indigo-600" />
            Restaurar Backup
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-violet-50 text-violet-600 shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                Salud y Mantenimiento de la Base de Datos
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  {dbDiagnostics?.integrity === 'ok' ? 'Integridad 100% OK' : 'Comprobando...'}
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Monitor en tiempo real del motor SQLite (WAL mode) con optimización de índices y limpieza de espacio en disco en caliente.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshDiagnostics}
              disabled={loadingDiagnostics}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
              title="Actualizar diagnóstico de la base de datos"
            >
              <RefreshCw className={`w-4 h-4 ${loadingDiagnostics ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleOptimizeDb}
              disabled={optimizingDb}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 transition-colors shadow-sm cursor-pointer disabled:opacity-60"
              title="Ejecuta wal_checkpoint(TRUNCATE), VACUUM y ANALYZE para compactar y acelerar consultas"
            >
              <Sparkles className={`w-3.5 h-3.5 text-amber-400 ${optimizingDb ? 'animate-spin' : ''}`} />
              {optimizingDb ? 'Optimizando...' : 'Optimizar BD (VACUUM)'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Tamaño Base de Datos
            </span>
            <span className="text-sm font-extrabold text-slate-800 font-mono mt-0.5 block">
              {dbDiagnostics?.sizeFormatted || dbDiagnostics?.dbSizeFormatted || '—'}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Registro WAL Activo
            </span>
            <span className="text-sm font-extrabold text-slate-800 font-mono mt-0.5 block">
              {dbDiagnostics?.walSizeFormatted || '—'}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Empresas / Marcas
            </span>
            <span className="text-sm font-extrabold text-slate-800 font-mono mt-0.5 block">
              {dbDiagnostics
                ? `${dbDiagnostics.totalEmpresas} / ${dbDiagnostics.totalMarcas}`
                : '—'}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Modo Journal / Usuarios
            </span>
            <span className="text-sm font-extrabold text-slate-800 font-mono mt-0.5 block">
              {dbDiagnostics
                ? `${dbDiagnostics.journalMode.toUpperCase()} · ${dbDiagnostics.totalUsuarios} usr`
                : '—'}
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center gap-2.5">
          <History className="w-5 h-5 text-slate-600" />
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Registro de Actividad Reciente
            </h2>
            <p className="text-xs text-slate-500">
              Trazabilidad de marcas, desmarcaciones, cierres de mes y cambios masivos
            </p>
          </div>
        </div>
        {auditLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Todavía no hay eventos registrados en auditoría.
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono font-bold text-[10px]">
                    {log.accion}
                  </span>
                  <span className="font-bold text-slate-800">{log.user_nombre}</span>
                  {log.empresa_nombre && (
                    <span className="text-sky-700 font-semibold">{log.empresa_nombre}</span>
                  )}
                  <span className="text-slate-500">{log.detalle}</span>
                </div>
                <span className="text-slate-400 font-mono text-[11px] shrink-0">
                  {log.anio && log.mes
                    ? `${String(log.mes).padStart(2, '0')}/${log.anio} · `
                    : ''}
                  {new Date(log.creado_en + 'Z').toLocaleString('es-ES', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-rose-200 shadow-sm p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Vaciar Empresas y Datos de Demostración
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Genera primero una copia de seguridad y vacía todas las empresas actuales antes de importar tu listado real.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setConfirmClearOpen(true)}
          className="px-4 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 shrink-0 cursor-pointer"
        >
          Vaciar Empresas
        </button>
      </div>

      <Modal
        open={restoreModalOpen}
        onClose={() => !restoringDb && setRestoreModalOpen(false)}
        title="Restaurar Copia de Seguridad (.sqlite)"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleRestoreDb} className="p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-800 space-y-1">
              <p className="font-bold">Acción crítica de administración</p>
              <p>
                El archivo subido reemplazará el estado actual. El sistema comprobará primero la integridad (PRAGMA quick_check) y creará automáticamente una copia de seguridad previa antes de aplicar los cambios.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Seleccionar archivo de base de datos (.sqlite) *
            </label>
            <input
              type="file"
              accept=".sqlite,.db"
              required
              disabled={restoringDb}
              onChange={(e) => setRestoreFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer border border-slate-200 rounded-xl p-1.5"
            />
            {restoreFile && (
              <p className="text-[11px] text-slate-500 font-mono mt-1">
                Fichero: {restoreFile.name} ({(restoreFile.size / 1024).toFixed(1)} KB)
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={restoringDb}
              onClick={() => setRestoreModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={restoringDb || !restoreFile}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer disabled:opacity-50 shadow-sm"
            >
              <Upload className="w-3.5 h-3.5" />
              {restoringDb ? 'Verificando y restaurando...' : 'Restaurar y Reiniciar'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={handleClearEmpresas}
        loading={clearingDemo}
        title="Vaciar todas las empresas"
        message="Esta acción eliminará todas las empresas, notas y marcas mensuales actuales (tras guardar un backup automático en el servidor). Tus perfiles y convenios se conservarán."
        confirmLabel="Vaciar Empresas"
        requireText="VACIAR"
      />
    </>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, UploadCloud } from 'lucide-react';
import { useToast } from '@/components/AppProviders';
import { Modal } from '@/components/Modal';
import { api, ApiError, type ImportEmpresasResult } from '@/lib/api-client';

interface EmpresasImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => Promise<void> | void;
}

export function EmpresasImportModal({ open, onClose, onImported }: EmpresasImportModalProps) {
  const toast = useToast();

  const [importFile, setImportFile] = useState<File | null>(null);
  const [updateExisting, setUpdateExisting] = useState(true);
  const [createConvenios, setCreateConvenios] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportEmpresasResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setImportFile(null);
      setImportResult(null);
      setImportError(null);
    }
  }, [open]);

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;
    setImporting(true);
    setImportError(null);
    setImportResult(null);

    try {
      const fd = new FormData();
      fd.append('file', importFile);
      fd.append('updateExisting', String(updateExisting));
      fd.append('createConvenios', String(createConvenios));

      const json = await api.empresas.importFile(fd);
      setImportResult({
        created: json.created,
        updated: json.updated,
        skipped: json.skipped,
        createdConvenios: json.createdConvenios || [],
        errors: json.errors || [],
      });
      toast.success(`Importación completada: ${json.created} creadas, ${json.updated} actualizadas.`);
      await onImported();
    } catch (err) {
      setImportError(err instanceof ApiError ? err.message : 'Error de conexión al subir el archivo.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Importación Masiva desde Excel / CSV"
      subtitle="Carga hasta 2.500 empresas (máx. 5 MB) preservando ceros iniciales en CCC"
      maxWidthClass="max-w-xl"
      icon={
        <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
          <FileSpreadsheet className="w-5 h-5" />
        </div>
      }
    >
      <form onSubmit={handleImportSubmit} className="p-6 space-y-4">
        <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-sky-900">
            <p className="font-bold">Columnas recomendadas:</p>
            <p className="text-sky-700 mt-0.5">
              <code>Nombre</code>, <code>CIF</code>, <code>CCC</code>, <code>Convenio</code>,{' '}
              <code>Trabajadora</code>, <code>Modalidad_Pago</code>, <code>Notas</code>
            </p>
          </div>
          <a
            href="/api/empresas/import"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-sky-700 border border-sky-300 hover:bg-sky-100 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Descargar Plantilla
          </a>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Archivo Excel (.xlsx, .xls) o CSV
          </label>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            required
            onChange={(e) => setImportFile(e.target.files?.[0] || null)}
            className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 border border-slate-300 rounded-xl p-2 cursor-pointer"
          />
        </div>

        <div className="space-y-2 pt-1">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={updateExisting}
              onChange={(e) => setUpdateExisting(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Actualizar existentes si coincide CIF o Nombre (sin borrar campos si vienen vacíos)
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={createConvenios}
              onChange={(e) => setCreateConvenios(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Crear automáticamente convenios nuevos si no existen aún
          </label>
        </div>

        {importError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {importError}
          </div>
        )}

        {importResult && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-emerald-800">
              <CheckCircle2 className="w-4 h-4" />
              Importación completada
            </div>
            <p>
              Creadas: <strong>{importResult.created}</strong> &bull; Actualizadas:{' '}
              <strong>{importResult.updated}</strong> &bull; Omitidas:{' '}
              <strong>{importResult.skipped}</strong>
            </p>
            {importResult.createdConvenios.length > 0 && (
              <p>
                Convenios creados automáticamente:{' '}
                <strong>{importResult.createdConvenios.join(', ')}</strong>
              </p>
            )}
            {importResult.errors.length > 0 && (
              <div className="mt-2 pt-2 border-t border-emerald-200 text-rose-700 space-y-1">
                <p className="font-bold">
                  Avisos/errores ({importResult.errors.length}, mostrando primeros 15):
                </p>
                <div className="max-h-28 overflow-y-auto space-y-0.5">
                  {importResult.errors.slice(0, 15).map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="submit"
            disabled={importing || !importFile}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            {importing ? 'Importando...' : 'Importar Empresas'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

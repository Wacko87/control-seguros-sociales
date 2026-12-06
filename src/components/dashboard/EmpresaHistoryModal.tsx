'use client';

import React, { useEffect, useState } from 'react';
import { History, Clock, User, Calendar, RefreshCw } from 'lucide-react';
import { Modal } from '@/components/Modal';
import type { Empresa, AuditLogEntry } from '@/lib/types';

interface EmpresaHistoryModalProps {
  empresa: { id: number; nombre: string; cif?: string } | null;
  open: boolean;
  onClose: () => void;
}

export function EmpresaHistoryModal({
  empresa,
  open,
  onClose,
}: EmpresaHistoryModalProps) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !empresa) return;

    let isMounted = true;
    setLoading(true);

    fetch(`/api/audit?action=empresa&empresaId=${empresa.id}&limit=50`)
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && data?.success && Array.isArray(data.logs)) {
          setLogs(data.logs);
        }
      })
      .catch(() => {
        if (isMounted) setLogs([]);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [open, empresa]);

  if (!empresa) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={empresa.nombre}
      subtitle={`Historial de cambios y auditoría · CIF: ${empresa.cif || '—'}`}
      icon={
        <div className="p-2 rounded-xl bg-sky-50 text-sky-600 shrink-0">
          <History className="w-5 h-5" />
        </div>
      }
      maxWidthClass="max-w-2xl"
    >
      <div className="p-6">
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin text-sky-500" />
            <p className="text-xs font-semibold">Cargando eventos de auditoría...</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="py-12 text-center text-slate-400 space-y-1">
            <Clock className="w-8 h-8 mx-auto text-slate-300 stroke-1 mb-2" />
            <p className="text-sm font-bold text-slate-700">Sin cambios registrados</p>
            <p className="text-xs text-slate-500">
              Todavía no se han registrado eventos recientes para esta empresa.
            </p>
          </div>
        ) : (
          <div className="relative pl-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200 space-y-6">
            {logs.map((log) => {
              const dateStr = new Date(log.creado_en + 'Z').toLocaleString('es-ES', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div key={log.id} className="relative group">
                  <span className="absolute -left-6 top-1.5 w-2.5 h-2.5 rounded-full bg-white border-2 border-sky-500 group-hover:scale-125 transition-transform" />
                  
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-3.5 hover:bg-white hover:border-slate-200 hover:shadow-xs transition-all">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-white text-slate-700 border border-slate-200">
                          {log.accion}
                        </span>
                        <span className="font-bold text-slate-900 inline-flex items-center gap-1">
                          <User className="w-3 h-3 text-slate-400" />
                          {log.user_nombre}
                        </span>
                        {log.mes && log.anio && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 bg-sky-50 px-2 py-0.2 rounded">
                            <Calendar className="w-3 h-3 text-sky-500" />
                            {String(log.mes).padStart(2, '0')}/{log.anio}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {dateStr}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 mt-2 font-medium">
                      {log.detalle}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </Modal>
  );
}

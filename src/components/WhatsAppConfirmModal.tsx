'use client';

import React from 'react';
import { MessageCircle, AlertCircle, ShieldCheck } from 'lucide-react';
import { Modal } from './Modal';
import { MESES } from '@/lib/constants';

export interface WhatsAppConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  convenioNombre: string;
  convenioColor?: string;
  mode: 'cambio_convenio' | 'jornadas_reales';
  periodo?: { anio: number; mes: number };
  pendingCount?: number;
  totalCount?: number;
}

export function WhatsAppConfirmModal({
  open,
  onClose,
  onConfirm,
  convenioNombre,
  convenioColor = '#0284c7',
  mode,
  periodo,
  pendingCount,
  totalCount,
}: WhatsAppConfirmModalProps) {
  const anio = periodo?.anio || new Date().getFullYear();
  const mesNumero = periodo?.mes || new Date().getMonth() + 1;
  const mesNombre = MESES[mesNumero - 1] || 'este mes';

  const isJornadas = mode === 'jornadas_reales';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isJornadas ? 'Confirmar Solicitud de Jornadas Reales' : 'Confirmar Envío de Cambio de Convenio'}
      subtitle="Verificación de seguridad previa al envío por WhatsApp"
      maxWidthClass="max-w-md"
      icon={
        <div
          className={`p-2 rounded-xl shrink-0 ${
            isJornadas ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
          }`}
        >
          <MessageCircle className="w-5 h-5" />
        </div>
      }
    >
      <div className="p-6 space-y-4">
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex items-center gap-2">
            <span
              className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
              style={{ backgroundColor: convenioColor }}
            />
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Convenio Seleccionado
              </span>
              <span className="text-sm font-extrabold text-slate-900 truncate block">
                {convenioNombre}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/80 text-xs text-slate-600 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-500">Tipo de comunicación:</span>
              <span className="font-bold text-slate-900">
                {isJornadas ? '🌾 Solicitud de Jornadas Reales' : '📢 Cambio de Convenio / Tablas'}
              </span>
            </div>

            {isJornadas ? (
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-500">Periodo a reclamar:</span>
                <span className="font-bold text-amber-800">
                  {mesNombre} {anio}
                </span>
              </div>
            ) : null}

            {pendingCount !== undefined && pendingCount > 0 ? (
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-500">Empresas pendientes:</span>
                <span className="font-extrabold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full text-[11px]">
                  {pendingCount} pendientes
                </span>
              </div>
            ) : totalCount !== undefined ? (
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-500">Total empresas:</span>
                <span className="font-bold text-slate-700">{totalCount} empresas</span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed text-[11.5px]">
            {isJornadas ? (
              <>
                ¿Confirmas que deseas enviar el mensaje solicitando las <strong>jornadas reales</strong> a las empresas pendientes de este convenio?
              </>
            ) : (
              <>
                ¿Confirmas que deseas enviar el mensaje de <strong>cambio de convenio</strong> a las empresas de este convenio?
              </>
            )}
          </p>
        </div>

        <div className="flex justify-end items-center gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white transition-all shadow-sm flex items-center gap-1.5 cursor-pointer ${
              isJornadas
                ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Sí, confirmar y preparar envío</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

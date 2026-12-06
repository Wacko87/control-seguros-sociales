'use client';

import React, { memo } from 'react';
import {
  Check,
  CheckCheck,
  PauseCircle,
  MessageSquare,
  Phone,
  CheckCircle2,
  History,
} from 'lucide-react';
import { CccCopyButton } from '@/components/CccCopyButton';
import type { EmpresaControlMensual } from '@/lib/types';
import { formatShortDate } from '@/lib/formatters';

export interface EmpresaRowProps {
  emp: EmpresaControlMensual;
  rowIndex?: number;
  isClosed: boolean;
  isReadOnly: boolean;
  isSelected: boolean;
  isDomiciliacionPeriod?: boolean;
  onToggleSelect: (empresaId: number) => void;
  onToggleCheck: (empresaId: number, controlId: number, currentVal: boolean) => void;
  onToggleAll: (emp: EmpresaControlMensual) => void;
  onToggleSinMovimiento: (emp: EmpresaControlMensual) => void;
  onOpenNote: (emp: EmpresaControlMensual) => void;
  onOpenHistory?: (emp: EmpresaControlMensual) => void;
}

export const EmpresaRow = memo(function EmpresaRow({
  emp,
  rowIndex = 0,
  isClosed,
  isReadOnly,
  isSelected,
  isDomiciliacionPeriod,
  onToggleSelect,
  onToggleCheck,
  onToggleAll,
  onToggleSinMovimiento,
  onOpenNote,
  onOpenHistory,
}: EmpresaRowProps) {
  const isDomWarning =
    isDomiciliacionPeriod !== undefined
      ? isDomiciliacionPeriod &&
        emp.modalidad_pago === 'domiciliacion' &&
        emp.estado !== 'completada' &&
        !emp.sin_movimiento
      : new Date().getDate() >= 16 &&
        emp.modalidad_pago === 'domiciliacion' &&
        emp.estado !== 'completada' &&
        !emp.sin_movimiento;

  const stickyBg =
    emp.estado === 'completada'
      ? 'bg-emerald-50'
      : emp.estado === 'en_progreso'
      ? 'bg-amber-50/40'
      : emp.estado === 'sin_movimiento'
      ? 'bg-slate-100'
      : 'bg-white';

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      const current = e.currentTarget;
      const r = Number(current.getAttribute('data-row-index'));
      const c = Number(current.getAttribute('data-col-index'));
      let targetRow = r;
      let targetCol = c;

      if (e.key === 'ArrowUp') targetRow--;
      if (e.key === 'ArrowDown') targetRow++;
      if (e.key === 'ArrowLeft') targetCol--;
      if (e.key === 'ArrowRight') targetCol++;

      const target = document.querySelector<HTMLButtonElement>(
        `button[data-grid-cell="true"][data-row-index="${targetRow}"][data-col-index="${targetCol}"]`
      );
      if (target) {
        target.focus();
      }
    }
  };

  return (
    <tr className={`transition-colors ${stickyBg} hover:bg-slate-50`}>
      {!isClosed && !isReadOnly && (
        <td className="py-3 pl-4 pr-1">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelect(emp.empresa_id)}
            className="rounded border-slate-300 text-sky-600 cursor-pointer"
          />
        </td>
      )}

      {/* Sticky First Column */}
      <td className={`py-3 px-3 sticky left-0 z-10 border-r border-slate-100 ${stickyBg}`}>
        <div className="font-bold text-slate-900 leading-snug">{emp.nombre}</div>
        <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 font-mono flex-wrap">
          {emp.cif && <span>{emp.cif}</span>}
          {emp.ccc && (
            <span className="inline-flex items-center gap-1">
              <span>CCC {emp.ccc}</span>
              <CccCopyButton ccc={emp.ccc} />
            </span>
          )}
          {emp.telefono && (
            <span className="font-sans inline-flex items-center gap-1 text-slate-600">
              <Phone className="w-2.5 h-2.5 text-slate-400 shrink-0" />
              <a href={`tel:${emp.telefono}`} className="hover:text-sky-600 hover:underline">
                {emp.telefono}
              </a>
            </span>
          )}
          {emp.modalidad_pago !== 'sin_especificar' && (
            <span
              className={`font-sans px-1.5 py-0.5 rounded text-[10px] ${
                isDomWarning
                  ? 'bg-amber-100 text-amber-900 border border-amber-300 font-bold'
                  : 'bg-slate-100 text-slate-600 font-semibold'
              }`}
              title={
                isDomWarning
                  ? 'Atención: Plazo límite de domiciliación bancaria TGSS activo'
                  : undefined
              }
            >
              {emp.modalidad_pago === 'domiciliacion' ? 'Domiciliada' : 'Pago elec.'}
            </span>
          )}
        </div>
        {(emp.notas_fijas || emp.nota_mensual || emp.prev_sin_movimiento) && (
          <div className="mt-1 flex flex-wrap gap-1">
            {emp.prev_sin_movimiento && !emp.sin_movimiento && (
              <span className="inline-block px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold">
                Mes ant. sin mov.
              </span>
            )}
            {emp.notas_fijas && (
              <span
                title={emp.notas_fijas}
                className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium max-w-[215px] truncate"
              >
                {emp.notas_fijas}
              </span>
            )}
            {emp.nota_mensual && (
              <span
                title={emp.nota_mensual}
                className="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold max-w-[215px] truncate"
              >
                Mes: {emp.nota_mensual}
              </span>
            )}
          </div>
        )}
      </td>

      <td className="py-3 px-2">
        {emp.trabajadora_nombre ? (
          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor: emp.trabajadora_color || '#0284c7',
              }}
            />
            <span className="truncate max-w-[125px]">{emp.trabajadora_nombre}</span>
          </span>
        ) : (
          <span className="text-xs text-slate-400 italic">Sin asignar</span>
        )}
      </td>

      {/* Control Checkboxes */}
      {emp.controles.map((ctrl, ctrlIndex) => {
        const tooltip = ctrl.completado
          ? `Hecho por ${ctrl.completado_por_nombre || 'equipo'} (${formatShortDate(ctrl.completado_en)})`
          : `Marcar "${ctrl.nombre}" como hecho`;

        return (
          <td key={ctrl.control_id} className="py-3 px-2 text-center">
            <button
              type="button"
              disabled={isClosed || emp.sin_movimiento || isReadOnly}
              onClick={() => onToggleCheck(emp.empresa_id, ctrl.control_id, ctrl.completado)}
              onKeyDown={handleGridKeyDown}
              data-grid-cell="true"
              data-row-index={rowIndex}
              data-col-index={ctrlIndex}
              title={isReadOnly ? 'Perfil de supervisión (solo lectura)' : tooltip}
              className={`w-10 h-10 rounded-xl inline-flex items-center justify-center border transition-all active:scale-90 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-1 ${
                isClosed || emp.sin_movimiento || isReadOnly
                  ? 'opacity-45 cursor-not-allowed'
                  : 'cursor-pointer'
              } ${
                ctrl.completado
                  ? 'bg-emerald-500 border-emerald-600 text-white shadow-sm shadow-emerald-500/25 hover:bg-emerald-600'
                  : 'bg-white border-slate-300 text-transparent hover:border-sky-500 hover:bg-sky-50/50'
              }`}
            >
              <Check className="w-5 h-5 stroke-[2.75]" />
            </button>
            {ctrl.completado && (
              <div className="mt-1 leading-tight text-center">
                {ctrl.completado_en ? (
                  <span className="block text-[11px] font-extrabold text-emerald-700 tabular-nums tracking-tight">
                    {new Date(ctrl.completado_en).toLocaleDateString('es-ES', {
                      day: '2-digit',
                      month: '2-digit',
                    })}
                  </span>
                ) : (
                  <span className="block text-[10px] font-bold text-emerald-600">Hecho</span>
                )}
                {ctrl.completado_por_nombre && (
                  <span className="block text-[9.5px] text-slate-500 font-medium truncate max-w-[90px] mx-auto mt-0.5">
                    {ctrl.completado_por_nombre.split(' ')[0]}
                  </span>
                )}
              </div>
            )}
          </td>
        );
      })}

      {/* Estado */}
      <td className="py-3 px-3 text-center">
        {emp.estado === 'sin_movimiento' ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-200 text-slate-700">
            Sin mov.
          </span>
        ) : emp.estado === 'completada' ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Hecho
          </span>
        ) : emp.estado === 'en_progreso' ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 tabular-nums">
            {emp.completados_controles}/{emp.total_controles}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
            Pendiente
          </span>
        )}
      </td>

      {/* Actions */}
      <td className="py-3 pl-2 pr-4 text-right">
        <div data-tour="tour-company-actions" className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={isClosed || emp.sin_movimiento || emp.total_controles === 0}
            onClick={() => onToggleAll(emp)}
            title={
              isReadOnly
                ? 'Perfil de supervisión (solo lectura)'
                : emp.estado === 'completada'
                ? 'Desmarcar todos los controles'
                : 'Marcar todos los controles como hechos'
            }
            className={`p-2 rounded-lg border transition-colors ${
              isClosed || emp.sin_movimiento || isReadOnly
                ? 'opacity-40 cursor-not-allowed bg-white border-slate-200'
                : emp.estado === 'completada'
                ? 'cursor-pointer bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200'
                : 'cursor-pointer bg-white border-slate-200 text-slate-500 hover:text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50'
            }`}
          >
            <CheckCheck className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={isClosed || isReadOnly}
            onClick={() => onToggleSinMovimiento(emp)}
            title={
              isReadOnly
                ? 'Perfil de supervisión (solo lectura)'
                : emp.sin_movimiento
                ? 'Reactivar liquidación este mes'
                : 'Marcar sin movimiento este mes'
            }
            className={`p-2 rounded-lg border transition-colors ${
              isClosed || isReadOnly
                ? 'opacity-40 cursor-not-allowed bg-white border-slate-200'
                : emp.sin_movimiento
                ? 'cursor-pointer bg-slate-800 border-slate-900 text-white'
                : 'cursor-pointer bg-white border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100'
            }`}
          >
            <PauseCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenNote(emp)}
            title="Notas e incidencias del mes"
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              emp.nota_mensual
                ? 'bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100'
                : 'bg-white border-slate-200 text-slate-500 hover:text-sky-600 hover:border-sky-300'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
          </button>
          {onOpenHistory && (
            <button
              type="button"
              onClick={() => onOpenHistory(emp)}
              title="Historial de cambios y auditoría"
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-sky-600 hover:border-sky-300 hover:bg-sky-50 transition-colors cursor-pointer"
            >
              <History className="w-4 h-4" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
});

export interface EmpresaCardProps {
  emp: EmpresaControlMensual;
  isClosed: boolean;
  isReadOnly: boolean;
  onToggleCheck: (empresaId: number, controlId: number, currentVal: boolean) => void;
  onToggleSinMovimiento: (emp: EmpresaControlMensual) => void;
  onOpenNote: (emp: EmpresaControlMensual) => void;
  onOpenHistory?: (emp: EmpresaControlMensual) => void;
}

export const EmpresaCard = memo(function EmpresaCard({
  emp,
  isClosed,
  isReadOnly,
  onToggleCheck,
  onToggleSinMovimiento,
  onOpenNote,
  onOpenHistory,
}: EmpresaCardProps) {
  return (
    <div className="p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="font-bold text-slate-900 text-sm">{emp.nombre}</h4>
          <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1.5 flex-wrap mt-0.5">
            {emp.cif && <span>{emp.cif}</span>}
            {emp.ccc && (
              <span className="inline-flex items-center gap-1">
                <span>CCC {emp.ccc}</span>
                <CccCopyButton ccc={emp.ccc} />
              </span>
            )}
            {emp.trabajadora_nombre && <span>· {emp.trabajadora_nombre}</span>}
          </div>
          {emp.telefono && (
            <p className="text-[11px] text-slate-600 flex items-center gap-1 mt-0.5 font-mono">
              <Phone className="w-3 h-3 text-slate-400 shrink-0" />
              <a href={`tel:${emp.telefono}`} className="hover:text-sky-600 hover:underline">
                {emp.telefono}
              </a>
            </p>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={isClosed || isReadOnly}
            onClick={() => onToggleSinMovimiento(emp)}
            className={`p-2 rounded-lg border text-xs ${
              isClosed || isReadOnly
                ? 'opacity-40 cursor-not-allowed bg-white border-slate-200'
                : emp.sin_movimiento
                ? 'bg-slate-800 text-white border-slate-900'
                : 'bg-white text-slate-500 border-slate-200'
            }`}
          >
            <PauseCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenNote(emp)}
            className={`p-2 rounded-lg border ${
              emp.nota_mensual
                ? 'bg-amber-50 border-amber-300 text-amber-700'
                : 'bg-white border-slate-200 text-slate-500'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
          </button>
          {onOpenHistory && (
            <button
              type="button"
              onClick={() => onOpenHistory(emp)}
              title="Historial de cambios"
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-sky-600 hover:bg-sky-50"
            >
              <History className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {emp.sin_movimiento ? (
        <div className="px-3 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-semibold">
          Marcada sin movimiento este mes
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {emp.controles.map((ctrl) => (
            <button
              key={ctrl.control_id}
              type="button"
              disabled={isClosed || isReadOnly}
              onClick={() => onToggleCheck(emp.empresa_id, ctrl.control_id, ctrl.completado)}
              className={`w-full px-3 py-2.5 rounded-xl border flex items-center justify-between text-left transition-all ${
                ctrl.completado
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              <div>
                <span className="text-xs font-bold block">{ctrl.nombre}</span>
                {ctrl.completado && (
                  <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1.5 mt-0.5">
                    {ctrl.completado_en && (
                      <span>
                        {new Date(ctrl.completado_en).toLocaleDateString('es-ES', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </span>
                    )}
                    {ctrl.completado_por_nombre && (
                      <span className="text-slate-500 font-normal">
                        · {ctrl.completado_por_nombre.split(' ')[0]}
                      </span>
                    )}
                  </span>
                )}
              </div>
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ml-2 ${
                  ctrl.completado
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-100 text-transparent'
                }`}
              >
                <Check className="w-4 h-4 stroke-[2.75]" />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
});

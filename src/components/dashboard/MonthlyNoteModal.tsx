import React from 'react';
import { Save } from 'lucide-react';
import { Modal } from '@/components/Modal';
import { MESES, MODALIDAD_PAGO_LABELS } from '@/lib/constants';
import type { EmpresaControlMensual } from '@/lib/types';

interface MonthlyNoteModalProps {
  empresa: EmpresaControlMensual | null;
  onClose: () => void;
  anio: number;
  mes: number;
  isClosed: boolean;
  isReadOnly: boolean;
  noteDraft: string;
  setNoteDraft: React.Dispatch<React.SetStateAction<string>>;
  noteSinMovDraft: boolean;
  setNoteSinMovDraft: React.Dispatch<React.SetStateAction<boolean>>;
  savingNote: boolean;
  onSave: (e: React.FormEvent) => void;
  formatShortDate: (iso: string | null) => string;
}

const PRESET_NOTE_CHIPS = [
  { label: 'Baja IT pendiente', text: 'Pendiente confirmar parte de baja IT con cliente o mutua.' },
  { label: 'Diferencia SILTRA', text: 'Discrepancia en tramos / bases de cotización SILTRA.' },
  { label: 'Confirmación banco', text: 'Pendiente confirmación de cuenta bancaria / domiciliación.' },
  { label: 'Avisar a cliente', text: 'Pendiente contactar con la empresa para aclarar nóminas.' },
  { label: 'Movimiento último día', text: 'Alta o baja laboral tramitada a final de mes.' },
];

export function MonthlyNoteModal({
  empresa,
  onClose,
  anio,
  mes,
  isClosed,
  isReadOnly,
  noteDraft,
  setNoteDraft,
  noteSinMovDraft,
  setNoteSinMovDraft,
  savingNote,
  onSave,
  formatShortDate,
}: MonthlyNoteModalProps) {
  if (!empresa) return null;

  return (
    <Modal
      open={Boolean(empresa)}
      onClose={onClose}
      title={empresa.nombre}
      subtitle={`Observaciones de ${MESES[mes - 1]} ${anio} · ${empresa.convenio_nombre}`}
    >
      <form onSubmit={onSave} className="p-6 space-y-4">
        {empresa.notas_fijas && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            <span className="font-bold text-slate-700 block mb-0.5">
              Nota fija de la empresa ({MODALIDAD_PAGO_LABELS[empresa.modalidad_pago]}):
            </span>
            {empresa.notas_fijas}
          </div>
        )}

        {isReadOnly && (
          <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 font-medium">
            Modo supervisión: Este perfil es de solo lectura y no puede modificar observaciones.
          </div>
        )}

        <label
          className={`flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 ${
            isReadOnly ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <input
            type="checkbox"
            disabled={isClosed || isReadOnly}
            checked={noteSinMovDraft}
            onChange={(e) => setNoteSinMovDraft(e.target.checked)}
            className="rounded border-slate-300 text-slate-800"
          />
          Sin movimiento este mes (sin cotización / no liquidable en {MESES[mes - 1]})
        </label>

        <div>
          <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Nota / Incidencia de {MESES[mes - 1]} {anio}
            </label>
            {!isClosed && !isReadOnly && (
              <span className="text-[11px] text-slate-400">Atajos rápidos en 1 clic:</span>
            )}
          </div>

          {!isClosed && !isReadOnly && (
            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {PRESET_NOTE_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setNoteDraft((prev) => {
                      if (!prev.trim()) return chip.text;
                      if (prev.includes(chip.text)) return prev;
                      return `${prev.trim()}\n${chip.text}`;
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 border border-slate-200 transition-colors cursor-pointer text-slate-700"
                >
                  + {chip.label}
                </button>
              ))}
            </div>
          )}

          <textarea
            rows={4}
            disabled={isClosed || isReadOnly}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Ej. Pendiente confirmar parte de baja IT, incidencia en tramo SILTRA..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
            autoFocus
          />
          {empresa.nota_actualizada_por && (
            <p className="text-[11px] text-slate-400 mt-1">
              Última edición: {empresa.nota_actualizada_por} (
              {formatShortDate(empresa.nota_actualizada_en)})
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
          >
            Cerrar
          </button>
          {!isClosed && !isReadOnly && (
            <button
              type="submit"
              disabled={savingNote}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingNote ? 'Guardando...' : 'Guardar Nota'}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

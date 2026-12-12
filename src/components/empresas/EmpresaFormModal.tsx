'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, Save } from 'lucide-react';
import { useToast } from '@/components/AppProviders';
import { Modal } from '@/components/Modal';
import { api, ApiError } from '@/lib/api-client';
import { MODALIDAD_PAGO_LABELS } from '@/lib/constants';
import type { AppUser, Convenio, Empresa, ModalidadPago } from '@/lib/types';

interface EmpresaFormModalProps {
  open: boolean;
  onClose: () => void;
  editing: Empresa | null;
  convenios: Convenio[];
  trabajadoras: AppUser[];
  currentUserId?: number;
  isAdmin: boolean;
  isReadOnly: boolean;
  onSaved: () => Promise<void> | void;
}

export function EmpresaFormModal({
  open,
  onClose,
  editing,
  convenios,
  trabajadoras,
  currentUserId,
  isAdmin,
  isReadOnly,
  onSaved,
}: EmpresaFormModalProps) {
  const toast = useToast();

  const [formNombre, setFormNombre] = useState('');
  const [formCif, setFormCif] = useState('');
  const [formCcc, setFormCcc] = useState('');
  const [formTelefono, setFormTelefono] = useState('');
  const [formConvenioId, setFormConvenioId] = useState('');
  const [formTrabajadoraId, setFormTrabajadoraId] = useState('');
  const [formModalidadPago, setFormModalidadPago] = useState<ModalidadPago>('domiciliacion');
  const [formNotas, setFormNotas] = useState('');
  const [formActiva, setFormActiva] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editing) {
      setFormNombre(editing.nombre);
      setFormCif(editing.cif || '');
      setFormCcc(editing.ccc || '');
      setFormTelefono(editing.telefono || '');
      setFormConvenioId(String(editing.convenio_id));
      setFormTrabajadoraId(editing.trabajadora_id ? String(editing.trabajadora_id) : '');
      setFormModalidadPago(editing.modalidad_pago || 'sin_especificar');
      setFormNotas(editing.notas_fijas || '');
      setFormActiva(editing.activa);
    } else {
      setFormNombre('');
      setFormCif('');
      setFormCcc('');
      setFormTelefono('');
      setFormConvenioId(convenios[0] ? String(convenios[0].id) : '');
      setFormTrabajadoraId(currentUserId ? String(currentUserId) : '');
      setFormModalidadPago('domiciliacion');
      setFormNotas('');
      setFormActiva(true);
    }
  }, [open, editing, convenios, currentUserId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formNombre.trim() || !formConvenioId) {
      setFormError('El nombre y el convenio son obligatorios.');
      return;
    }

    setSaving(true);
    try {
      const payload: any = {
        nombre: formNombre,
        cif: formCif,
        ccc: formCcc,
        telefono: formTelefono,
        modalidad_pago: formModalidadPago,
        notas_fijas: formNotas,
      };
      if (!editing || isAdmin) {
        payload.convenio_id = Number(formConvenioId);
      }
      if (isAdmin) {
        payload.trabajadora_id = formTrabajadoraId ? Number(formTrabajadoraId) : null;
        payload.activa = formActiva;
      }

      if (editing) {
        await api.empresas.update(editing.id, payload);
      } else {
        await api.empresas.create(payload);
      }
      onClose();
      toast.success(editing ? 'Empresa actualizada.' : 'Empresa creada.');
      await onSaved();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Error de red al guardar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isReadOnly ? 'Ficha de Empresa (Solo Lectura)' : editing ? 'Editar Empresa' : 'Nueva Empresa'}
    >
      <form onSubmit={handleSave} className="p-6 space-y-4">
        {isReadOnly && (
          <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 font-medium">
            Modo supervisión: Este perfil es de solo lectura y no puede modificar los datos.
          </div>
        )}
        {formError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {formError}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
            Nombre o Razón Social *
          </label>
          <input
            type="text"
            required
            disabled={isReadOnly}
            value={formNombre}
            onChange={(e) => setFormNombre(e.target.value)}
            placeholder="Ej. Restaurante La Brasa S.L."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              CIF / NIF
            </label>
            <input
              type="text"
              disabled={isReadOnly}
              value={formCif}
              onChange={(e) => setFormCif(e.target.value)}
              placeholder="B12345678"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              CCC Seg. Social
            </label>
            <input
              type="text"
              disabled={isReadOnly}
              value={formCcc}
              onChange={(e) => setFormCcc(e.target.value)}
              placeholder="08123456789"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Teléfono
            </label>
            <input
              type="tel"
              disabled={isReadOnly}
              value={formTelefono}
              onChange={(e) => setFormTelefono(e.target.value)}
              placeholder="Ej: 952 12 34 56"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Convenio *
            </label>
            <select
              required
              disabled={isReadOnly || Boolean(editing && !isAdmin)}
              value={formConvenioId}
              onChange={(e) => setFormConvenioId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
            >
              <option value="">Selecciona convenio...</option>
              {convenios.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Modalidad Pago TGSS
            </label>
            <select
              disabled={isReadOnly}
              value={formModalidadPago}
              onChange={(e) => setFormModalidadPago(e.target.value as ModalidadPago)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
            >
              {Object.entries(MODALIDAD_PAGO_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isAdmin && (
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Trabajadora Asignada
            </label>
            <select
              disabled={isReadOnly}
              value={formTrabajadoraId}
              onChange={(e) => setFormTrabajadoraId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
            >
              <option value="">Sin asignar</option>
              {trabajadoras.map((w) => (
                <option key={w.id} value={String(w.id)}>
                  {w.display_name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
            Notas fijas (siempre visibles)
          </label>
          <textarea
            rows={2}
            disabled={isReadOnly}
            value={formNotas}
            onChange={(e) => setFormNotas(e.target.value)}
            placeholder="Ej. Envían partes el día 25..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
          />
        </div>

        {isAdmin && (
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              disabled={isReadOnly}
              checked={formActiva}
              onChange={(e) => setFormActiva(e.target.checked)}
              className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
            Empresa activa (incluir en el control mensual)
          </label>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
          >
            {isReadOnly ? 'Cerrar' : 'Cancelar'}
          </button>
          {!isReadOnly && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : 'Guardar Empresa'}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

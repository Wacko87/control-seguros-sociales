'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  Lock,
  MessageCircle,
} from 'lucide-react';
import { useAuth, useToast } from '@/components/AppProviders';
import { ConfirmModal, Modal } from '@/components/Modal';
import { WhatsAppBroadcastModal } from '@/components/WhatsAppBroadcastModal';
import { WhatsAppConfirmModal } from '@/components/WhatsAppConfirmModal';
import type { Convenio, ConvenioControl } from '@/lib/types';

const COLOR_SWATCHES = [
  '#0284c7',
  '#ea580c',
  '#7c3aed',
  '#059669',
  '#d97706',
  '#e11d48',
  '#0d9488',
  '#4f46e5',
];

export default function ConveniosPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [convenios, setConvenios] = useState<Convenio[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  // Convenio Modal
  const [convModalOpen, setConvModalOpen] = useState(false);
  const [editingConv, setEditingConv] = useState<Convenio | null>(null);
  const [convNombre, setConvNombre] = useState('');
  const [convCodigo, setConvCodigo] = useState('');
  const [convDesc, setConvDesc] = useState('');
  const [convColor, setConvColor] = useState('#0284c7');
  const [convError, setConvError] = useState<string | null>(null);
  const [savingConv, setSavingConv] = useState(false);

  // Controls
  const [newCtrlName, setNewCtrlName] = useState('');
  const [newCtrlDesc, setNewCtrlDesc] = useState('');
  const [addingCtrl, setAddingCtrl] = useState(false);
  const [reordering, setReordering] = useState(false);

  // Inline Edit Control
  const [editingCtrlId, setEditingCtrlId] = useState<number | null>(null);
  const [editCtrlName, setEditCtrlName] = useState('');
  const [editCtrlDesc, setEditCtrlDesc] = useState('');

  // Confirm delete modals
  const [deletingConv, setDeletingConv] = useState<Convenio | null>(null);
  const [deletingCtrl, setDeletingCtrl] = useState<ConvenioControl | null>(null);
  const [deletingWorking, setDeletingWorking] = useState(false);

  // WhatsApp Broadcast Modal & Confirmation Dialog
  const [confirmBroadcastConvenio, setConfirmBroadcastConvenio] = useState<Convenio | null>(null);
  const [broadcastConvenio, setBroadcastConvenio] = useState<Convenio | null>(null);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/convenios');
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || 'Error al cargar convenios');
        }
        const list: Convenio[] = json.convenios || [];
        setConvenios(list);
        setSelectedId((prev) =>
          prev && list.some((c) => c.id === prev) ? prev : list[0]?.id ?? null
        );
      } catch (err: any) {
        toast.error(err?.message || 'Error al cargar convenios.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isAdmin = currentUser?.role === 'admin';
  const selectedConvenio = convenios.find((c) => c.id === selectedId) || null;

  const openCreateConvenio = () => {
    setEditingConv(null);
    setConvNombre('');
    setConvCodigo('');
    setConvDesc('');
    setConvColor('#0284c7');
    setConvError(null);
    setConvModalOpen(true);
  };

  const openEditConvenio = (c: Convenio) => {
    setEditingConv(c);
    setConvNombre(c.nombre);
    setConvCodigo(c.codigo || '');
    setConvDesc(c.descripcion || '');
    setConvColor(c.color || '#0284c7');
    setConvError(null);
    setConvModalOpen(true);
  };

  const handleSaveConvenio = async (e: React.FormEvent) => {
    e.preventDefault();
    setConvError(null);
    setSavingConv(true);
    try {
      const res = await fetch(
        editingConv ? `/api/convenios/${editingConv.id}` : '/api/convenios',
        {
          method: editingConv ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre: convNombre,
            codigo: convCodigo,
            descripcion: convDesc,
            color: convColor,
          }),
        }
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setConvError(json?.error || 'Error al guardar el convenio.');
        return;
      }
      setConvModalOpen(false);
      toast.success(editingConv ? 'Convenio actualizado.' : 'Convenio creado.');
      await loadData(true);
      if (json.convenio?.id) setSelectedId(json.convenio.id);
    } catch {
      setConvError('Error de red al guardar el convenio.');
    } finally {
      setSavingConv(false);
    }
  };

  const handleDeleteConvenio = async () => {
    if (!deletingConv) return;
    setDeletingWorking(true);
    try {
      const res = await fetch(`/api/convenios/${deletingConv.id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        toast.error(json?.error || 'No se pudo eliminar el convenio.');
        return;
      }
      toast.success(`Convenio "${deletingConv.nombre}" eliminado.`);
      setDeletingConv(null);
      await loadData(true);
    } catch {
      toast.error('Error de conexión al eliminar el convenio.');
    } finally {
      setDeletingWorking(false);
    }
  };

  const handleAddControl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvenio || !newCtrlName.trim()) return;
    setAddingCtrl(true);
    try {
      const res = await fetch(`/api/convenios/${selectedConvenio.id}/controles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: newCtrlName, descripcion: newCtrlDesc }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Error al añadir control');
      }
      setNewCtrlName('');
      setNewCtrlDesc('');
      toast.success('Control añadido.');
      await loadData(true);
    } catch (err: any) {
      toast.error(err?.message || 'Error de conexión al añadir el control.');
    } finally {
      setAddingCtrl(false);
    }
  };

  const startEditControl = (ctrl: ConvenioControl) => {
    setEditingCtrlId(ctrl.id);
    setEditCtrlName(ctrl.nombre);
    setEditCtrlDesc(ctrl.descripcion || '');
  };

  const saveEditControl = async (ctrlId: number) => {
    if (!selectedConvenio || !editCtrlName.trim()) return;
    try {
      const res = await fetch(`/api/convenios/${selectedConvenio.id}/controles`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          controlId: ctrlId,
          nombre: editCtrlName,
          descripcion: editCtrlDesc,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Error al actualizar control');
      }
      setEditingCtrlId(null);
      toast.success('Control actualizado.');
      await loadData(true);
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo actualizar el control.');
    }
  };

  const toggleControlActive = async (ctrl: ConvenioControl) => {
    if (!selectedConvenio) return;
    try {
      const res = await fetch(`/api/convenios/${selectedConvenio.id}/controles`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ controlId: ctrl.id, activo: !ctrl.activo }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Error al cambiar estado del control');
      }
      toast.info(
        ctrl.activo
          ? 'Control oculto para nuevos meses (se mantiene el historial pasado).'
          : 'Control activado nuevamente.'
      );
      await loadData(true);
    } catch (err: any) {
      toast.error(err?.message || 'Error de conexión.');
    }
  };

  const moveControl = async (index: number, dir: -1 | 1) => {
    if (!selectedConvenio || reordering) return;
    const list = [...selectedConvenio.controles];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const [moved] = list.splice(index, 1);
    list.splice(target, 0, moved);
    const orderedIds = list.map((c) => c.id);

    // Optimistic reorder
    setConvenios((prev) =>
      prev.map((c) => (c.id === selectedConvenio.id ? { ...c, controles: list } : c))
    );
    setReordering(true);
    try {
      const res = await fetch(`/api/convenios/${selectedConvenio.id}/controles`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds }),
      });
      if (!res.ok) throw new Error('Error al reordenar');
      await loadData(true);
    } catch {
      toast.error('No se pudo reordenar el control.');
      await loadData(true);
    } finally {
      setReordering(false);
    }
  };

  const handleDeleteControl = async () => {
    if (!selectedConvenio || !deletingCtrl) return;
    setDeletingWorking(true);
    try {
      const res = await fetch(
        `/api/convenios/${selectedConvenio.id}/controles?controlId=${deletingCtrl.id}`,
        { method: 'DELETE' }
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Error al eliminar el control');
      }
      toast.success(
        json.archived
          ? `Control "${deletingCtrl.nombre}" archivado (tenía historial en meses pasados y se ha preservado).`
          : `Control "${deletingCtrl.nombre}" eliminado.`
      );
      setDeletingCtrl(null);
      await loadData(true);
    } catch (err: any) {
      toast.error(err?.message || 'Error al eliminar control.');
    } finally {
      setDeletingWorking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div data-tour="convenios-header" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Convenios y Controles Mensuales
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Define qué controles de liquidación aplican a cada convenio colectivo
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {!isAdmin && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-semibold border border-slate-200">
              <Lock className="w-3.5 h-3.5" />
              Solo lectura (Admin edita)
            </span>
          )}
          {isAdmin && (
            <button
              type="button"
              data-tour="convenios-add-btn"
              onClick={openCreateConvenio}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 shadow-sm shadow-sky-600/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nuevo Convenio
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Cargando convenios...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Convenios List (scroll independiente) */}
          <div
            data-tour="convenios-list"
            className="lg:col-span-4 space-y-2.5 lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto lg:pr-2 lg:overscroll-contain"
          >
            {convenios.map((c) => {
              const activeCount = c.controles.filter((ct) => ct.activo).length;
              const isSelected = c.id === selectedId;
              return (
                <div
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-white border-sky-500 ring-2 ring-sky-500/20 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-900 text-sm truncate">{c.nombre}</h3>
                        {c.codigo && (
                          <span className="text-[11px] font-mono text-slate-400">{c.codigo}</span>
                        )}
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => openEditConvenio(c)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 cursor-pointer"
                          title="Editar convenio"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingConv(c)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Eliminar convenio"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {c.descripcion && (
                    <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">{c.descripcion}</p>
                  )}

                  <div className="flex items-center gap-2 mt-3">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {c.empresas_count || 0} empresas
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[11px] font-semibold">
                      {activeCount} controles activos
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Controls Editor (fijo en pantalla) */}
          <div data-tour="convenios-controls-editor" className="lg:col-span-8 lg:sticky lg:top-20">
            {!selectedConvenio ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
                Selecciona o crea un convenio para configurar sus controles.
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col lg:max-h-[calc(100vh-12rem)]">
                <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3">
                    <span
                      className="w-4 h-4 rounded-full shrink-0"
                      style={{ backgroundColor: selectedConvenio.color }}
                    />
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">
                        Controles de {selectedConvenio.nombre}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Ocultar o archivar un control conserva las marcas de meses pasados intactas
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-tour="convenios-whatsapp-btn"
                    onClick={() => setConfirmBroadcastConvenio(selectedConvenio)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-all cursor-pointer shadow-sm shrink-0"
                    title="Enviar comunicado de cambio de convenio por WhatsApp a las empresas de este convenio"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    <span>Cambio Convenio</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
                  {selectedConvenio.controles.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Este convenio aún no tiene controles configurados.
                    </div>
                  ) : (
                    selectedConvenio.controles.map((ctrl, idx) => (
                      <div
                        key={ctrl.id}
                        className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          !ctrl.activo ? 'bg-slate-50/70 opacity-65' : ''
                        }`}
                      >
                        {editingCtrlId === ctrl.id ? (
                          <div className="flex-1 flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={editCtrlName}
                              onChange={(e) => setEditCtrlName(e.target.value)}
                              className="flex-1 px-3 py-1.5 rounded-lg border border-sky-400 text-sm font-semibold focus:outline-none"
                              placeholder="Nombre del control"
                            />
                            <input
                              type="text"
                              value={editCtrlDesc}
                              onChange={(e) => setEditCtrlDesc(e.target.value)}
                              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none"
                              placeholder="Descripción opcional"
                            />
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => saveEditControl(ctrl.id)}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
                              >
                                Guardar
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCtrlId(null)}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600 cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start gap-3">
                              <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                                {idx + 1}
                              </span>
                              <div>
                                <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                                  {ctrl.nombre}
                                  {!ctrl.activo && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                                      Archivado (solo historial)
                                    </span>
                                  )}
                                </div>
                                {ctrl.descripcion && (
                                  <p className="text-xs text-slate-500 mt-0.5">{ctrl.descripcion}</p>
                                )}
                              </div>
                            </div>

                            {isAdmin && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0 || reordering}
                                  onClick={() => moveControl(idx, -1)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                  title="Subir"
                                >
                                  <ArrowUp className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    idx === selectedConvenio.controles.length - 1 || reordering
                                  }
                                  onClick={() => moveControl(idx, 1)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                  title="Bajar"
                                >
                                  <ArrowDown className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleControlActive(ctrl)}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                                >
                                  {ctrl.activo ? 'Ocultar' : 'Activar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEditControl(ctrl)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 cursor-pointer"
                                  title="Editar control"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingCtrl(ctrl)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  title="Eliminar o archivar control"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {isAdmin && (
                  <form
                    onSubmit={handleAddControl}
                    className="p-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row gap-2.5 shrink-0"
                  >
                    <input
                      type="text"
                      required
                      value={newCtrlName}
                      onChange={(e) => setNewCtrlName(e.target.value)}
                      placeholder="Nuevo control (ej. CRA o Liquidacion)"
                      className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <input
                      type="text"
                      value={newCtrlDesc}
                      onChange={(e) => setNewCtrlDesc(e.target.value)}
                      placeholder="Descripción breve (opcional)"
                      className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <button
                      type="submit"
                      disabled={addingCtrl}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Añadir Control
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Convenio Modal */}
      <Modal
        open={convModalOpen}
        onClose={() => setConvModalOpen(false)}
        title={editingConv ? 'Editar Convenio' : 'Nuevo Convenio'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveConvenio} className="p-6 space-y-4">
          {convError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {convError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Nombre del Convenio *
            </label>
            <input
              type="text"
              required
              value={convNombre}
              onChange={(e) => setConvNombre(e.target.value)}
              placeholder="Ej. Hostelería y Restauración"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Código / Referencia (opcional)
            </label>
            <input
              type="text"
              value={convCodigo}
              onChange={(e) => setConvCodigo(e.target.value)}
              placeholder="Ej. CONV-HOST"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Descripción
            </label>
            <textarea
              rows={2}
              value={convDesc}
              onChange={(e) => setConvDesc(e.target.value)}
              placeholder="Tipo de empresas o particularidades del convenio"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Color identificador
            </label>
            <div className="flex items-center gap-2">
              {COLOR_SWATCHES.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setConvColor(col)}
                  className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                    convColor === col ? 'border-slate-900 scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConvModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingConv}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingConv ? 'Guardando...' : 'Guardar Convenio'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deletingConv)}
        onClose={() => setDeletingConv(null)}
        onConfirm={handleDeleteConvenio}
        loading={deletingWorking}
        title="Eliminar convenio"
        message={`¿Seguro que quieres eliminar el convenio "${deletingConv?.nombre}"?`}
        confirmLabel="Sí, eliminar"
      />

      <ConfirmModal
        open={Boolean(deletingCtrl)}
        onClose={() => setDeletingCtrl(null)}
        onConfirm={handleDeleteControl}
        loading={deletingWorking}
        title="Eliminar o archivar control"
        message={`Si el control "${deletingCtrl?.nombre}" tiene liquidaciones ya marcadas en meses anteriores, se archivará automáticamente para no destruir el historial; si no tiene marcas, se eliminará.`}
        confirmLabel="Continuar"
        danger={false}
      />

      {/* WhatsApp Send Confirmation Modal */}
      <WhatsAppConfirmModal
        open={Boolean(confirmBroadcastConvenio)}
        onClose={() => setConfirmBroadcastConvenio(null)}
        onConfirm={() => {
          if (confirmBroadcastConvenio) {
            setBroadcastConvenio(confirmBroadcastConvenio);
            setConfirmBroadcastConvenio(null);
          }
        }}
        convenioNombre={confirmBroadcastConvenio?.nombre || ''}
        convenioColor={confirmBroadcastConvenio?.color}
        mode="cambio_convenio"
      />

      <WhatsAppBroadcastModal
        open={Boolean(broadcastConvenio)}
        onClose={() => setBroadcastConvenio(null)}
        convenio={broadcastConvenio}
        allConvenios={convenios}
      />
    </div>
  );
}

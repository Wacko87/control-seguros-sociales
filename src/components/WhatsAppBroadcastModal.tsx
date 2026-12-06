'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  MessageCircle,
  Send,
  AlertCircle,
  CheckCircle2,
  Phone,
  PhoneOff,
  Search,
  ExternalLink,
  Edit2,
  Save,
  X,
  Sparkles,
  RotateCcw,
  Check,
  Filter,
} from 'lucide-react';
import { Modal } from './Modal';
import { useToast } from './AppProviders';
import type { Empresa, EmpresaControlMensual } from '@/lib/types';
import { cleanPhone, matchSmartSearch } from '@/lib/formatters';
import {
  DEFAULT_WHATSAPP_TEMPLATE_CONVENIO,
  DEFAULT_WHATSAPP_TEMPLATE_JORNADAS,
  MESES,
} from '@/lib/constants';

export type WhatsAppBroadcastMode = 'cambio_convenio' | 'jornadas_reales';

export interface WhatsAppBroadcastModalProps {
  open: boolean;
  onClose: () => void;
  convenio: { id: number; nombre: string; color: string } | null;
  allConvenios?: { id: number; nombre: string; color: string }[];
  currentPeriod?: { anio: number; mes: number };
  initialMode?: WhatsAppBroadcastMode;
  dashboardEmpresas?: EmpresaControlMensual[];
}

export function WhatsAppBroadcastModal({
  open,
  onClose,
  convenio,
  allConvenios = [],
  currentPeriod,
  initialMode,
  dashboardEmpresas = [],
}: WhatsAppBroadcastModalProps) {
  const toast = useToast();

  const [selectedConvenioId, setSelectedConvenioId] = useState<number | null>(convenio?.id || null);
  const [mode, setMode] = useState<WhatsAppBroadcastMode>(initialMode || 'cambio_convenio');
  const [filterPendingJornadasOnly, setFilterPendingJornadasOnly] = useState(true);

  // Default templates from backend
  const [backendTemplates, setBackendTemplates] = useState<{
    convenio: string;
    jornadas: string;
  }>({
    convenio: DEFAULT_WHATSAPP_TEMPLATE_CONVENIO,
    jornadas: DEFAULT_WHATSAPP_TEMPLATE_JORNADAS,
  });

  // Current active draft message
  const [messageTemplate, setMessageTemplate] = useState<string>('');

  // Data
  const [empresas, setEmpresas] = useState<EmpresaControlMensual[]>([]);
  const [loadingEmpresas, setLoadingEmpresas] = useState(false);
  const [search, setSearch] = useState('');

  // Sent status tracking in local session
  const [sentMap, setSentMap] = useState<Record<number, boolean>>({});

  // Individual company confirmation state
  const [confirmSendEmp, setConfirmSendEmp] = useState<EmpresaControlMensual | null>(null);
  const [dontAskAgainSession, setDontAskAgainSession] = useState(false);

  // Inline phone editing
  const [editingPhoneId, setEditingPhoneId] = useState<number | null>(null);
  const [editPhoneVal, setEditPhoneVal] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);

  // Gateway config
  const [gatewayConfig, setGatewayConfig] = useState<{
    phone: string;
    status: 'assigned' | 'pending_assignment';
    gatewayUrl: string;
  }>({
    phone: '',
    status: 'pending_assignment',
    gatewayUrl: '',
  });

  const anio = currentPeriod?.anio || new Date().getFullYear();
  const mesNumero = currentPeriod?.mes || new Date().getMonth() + 1;
  const mesNombre = MESES[mesNumero - 1] || 'este mes';

  // Load gateway and templates from backend
  useEffect(() => {
    if (!open) return;
    fetch('/api/whatsapp')
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && data.config) {
          setGatewayConfig({
            phone: data.config.phone || '',
            status: data.config.status || 'pending_assignment',
            gatewayUrl: data.config.gatewayUrl || '',
          });
          const convTmpl = data.config.templateConvenio || DEFAULT_WHATSAPP_TEMPLATE_CONVENIO;
          const jornTmpl = data.config.templateJornadas || DEFAULT_WHATSAPP_TEMPLATE_JORNADAS;
          setBackendTemplates({
            convenio: convTmpl,
            jornadas: jornTmpl,
          });

          // Set active message according to mode
          if (mode === 'jornadas_reales') {
            setMessageTemplate(jornTmpl);
          } else {
            setMessageTemplate(convTmpl);
          }
        }
      })
      .catch(() => {});
  }, [open]);

  // Synchronize initial convenio and mode
  useEffect(() => {
    if (convenio) {
      setSelectedConvenioId(convenio.id);
      if (initialMode) {
        setMode(initialMode);
      } else if (convenio.nombre.toLowerCase().includes('agri')) {
        setMode('jornadas_reales');
      } else {
        setMode('cambio_convenio');
      }
    }
  }, [convenio, initialMode]);

  // When mode changes, switch the message template to that mode's saved template
  const handleSwitchMode = (newMode: WhatsAppBroadcastMode) => {
    setMode(newMode);
    if (newMode === 'jornadas_reales') {
      setMessageTemplate(backendTemplates.jornadas);
      setFilterPendingJornadasOnly(true);
    } else {
      setMessageTemplate(backendTemplates.convenio);
    }
  };

  // Load companies for the selected convenio with monthly controls
  const loadEmpresas = useCallback(
    async (convId: number) => {
      // If dashboardEmpresas was passed and contains this convenio, use it!
      const matchingFromDashboard = dashboardEmpresas.filter((e) => e.convenio_id === convId);
      if (matchingFromDashboard.length > 0) {
        setEmpresas(matchingFromDashboard);
        return;
      }

      setLoadingEmpresas(true);
      try {
        // Fetch monthly dashboard data to get the real-time status of controls (e.g. Jornadas reales)
        const res = await fetch(`/api/controles-mensuales?anio=${anio}&mes=${mesNumero}`);
        const data = await res.json();
        if (data?.success && Array.isArray(data.empresas)) {
          const filtered = (data.empresas as EmpresaControlMensual[]).filter(
            (e) => e.convenio_id === convId
          );
          setEmpresas(filtered);
        } else {
          // Fallback to plain empresas list
          const fallbackRes = await fetch(`/api/empresas?convenioId=${convId}&onlyActive=1&limit=500`);
          const fallbackData = await fallbackRes.json();
          if (fallbackData?.success) {
            setEmpresas(
              (fallbackData.empresas || []).map((e: Empresa) => ({
                empresa_id: e.id,
                nombre: e.nombre,
                cif: e.cif,
                ccc: e.ccc,
                telefono: e.telefono || '',
                convenio_id: e.convenio_id,
                trabajadora_id: e.trabajadora_id,
                trabajadora_nombre: e.trabajadora_nombre,
                trabajadora_color: e.trabajadora_color,
                modalidad_pago: e.modalidad_pago,
                notas_fijas: e.notas_fijas,
                nota_mensual: '',
                sin_movimiento: false,
                prev_sin_movimiento: false,
                total_controles: 0,
                completados_controles: 0,
                estado: 'pendiente',
                controles: [],
              }))
            );
          }
        }
      } catch {
        toast.error('Error al cargar las empresas del convenio.');
      } finally {
        setLoadingEmpresas(false);
      }
    },
    [anio, mesNumero, dashboardEmpresas, toast]
  );

  useEffect(() => {
    if (open && selectedConvenioId) {
      loadEmpresas(selectedConvenioId);
    }
  }, [open, selectedConvenioId, loadEmpresas]);

  const activeConvenioObj = useMemo(() => {
    if (convenio && convenio.id === selectedConvenioId) return convenio;
    return allConvenios.find((c) => c.id === selectedConvenioId) || convenio;
  }, [convenio, allConvenios, selectedConvenioId]);

  const formatMessageForEmpresa = useCallback(
    (empName: string) => {
      const convName = activeConvenioObj?.nombre || 'su convenio';
      return messageTemplate
        .replace(/\{empresa\}/gi, empName)
        .replace(/\{convenio\}/gi, convName)
        .replace(/\{mes\}/gi, mesNombre)
        .replace(/\{anio\}/gi, String(anio));
    },
    [activeConvenioObj, messageTemplate, mesNombre, anio]
  );

  const handleOpenWhatsApp = (emp: EmpresaControlMensual) => {
    const phoneNum = cleanPhone(emp.telefono);
    if (!phoneNum) {
      toast.error(`La empresa "${emp.nombre}" no tiene teléfono válido registrado.`);
      return;
    }

    const personalizedText = formatMessageForEmpresa(emp.nombre);
    const url = `https://wa.me/${phoneNum}?text=${encodeURIComponent(personalizedText)}`;

    window.open(url, '_blank', 'noopener,noreferrer');

    // Mark as sent in session
    setSentMap((prev) => ({ ...prev, [emp.empresa_id]: true }));
    toast.success(`Abriendo WhatsApp Web para ${emp.nombre}`);
  };

  const handlePromptSendWhatsApp = (emp: EmpresaControlMensual) => {
    const phoneNum = cleanPhone(emp.telefono);
    if (!phoneNum) {
      toast.error(`La empresa "${emp.nombre}" no tiene teléfono válido registrado.`);
      return;
    }
    if (dontAskAgainSession) {
      handleOpenWhatsApp(emp);
    } else {
      setConfirmSendEmp(emp);
    }
  };

  const handleSavePhone = async (empId: number) => {
    if (!editPhoneVal.trim()) return;
    setSavingPhone(true);
    try {
      const res = await fetch(`/api/empresas/${empId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telefono: editPhoneVal.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data?.error || 'Error al guardar el teléfono');
      }
      setEmpresas((prev) =>
        prev.map((e) => (e.empresa_id === empId ? { ...e, telefono: editPhoneVal.trim() } : e))
      );
      setEditingPhoneId(null);
      toast.success('Teléfono actualizado.');
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo guardar el teléfono.');
    } finally {
      setSavingPhone(false);
    }
  };

  // Helper to determine Jornadas Reales status for an empresa
  const getJornadasStatus = useCallback((emp: EmpresaControlMensual) => {
    if (emp.sin_movimiento) {
      return { isApplicable: false, isDone: false, isPending: false, label: 'Sin movimiento' };
    }
    const ctrl = emp.controles?.find((c) => c.nombre.toLowerCase().includes('jornada'));
    if (!ctrl) {
      return { isApplicable: false, isDone: false, isPending: false, label: 'No aplica' };
    }
    if (ctrl.completado) {
      return {
        isApplicable: true,
        isDone: true,
        isPending: false,
        label: ctrl.completado_en
          ? `Hecho el ${new Date(ctrl.completado_en).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' })}`
          : 'Jornadas hechas',
      };
    }
    return { isApplicable: true, isDone: false, isPending: true, label: 'Jornadas pendientes' };
  }, []);

  // Compute counts
  const pendingJornadasCount = useMemo(() => {
    return empresas.filter((e) => getJornadasStatus(e).isPending).length;
  }, [empresas, getJornadasStatus]);

  const doneJornadasCount = useMemo(() => {
    return empresas.filter((e) => getJornadasStatus(e).isDone).length;
  }, [empresas, getJornadasStatus]);

  // Filtered companies based on search and mode
  const filteredEmpresas = useMemo(() => {
    let list = empresas;

    // In Jornadas Reales mode, filter pending only if toggle is active
    if (mode === 'jornadas_reales' && filterPendingJornadasOnly) {
      list = list.filter((e) => getJornadasStatus(e).isPending);
    }

    if (!search.trim()) return list;
    const q = search.trim();
    return list.filter((e) => matchSmartSearch(q, e));
  }, [empresas, mode, filterPendingJornadasOnly, search, getJornadasStatus]);

  const withPhoneCount = useMemo(
    () => filteredEmpresas.filter((e) => Boolean(e.telefono?.trim())).length,
    [filteredEmpresas]
  );
  const withoutPhoneCount = filteredEmpresas.length - withPhoneCount;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Difusión WhatsApp por Convenio"
      maxWidthClass="max-w-4xl"
    >
      <div className="p-6 space-y-6 max-h-[85vh] overflow-y-auto">
        {/* Convenio Selector & Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center gap-3">
            <span
              className="w-4 h-4 rounded-full shrink-0 shadow-sm"
              style={{ backgroundColor: activeConvenioObj?.color || '#0284c7' }}
            />
            <div>
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Convenio Colectivo
              </div>
              {allConvenios.length > 1 ? (
                <select
                  value={selectedConvenioId || ''}
                  onChange={(e) => setSelectedConvenioId(Number(e.target.value))}
                  className="mt-0.5 text-sm font-extrabold text-slate-900 bg-white border border-slate-300 rounded-lg px-2.5 py-1 focus:ring-2 focus:ring-sky-500 focus:outline-none"
                >
                  {allConvenios.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="text-base font-extrabold text-slate-900">
                  {activeConvenioObj?.nombre}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-700 shadow-sm">
              {empresas.length} empresas en convenio
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700 shadow-sm">
              {withPhoneCount} con teléfono
            </span>
          </div>
        </div>

        {/* Mode Selector Tabs */}
        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider">
            Tipo de Comunicado
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSwitchMode('cambio_convenio')}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                mode === 'cambio_convenio'
                  ? 'bg-sky-50/80 border-sky-400 ring-2 ring-sky-500/20 text-sky-950 shadow-sm'
                  : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <span className="text-xl shrink-0">📢</span>
              <div className="min-w-0">
                <div className="font-extrabold text-xs flex items-center gap-1.5">
                  <span>Cambio de Convenio / Tablas</span>
                  {mode === 'cambio_convenio' && (
                    <span className="px-1.5 py-0.2 rounded bg-sky-200 text-sky-900 text-[10px] font-bold">
                      Activo
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  Informa sobre nuevas tablas o condiciones a todas las empresas del convenio.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchMode('jornadas_reales')}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                mode === 'jornadas_reales'
                  ? 'bg-amber-50/80 border-amber-400 ring-2 ring-amber-500/20 text-amber-950 shadow-sm'
                  : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <span className="text-xl shrink-0">🌾</span>
              <div className="min-w-0">
                <div className="font-extrabold text-xs flex items-center gap-1.5">
                  <span>Solicitud de Jornadas Reales</span>
                  <span className="px-1.5 py-0.2 rounded bg-amber-200 text-amber-900 text-[10px] font-bold">
                    {pendingJornadasCount} pendientes
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  Reclama las jornadas exclusivamente a las empresas que aún no las han aportado.
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Dynamic Mode Explanatory Notice */}
        {mode === 'jornadas_reales' ? (
          <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 text-amber-900 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap font-bold text-amber-950">
              <div className="flex items-center gap-2">
                <span className="text-base">🌾</span>
                <span>Filtro inteligente de Jornadas Reales ({mesNombre} {anio}):</span>
              </div>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-amber-900">
                <input
                  type="checkbox"
                  checked={filterPendingJornadasOnly}
                  onChange={(e) => setFilterPendingJornadasOnly(e.target.checked)}
                  className="rounded border-amber-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
                <span>Mostrar solo pendientes de Jornadas Reales ({pendingJornadasCount})</span>
              </label>
            </div>
            <p className="text-amber-800 leading-relaxed text-[11.5px]">
              {filterPendingJornadasOnly ? (
                <>
                  Se muestran <strong>únicamente las {pendingJornadasCount} empresas</strong> que no tienen marcado el control de Jornadas Reales este mes. Las {doneJornadasCount} empresas que ya lo tienen completado o sin movimiento quedan excluidas para no enviarles mensajes repetidos.
                </>
              ) : (
                <>
                  Mostrando todas las empresas del convenio ({empresas.length} en total: {pendingJornadasCount} pendientes y {doneJornadasCount} completadas).
                </>
              )}
            </p>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200 text-sky-950 text-xs space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <span>📢 Comunicación General por Convenio</span>
            </div>
            <p className="text-sky-800 text-[11.5px]">
              Se enviará el aviso de actualización a todas las empresas activas del convenio <strong>{activeConvenioObj?.nombre}</strong>.
            </p>
          </div>
        )}

        {/* Message Editor */}
        <div className="space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Mensaje a Enviar
            </label>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-slate-400 font-medium mr-1">Insertar variable:</span>
              {['{empresa}', '{convenio}', '{mes}', '{anio}'].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setMessageTemplate((prev) => `${prev} ${v}`)}
                  className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200 text-[10px] font-mono font-semibold text-slate-600 transition-colors cursor-pointer"
                >
                  {v}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  setMessageTemplate(
                    mode === 'jornadas_reales' ? backendTemplates.jornadas : backendTemplates.convenio
                  )
                }
                className="ml-2 inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
                title="Restablecer al texto predeterminado configurado en Ajustes"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restablecer predeterminado</span>
              </button>
            </div>
          </div>

          <textarea
            rows={3}
            value={messageTemplate}
            onChange={(e) => setMessageTemplate(e.target.value)}
            className="w-full p-3 rounded-2xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none font-sans leading-relaxed"
            placeholder="Escribe el mensaje..."
          />
        </div>

        {/* Recipient Companies List */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Destinatarios ({filteredEmpresas.length})
              </h4>
              {withoutPhoneCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                  {withoutPhoneCount} sin teléfono
                </span>
              )}
            </div>

            <div className="relative w-full sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar empresa o teléfono..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          {loadingEmpresas ? (
            <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
              Cargando empresas y estado mensual de controles...
            </div>
          ) : filteredEmpresas.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
              {mode === 'jornadas_reales' && filterPendingJornadasOnly
                ? '¡Genial! Todas las empresas de este convenio tienen las Jornadas Reales marcadas este mes.'
                : 'No se encontraron empresas con los filtros aplicados.'}
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto rounded-2xl border border-slate-200 divide-y divide-slate-100 text-xs bg-white">
              {filteredEmpresas.map((emp) => {
                const hasPhone = Boolean(emp.telefono?.trim());
                const isSent = Boolean(sentMap[emp.empresa_id]);
                const isEditingPhone = editingPhoneId === emp.empresa_id;
                const jStatus = getJornadasStatus(emp);

                return (
                  <div
                    key={emp.empresa_id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-900 truncate flex items-center gap-2 flex-wrap">
                        <span className="truncate">{emp.nombre}</span>
                        {emp.cif && (
                          <span className="text-[10px] text-slate-400 font-mono font-normal">
                            {emp.cif}
                          </span>
                        )}
                        {jStatus.isApplicable && (
                          <span
                            className={`px-1.5 py-0.5 text-[9.5px] font-bold rounded-md ${
                              jStatus.isDone
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {jStatus.label}
                          </span>
                        )}
                        {isSent && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold shrink-0">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Enviado
                          </span>
                        )}
                      </div>

                      {/* Phone Display / Inline Edit */}
                      <div className="mt-1 flex items-center gap-2 text-slate-500">
                        {isEditingPhone ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editPhoneVal}
                              onChange={(e) => setEditPhoneVal(e.target.value)}
                              placeholder="Ej: 612345678"
                              className="px-2 py-0.5 rounded border border-sky-400 text-xs font-mono w-28 focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSavePhone(emp.empresa_id)}
                              disabled={savingPhone}
                              className="p-1 rounded bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
                              title="Guardar"
                            >
                              <Save className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPhoneId(null)}
                              className="p-1 rounded bg-slate-200 text-slate-700 hover:bg-slate-300 cursor-pointer"
                              title="Cancelar"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : hasPhone ? (
                          <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-700 font-semibold">
                            <Phone className="w-3 h-3 text-emerald-600" />
                            <span>{emp.telefono}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPhoneId(emp.empresa_id);
                                setEditPhoneVal(emp.telefono || '');
                              }}
                              className="text-slate-400 hover:text-sky-600 p-0.5"
                              title="Modificar teléfono"
                            >
                              <Edit2 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-amber-700">
                            <PhoneOff className="w-3 h-3 text-amber-500" />
                            <span className="text-[11px]">Sin teléfono</span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPhoneId(emp.empresa_id);
                                setEditPhoneVal('');
                              }}
                              className="text-[10px] font-bold text-sky-700 underline hover:text-sky-800 ml-1"
                            >
                              + Añadir teléfono
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePromptSendWhatsApp(emp)}
                        disabled={!hasPhone}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-sm ${
                          hasPhone
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-emerald-600/20'
                            : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                        }`}
                        title={
                          hasPhone
                            ? `Abrir chat de WhatsApp con ${emp.nombre}`
                            : 'Añade un teléfono primero para enviar'
                        }
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Abrir WhatsApp</span>
                        <ExternalLink className="w-3 h-3 opacity-60" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer info & close */}
        <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100">
          <div className="text-[11px]">
            {Object.keys(sentMap).length > 0 ? (
              <span className="text-emerald-700 font-bold">
                ✓ {Object.keys(sentMap).length} mensaje(s) abiertos en esta sesión.
              </span>
            ) : (
              <span>Haz clic en &quot;Abrir WhatsApp&quot; para enviar a cada cliente con el mensaje personalizado.</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>

      {/* Individual Company Confirmation Modal */}
      {confirmSendEmp && (
        <Modal
          open={Boolean(confirmSendEmp)}
          onClose={() => setConfirmSendEmp(null)}
          title={`Confirmar envío a ${confirmSendEmp.nombre}`}
          subtitle={`Teléfono: ${confirmSendEmp.telefono}`}
          maxWidthClass="max-w-md"
          icon={
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700 shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
          }
        >
          <div className="p-6 space-y-4 text-xs">
            <p className="text-slate-600 leading-relaxed">
              ¿Confirmas que deseas abrir WhatsApp Web para enviar este mensaje a{' '}
              <strong className="text-slate-900">{confirmSendEmp.nombre}</strong>?
            </p>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Mensaje personalizado que se enviará:
              </div>
              <p className="text-slate-700 whitespace-pre-wrap font-sans text-xs italic bg-white p-3 rounded-xl border border-slate-200/80 leading-relaxed shadow-2xs">
                {formatMessageForEmpresa(confirmSendEmp.nombre)}
              </p>
            </div>

            <label className="flex items-center gap-2 pt-1 text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={dontAskAgainSession}
                onChange={(e) => setDontAskAgainSession(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
              <span className="text-[11px]">No volver a pedir confirmación para otras empresas en esta sesión</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSendEmp(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmSendEmp;
                  setConfirmSendEmp(null);
                  handleOpenWhatsApp(target);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 transition-all"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Confirmar y Enviar</span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </Modal>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { MessageCircle, Phone, RotateCcw, Save } from 'lucide-react';
import { useToast } from '@/components/AppProviders';
import { api, ApiError } from '@/lib/api-client';

const VARIABLES = ['{empresa}', '{convenio}', '{mes}', '{anio}'];

export function WhatsAppPanel() {
  const toast = useToast();

  const [waPhone, setWaPhone] = useState('');
  const [waStatus, setWaStatus] = useState<'assigned' | 'pending_assignment'>('pending_assignment');
  const [savingWa, setSavingWa] = useState(false);

  const [templateConvenio, setTemplateConvenio] = useState('');
  const [templateJornadas, setTemplateJornadas] = useState('');
  const [defaultTemplateConvenio, setDefaultTemplateConvenio] = useState('');
  const [defaultTemplateJornadas, setDefaultTemplateJornadas] = useState('');
  const [savingTmplConvenio, setSavingTmplConvenio] = useState(false);
  const [savingTmplJornadas, setSavingTmplJornadas] = useState(false);

  useEffect(() => {
    api.whatsapp
      .getConfig()
      .then((data) => {
        if (data?.config) {
          setWaPhone(data.config.phone || '');
          setWaStatus(data.config.status || 'pending_assignment');
          setTemplateConvenio(data.config.templateConvenio || '');
          setTemplateJornadas(data.config.templateJornadas || '');
          setDefaultTemplateConvenio(data.config.defaultTemplateConvenio || '');
          setDefaultTemplateJornadas(data.config.defaultTemplateJornadas || '');
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveWa = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWa(true);
    try {
      const data = await api.whatsapp.update({ phone: waPhone });
      toast.success('Configuración de WhatsApp guardada.');
      setWaStatus(data.config.status);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar la configuración.');
    } finally {
      setSavingWa(false);
    }
  };

  const handleSaveTemplate = async (kind: 'convenio' | 'jornadas') => {
    const setSaving = kind === 'convenio' ? setSavingTmplConvenio : setSavingTmplJornadas;
    setSaving(true);
    try {
      await api.whatsapp.update(
        kind === 'convenio' ? { templateConvenio } : { templateJornadas }
      );
      toast.success(
        kind === 'convenio'
          ? 'Plantilla de Cambio de Convenio guardada.'
          : 'Plantilla de Solicitud de Jornadas Reales guardada.'
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error de red al guardar la plantilla.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-tour="ajustes-whatsapp"
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                Pasarela WhatsApp de la Asesoría
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${
                  waStatus === 'assigned'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {waStatus === 'assigned' ? `Asignado (${waPhone})` : 'Pendiente de asignar número'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Número emisor para la difusión de comunicados a clientes por convenio (Jornadas Reales, Tablas Salariales y Domiciliaciones).
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSaveWa}
        className="flex flex-col sm:flex-row items-center gap-3 pt-2 border-t border-slate-100"
      >
        <div className="w-full sm:w-80">
          <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
            Teléfono de la Asesoría (WhatsApp)
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={waPhone}
              onChange={(e) => setWaPhone(e.target.value)}
              placeholder="Ej: +34 600 000 000"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="sm:self-end w-full sm:w-auto">
          <button
            type="submit"
            disabled={savingWa}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingWa ? 'Guardando...' : 'Guardar Número'}</span>
          </button>
        </div>
      </form>

      <div className="pt-5 border-t border-slate-100 space-y-4">
        <div>
          <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
            <span>Plantillas Predeterminadas de Mensajes</span>
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Configura los textos base que se precargarán al emitir comunicados por WhatsApp. Puedes editarlos en cualquier momento o restablecer los originales.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-100 text-sky-800">
                  📢 Cambio de Convenio
                </span>
                <h5 className="text-xs font-bold text-slate-800 mt-1">
                  Aviso de Tablas / Actualizaciones
                </h5>
                <p className="text-[11px] text-slate-500">
                  Dirigido a todas las empresas del convenio seleccionado.
                </p>
              </div>
              {defaultTemplateConvenio && templateConvenio !== defaultTemplateConvenio && (
                <button
                  type="button"
                  onClick={() => setTemplateConvenio(defaultTemplateConvenio)}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 underline cursor-pointer shrink-0"
                  title="Restablecer al texto original"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restablecer</span>
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-slate-500">
                <span>Variables disponibles (clic para insertar):</span>
                <span>{templateConvenio.length} caracteres</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {VARIABLES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setTemplateConvenio((prev) => `${prev} ${v}`)}
                    className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono font-semibold text-slate-700 hover:bg-sky-50 hover:border-sky-300 hover:text-sky-700 cursor-pointer transition-colors"
                  >
                    {v}
                  </button>
                ))}
              </div>
              <textarea
                rows={4}
                value={templateConvenio}
                onChange={(e) => setTemplateConvenio(e.target.value)}
                placeholder="Escribe el mensaje para cambio de convenio..."
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 leading-relaxed focus:ring-2 focus:ring-sky-500 focus:outline-none resize-none font-sans"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingTmplConvenio || !templateConvenio.trim()}
                onClick={() => handleSaveTemplate('convenio')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingTmplConvenio ? 'Guardando...' : 'Guardar Plantilla'}</span>
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800">
                  🌾 Régimen Agrario
                </span>
                <h5 className="text-xs font-bold text-slate-800 mt-1">
                  Solicitud de Jornadas Reales
                </h5>
                <p className="text-[11px] text-slate-500">
                  Filtrará automáticamente solo las empresas que aún no tengan el marcador de Jornadas Reales hecho.
                </p>
              </div>
              {defaultTemplateJornadas && templateJornadas !== defaultTemplateJornadas && (
                <button
                  type="button"
                  onClick={() => setTemplateJornadas(defaultTemplateJornadas)}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 underline cursor-pointer shrink-0"
                  title="Restablecer al texto original"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restablecer</span>
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-slate-500">
                <span>Variables disponibles (clic para insertar):</span>
                <span>{templateJornadas.length} caracteres</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {VARIABLES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setTemplateJornadas((prev) => `${prev} ${v}`)}
                    className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono font-semibold text-slate-700 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-800 cursor-pointer transition-colors"
                  >
                    {v}
                  </button>
                ))}
              </div>
              <textarea
                rows={4}
                value={templateJornadas}
                onChange={(e) => setTemplateJornadas(e.target.value)}
                placeholder="Escribe el mensaje para solicitar jornadas reales..."
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 leading-relaxed focus:ring-2 focus:ring-amber-500 focus:outline-none resize-none font-sans"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingTmplJornadas || !templateJornadas.trim()}
                onClick={() => handleSaveTemplate('jornadas')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingTmplJornadas ? 'Guardando...' : 'Guardar Plantilla'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 text-[11px] text-slate-600 space-y-1">
        <div className="font-bold text-slate-800 flex items-center gap-1.5">
          <span>ℹ️ Estado: Envíos Asistidos WhatsApp Web activos</span>
        </div>
        <p>
          Las trabajadoras ya pueden emitir comunicados con 1 clic desde el <strong>Dashboard</strong> y la sección de <strong>Convenios</strong>. El envío masivo 100% automático (en cola) se activará en cuanto se asigne el número y se conecte la pasarela WAHA en Unraid.
        </p>
      </div>
    </div>
  );
}

'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef, useDeferredValue } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Search,
  Building2,
  ClipboardList,
  MessageSquare,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  UserCheck,
  Users,
  RotateCcw,
  PauseCircle,
  Eye,
  EyeOff,
  CalendarClock,
  X,
  Phone,
  MessageCircle,
  AlertTriangle,
} from 'lucide-react';
import { useAuth, useToast } from '@/components/AppProviders';
import { ConfirmModal, Modal } from '@/components/Modal';
import { WhatsAppBroadcastModal } from '@/components/WhatsAppBroadcastModal';
import { WhatsAppConfirmModal } from '@/components/WhatsAppConfirmModal';
import { formatShortDate, matchSmartSearch } from '@/lib/formatters';
import {
  DashboardHeader,
  DashboardKpis,
  WorkerProgressGrid,
  MonthlyNoteModal,
  PeriodActionModal,
  EmpresaRow,
  EmpresaCard,
  EmpresaHistoryModal,
} from '@/components/dashboard';
import { MESES, MODALIDAD_PAGO_LABELS, getPeriodoEnPresentacion } from '@/lib/constants';
import type {
  DashboardMensualResponse,
  EmpresaControlMensual,
  EstadoLiquidacion,
} from '@/lib/types';

function recomputeEmpresa(
  emp: EmpresaControlMensual,
  newControles: EmpresaControlMensual['controles'],
  sinMovimientoOverride?: boolean
): EmpresaControlMensual {
  const sinMov = sinMovimientoOverride !== undefined ? sinMovimientoOverride : emp.sin_movimiento;
  const completados = newControles.filter((c) => c.completado).length;
  const total = newControles.length;
  let estado: EstadoLiquidacion = 'pendiente';
  if (sinMov) estado = 'sin_movimiento';
  else if (total > 0 && completados === total) estado = 'completada';
  else if (completados > 0) estado = 'en_progreso';
  return {
    ...emp,
    sin_movimiento: sinMov,
    controles: newControles,
    completados_controles: completados,
    total_controles: total,
    estado,
  };
}

export default function ControlMensualPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const periodoPres = useMemo(() => getPeriodoEnPresentacion(), []);
  const now = useMemo(() => new Date(), []);
  const [anio, setAnio] = useState<number>(periodoPres.anio);
  const [mes, setMes] = useState<number>(periodoPres.mes);

  const [data, setData] = useState<DashboardMensualResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const isReadOnly = currentUser?.role === 'lector';

  // Filters
  const [trabajadoraFilter, setTrabajadoraFilter] = useState<string>(() => {
    if (!currentUser) return 'all';
    return currentUser.role === 'lector' ? 'all' : String(currentUser.id);
  });
  const initialFilterSetRef = useRef(false);

  useEffect(() => {
    if (currentUser && !initialFilterSetRef.current) {
      initialFilterSetRef.current = true;
      setTrabajadoraFilter(currentUser.role === 'lector' ? 'all' : String(currentUser.id));
    }
  }, [currentUser]);
  const [convenioFilter, setConvenioFilter] = useState<string>('all');
  const [estadoFilter, setEstadoFilter] = useState<string>('solo_pendientes');
  const [modalidadFilter, setModalidadFilter] = useState<string>('all');
  const [onlyDomiciliacionesRisk, setOnlyDomiciliacionesRisk] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const deferredSearch = useDeferredValue(search);

  // History Audit Modal
  const [historyEmpresa, setHistoryEmpresa] = useState<{ id: number; nombre: string; cif?: string } | null>(null);

  // UI state
  const [collapsedConvenios, setCollapsedConvenios] = useState<Record<number, boolean>>({});
  const [expandedLimits, setExpandedLimits] = useState<Record<number, number>>({});

  // Batch check selection per group
  const [selectedEmpresaIds, setSelectedEmpresaIds] = useState<number[]>([]);
  const [batchControlByConv, setBatchControlByConv] = useState<Record<number, string>>({});
  const [batchWorking, setBatchWorking] = useState(false);

  // Monthly Note Modal
  const [noteModalEmpresa, setNoteModalEmpresa] = useState<EmpresaControlMensual | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [noteSinMovDraft, setNoteSinMovDraft] = useState<boolean>(false);
  const [savingNote, setSavingNote] = useState(false);

  // Confirm modals
  const [confirmUncheckAllEmp, setConfirmUncheckAllEmp] = useState<EmpresaControlMensual | null>(null);
  const [confirmPeriodoAction, setConfirmPeriodoAction] = useState<'cerrar' | 'reabrir' | null>(null);
  const [periodoWorking, setPeriodoWorking] = useState(false);

  // WhatsApp Broadcast Modal & Confirmation Dialog
  const [confirmBroadcastData, setConfirmBroadcastData] = useState<{
    convenio: { id: number; nombre: string; color: string };
    mode: 'cambio_convenio' | 'jornadas_reales';
    pendingCount?: number;
    totalCount?: number;
  } | null>(null);
  const [broadcastConvenio, setBroadcastConvenio] = useState<{ id: number; nombre: string; color: string } | null>(null);
  const [broadcastMode, setBroadcastMode] = useState<'cambio_convenio' | 'jornadas_reales'>('cambio_convenio');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // Counter of active user mutations in-flight (avoids background sync overwriting an optimistic update)
  const inFlightRef = useRef<number>(0);
  // ETag cache for 304 Not Modified bandwidth reduction
  const etagRef = useRef<string | null>(null);
  const lastPeriodRef = useRef<string>('');

  // Global keyboard shortcut: / or Cmd+K / Ctrl+K focuses search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !isInput)) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fetchDashboard = useCallback(
    async (targetAnio: number, targetMes: number, silent = false) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      const currentPeriodKey = `${targetAnio}-${targetMes}`;
      if (lastPeriodRef.current !== currentPeriodKey) {
        etagRef.current = null;
        lastPeriodRef.current = currentPeriodKey;
      }

      if (!silent) setLoading(true);
      setLoadError(null);
      try {
        const headers: Record<string, string> = {};
        if (etagRef.current) {
          headers['If-None-Match'] = etagRef.current;
        }

        const res = await fetch(`/api/controles-mensuales?anio=${targetAnio}&mes=${targetMes}`, {
          signal: ctrl.signal,
          headers,
        });

        // 304 Not Modified: Data is totally fresh! No JSON parsing, no re-render
        if (res.status === 304) {
          return;
        }

        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || `Error HTTP ${res.status}`);
        }
        const newEtag = res.headers.get('etag');
        if (newEtag) {
          etagRef.current = newEtag;
        }
        setData(json);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        const msg = err?.message || 'Error cargando el control mensual.';
        setLoadError(msg);
        if (silent) toast.error(msg);
      } finally {
        if (!ctrl.signal.aborted && !silent) {
          setLoading(false);
        }
      }
    },
    [toast]
  );

  useEffect(() => {
    fetchDashboard(anio, mes);
    setSelectedEmpresaIds([]);
    return () => abortRef.current?.abort();
  }, [anio, mes, fetchDashboard]);

  // Auto-sync when returning to browser tab
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchDashboard(anio, mes, true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [anio, mes, fetchDashboard]);

  // Live multi-user background synchronization:
  // Automatically syncs every 10 seconds so up to 4 simultaneous workers
  // (Encarni, María, Andrea, Bea) always see each other's live updates,
  // without interrupting in-flight clicks, open modals, or search typing.
  useEffect(() => {
    const interval = setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        inFlightRef.current === 0 &&
        !noteModalEmpresa &&
        !batchWorking &&
        !periodoWorking
      ) {
        fetchDashboard(anio, mes, true);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [anio, mes, fetchDashboard, noteModalEmpresa, batchWorking, periodoWorking]);

  const prevMonth = () => {
    if (mes === 1) {
      setMes(12);
      setAnio((y) => y - 1);
    } else {
      setMes((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (mes === 12) {
      setMes(1);
      setAnio((y) => y + 1);
    } else {
      setMes((m) => m + 1);
    }
  };

  const isPresentationPeriod = anio === periodoPres.anio && mes === periodoPres.mes;
  const isCurrentNaturalMonth = anio === now.getFullYear() && mes === now.getMonth() + 1;
  const presentationNaturalMonth = mes === 12 ? 1 : mes + 1;
  const presentationNaturalYear = mes === 12 ? anio + 1 : anio;
  const isClosed = Boolean(data?.cerrado);

  const isMyPendingActive = Boolean(
    currentUser &&
    trabajadoraFilter === String(currentUser.id) &&
    estadoFilter === 'solo_pendientes'
  );

  const isViewingMyEmpresas = Boolean(
    currentUser && trabajadoraFilter === String(currentUser.id)
  );

  const toggleMyPending = () => {
    if (!currentUser) return;
    if (isMyPendingActive) {
      setTrabajadoraFilter('all');
      setEstadoFilter('all');
    } else {
      setTrabajadoraFilter(String(currentUser.id));
      setEstadoFilter('solo_pendientes');
    }
  };

  const domiciliacionesRiskCount = useMemo(() => {
    if (!data) return 0;
    return data.empresas.filter(
      (e) =>
        e.modalidad_pago === 'domiciliacion' &&
        e.estado !== 'completada' &&
        e.estado !== 'sin_movimiento'
    ).length;
  }, [data]);

  // Dynamic KPIs for filtered scope (ignoring hideCompleted/estadoFilter so KPI numbers stay stable)
  const scopeEmpresas = useMemo(() => {
    if (!data) return [];
    const q = deferredSearch.trim().toLowerCase();
    return data.empresas.filter((emp) => {
      if (trabajadoraFilter !== 'all') {
        if (trabajadoraFilter === 'unassigned') {
          if (emp.trabajadora_id !== null) return false;
        } else if (String(emp.trabajadora_id) !== trabajadoraFilter) {
          return false;
        }
      }
      if (convenioFilter !== 'all' && String(emp.convenio_id) !== convenioFilter) return false;
      if (modalidadFilter !== 'all' && emp.modalidad_pago !== modalidadFilter) return false;
      if (q && !matchSmartSearch(q, emp)) {
        return false;
      }
      return true;
    });
  }, [data, trabajadoraFilter, convenioFilter, modalidadFilter, deferredSearch]);

  const filteredEmpresas = useMemo(() => {
    return scopeEmpresas.filter((emp) => {
      if (onlyDomiciliacionesRisk) {
        if (
          emp.modalidad_pago !== 'domiciliacion' ||
          emp.estado === 'completada' ||
          emp.estado === 'sin_movimiento'
        ) {
          return false;
        }
      }
      if (estadoFilter === 'solo_pendientes') {
        if (emp.estado === 'completada' || emp.estado === 'sin_movimiento') {
          return false;
        }
      } else if (estadoFilter !== 'all') {
        if (emp.estado !== estadoFilter) {
          return false;
        }
      }
      return true;
    });
  }, [scopeEmpresas, estadoFilter, onlyDomiciliacionesRisk]);

  const scopeStats = useMemo(() => {
    let completadas = 0;
    let en_progreso = 0;
    let pendientes = 0;
    let sin_movimiento = 0;
    let totalChecks = 0;
    let checksDone = 0;

    for (const e of scopeEmpresas) {
      if (e.estado === 'sin_movimiento') {
        sin_movimiento++;
      } else {
        totalChecks += e.total_controles;
        checksDone += e.completados_controles;
        if (e.estado === 'completada') completadas++;
        else if (e.estado === 'en_progreso') en_progreso++;
        else pendientes++;
      }
    }

    const total = scopeEmpresas.length;
    const liquidables = total - sin_movimiento;
    return {
      total,
      liquidables,
      completadas,
      en_progreso,
      pendientes,
      sin_movimiento,
      porcentajeEmpresas: liquidables > 0 ? Math.round((completadas / liquidables) * 100) : 0,
      porcentajeChecks: totalChecks > 0 ? Math.round((checksDone / totalChecks) * 100) : 0,
      checksDone,
      totalChecks,
    };
  }, [scopeEmpresas]);

  // TGSS Deadline Alert (only when viewing current presentation period and open)
  const tgssAlert = useMemo(() => {
    if (!data || isClosed || !isPresentationPeriod) return null;
    const day = now.getDate();

    if (day >= 15 && day <= 20) {
      const pendingDomicil = scopeEmpresas.filter(
        (e) =>
          e.modalidad_pago === 'domiciliacion' &&
          e.estado !== 'completada' &&
          e.estado !== 'sin_movimiento'
      ).length;
      if (pendingDomicil > 0) {
        return {
          level: 'amber' as const,
          text: `Plazo domiciliación TGSS (hasta día 20): quedan ${pendingDomicil} empresa(s) domiciliadas sin completar.`,
          actionLabel: 'Filtrar domiciliaciones pendientes',
          apply: () => {
            setModalidadFilter('domiciliacion');
            setEstadoFilter('solo_pendientes');
          },
        };
      }
    }

    if (day >= 25) {
      const pendingEnd = scopeEmpresas.filter(
        (e) => e.estado !== 'completada' && e.estado !== 'sin_movimiento'
      ).length;
      if (pendingEnd > 0) {
        return {
          level: 'rose' as const,
          text: `Cierre de mes TGSS: quedan ${pendingEnd} empresa(s) pendientes de finalizar.`,
          actionLabel: 'Ver solo pendientes',
          apply: () => {
            setEstadoFilter('solo_pendientes');
          },
        };
      }
    }

    return null;
  }, [data, isClosed, isPresentationPeriod, now, scopeEmpresas]);

  const groupedByConvenio = useMemo(() => {
    const groups = new Map<
      number,
      {
        convenio_id: number;
        convenio_nombre: string;
        convenio_color: string;
        items: EmpresaControlMensual[];
        completadas: number;
        sinMov: number;
      }
    >();

    for (const emp of filteredEmpresas) {
      let g = groups.get(emp.convenio_id);
      if (!g) {
        g = {
          convenio_id: emp.convenio_id,
          convenio_nombre: emp.convenio_nombre,
          convenio_color: emp.convenio_color,
          items: [],
          completadas: 0,
          sinMov: 0,
        };
        groups.set(emp.convenio_id, g);
      }
      g.items.push(emp);
      if (emp.estado === 'completada') g.completadas++;
      else if (emp.estado === 'sin_movimiento') g.sinMov++;
    }

    return Array.from(groups.values());
  }, [filteredEmpresas]);

  const isDomiciliacionPeriod = useMemo(() => new Date().getDate() >= 16, []);

  const selectedEmpresaIdsSet = useMemo(() => new Set(selectedEmpresaIds), [selectedEmpresaIds]);

  const handleOpenHistory = useCallback((empItem: EmpresaControlMensual) => {
    setHistoryEmpresa({
      id: empItem.empresa_id,
      nombre: empItem.nombre,
      cif: empItem.cif,
    });
  }, []);

  const handleToggleSelectEmpresa = useCallback((empresaId: number) => {
    setSelectedEmpresaIds((prev) =>
      prev.includes(empresaId)
        ? prev.filter((id) => id !== empresaId)
        : [...prev, empresaId]
    );
  }, []);

  const handleToggleCheck = useCallback(
    async (empresaId: number, controlId: number, currentVal: boolean) => {
      if (isReadOnly) {
        toast.info('Perfil de solo lectura (supervisión): no tienes permisos para marcar controles.');
        return;
      }
      if (isClosed) {
        toast.info('Este mes está cerrado. Un Administrador debe reabrirlo para modificar.');
        return;
      }
      const nextVal = !currentVal;
      const userName = currentUser?.display_name || 'Usuario';
      const userId = currentUser?.id || null;
      const nowIso = new Date().toISOString();

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          empresas: prev.empresas.map((emp) => {
            if (emp.empresa_id !== empresaId) return emp;
            const nextControles = emp.controles.map((c) =>
              c.control_id === controlId
                ? {
                    ...c,
                    completado: nextVal,
                    completado_por: nextVal ? userId : null,
                    completado_por_nombre: nextVal ? userName : null,
                    completado_en: nextVal ? nowIso : null,
                  }
                : c
            );
            return recomputeEmpresa(emp, nextControles);
          }),
        };
      });

      inFlightRef.current += 1;
      try {
        const res = await fetch('/api/controles-mensuales', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'single',
            empresa_id: empresaId,
            control_id: controlId,
            anio,
            mes,
            completado: nextVal,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || 'Error al guardar el control');
        }
      } catch (err: any) {
        // Revert ONLY that specific control using functional state update
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            empresas: prev.empresas.map((emp) => {
              if (emp.empresa_id !== empresaId) return emp;
              const reverted = emp.controles.map((c) =>
                c.control_id === controlId ? { ...c, completado: currentVal } : c
              );
              return recomputeEmpresa(emp, reverted);
            }),
          };
        });
        toast.error(err?.message || 'No se pudo guardar el cambio. Comprueba tu conexión.');
      } finally {
        inFlightRef.current = Math.max(0, inFlightRef.current - 1);
      }
    },
    [isReadOnly, isClosed, currentUser, anio, mes, toast]
  );

  const executeToggleAllEmpresa = useCallback(
    async (emp: EmpresaControlMensual) => {
      if (isClosed || emp.total_controles === 0) return;
      const markAll = emp.estado !== 'completada';
      const userName = currentUser?.display_name || 'Usuario';
      const userId = currentUser?.id || null;
      const nowIso = new Date().toISOString();
      const prevControlesSnapshot = emp.controles;

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          empresas: prev.empresas.map((item) => {
            if (item.empresa_id !== emp.empresa_id) return item;
            const nextControles = item.controles.map((c) => ({
              ...c,
              completado: markAll,
              completado_por: markAll ? userId : null,
              completado_por_nombre: markAll ? userName : null,
              completado_en: markAll ? nowIso : null,
            }));
            return recomputeEmpresa(item, nextControles);
          }),
        };
      });

      inFlightRef.current += 1;
      try {
        const res = await fetch('/api/controles-mensuales', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'all',
            empresa_id: emp.empresa_id,
            anio,
            mes,
            completado: markAll,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || 'Error al actualizar los controles');
        }
        toast.success(
          markAll
            ? `${emp.nombre} marcada como liquidada al 100%.`
            : `Controles de ${emp.nombre} desmarcados.`
        );
      } catch (err: any) {
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            empresas: prev.empresas.map((item) =>
              item.empresa_id === emp.empresa_id
                ? recomputeEmpresa(item, prevControlesSnapshot)
                : item
            ),
          };
        });
        toast.error(err?.message || 'No se pudo actualizar la empresa.');
      } finally {
        inFlightRef.current = Math.max(0, inFlightRef.current - 1);
      }
    },
    [isClosed, currentUser, anio, mes, toast]
  );

  const handleToggleAllClick = useCallback(
    (emp: EmpresaControlMensual) => {
      if (isReadOnly) {
        toast.info('Perfil de solo lectura (supervisión): no tienes permisos para marcar controles.');
        return;
      }
      if (isClosed) {
        toast.info('Este mes está cerrado.');
        return;
      }
      if (emp.estado === 'completada') {
        setConfirmUncheckAllEmp(emp);
        return;
      }
      executeToggleAllEmpresa(emp);
    },
    [isReadOnly, isClosed, toast, executeToggleAllEmpresa]
  );

  const handleToggleSinMovimiento = useCallback(
    async (emp: EmpresaControlMensual) => {
      if (isReadOnly) {
        toast.info('Perfil de solo lectura (supervisión): no tienes permisos para modificar estados.');
        return;
      }
      if (isClosed) {
        toast.info('Este mes está cerrado.');
        return;
      }
      const nextVal = !emp.sin_movimiento;
      const prevVal = emp.sin_movimiento;

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          empresas: prev.empresas.map((item) =>
            item.empresa_id === emp.empresa_id
              ? recomputeEmpresa(item, item.controles, nextVal)
              : item
          ),
        };
      });

      inFlightRef.current += 1;
      try {
        const res = await fetch('/api/controles-mensuales', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            empresa_id: emp.empresa_id,
            anio,
            mes,
            sin_movimiento: nextVal,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || 'Error al actualizar estado mensual');
        }
        toast.info(
          nextVal
            ? `${emp.nombre} marcada sin movimiento en ${MESES[mes - 1]}.`
            : `${emp.nombre} reactivada para liquidación.`
        );
      } catch (err: any) {
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            empresas: prev.empresas.map((item) =>
              item.empresa_id === emp.empresa_id
                ? recomputeEmpresa(item, item.controles, prevVal)
                : item
            ),
          };
        });
        toast.error(err?.message || 'No se pudo guardar el cambio.');
      } finally {
        inFlightRef.current = Math.max(0, inFlightRef.current - 1);
      }
    },
    [isReadOnly, isClosed, toast, anio, mes]
  );

  const handleBatchApplyControl = async (
    convenioId: number,
    groupEmpresaIds: number[],
    completado: boolean
  ) => {
    if (isReadOnly || isClosed) return;
    const targetIds = selectedEmpresaIds.filter((id) => groupEmpresaIds.includes(id));
    const controlId = Number(batchControlByConv[convenioId]);
    if (targetIds.length === 0 || !Number.isFinite(controlId)) {
      toast.info('Selecciona empresas y el control a aplicar.');
      return;
    }

    setBatchWorking(true);
    inFlightRef.current += 1;
    try {
      const res = await fetch('/api/controles-mensuales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'batch',
          empresa_ids: targetIds,
          control_id: controlId,
          anio,
          mes,
          completado,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Error en el marcado en bloque');
      }
      toast.success(`Control actualizado en ${json.updated} empresa(s).`);
      setSelectedEmpresaIds((prev) => prev.filter((id) => !targetIds.includes(id)));
      await fetchDashboard(anio, mes, true);
    } catch (err: any) {
      toast.error(err?.message || 'Error al aplicar el marcado masivo.');
    } finally {
      inFlightRef.current = Math.max(0, inFlightRef.current - 1);
      setBatchWorking(false);
    }
  };

  const handleBatchAssignWorker = async (targetIds: number[], trabajadoraId: number | null) => {
    if (isReadOnly || targetIds.length === 0) return;
    try {
      const res = await fetch('/api/empresas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: targetIds,
          trabajadora_id: trabajadoraId,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Error al reasignar trabajadora');
      }
      toast.success(`${targetIds.length} empresa(s) asignadas correctamente.`);
      setSelectedEmpresaIds((prev) => prev.filter((id) => !targetIds.includes(id)));
      etagRef.current = null;
      await fetchDashboard(anio, mes, true);
    } catch (err: any) {
      toast.error(err?.message || 'Error en la asignación masiva.');
    }
  };

  const openNoteModal = useCallback((emp: EmpresaControlMensual) => {
    setNoteModalEmpresa(emp);
    setNoteDraft(emp.nota_mensual || '');
    setNoteSinMovDraft(emp.sin_movimiento);
  }, []);

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteModalEmpresa || isClosed) return;
    setSavingNote(true);
    try {
      const res = await fetch('/api/controles-mensuales', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          empresa_id: noteModalEmpresa.empresa_id,
          anio,
          mes,
          nota: noteDraft,
          sin_movimiento: noteSinMovDraft,
          expected_actualizado_en: noteModalEmpresa.nota_actualizada_en,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        toast.error(json?.error || 'No se pudo guardar la nota.');
        if (res.status === 409) {
          fetchDashboard(anio, mes, true);
        }
        return;
      }

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          empresas: prev.empresas.map((item) => {
            if (item.empresa_id !== noteModalEmpresa.empresa_id) return item;
            const updated = {
              ...item,
              nota_mensual: json.nota ?? '',
              nota_actualizada_por: json.actualizado_por ?? null,
              nota_actualizada_en: json.actualizado_en ?? null,
            };
            return recomputeEmpresa(updated, item.controles, Boolean(json.sin_movimiento));
          }),
        };
      });
      toast.success('Observación mensual guardada.');
      setNoteModalEmpresa(null);
    } catch {
      toast.error('Error de conexión al guardar la nota.');
    } finally {
      setSavingNote(false);
    }
  };

  const handlePeriodoAction = async () => {
    if (!confirmPeriodoAction) return;
    setPeriodoWorking(true);
    try {
      const res = await fetch('/api/controles-mensuales', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: confirmPeriodoAction,
          anio,
          mes,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Error al cambiar estado del mes');
      }
      toast.success(
        confirmPeriodoAction === 'cerrar'
          ? `${MESES[mes - 1]} ${anio} cerrado e inmovilizado.`
          : `${MESES[mes - 1]} ${anio} reabierto para edición.`
      );
      setConfirmPeriodoAction(null);
      await fetchDashboard(anio, mes);
    } catch (err: any) {
      toast.error(err?.message || 'Error al cambiar estado del periodo.');
    } finally {
      setPeriodoWorking(false);
    }
  };

  const exportParams = new URLSearchParams({
    anio: String(anio),
    mes: String(mes),
  });
  if (convenioFilter !== 'all') exportParams.set('convenioId', convenioFilter);
  if (trabajadoraFilter !== 'all') exportParams.set('trabajadoraId', trabajadoraFilter);
  if (estadoFilter !== 'all') exportParams.set('estado', estadoFilter);
  if (modalidadFilter !== 'all') exportParams.set('modalidadPago', modalidadFilter);
  if (search.trim()) exportParams.set('search', search.trim());
  const exportUrl = `/api/controles-mensuales/export?${exportParams.toString()}`;

  const hasExtraFilters =
    convenioFilter !== 'all' ||
    estadoFilter !== 'solo_pendientes' ||
    modalidadFilter !== 'all' ||
    onlyDomiciliacionesRisk ||
    search !== '' ||
    (currentUser
      ? trabajadoraFilter !== String(currentUser.id)
      : trabajadoraFilter !== 'all');

  return (
    <div className="space-y-5">
      {/* Header & Period Navigator */}
      <DashboardHeader
        anio={anio}
        mes={mes}
        isClosed={isClosed}
        cerradoPorNombre={data?.cerrado_por_nombre}
        presentationNaturalMonth={presentationNaturalMonth}
        presentationNaturalYear={presentationNaturalYear}
        prevMonth={prevMonth}
        nextMonth={nextMonth}
        setAnio={setAnio}
        setMes={setMes}
        isPresentationPeriod={isPresentationPeriod}
        isCurrentNaturalMonth={isCurrentNaturalMonth}
        periodoPres={periodoPres}
        now={now}
        loading={loading}
        fetchDashboard={fetchDashboard}
        currentUserRole={currentUser?.role}
        onTogglePeriodAction={(action) => setConfirmPeriodoAction(action)}
        exportUrl={exportUrl}
        isMyPendingActive={isMyPendingActive}
        onToggleMyPending={toggleMyPending}
      />

      {/* TGSS Dynamic Deadline Alert */}
      {tgssAlert && (
        <div
          className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            tgssAlert.level === 'rose'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
            <CalendarClock className="w-5 h-5 shrink-0" />
            <span>{tgssAlert.text}</span>
          </div>
          <button
            type="button"
            onClick={tgssAlert.apply}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-current/20 hover:bg-white/80 shrink-0 cursor-pointer"
          >
            {tgssAlert.actionLabel}
          </button>
        </div>
      )}

      {/* KPIs Row */}
      <DashboardKpis
        scopeStats={scopeStats}
        estadoFilter={estadoFilter}
        setEstadoFilter={setEstadoFilter}
      />

      {/* Team Progress Strip (acts as primary worker selector) */}
      {data && (
        <div data-tour="tour-team-progress">
          <WorkerProgressGrid
            workers={data.por_trabajadora}
            empresas={data.empresas}
            mesNombre={MESES[mes - 1]}
            currentUserId={currentUser?.id}
            trabajadoraFilter={trabajadoraFilter}
            setTrabajadoraFilter={setTrabajadoraFilter}
          />
        </div>
      )}

      {/* Search & Filters */}
      <div data-tour="tour-search-filters" className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        {/* Barra Superior: Segmented Controls de Cartera, Estado y Alerta TGSS */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 pb-3.5 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {/* Botón Único Dinámico de Cartera (Mis empresas <-> Ver todas las empresas) */}
            {!isReadOnly && currentUser && (
              <button
                type="button"
                onClick={() =>
                  setTrabajadoraFilter(
                    isViewingMyEmpresas ? 'all' : String(currentUser.id)
                  )
                }
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer shadow-2xs ${
                  isViewingMyEmpresas
                    ? 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-200'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                }`}
                title={
                  isViewingMyEmpresas
                    ? 'Actualmente viendo solo tus empresas. Clic para ver todas las empresas.'
                    : 'Actualmente viendo todas las empresas. Clic para filtrar solo tus empresas.'
                }
              >
                {isViewingMyEmpresas ? (
                  <>
                    <Users className="w-3.5 h-3.5 text-slate-500" />
                    <span>Ver todas las empresas</span>
                    {data && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-white text-slate-800 border border-slate-200">
                        {data.empresas.length}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <UserCheck className="w-3.5 h-3.5 text-sky-600" />
                    <span>Mis empresas</span>
                    {data && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-100 text-sky-800 border border-sky-200">
                        {data.empresas.filter((e) => e.trabajadora_id === currentUser.id).length}
                      </span>
                    )}
                  </>
                )}
              </button>
            )}

            {/* Segmented Control de Estado: Pendientes / Completadas / Todas */}
            <div className="inline-flex items-center p-1 bg-slate-100/90 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setEstadoFilter('solo_pendientes')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  estadoFilter === 'solo_pendientes'
                    ? 'bg-white text-slate-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Ver empresas pendientes de liquidar (excluye completadas y sin movimiento)"
              >
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                <span>Pendientes</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    estadoFilter === 'solo_pendientes'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {scopeStats.liquidables - scopeStats.completadas}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setEstadoFilter('completada')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  estadoFilter === 'completada'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Ver únicamente empresas informadas al 100%"
              >
                <CheckCircle2
                  className={`w-3.5 h-3.5 ${
                    estadoFilter === 'completada' ? 'text-white' : 'text-emerald-600'
                  }`}
                />
                <span>Completadas</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    estadoFilter === 'completada'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {scopeStats.completadas}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setEstadoFilter('all')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  estadoFilter === 'all'
                    ? 'bg-white text-slate-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Ver todas las empresas sin filtrar por estado"
              >
                <Building2 className="w-3.5 h-3.5 text-slate-500" />
                <span>Todas</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    estadoFilter === 'all'
                      ? 'bg-slate-200 text-slate-800'
                      : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {scopeStats.liquidables + scopeStats.sin_movimiento}
                </span>
              </button>
            </div>
          </div>

          {/* Botón de Emergencia Domiciliaciones TGSS */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setOnlyDomiciliacionesRisk((prev) => !prev)}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                onlyDomiciliacionesRisk
                  ? 'bg-rose-600 text-white shadow-md ring-2 ring-rose-500/30'
                  : domiciliacionesRiskCount > 0 && now.getDate() >= 16 && now.getDate() <= 22
                  ? 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 shadow-2xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs'
              }`}
              title="Aísla en un solo clic las empresas con domiciliación bancaria que aún no están completadas (límite fatídico TGSS día 22)"
            >
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 ${
                  onlyDomiciliacionesRisk
                    ? 'text-white'
                    : domiciliacionesRiskCount > 0 && now.getDate() >= 16 && now.getDate() <= 22
                    ? 'text-amber-600 animate-bounce'
                    : 'text-amber-500'
                }`}
              />
              <span>Domiciliaciones en Riesgo</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  onlyDomiciliacionesRisk
                    ? 'bg-rose-800 text-white'
                    : domiciliacionesRiskCount > 0
                    ? 'bg-amber-200 text-amber-900'
                    : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                {domiciliacionesRiskCount}
              </span>
            </button>
          </div>
        </div>

        {/* Secondary Filters & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full max-w-full">
          <div className="relative flex-1 min-w-0 w-full sm:min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar empresa, CIF, CCC o notas..."
              className="w-full pl-10 pr-16 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-white border border-slate-200 rounded shadow-xs pointer-events-none">
                /
              </kbd>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
            <select
              value={convenioFilter}
              onChange={(e) => setConvenioFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500 w-full sm:w-auto max-w-full sm:max-w-[200px]"
            >
              <option value="all">Todos los convenios</option>
              {data?.por_convenio.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.nombre} ({c.total_empresas})
                </option>
              ))}
            </select>

            <select
              value={modalidadFilter}
              onChange={(e) => setModalidadFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500 flex-1 sm:flex-initial"
            >
              <option value="all">Todos los pagos</option>
              <option value="domiciliacion">Domiciliación</option>
              <option value="electronico">Pago electrónico</option>
              <option value="sin_especificar">Sin especificar</option>
            </select>

            <select
              value={estadoFilter}
              onChange={(e) => setEstadoFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500 flex-1 sm:flex-initial"
            >
              <option value="solo_pendientes">Solo pendientes de liquidar</option>
              <option value="all">Todas las empresas (cualquier estado)</option>
              <option value="completada">Hechas 100% (Completadas)</option>
              <option value="en_progreso">En progreso</option>
              <option value="pendiente">Pendientes sin empezar</option>
              <option value="sin_movimiento">Sin movimiento</option>
            </select>

            {hasExtraFilters && (
              <button
                type="button"
                onClick={() => {
                  setConvenioFilter('all');
                  setEstadoFilter('solo_pendientes');
                  setModalidadFilter('all');
                  setOnlyDomiciliacionesRisk(false);
                  setTrabajadoraFilter(
                    currentUser ? String(currentUser.id) : 'all'
                  );
                  setSearch('');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer w-full sm:w-auto shrink-0"
                title="Restablecer filtros a la vista predeterminada"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restablecer
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <div className="w-8 h-8 border-4 border-sky-200 border-t-sky-600 rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-500">
            Cargando empresas y controles de {MESES[mes - 1]} {anio}...
          </p>
        </div>
      ) : loadError ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <h3 className="text-base font-bold text-slate-900">Error al cargar los datos</h3>
          <p className="text-xs text-rose-700">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchDashboard(anio, mes)}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : groupedByConvenio.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          {estadoFilter === 'solo_pendientes' && scopeStats.completadas > 0 ? (
            <>
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto text-2xl shadow-sm">
                🎉
              </div>
              <h3 className="text-lg font-bold text-slate-800">
                ¡Todas las empresas de esta vista están informadas al 100%!
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                No queda ningún trámite pendiente este mes para esta selección. Se han ocultado automáticamente para no sobrecargar la pantalla.
              </p>
              <div className="flex items-center justify-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setEstadoFilter('completada')}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Eye className="w-4 h-4" />
                  Ver empresas completadas ({scopeStats.completadas})
                </button>
              </div>
            </>
          ) : estadoFilter === 'completada' ? (
            <>
              <CheckCircle2 className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">
                No hay empresas completadas
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Todavía no se ha completado la liquidación de ninguna empresa para este período o selección.
              </p>
              <div className="flex items-center justify-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setEstadoFilter('solo_pendientes')}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 shadow-sm cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Clock className="w-4 h-4" />
                  Ver empresas pendientes ({scopeStats.liquidables - scopeStats.completadas})
                </button>
              </div>
            </>
          ) : !data || data.empresas.length === 0 ? (
            <>
              <Building2 className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">
                Aún no hay empresas dadas de alta
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                La base de datos está limpia y lista. Comienza introduciendo las empresas reales de la asesoría o importando un archivo Excel.
              </p>
              <div className="flex items-center justify-center gap-3 pt-3">
                <Link
                  href="/empresas"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 shadow-sm"
                >
                  Ir al Directorio de Empresas
                </Link>
              </div>
            </>
          ) : (
            <>
              <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">
                No hay empresas que coincidan con los filtros actuales
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Prueba a cambiar el filtro de trabajadora/estado o gestiona las empresas en la pestaña Empresas.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setConvenioFilter('all');
                    setEstadoFilter('solo_pendientes');
                    setModalidadFilter('all');
                    setOnlyDomiciliacionesRisk(false);
                    setTrabajadoraFilter('all');
                    setSearch('');
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  Restablecer filtros
                </button>
                <Link
                  href="/empresas"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-700"
                >
                  Ir a Empresas
                </Link>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {groupedByConvenio.map((group) => {
            const isCollapsed = Boolean(collapsedConvenios[group.convenio_id]);
            const controlsHeader = group.items[0]?.controles || [];
            const liquidables = group.items.length - group.sinMov;
            const pct = liquidables > 0 ? Math.round((group.completadas / liquidables) * 100) : 0;
            const limit = expandedLimits[group.convenio_id] || 50;
            const visibleItems = group.items.slice(0, limit);
            const remaining = group.items.length - visibleItems.length;

            const groupIds = group.items.map((i) => i.empresa_id);
            const selectedInGroup = selectedEmpresaIds.filter((id) => groupIds.includes(id));

            return (
              <div
                key={group.convenio_id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
              >
                {/* Convenio Group Header */}
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedConvenios((prev) => ({
                      ...prev,
                      [group.convenio_id]: !prev[group.convenio_id],
                    }))
                  }
                  className="w-full px-5 py-4 bg-slate-50/90 hover:bg-slate-100/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 shadow-sm"
                      style={{ backgroundColor: group.convenio_color }}
                    />
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-extrabold text-slate-900">
                        {group.convenio_nombre}
                      </h3>
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-white border border-slate-200 text-slate-600">
                        {group.items.length} empresas
                      </span>
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-sky-50 border border-sky-200 text-sky-700">
                        {controlsHeader.length} controles
                      </span>
                      {(() => {
                        const isAgricultura =
                          group.convenio_nombre.toLowerCase().includes('agri') ||
                          controlsHeader.some((c) => c.nombre.toLowerCase().includes('jornada'));
                        const pendingJornadasCount = group.items.filter(
                          (emp) =>
                            !emp.sin_movimiento &&
                            emp.controles.some((c) => c.nombre.toLowerCase().includes('jornada') && !c.completado)
                        ).length;

                        if (isAgricultura) {
                          return (
                            <div data-tour="tour-whatsapp" className="inline-flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmBroadcastData({
                                    convenio: {
                                      id: group.convenio_id,
                                      nombre: group.convenio_nombre,
                                      color: group.convenio_color,
                                    },
                                    mode: 'jornadas_reales',
                                    pendingCount: pendingJornadasCount,
                                    totalCount: group.items.length,
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-extrabold rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 transition-colors shadow-xs cursor-pointer"
                                title="Pedir jornadas reales por WhatsApp a las empresas pendientes de este mes"
                              >
                                <span>🌾</span>
                                <span>Pedir Jornadas ({pendingJornadasCount})</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmBroadcastData({
                                    convenio: {
                                      id: group.convenio_id,
                                      nombre: group.convenio_nombre,
                                      color: group.convenio_color,
                                    },
                                    mode: 'cambio_convenio',
                                    totalCount: group.items.length,
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 transition-colors shadow-xs cursor-pointer"
                                title="Enviar comunicado de cambio de convenio por WhatsApp"
                              >
                                <MessageCircle className="w-3 h-3 text-emerald-600" />
                                <span>Cambio Convenio</span>
                              </button>
                            </div>
                          );
                        }

                        return (
                          <button
                            type="button"
                            data-tour="tour-whatsapp"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmBroadcastData({
                                convenio: {
                                  id: group.convenio_id,
                                  nombre: group.convenio_nombre,
                                  color: group.convenio_color,
                                },
                                mode: 'cambio_convenio',
                                totalCount: group.items.length,
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 transition-colors shadow-xs cursor-pointer"
                            title="Enviar aviso de cambio de convenio por WhatsApp a las empresas de este convenio"
                          >
                            <MessageCircle className="w-3 h-3 text-emerald-600" />
                            <span>Cambio Convenio</span>
                          </button>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto mt-2 sm:mt-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/60">
                    <div className="flex items-center gap-2 flex-1 sm:flex-initial sm:min-w-[165px]">
                      <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            pct === 100 && liquidables > 0 ? 'bg-emerald-500' : 'bg-sky-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs font-extrabold text-slate-700 tabular-nums shrink-0">
                        {group.completadas}/{liquidables} ({pct}%)
                      </span>
                    </div>
                    {isCollapsed ? (
                      <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
                    )}
                  </div>
                </button>

                {/* Batch Action Bar inside Convenio */}
                {!isCollapsed && !isClosed && !isReadOnly && selectedInGroup.length > 0 && controlsHeader.length > 0 && (
                  <div className="px-3 sm:px-5 py-2.5 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="font-bold">
                      {selectedInGroup.length} seleccionada(s) en {group.convenio_nombre}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={batchControlByConv[group.convenio_id] || ''}
                        onChange={(e) =>
                          setBatchControlByConv((prev) => ({
                            ...prev,
                            [group.convenio_id]: e.target.value,
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs"
                      >
                        <option value="">-- Elegir control --</option>
                        {controlsHeader.map((c) => (
                          <option key={c.control_id} value={String(c.control_id)}>
                            {c.nombre}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={batchWorking || !batchControlByConv[group.convenio_id]}
                        onClick={() =>
                          handleBatchApplyControl(group.convenio_id, groupIds, true)
                        }
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 font-bold disabled:opacity-50 cursor-pointer"
                      >
                        Marcar Hecho
                      </button>
                      <button
                        type="button"
                        disabled={batchWorking || !batchControlByConv[group.convenio_id]}
                        onClick={() =>
                          handleBatchApplyControl(group.convenio_id, groupIds, false)
                        }
                        className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 font-bold disabled:opacity-50 cursor-pointer"
                      >
                        Desmarcar
                      </button>
                      <select
                        onChange={async (e) => {
                          const val = e.target.value;
                          if (!val) return;
                          await handleBatchAssignWorker(selectedInGroup, val === 'unassign' ? null : Number(val));
                          e.target.value = '';
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs cursor-pointer"
                      >
                        <option value="">-- Asignar trabajadora --</option>
                        {data?.por_trabajadora.map((w) => (
                          <option key={w.id} value={String(w.id)}>
                            {w.display_name}
                          </option>
                        ))}
                        <option value="unassign">Quitar asignación</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedEmpresaIds((prev) =>
                            prev.filter((id) => !groupIds.includes(id))
                          )
                        }
                        className="text-slate-300 hover:text-white underline ml-1 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {/* Desktop Sticky Table */}
                {!isCollapsed && (
                  <>
                    <div className="hidden md:block overflow-x-auto max-h-[68vh]">
                      <table data-tour="tour-controls-grid" className="w-full text-left border-collapse">
                        <thead className="sticky top-0 z-20 bg-white shadow-xs">
                          <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {!isClosed && !isReadOnly && (
                              <th className="py-3 pl-4 pr-1 w-9 bg-white">
                                <input
                                  type="checkbox"
                                  checked={
                                    visibleItems.length > 0 &&
                                    visibleItems.every((e) =>
                                      selectedEmpresaIds.includes(e.empresa_id)
                                    )
                                  }
                                  onChange={() => {
                                    const visIds = visibleItems.map((e) => e.empresa_id);
                                    const all = visIds.every((id) =>
                                      selectedEmpresaIds.includes(id)
                                    );
                                    setSelectedEmpresaIds((prev) =>
                                      all
                                        ? prev.filter((id) => !visIds.includes(id))
                                        : Array.from(new Set([...prev, ...visIds]))
                                    );
                                  }}
                                  className="rounded border-slate-300 text-sky-600 cursor-pointer"
                                  title="Seleccionar visibles para marcado en bloque"
                                />
                              </th>
                            )}
                            <th className="py-3 px-3 min-w-[230px] sticky left-0 z-30 bg-white border-r border-slate-100">
                              Empresa / CIF
                            </th>
                            <th className="py-3 px-2 w-[115px] bg-white">Asignada</th>
                            {controlsHeader.map((ctrl) => (
                              <th
                                key={ctrl.control_id}
                                className="py-3 px-2 text-center min-w-[115px] max-w-[160px] bg-white"
                                title={ctrl.descripcion || ctrl.nombre}
                              >
                                <span className="line-clamp-2 leading-tight">{ctrl.nombre}</span>
                              </th>
                            ))}
                            <th className="py-3 px-3 text-center w-[110px] bg-white">Estado</th>
                            <th className="py-3 pl-2 pr-4 text-right w-[130px] bg-white">
                              Acciones
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {visibleItems.map((emp, empIndex) => (
                            <EmpresaRow
                              key={emp.empresa_id}
                              emp={emp}
                              rowIndex={empIndex}
                              isClosed={isClosed}
                              isReadOnly={isReadOnly}
                              isSelected={selectedEmpresaIdsSet.has(emp.empresa_id)}
                              isDomiciliacionPeriod={isDomiciliacionPeriod}
                              onToggleSelect={handleToggleSelectEmpresa}
                              onToggleCheck={handleToggleCheck}
                              onToggleAll={handleToggleAllClick}
                              onToggleSinMovimiento={handleToggleSinMovimiento}
                              onOpenNote={openNoteModal}
                              onOpenHistory={handleOpenHistory}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile / Tablet Card View (< md) */}
                    <div className="md:hidden divide-y divide-slate-100">
                      {visibleItems.map((emp) => (
                        <EmpresaCard
                          key={emp.empresa_id}
                          emp={emp}
                          isClosed={isClosed}
                          isReadOnly={isReadOnly}
                          onToggleCheck={handleToggleCheck}
                          onToggleSinMovimiento={handleToggleSinMovimiento}
                          onOpenNote={openNoteModal}
                          onOpenHistory={handleOpenHistory}
                        />
                      ))}
                    </div>

                    {remaining > 0 && (
                      <div className="p-3 bg-slate-50 border-t border-slate-200 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedLimits((prev) => ({
                              ...prev,
                              [group.convenio_id]: limit + 100,
                            }))
                          }
                          className="px-4 py-1.5 rounded-xl text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 cursor-pointer"
                        >
                          Mostrar {Math.min(100, remaining)} empresas más (quedan {remaining})
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Monthly Note Modal */}
      <MonthlyNoteModal
        empresa={noteModalEmpresa}
        onClose={() => setNoteModalEmpresa(null)}
        anio={anio}
        mes={mes}
        isClosed={isClosed}
        isReadOnly={isReadOnly}
        noteDraft={noteDraft}
        setNoteDraft={setNoteDraft}
        noteSinMovDraft={noteSinMovDraft}
        setNoteSinMovDraft={setNoteSinMovDraft}
        savingNote={savingNote}
        onSave={handleSaveNote}
        formatShortDate={formatShortDate}
      />

      {/* Confirm Uncheck All Modal */}
      <ConfirmModal
        open={Boolean(confirmUncheckAllEmp)}
        onClose={() => setConfirmUncheckAllEmp(null)}
        onConfirm={() => {
          if (confirmUncheckAllEmp) {
            executeToggleAllEmpresa(confirmUncheckAllEmp);
            setConfirmUncheckAllEmp(null);
          }
        }}
        title="¿Desmarcar todos los controles?"
        message={`Vas a desmarcar todos los controles ya completados de "${confirmUncheckAllEmp?.nombre}" en ${MESES[mes - 1]} ${anio}. Esta acción quedará registrada en auditoría.`}
        confirmLabel="Sí, desmarcar todo"
        danger
      />

      {/* Confirm Close/Reopen Month Modal */}
      <PeriodActionModal
        action={confirmPeriodoAction}
        onClose={() => setConfirmPeriodoAction(null)}
        onConfirm={handlePeriodoAction}
        loading={periodoWorking}
        anio={anio}
        mes={mes}
      />

      {/* WhatsApp Send Confirmation Modal */}
      <WhatsAppConfirmModal
        open={Boolean(confirmBroadcastData)}
        onClose={() => setConfirmBroadcastData(null)}
        onConfirm={() => {
          if (confirmBroadcastData) {
            setBroadcastConvenio(confirmBroadcastData.convenio);
            setBroadcastMode(confirmBroadcastData.mode);
            setConfirmBroadcastData(null);
          }
        }}
        convenioNombre={confirmBroadcastData?.convenio.nombre || ''}
        convenioColor={confirmBroadcastData?.convenio.color}
        mode={confirmBroadcastData?.mode || 'cambio_convenio'}
        periodo={{ anio, mes }}
        pendingCount={confirmBroadcastData?.pendingCount}
        totalCount={confirmBroadcastData?.totalCount}
      />

      {/* WhatsApp Broadcast Modal */}
      <WhatsAppBroadcastModal
        open={Boolean(broadcastConvenio)}
        onClose={() => setBroadcastConvenio(null)}
        convenio={broadcastConvenio}
        allConvenios={data?.por_convenio || []}
        currentPeriod={{ anio, mes }}
        initialMode={broadcastMode}
        dashboardEmpresas={data?.empresas || []}
      />

      {/* Empresa History Audit Modal */}
      <EmpresaHistoryModal
        open={Boolean(historyEmpresa)}
        empresa={historyEmpresa}
        onClose={() => setHistoryEmpresa(null)}
      />
    </div>
  );
}

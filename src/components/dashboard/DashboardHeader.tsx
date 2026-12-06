import React from 'react';
import { ChevronLeft, ChevronRight, Download, Lock, RotateCcw, Target, Unlock } from 'lucide-react';
import { MESES } from '@/lib/constants';

interface DashboardHeaderProps {
  anio: number;
  mes: number;
  isClosed: boolean;
  cerradoPorNombre?: string | null;
  presentationNaturalMonth: number;
  presentationNaturalYear: number;
  prevMonth: () => void;
  nextMonth: () => void;
  setAnio: React.Dispatch<React.SetStateAction<number>>;
  setMes: React.Dispatch<React.SetStateAction<number>>;
  isPresentationPeriod: boolean;
  isCurrentNaturalMonth: boolean;
  periodoPres: { anio: number; mes: number };
  now: Date;
  loading: boolean;
  fetchDashboard: (targetAnio: number, targetMes: number, silent?: boolean) => Promise<void>;
  currentUserRole?: string;
  onTogglePeriodAction: (action: 'cerrar' | 'reabrir') => void;
  exportUrl: string;
  isMyPendingActive?: boolean;
  onToggleMyPending?: () => void;
}

export function DashboardHeader({
  anio,
  mes,
  isClosed,
  cerradoPorNombre,
  presentationNaturalMonth,
  presentationNaturalYear,
  prevMonth,
  nextMonth,
  setAnio,
  setMes,
  isPresentationPeriod,
  isCurrentNaturalMonth,
  periodoPres,
  now,
  loading,
  fetchDashboard,
  currentUserRole,
  onTogglePeriodAction,
  exportUrl,
  isMyPendingActive = false,
  onToggleMyPending,
}: DashboardHeaderProps) {
  // TGSS timeline phases
  const currentDay = now.getDate();
  const isPresentationPhase = isPresentationPeriod;
  let tgssPhaseText = 'Fase 1: Bases y cálculos (Días 1-15)';
  let tgssPhaseColor = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  let tgssDotColor = 'bg-emerald-500';

  if (currentDay > 22) {
    tgssPhaseText = 'Fase 3: Pago Electrónico / Cierre TGSS (Días 23-Fin)';
    tgssPhaseColor = 'bg-rose-50 text-rose-700 border-rose-200';
    tgssDotColor = 'bg-rose-500';
  } else if (currentDay >= 16) {
    tgssPhaseText = 'Fase 2: Plazo Domiciliación Bancaria TGSS (Días 16-22)';
    tgssPhaseColor = 'bg-amber-50 text-amber-800 border-amber-200';
    tgssDotColor = 'bg-amber-500';
  }

  return (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm w-full max-w-full">
      <div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Control Mensual de Seguros Sociales
          </h1>
          {isClosed && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-900 text-white">
              <Lock className="w-3 h-3" />
              Mes Cerrado
            </span>
          )}
          {isPresentationPhase && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${tgssPhaseColor}`}
              title="Semáforo del ciclo de liquidación de la Seguridad Social"
            >
              <span className={`w-2 h-2 rounded-full ${tgssDotColor} animate-pulse`} />
              {tgssPhaseText}
            </span>
          )}
        </div>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Liquidación de{' '}
          <span className="font-bold text-slate-800">
            {MESES[mes - 1]} {anio}
          </span>{' '}
          &middot; Presentación SILTRA en {MESES[presentationNaturalMonth - 1]}{' '}
          {presentationNaturalYear}
          {isClosed && cerradoPorNombre && (
            <span className="ml-2 text-xs text-slate-400">
              (Cerrado por {cerradoPorNombre})
            </span>
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
        {/* Month Switcher */}
        <div data-tour="tour-period" className="inline-flex items-center justify-between sm:justify-start bg-slate-100 rounded-xl p-1 border border-slate-200 w-full sm:w-auto">
          <button
            type="button"
            onClick={prevMonth}
            className="p-2 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-sm transition-all cursor-pointer"
            title="Mes anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-2 sm:px-3 py-1 text-xs sm:text-sm font-bold text-slate-800 flex-1 sm:min-w-[140px] text-center truncate">
            {MESES[mes - 1]} {anio}
          </div>
          <button
            type="button"
            onClick={nextMonth}
            className="p-2 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-sm transition-all cursor-pointer"
            title="Mes siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* 1-Click "Mi Cartera Pendiente" Toggle */}
        {onToggleMyPending && (
          <button
            type="button"
            data-tour="tour-my-pending"
            onClick={onToggleMyPending}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex-1 sm:flex-initial text-center ${
              isMyPendingActive
                ? 'bg-sky-600 text-white border-sky-600 shadow-sm ring-2 ring-sky-300'
                : 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
            }`}
            title="Ver solo mis empresas pendientes de liquidar (1 clic)"
          >
            <Target className="w-3.5 h-3.5" />
            <span className="truncate">Mi Cartera Pendiente</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setAnio(periodoPres.anio);
            setMes(periodoPres.mes);
          }}
          className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
            isPresentationPeriod
              ? 'bg-sky-50 text-sky-700 border-sky-300'
              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50'
          }`}
        >
          En presentación ({MESES[periodoPres.mes - 1].slice(0, 3)})
        </button>

        <button
          type="button"
          onClick={() => {
            setAnio(now.getFullYear());
            setMes(now.getMonth() + 1);
          }}
          className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
            isCurrentNaturalMonth
              ? 'bg-sky-50 text-sky-700 border-sky-300'
              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50'
          }`}
        >
          Mes actual ({MESES[now.getMonth()].slice(0, 3)})
        </button>

        {/* Live Sync Status indicator for multi-user collaboration */}
        <button
          type="button"
          onClick={() => fetchDashboard(anio, mes, true)}
          title="Sincronización en directo multiusuario activa (cada 10s con ETag / 304). Pulsa para refrescar al instante."
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 hover:border-emerald-300 transition-all cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="hidden sm:inline">En directo</span>
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>

        {currentUserRole === 'admin' && (
          <button
            type="button"
            onClick={() => onTogglePeriodAction(isClosed ? 'reabrir' : 'cerrar')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              isClosed
                ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                : 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
            }`}
          >
            {isClosed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            {isClosed ? 'Reabrir Mes' : 'Cerrar Mes'}
          </button>
        )}

        <a
          href={exportUrl}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors"
        >
          <Download className="w-4 h-4" />
          Exportar Excel
        </a>
      </div>
    </div>
  );
}


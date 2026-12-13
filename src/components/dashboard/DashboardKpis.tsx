import React from 'react';
import { Building2, CheckCircle2, Clock, AlertCircle } from 'lucide-react';

interface ScopeStats {
  liquidables: number;
  sin_movimiento: number;
  completadas: number;
  en_progreso: number;
  pendientes: number;
  totalChecks: number;
  checksDone: number;
  porcentajeEmpresas: number;
  porcentajeChecks: number;
}

interface DashboardKpisProps {
  scopeStats: ScopeStats;
  estadoFilter: string;
  setEstadoFilter: React.Dispatch<React.SetStateAction<string>>;
}

export function DashboardKpis({
  scopeStats,
  estadoFilter,
  setEstadoFilter,
}: DashboardKpisProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 w-full max-w-full">
      {/* Total Liquidables */}
      <button
        type="button"
        onClick={() => setEstadoFilter('all')}
        className="text-left bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 hover:border-sky-300 shadow-sm cursor-pointer transition-all min-w-0"
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider leading-tight">
            Empresas a Liquidar
          </span>
          <div className="p-1.5 sm:p-2 rounded-xl bg-sky-50 text-sky-600 shrink-0">
            <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
        </div>
        <div className="mt-1.5 sm:mt-2 flex items-baseline gap-1.5 sm:gap-2 flex-wrap">
          <span className="text-xl sm:text-2xl font-black text-slate-900">{scopeStats.liquidables}</span>
          {scopeStats.sin_movimiento > 0 && (
            <span className="text-[10px] sm:text-xs text-slate-400">
              +{scopeStats.sin_movimiento} sin mov.
            </span>
          )}
        </div>
        <div className="mt-1.5 sm:mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-sky-500 transition-all duration-300"
            style={{ width: `${scopeStats.porcentajeChecks}%` }}
          />
        </div>
        <p className="mt-1 text-[10px] sm:text-[11px] text-slate-500 truncate">
          Controles: {scopeStats.checksDone}/{scopeStats.totalChecks} ({scopeStats.porcentajeChecks}%)
        </p>
      </button>

      {/* Completadas 100% */}
      <button
        type="button"
        onClick={() => setEstadoFilter(estadoFilter === 'completada' ? 'solo_pendientes' : 'completada')}
        className={`text-left bg-white p-3 sm:p-4 rounded-2xl border transition-all cursor-pointer shadow-sm min-w-0 ${
          estadoFilter === 'completada'
            ? 'border-emerald-500 ring-2 ring-emerald-500/20'
            : 'border-slate-200 hover:border-emerald-300'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
            Hechas 100%
          </span>
          <div className="p-1.5 sm:p-2 rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
        </div>
        <div className="mt-1.5 sm:mt-2 flex items-baseline gap-1.5 sm:gap-2 flex-wrap">
          <span className="text-xl sm:text-2xl font-black text-emerald-600">
            {scopeStats.completadas}
          </span>
          <span className="text-[10px] sm:text-xs font-bold text-emerald-700 bg-emerald-50 px-1.5 sm:px-2 py-0.5 rounded-full">
            {scopeStats.porcentajeEmpresas}%
          </span>
        </div>
        <p className="mt-1 sm:mt-2 text-[10px] sm:text-[11px] text-slate-500 truncate">Clic para filtrar hechas</p>
      </button>

      {/* En Progreso */}
      <button
        type="button"
        onClick={() => setEstadoFilter(estadoFilter === 'en_progreso' ? 'solo_pendientes' : 'en_progreso')}
        className={`text-left bg-white p-3 sm:p-4 rounded-2xl border transition-all cursor-pointer shadow-sm min-w-0 ${
          estadoFilter === 'en_progreso'
            ? 'border-amber-500 ring-2 ring-amber-500/20'
            : 'border-slate-200 hover:border-amber-300'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
            En Progreso
          </span>
          <div className="p-1.5 sm:p-2 rounded-xl bg-amber-50 text-amber-600 shrink-0">
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
        </div>
        <div className="mt-1.5 sm:mt-2">
          <span className="text-xl sm:text-2xl font-black text-amber-600">
            {scopeStats.en_progreso}
          </span>
        </div>
        <p className="mt-1 sm:mt-2 text-[10px] sm:text-[11px] text-slate-500 truncate">Clic para filtrar en progreso</p>
      </button>

      {/* Pendientes */}
      <button
        type="button"
        onClick={() => setEstadoFilter(estadoFilter === 'pendiente' ? 'solo_pendientes' : 'pendiente')}
        className={`text-left bg-white p-3 sm:p-4 rounded-2xl border transition-all cursor-pointer shadow-sm min-w-0 ${
          estadoFilter === 'pendiente'
            ? 'border-rose-500 ring-2 ring-rose-500/20'
            : 'border-slate-200 hover:border-rose-300'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
            Pendientes
          </span>
          <div className="p-1.5 sm:p-2 rounded-xl bg-rose-50 text-rose-600 shrink-0">
            <AlertCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
        </div>
        <div className="mt-1.5 sm:mt-2">
          <span className="text-xl sm:text-2xl font-black text-rose-600">
            {scopeStats.pendientes}
          </span>
        </div>
        <p className="mt-1 sm:mt-2 text-[10px] sm:text-[11px] text-slate-500 truncate">Clic para filtrar pendientes</p>
      </button>
    </div>
  );
}

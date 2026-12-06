import React from 'react';
import { Users, UserCheck, Sparkles, CheckCircle } from 'lucide-react';
import type { EmpresaControlMensual, TrabajadoraResumen } from '@/lib/types';

interface WorkerProgressGridProps {
  workers: TrabajadoraResumen[];
  empresas: EmpresaControlMensual[];
  mesNombre: string;
  currentUserId?: number;
  trabajadoraFilter: string;
  setTrabajadoraFilter: React.Dispatch<React.SetStateAction<string>>;
}

export function WorkerProgressGrid({
  workers,
  empresas,
  mesNombre,
  currentUserId,
  trabajadoraFilter,
  setTrabajadoraFilter,
}: WorkerProgressGridProps) {
  if (!workers || workers.length === 0) return null;

  // Single O(N) pass to aggregate live counts per worker (including optimistic state)
  const statsByWorker = React.useMemo(() => {
    const map = new Map<number, { done: number; liq: number }>();
    for (const e of empresas) {
      if (!e.trabajadora_id) continue;
      let s = map.get(e.trabajadora_id);
      if (!s) {
        s = { done: 0, liq: 0 };
        map.set(e.trabajadora_id, s);
      }
      if (e.estado !== 'sin_movimiento') {
        s.liq++;
        if (e.estado === 'completada') s.done++;
      }
    }
    return map;
  }, [empresas]);

  // Check if current user has reached 100% of her portfolio
  const currentUserObj = workers.find((w) => w.id === currentUserId);
  const myStats = currentUserId ? statsByWorker.get(currentUserId) : null;
  const currentLiq = myStats?.liq || 0;
  const currentDone = myStats?.done || 0;
  const isCurrentUserCelebration = currentLiq > 0 && currentDone === currentLiq;

  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
      {/* 100% Portfolio Celebration Banner */}
      {isCurrentUserCelebration && (
        <div className="p-3 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 text-white rounded-xl shadow-sm flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-amber-200 animate-pulse" />
            <span className="text-xs sm:text-sm font-bold">
              🎉 ¡Enhorabuena {currentUserObj?.display_name}! Has completado el 100% de tu cartera de {mesNombre}.
            </span>
          </div>
          <span className="text-[11px] font-extrabold bg-white/20 px-2.5 py-1 rounded-full uppercase tracking-wider shrink-0">
            {currentDone}/{currentLiq} Hechas
          </span>
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-sky-600" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Reparto por Trabajadora ({mesNombre})
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {currentUserId && trabajadoraFilter !== String(currentUserId) && (
            <button
              type="button"
              onClick={() => setTrabajadoraFilter(String(currentUserId))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold border border-sky-200 cursor-pointer transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Solo mis empresas
            </button>
          )}
          {trabajadoraFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setTrabajadoraFilter('all')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              Ver todas las empresas
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {workers.map((w) => {
          const stats = statsByWorker.get(w.id);
          const wLiq = stats ? stats.liq : Math.max(0, w.total_empresas - w.sin_movimiento);
          const wDone = stats ? stats.done : w.completadas;
          const wPct = wLiq > 0 ? Math.round((wDone / wLiq) * 100) : 0;
          const isSelected = trabajadoraFilter === String(w.id);
          const isFinished = wPct === 100 && wLiq > 0;

          return (
            <button
              key={w.id}
              type="button"
              onClick={() => setTrabajadoraFilter(isSelected ? 'all' : String(w.id))}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative overflow-hidden ${
                isSelected
                  ? 'bg-sky-50/70 border-sky-400 ring-2 ring-sky-500/20'
                  : isFinished
                  ? 'bg-emerald-50/50 border-emerald-300 hover:border-emerald-400'
                  : 'bg-slate-50/70 border-slate-200 hover:bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: w.color }}
                  />
                  <span className="text-sm font-bold text-slate-800 truncate">
                    {w.display_name}
                    {currentUserId === w.id ? ' (Tú)' : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {isFinished && <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  <span className="text-xs font-extrabold text-slate-700 tabular-nums">
                    {wDone}/{wLiq}
                  </span>
                </div>
              </div>
              <div className="mt-2 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full transition-all duration-300 rounded-full"
                  style={{
                    width: `${wPct}%`,
                    backgroundColor: isFinished ? '#10b981' : w.color,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

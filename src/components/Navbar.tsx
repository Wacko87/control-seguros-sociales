'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CheckSquare,
  Building2,
  ClipboardList,
  Users,
  LogOut,
  Menu,
  X,
  Sparkles,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from './AppProviders';
import { api } from '@/lib/api-client';

interface NavbarProps {
  children?: React.ReactNode;
}

export default function Navbar({ children }: NavbarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Load sidebar collapsed preference from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('control_ss_sidebar_collapsed');
      if (saved !== null) {
        setIsCollapsed(saved === 'true');
      }
    } catch {}
  }, []);

  const toggleSidebar = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('control_ss_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const handleLogout = async () => {
    try {
      await api.auth.logout();
    } finally {
      window.location.href = '/login';
    }
  };

  // Helper: Calculate TGSS Red System Deadlines
  const getTgssDeadlineInfo = () => {
    const now = new Date();
    const day = now.getDate();
    const totalDaysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

    if (day <= 15) {
      const daysLeft = 15 - day;
      return {
        phase: 'Fase 1: Envío de Bases',
        desc: daysLeft === 0 ? '¡Hoy corte 1er borrador!' : `${daysLeft} día${daysLeft > 1 ? 's' : ''} para corte de bases (día 15)`,
        badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
        dotClass: 'bg-sky-500',
        urgent: false,
      };
    } else if (day <= 22) {
      const daysLeft = 22 - day;
      const isUrgent = daysLeft <= 2;
      return {
        phase: 'Fase 2: Domiciliaciones',
        desc:
          daysLeft === 0
            ? '¡Último día de Domiciliación (23:59h)!'
            : `${daysLeft} día${daysLeft > 1 ? 's' : ''} para cierre domiciliaciones (día 22)`,
        badgeClass: isUrgent
          ? 'bg-amber-100 text-amber-900 border-amber-300 font-bold'
          : 'bg-amber-50 text-amber-800 border-amber-200',
        dotClass: isUrgent ? 'bg-amber-500 animate-ping' : 'bg-amber-500',
        urgent: isUrgent,
      };
    } else {
      const daysLeft = totalDaysInMonth - day;
      const isUrgent = daysLeft <= 1;
      return {
        phase: 'Fase 3: Pago Electrónico',
        desc:
          daysLeft === 0
            ? '¡Cierre improrrogable de mes hoy!'
            : `${daysLeft} día${daysLeft > 1 ? 's' : ''} para fin de mes (RLC y CRA)`,
        badgeClass: isUrgent
          ? 'bg-rose-100 text-rose-900 border-rose-300 font-bold'
          : 'bg-indigo-50 text-indigo-800 border-indigo-200',
        dotClass: isUrgent ? 'bg-rose-500 animate-ping' : 'bg-indigo-500',
        urgent: isUrgent,
      };
    }
  };

  const tgss = getTgssDeadlineInfo();

  // On Login page, render children directly without sidebar or top header
  if (pathname === '/login') {
    return <>{children}</>;
  }

  const navItems = [
    { name: 'Control Mensual', href: '/', icon: CheckSquare, tourId: 'nav-control' },
    { name: 'Empresas', href: '/empresas', icon: Building2, tourId: 'nav-empresas' },
    { name: 'Convenios y Controles', href: '/convenios', icon: ClipboardList, tourId: 'nav-convenios' },
    { name: 'Equipo y Ajustes', href: '/ajustes', icon: Users, tourId: 'nav-ajustes' },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-100 font-sans w-full max-w-full">
      {/* DESKTOP SIDEBAR — EXECUTIVE NAVY / SLATE (FIXED FULL HEIGHT) */}
      <aside
        className={`hidden lg:flex fixed top-0 left-0 bottom-0 h-screen shrink-0 bg-[#090d16] text-slate-300 border-r border-slate-800/90 flex-col justify-between shadow-2xl z-30 transition-all duration-300 ease-in-out overflow-y-auto overflow-x-hidden ${
          isCollapsed ? 'w-20' : 'w-72'
        }`}
      >
        <div className="flex flex-col">
          {/* TOP ACTION BAR: COLLAPSE TOGGLE */}
          <div
            className={`flex items-center ${
              isCollapsed ? 'justify-center' : 'justify-between'
            } px-4 pt-3 pb-1.5`}
          >
            {!isCollapsed && (
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
                Menú Principal
              </span>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title={isCollapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 text-slate-300" />
              ) : (
                <PanelLeftClose className="w-4 h-4 text-slate-400 hover:text-white" />
              )}
            </button>
          </div>

          {/* BRAND LOGO CARD (CLEAN, NO OVERLAPPING BUTTONS) */}
          <div className="px-3.5 pb-3 border-b border-slate-800/80">
            {isCollapsed ? (
              /* COMPACT LOGO (ICON MODE) */
              <Link
                href="/"
                className="flex items-center justify-center pt-1 group"
                title="Asesoría Callejón - Ir a Control Mensual"
              >
                <div className="w-11 h-11 bg-white rounded-xl shadow-md border border-white/20 flex items-center justify-center p-1 group-hover:scale-105 transition-transform">
                  <img
                    src="/logo.webp"
                    alt="AC"
                    className="w-full h-full object-contain"
                  />
                </div>
              </Link>
            ) : (
              /* FULL PROMINENT BRAND CARD */
              <Link
                href="/"
                className="block group"
                title="Ir al Control Mensual de Seguros Sociales"
              >
                <div className="bg-white/95 hover:bg-white p-3.5 rounded-2xl shadow-lg border border-white/20 flex flex-col items-center justify-center text-center transition-all duration-200 group-hover:shadow-blue-500/10 group-hover:border-blue-200">
                  <img
                    src="/logo.webp"
                    alt="Asesoría Callejón"
                    className="h-14 w-auto object-contain max-w-[190px] drop-shadow-xs mb-1 transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600"></span>
                    <span className="text-[10px] font-extrabold text-slate-600 tracking-wider uppercase">
                      Gestión Laboral & SS
                    </span>
                  </div>
                </div>
              </Link>
            )}
          </div>

          {/* VERTICAL NAVIGATION */}
          <div className="px-3 py-4">
            {!isCollapsed && (
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-3 mb-2">
                Módulos Principales
              </div>
            )}
            <nav className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    data-tour={item.tourId}
                    title={isCollapsed ? item.name : undefined}
                    className={`flex items-center gap-3.5 rounded-xl font-semibold text-sm transition-all duration-150 ${
                      isCollapsed ? 'justify-center p-3' : 'px-3.5 py-2.5'
                    } ${
                      isActive
                        ? 'bg-blue-600 text-white font-bold shadow-lg shadow-blue-500/25 border border-blue-500/40'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/70 border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 transition-colors ${
                        isActive ? 'text-blue-100' : 'text-slate-400 group-hover:text-slate-200'
                      }`}
                    />
                    {!isCollapsed && <span className="truncate">{item.name}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        {/* SIDEBAR FOOTER: TOUR & USER SESSION */}
        <div className="p-3 border-t border-slate-800/90 bg-slate-900/40 space-y-3">
          {/* TOUR TRIGGER BUTTON */}
          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(new CustomEvent('trigger-app-tour'));
            }}
            data-tour="tour-trigger"
            title="Iniciar el tour guiado por la aplicación"
            className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-850 hover:bg-slate-800 text-slate-200 hover:text-white text-xs font-bold transition-all border border-slate-700/60 shadow-xs cursor-pointer active:scale-98 ${
              isCollapsed ? 'px-2' : 'px-3'
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
            {!isCollapsed && <span>Guía Rápida / Tour</span>}
          </button>

          {/* USER INFO & LOGOUT */}
          <div
            className={`pt-2 border-t border-slate-800/60 flex items-center ${
              isCollapsed ? 'flex-col gap-2 justify-center' : 'justify-between'
            }`}
          >
            {user ? (
              <Link
                href="/ajustes"
                className="flex items-center gap-2.5 min-w-0 group hover:opacity-90 transition-opacity"
                title={`Conectada como ${user.display_name}`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0 ring-2 ring-slate-800 shadow-xs"
                  style={{ backgroundColor: user.color || '#3b82f6' }}
                />
                {!isCollapsed && (
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-200 truncate">{user.display_name}</p>
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
                      {user.role === 'admin' ? 'Administrador' : 'Laboral'}
                    </p>
                  </div>
                )}
              </Link>
            ) : (
              !isCollapsed && (
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Asesoría Callejón</span>
                </div>
              )
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-slate-800 border border-transparent hover:border-slate-700 transition-all cursor-pointer"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {/* STATUS PILL */}
          {!isCollapsed && (
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 px-1">
              <span>v2.5.0 Pro</span>
              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                En línea
              </span>
            </div>
          )}
        </div>
      </aside>

      {/* MOBILE TOPBAR — EXECUTIVE NAVY */}
      <header className="lg:hidden sticky top-0 z-40 bg-[#090d16] border-b border-slate-800 shadow-md w-full max-w-full">
        <div className="px-3 sm:px-4 py-2.5 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="h-9 sm:h-10 px-2 sm:px-2.5 bg-white rounded-xl flex items-center justify-center shadow-sm border border-white/20 shrink-0">
              <img
                src="/logo.webp"
                alt="Asesoría Callejón"
                className="h-6 sm:h-7 w-auto object-contain max-w-[100px] sm:max-w-[120px]"
              />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-white block leading-tight truncate">
                Asesoría Callejón
              </span>
              <span className="text-[10px] text-slate-400 font-medium block truncate">Control Seguros Sociales</span>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('trigger-app-tour'))}
              className="p-1.5 sm:p-2 rounded-xl bg-slate-800 text-amber-400 border border-slate-700 cursor-pointer"
              title="Guía rápida"
            >
              <Sparkles className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="p-1.5 sm:p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Abrir menú"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* MOBILE DRAWER */}
        {mobileOpen && (
          <div className="border-t border-slate-800 p-4 bg-[#0d1322] space-y-4 shadow-2xl animate-in fade-in slide-in-from-top-2 duration-200">
            {/* BRAND LOGO CARD MOBILE */}
            <div className="text-center py-2 border-b border-slate-800">
              <div className="bg-white p-3 rounded-2xl shadow-sm border border-white/20 inline-block mb-2">
                <img
                  src="/logo.webp"
                  alt="Asesoría Callejón"
                  className="h-12 w-auto object-contain max-w-[180px] mx-auto"
                />
              </div>
              <p className="text-sm font-bold text-white">Asesoría Callejón</p>
              <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                Portal de Seguros Sociales
              </span>
            </div>

            <nav className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                      isActive
                        ? 'bg-blue-600 text-white font-bold shadow-md shadow-blue-500/25'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.name}
                  </Link>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                window.dispatchEvent(new CustomEvent('trigger-app-tour'));
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              Guía / Tour interactivo
            </button>

            {user && (
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: user.color || '#3b82f6' }}
                  />
                  <span className="text-xs font-bold text-slate-200">{user.display_name}</span>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-400 hover:bg-slate-800 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Salir
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* MAIN CONTENT WORKSPACE */}
      <div
        className={`flex-1 flex flex-col min-w-0 bg-slate-100 w-full max-w-full transition-all duration-300 ease-in-out ${
          isCollapsed ? 'lg:pl-20' : 'lg:pl-72'
        }`}
      >
        {/* TOP STATUS BAR HEADER (DESKTOP) */}
        <header className="hidden lg:flex h-14 bg-white border-b border-slate-200/80 px-6 sm:px-8 items-center justify-between sticky top-0 z-20 shadow-2xs">
          {/* DESPACHO IDENTITY & TGSS DEADLINE COUNTDOWN */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/60">
                Despacho
              </span>
              <span className="text-xs font-bold text-slate-700 hidden sm:inline">
                Asesoría Laboral Callejón S.L.P.
              </span>
            </div>

            {/* TGSS DEADLINE LIVE COUNTDOWN BADGE */}
            <div
              className={`flex items-center gap-2 px-3 py-1 rounded-full border text-xs shadow-2xs transition-all ${tgss.badgeClass}`}
              title="Cuenta regresiva según el calendario oficial del Sistema RED / SILTRA de la TGSS"
            >
              <span className="relative flex h-2 w-2">
                <span className={`rounded-full h-2 w-2 ${tgss.dotClass}`}></span>
              </span>
              <span className="font-extrabold tracking-tight">{tgss.phase}:</span>
              <span className="font-semibold">{tgss.desc}</span>
            </div>
          </div>

          {/* RIGHT SIDE: DB STATUS & USER PROFILE */}
          <div className="flex items-center gap-5 text-xs">
            <span className="text-slate-500 font-medium flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              Base de Datos Conectada
            </span>
            {user && (
              <div className="flex items-center gap-2 pl-4 border-l border-slate-200">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: user.color || '#3b82f6' }}
                />
                <span className="font-bold text-slate-800">{user.display_name}</span>
              </div>
            )}
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 relative z-10 min-w-0">
          {children}
        </main>

        {/* FOOTER */}
        <footer className="border-t border-slate-200 bg-white/70 py-4 text-center text-xs text-slate-500 relative z-10 w-full max-w-full">
          <p>
            Asesoría Callejón &bull; Control Mensual de Seguros Sociales por Convenios &bull; Base de Datos Local
          </p>
        </footer>
      </div>
    </div>
  );
}

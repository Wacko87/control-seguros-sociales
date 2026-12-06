'use client';

import React, { createContext, useContext, useState, useCallback, useEffect, Suspense } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import type { AppUser } from '@/lib/types';
import { AppTourController } from './AppTour';

interface AuthContextValue {
  user: AppUser | null;
  setUser: React.Dispatch<React.SetStateAction<AppUser | null>>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  setUser: () => {},
  refreshUser: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface ToastContextValue {
  success: (msg: string) => void;
  error: (msg: string) => void;
  info: (msg: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  success: () => {},
  error: () => {},
  info: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function AppProviders({
  initialUser,
  children,
}: {
  initialUser: AppUser | null;
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<AppUser | null>(initialUser);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const json = await res.json();
        if (json.authenticated && json.user) {
          setUser(json.user);
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const pushToast = useCallback((type: ToastItem['type'], message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const toastApi = React.useMemo<ToastContextValue>(
    () => ({
      success: (msg: string) => pushToast('success', msg),
      error: (msg: string) => pushToast('error', msg),
      info: (msg: string) => pushToast('info', msg),
    }),
    [pushToast]
  );

  return (
    <AuthContext.Provider value={{ user, setUser, refreshUser }}>
      <ToastContext.Provider value={toastApi}>
        {children}

        <Suspense fallback={null}>
          <AppTourController />
        </Suspense>

        {/* Toast Container */}
          {toasts.length > 0 && (
            <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
              {toasts.map((t) => (
                <div
                  key={t.id}
                  className={`pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-2xl shadow-xl border text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-200 ${
                    t.type === 'success'
                      ? 'bg-emerald-950 text-emerald-50 border-emerald-700'
                      : t.type === 'error'
                      ? 'bg-rose-950 text-rose-50 border-rose-700'
                      : 'bg-slate-900 text-slate-50 border-slate-700'
                  }`}
                >
                  {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
                  {t.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />}
                  {t.type === 'info' && <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />}
                  <span className="flex-1 leading-relaxed">{t.message}</span>
                  <button
                    type="button"
                    onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                    className="text-white/60 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
      </ToastContext.Provider>
    </AuthContext.Provider>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Save, UserCheck } from 'lucide-react';
import { useAuth, useToast } from '@/components/AppProviders';
import { api, ApiError } from '@/lib/api-client';

interface ProfilePanelProps {
  onUpdated: () => Promise<void> | void;
}

export function ProfilePanel({ onUpdated }: ProfilePanelProps) {
  const { user: currentUser, refreshUser } = useAuth();
  const toast = useToast();

  const [myDisplayName, setMyDisplayName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showMyPasswords, setShowMyPasswords] = useState(false);
  const [savingMe, setSavingMe] = useState(false);

  useEffect(() => {
    if (currentUser?.display_name) {
      setMyDisplayName(currentUser.display_name);
    }
  }, [currentUser]);

  const handleSaveMyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword) {
      if (newPassword.length < 6) {
        toast.error('La nueva contraseña debe tener al menos 6 caracteres.');
        return;
      }
      if (newPassword !== confirmNewPassword) {
        toast.error('Las contraseñas nuevas no coinciden.');
        return;
      }
    }

    setSavingMe(true);
    try {
      await api.auth.updateMe({
        display_name: myDisplayName,
        currentPassword: newPassword ? currentPassword : '',
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      await refreshUser();
      await onUpdated();
      toast.success('Tu perfil se ha actualizado correctamente.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error de conexión al guardar el perfil.');
    } finally {
      setSavingMe(false);
    }
  };

  return (
    <div
      data-tour="ajustes-my-profile"
      className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
    >
      <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <UserCheck className="w-5 h-5 text-sky-600" />
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Mi Perfil y Contraseña</h2>
            <p className="text-xs text-slate-500">
              Conectada como <span className="font-mono font-semibold">{currentUser?.username}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowMyPasswords(!showMyPasswords)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
        >
          {showMyPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          {showMyPasswords ? 'Ocultar claves' : 'Ver claves'}
        </button>
      </div>

      <form onSubmit={handleSaveMyProfile} className="p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Nombre visible
            </label>
            <input
              type="text"
              required
              value={myDisplayName}
              onChange={(e) => setMyDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Contraseña actual
            </label>
            <input
              type={showMyPasswords ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Solo si cambias clave"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Nueva contraseña
            </label>
            <input
              type={showMyPasswords ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mín. 6 caracteres"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Repetir nueva
            </label>
            <input
              type={showMyPasswords ? 'text' : 'password'}
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="Confirma la contraseña"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingMe}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savingMe ? 'Guardando...' : 'Actualizar Mi Perfil'}
          </button>
        </div>
      </form>
    </div>
  );
}

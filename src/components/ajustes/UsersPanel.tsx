'use client';

import React, { useState } from 'react';
import { Edit3, Eye, EyeOff, KeyRound, Save, Trash2, UserPlus, Users } from 'lucide-react';
import { useAuth, useToast } from '@/components/AppProviders';
import { ConfirmModal, Modal } from '@/components/Modal';
import { api, ApiError } from '@/lib/api-client';
import type { AppUser, UserRole } from '@/lib/types';

const USER_COLORS = [
  '#0284c7',
  '#7c3aed',
  '#059669',
  '#d97706',
  '#e11d48',
  '#0d9488',
  '#4f46e5',
  '#0f172a',
];

interface UsersPanelProps {
  users: AppUser[];
  loading: boolean;
  isAdmin: boolean;
  onChanged: () => Promise<void> | void;
}

export function UsersPanel({ users, loading, isAdmin, onChanged }: UsersPanelProps) {
  const { user: currentUser, refreshUser } = useAuth();
  const toast = useToast();

  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [uUsername, setUUsername] = useState('');
  const [uDisplayName, setUDisplayName] = useState('');
  const [uRole, setURole] = useState<UserRole>('trabajadora');
  const [uColor, setUColor] = useState('#0284c7');
  const [uPassword, setUPassword] = useState('');
  const [showUPassword, setShowUPassword] = useState(false);
  const [uActive, setUActive] = useState(true);
  const [uError, setUError] = useState<string | null>(null);
  const [savingUser, setSavingUser] = useState(false);

  const [deletingUser, setDeletingUser] = useState<AppUser | null>(null);
  const [deletingUserWorking, setDeletingUserWorking] = useState(false);

  const openCreateUser = () => {
    setEditingUser(null);
    setUUsername('');
    setUDisplayName('');
    setURole('trabajadora');
    setUColor('#0284c7');
    setUPassword('');
    setShowUPassword(false);
    setUActive(true);
    setUError(null);
    setUserModalOpen(true);
  };

  const openEditUser = (u: AppUser) => {
    setEditingUser(u);
    setUUsername(u.username);
    setUDisplayName(u.display_name);
    setURole(u.role);
    setUColor(u.color || '#0284c7');
    setUPassword('');
    setShowUPassword(false);
    setUActive(u.active);
    setUError(null);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUError(null);
    if (uPassword.trim() && uPassword.trim().length < 6) {
      setUError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setSavingUser(true);
    try {
      const payload = {
        username: uUsername,
        display_name: uDisplayName,
        role: uRole,
        color: uColor,
        active: uActive,
        ...(uPassword.trim() ? { password: uPassword.trim() } : {}),
      };
      if (editingUser) {
        await api.users.update(editingUser.id, payload);
      } else {
        await api.users.create(payload);
      }
      setUserModalOpen(false);
      toast.success(editingUser ? 'Perfil actualizado.' : 'Perfil creado.');
      await refreshUser();
      await onChanged();
    } catch (err) {
      setUError(err instanceof ApiError ? err.message : 'Error de red al guardar el perfil.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingUser) return;
    setDeletingUserWorking(true);
    try {
      await api.users.remove(deletingUser.id);
      toast.success(`Perfil "${deletingUser.display_name}" eliminado.`);
      setDeletingUser(null);
      await onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error de conexión al eliminar el perfil.');
    } finally {
      setDeletingUserWorking(false);
    }
  };

  return (
    <>
      <div
        data-tour="ajustes-team"
        className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
      >
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-indigo-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Perfiles del Equipo ({users.length})
              </h2>
              <p className="text-xs text-slate-500">
                {isAdmin
                  ? 'Personaliza los nombres, colores, roles y contraseñas del equipo'
                  : 'Compañeras activas en la asesoría'}
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={openCreateUser}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Nuevo Perfil
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Cargando equipo...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-6">
            {users.map((u) => (
              <div
                key={u.id}
                className={`p-4 rounded-2xl border transition-all ${
                  u.active
                    ? 'bg-white border-slate-200'
                    : 'bg-slate-50 border-slate-200 opacity-70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-extrabold text-sm shrink-0 shadow-sm"
                      style={{ backgroundColor: u.color || '#0284c7' }}
                    >
                      {u.display_name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-sm truncate flex items-center gap-1.5">
                        <span className="truncate">{u.display_name}</span>
                        {!u.active && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-200 text-slate-700 shrink-0">
                            Inactivo
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">@{u.username}</div>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditUser(u)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 cursor-pointer"
                        title="Editar perfil"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {u.id !== currentUser?.id && (
                        <button
                          type="button"
                          onClick={() => setDeletingUser(u)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Eliminar perfil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">
                    {u.empresas_count || 0} empresas asignadas
                  </span>
                  <span className="text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    Activa
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? 'Editar Perfil' : 'Nuevo Perfil de Usuario'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveUser} className="p-6 space-y-4">
          {uError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {uError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Usuario login *
              </label>
              <input
                type="text"
                required
                value={uUsername}
                onChange={(e) => setUUsername(e.target.value)}
                placeholder="laura"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Nombre visible *
              </label>
              <input
                type="text"
                required
                value={uDisplayName}
                onChange={(e) => setUDisplayName(e.target.value)}
                placeholder="Laura G."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Rol
              </label>
              <select
                value={uRole}
                onChange={(e) => setURole(e.target.value as UserRole)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="trabajadora">Trabajadora</option>
                <option value="admin">Administrador</option>
                <option value="lector">Solo lectura (Supervisión)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                {editingUser ? 'Nueva Contraseña (opcional)' : 'Contraseña *'}
              </label>
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showUPassword ? 'text' : 'password'}
                  required={!editingUser}
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  placeholder={editingUser ? 'Sin cambios' : 'Mín. 6 caracteres'}
                  className="w-full pl-8 pr-9 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowUPassword(!showUPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showUPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Color identificador
            </label>
            <div className="flex items-center gap-2">
              {USER_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setUColor(col)}
                  className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                    uColor === col ? 'border-slate-900 scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>

          {editingUser && (
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={uActive}
                onChange={(e) => setUActive(e.target.checked)}
                className="rounded border-slate-300 text-sky-600"
              />
              Perfil activo (puede iniciar sesión)
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingUser}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingUser ? 'Guardando...' : 'Guardar Perfil'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deletingUser)}
        onClose={() => setDeletingUser(null)}
        onConfirm={handleDeleteUser}
        loading={deletingUserWorking}
        title="Eliminar perfil"
        message={`¿Seguro que quieres eliminar el perfil "${deletingUser?.display_name}"? Sus empresas quedarán sin asignar.`}
        confirmLabel="Sí, eliminar"
      />
    </>
  );
}

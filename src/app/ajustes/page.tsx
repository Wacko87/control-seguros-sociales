'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  KeyRound,
  Edit3,
  Trash2,
  Save,
  ShieldAlert,
  UserCheck,
  Eye,
  EyeOff,
  History,
  Database,
  Check,
  Lock,
  MessageCircle,
  Phone,
  RotateCcw,
  Sparkles,
  Activity,
  Upload,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { useAuth, useToast } from '@/components/AppProviders';
import { ConfirmModal, Modal } from '@/components/Modal';
import type { AppUser, AuditLogEntry, UserRole } from '@/lib/types';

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

export default function AjustesPage() {
  const { user: currentUser, refreshUser } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState<AppUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Own profile password form
  const [myDisplayName, setMyDisplayName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showMyPasswords, setShowMyPasswords] = useState(false);
  const [savingMe, setSavingMe] = useState(false);

  // Admin user modal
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

  // Confirm modals
  const [deletingUser, setDeletingUser] = useState<AppUser | null>(null);
  const [deletingUserWorking, setDeletingUserWorking] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingDemo, setClearingDemo] = useState(false);

  const isAdmin = currentUser?.role === 'admin';
  const isOscar = !!currentUser && currentUser.username.toLowerCase() === 'oscar';

  // WhatsApp Gateway state
  const [waPhone, setWaPhone] = useState('');
  const [waStatus, setWaStatus] = useState<'assigned' | 'pending_assignment'>('pending_assignment');
  const [savingWa, setSavingWa] = useState(false);
  const [templateConvenio, setTemplateConvenio] = useState('');
  const [templateJornadas, setTemplateJornadas] = useState('');
  const [defaultTemplateConvenio, setDefaultTemplateConvenio] = useState('');
  const [defaultTemplateJornadas, setDefaultTemplateJornadas] = useState('');
  const [savingTmplConvenio, setSavingTmplConvenio] = useState(false);
  const [savingTmplJornadas, setSavingTmplJornadas] = useState(false);

  // Database Diagnostics & Restore
  const [dbDiagnostics, setDbDiagnostics] = useState<{
    sizeFormatted: string;
    walSizeFormatted: string;
    integrity: string;
    totalEmpresas: number;
    totalMarcas: number;
    totalUsuarios: number;
    journalMode: string;
  } | null>(null);
  const [loadingDiagnostics, setLoadingDiagnostics] = useState(false);
  const [optimizingDb, setOptimizingDb] = useState(false);
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoringDb, setRestoringDb] = useState(false);

  const loadDiagnostics = useCallback(async () => {
    if (!isOscar) return;
    setLoadingDiagnostics(true);
    try {
      const res = await fetch('/api/audit?action=diagnostics');
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.diagnostics) {
        setDbDiagnostics(json.diagnostics);
      }
    } catch {
    } finally {
      setLoadingDiagnostics(false);
    }
  }, [isOscar]);

  const handleOptimizeDb = async () => {
    setOptimizingDb(true);
    try {
      const res = await fetch('/api/audit?action=optimize', { method: 'POST' });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        toast.success(json.message || 'Base de datos optimizada correctamente.');
        await loadDiagnostics();
      } else {
        toast.error(json?.error || 'Error al optimizar la base de datos.');
      }
    } catch {
      toast.error('Error de conexión al optimizar base de datos.');
    } finally {
      setOptimizingDb(false);
    }
  };

  const handleRestoreDb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreFile) {
      toast.error('Por favor, selecciona un archivo .sqlite de respaldo.');
      return;
    }
    setRestoringDb(true);
    try {
      const fd = new FormData();
      fd.append('file', restoreFile);
      const res = await fetch('/api/audit?action=restore', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        toast.success('¡Base de datos restaurada correctamente! Reiniciando vista...');
        setRestoreModalOpen(false);
        setRestoreFile(null);
        setTimeout(() => {
          window.location.reload();
        }, 1200);
      } else {
        toast.error(json?.error || 'Error al restaurar la copia de seguridad.');
      }
    } catch {
      toast.error('Error de red al subir la copia de seguridad.');
    } finally {
      setRestoringDb(false);
    }
  };

  useEffect(() => {
    fetch('/api/whatsapp')
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && data.config) {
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
      const res = await fetch('/api/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: waPhone }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success('Configuración de WhatsApp guardada.');
        setWaStatus(json.config.status);
      } else {
        throw new Error(json.error || 'Error al guardar');
      }
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo guardar la configuración.');
    } finally {
      setSavingWa(false);
    }
  };

  const handleSaveTemplateConvenio = async () => {
    setSavingTmplConvenio(true);
    try {
      const res = await fetch('/api/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateConvenio }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success('Plantilla de Cambio de Convenio guardada.');
      } else {
        toast.error(json.error || 'Error al guardar la plantilla.');
      }
    } catch {
      toast.error('Error de red al guardar la plantilla.');
    } finally {
      setSavingTmplConvenio(false);
    }
  };

  const handleSaveTemplateJornadas = async () => {
    setSavingTmplJornadas(true);
    try {
      const res = await fetch('/api/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateJornadas }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success('Plantilla de Solicitud de Jornadas Reales guardada.');
      } else {
        toast.error(json.error || 'Error al guardar la plantilla.');
      }
    } catch {
      toast.error('Error de red al guardar la plantilla.');
    } finally {
      setSavingTmplJornadas(false);
    }
  };

  useEffect(() => {
    if (currentUser?.display_name) {
      setMyDisplayName(currentUser.display_name);
    }
  }, [currentUser]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const promises: Promise<Response>[] = [fetch('/api/users')];
      if (isOscar) {
        promises.push(fetch('/api/audit?limit=40'));
        loadDiagnostics();
      }

      const [usrRes, auditRes] = await Promise.all(promises);
      const usrJson = await usrRes.json().catch(() => null);
      if (usrRes.ok && usrJson?.success) {
        setUsers(usrJson.users || []);
      }
      if (auditRes) {
        const auditJson = await auditRes.json().catch(() => null);
        if (auditRes.ok && auditJson?.success) {
          setAuditLogs(auditJson.logs || []);
        }
      }
    } catch {
      toast.error('Error al cargar los datos del equipo.');
    } finally {
      setLoading(false);
    }
  }, [isOscar, loadDiagnostics, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          display_name: myDisplayName,
          currentPassword: newPassword ? currentPassword : '',
          newPassword,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        toast.error(json?.error || 'No se pudo actualizar tu perfil.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      await refreshUser();
      await loadData();
      toast.success('Tu perfil se ha actualizado correctamente.');
    } catch {
      toast.error('Error de conexión al guardar el perfil.');
    } finally {
      setSavingMe(false);
    }
  };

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
      const url = editingUser ? `/api/users/${editingUser.id}` : '/api/users';
      const method = editingUser ? 'PUT' : 'POST';
      const payload: any = {
        username: uUsername,
        display_name: uDisplayName,
        role: uRole,
        color: uColor,
        active: uActive,
      };
      if (uPassword.trim()) payload.password = uPassword.trim();

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setUError(json?.error || 'Error al guardar el perfil.');
        return;
      }
      setUserModalOpen(false);
      toast.success(editingUser ? 'Perfil actualizado.' : 'Perfil creado.');
      await refreshUser();
      await loadData();
    } catch {
      setUError('Error de red al guardar el perfil.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingUser) return;
    setDeletingUserWorking(true);
    try {
      const res = await fetch(`/api/users/${deletingUser.id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        toast.error(json?.error || 'No se pudo eliminar el perfil.');
        return;
      }
      toast.success(`Perfil "${deletingUser.display_name}" eliminado.`);
      setDeletingUser(null);
      await loadData();
    } catch {
      toast.error('Error de conexión al eliminar el perfil.');
    } finally {
      setDeletingUserWorking(false);
    }
  };

  const handleClearEmpresas = async () => {
    setClearingDemo(true);
    try {
      const res = await fetch('/api/empresas?scope=all', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'VACIAR' }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'No se pudo vaciar la lista');
      }
      setConfirmClearOpen(false);
      toast.success(
        'Se ha creado un backup automático y se han vaciado las empresas. Ya puedes importar tu Excel.'
      );
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Error al vaciar empresas.');
    } finally {
      setClearingDemo(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
          Equipo, Perfiles y Ajustes
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Gestiona tu contraseña y los perfiles de acceso de las trabajadoras y responsables
        </p>
      </div>

      {/* Own Profile Section */}
      <div data-tour="ajustes-my-profile" className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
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

      {/* Team Management Section */}
      <div data-tour="ajustes-team" className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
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

      {/* Pasarela WhatsApp de la Asesoría */}
      {isAdmin && (
        <div data-tour="ajustes-whatsapp" className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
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

          <form onSubmit={handleSaveWa} className="flex flex-col sm:flex-row items-center gap-3 pt-2 border-t border-slate-100">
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

          {/* Plantillas Predeterminadas de Mensajes WhatsApp */}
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
              {/* Plantilla 1: Cambio de Convenio */}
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
                    {['{empresa}', '{convenio}', '{mes}', '{anio}'].map((v) => (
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
                    onClick={handleSaveTemplateConvenio}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingTmplConvenio ? 'Guardando...' : 'Guardar Plantilla'}</span>
                  </button>
                </div>
              </div>

              {/* Plantilla 2: Solicitud de Jornadas Reales (Agricultura) */}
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
                    {['{empresa}', '{convenio}', '{mes}', '{anio}'].map((v) => (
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
                    onClick={handleSaveTemplateJornadas}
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
      )}

      {/* Admin Backup, Diagnostics & Audit Log (Solo visible para Oscar) */}
      {isOscar && (
        <>
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600 shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Copia de Seguridad y Restauración (SQLite)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Descarga un snapshot íntegro consolidando el WAL activo, o restaura un backup previo con verificación automática de integridad.
                </p>
              </div>
            </div>
            <div className="flex items-center flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch('/api/audit?action=backup', { method: 'POST' });
                  if (!res.ok) return;
                  const blob = await res.blob();
                  const cd = res.headers.get('content-disposition') || '';
                  const match = cd.match(/filename="([^"]+)"/);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = match?.[1] || 'seguros_backup.sqlite';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-3 py-2 rounded-xl text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-center transition-colors cursor-pointer"
                title="Snapshot nativo SQLite listo para inspección directa o restauración"
              >
                Descargar .sqlite
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch('/api/audit?action=backup&encrypted=1', { method: 'POST' });
                  if (!res.ok) return;
                  const blob = await res.blob();
                  const cd = res.headers.get('content-disposition') || '';
                  const match = cd.match(/filename="([^"]+)"/);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = match?.[1] || 'seguros_backup.sqlite.enc';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-3 py-2 rounded-xl text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-center flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Snapshot cifrado con AES-256-GCM y clave derivada de AUTH_SECRET (100k PBKDF2) para almacenamiento externo seguro"
              >
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                Descargar Cifrado (.enc)
              </button>
              <button
                type="button"
                onClick={() => setRestoreModalOpen(true)}
                className="px-3 py-2 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-center flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Subir y restaurar un archivo de respaldo .sqlite con verificación de integridad"
              >
                <Upload className="w-3.5 h-3.5 text-indigo-600" />
                Restaurar Backup
              </button>
            </div>
          </div>

          {/* Salud y Mantenimiento SQLite */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-violet-50 text-violet-600 shrink-0">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    Salud y Mantenimiento de la Base de Datos
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      {dbDiagnostics?.integrity === 'ok' ? 'Integridad 100% OK' : 'Comprobando...'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Monitor en tiempo real del motor SQLite (WAL mode) con optimización de índices y limpieza de espacio en disco en caliente.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadDiagnostics}
                  disabled={loadingDiagnostics}
                  className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                  title="Actualizar diagnóstico de la base de datos"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingDiagnostics ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleOptimizeDb}
                  disabled={optimizingDb}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 transition-colors shadow-sm cursor-pointer disabled:opacity-60"
                  title="Ejecuta wal_checkpoint(TRUNCATE), VACUUM y ANALYZE para compactar y acelerar consultas"
                >
                  <Sparkles className={`w-3.5 h-3.5 text-amber-400 ${optimizingDb ? 'animate-spin' : ''}`} />
                  {optimizingDb ? 'Optimizando...' : 'Optimizar BD (VACUUM)'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Tamaño Base de Datos</span>
                <span className="text-sm font-extrabold text-slate-800 font-mono mt-0.5 block">
                  {dbDiagnostics?.sizeFormatted || '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Registro WAL Activo</span>
                <span className="text-sm font-extrabold text-slate-800 font-mono mt-0.5 block">
                  {dbDiagnostics?.walSizeFormatted || '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Empresas / Marcas</span>
                <span className="text-sm font-extrabold text-slate-800 font-mono mt-0.5 block">
                  {dbDiagnostics ? `${dbDiagnostics.totalEmpresas} / ${dbDiagnostics.totalMarcas}` : '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Modo Journal / Usuarios</span>
                <span className="text-sm font-extrabold text-slate-800 font-mono mt-0.5 block">
                  {dbDiagnostics ? `${dbDiagnostics.journalMode.toUpperCase()} · ${dbDiagnostics.totalUsuarios} usr` : '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center gap-2.5">
              <History className="w-5 h-5 text-slate-600" />
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Registro de Actividad Reciente
                </h2>
                <p className="text-xs text-slate-500">
                  Trazabilidad de marcas, desmarcaciones, cierres de mes y cambios masivos
                </p>
              </div>
            </div>
            {auditLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Todavía no hay eventos registrados en auditoría.
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono font-bold text-[10px]">
                        {log.accion}
                      </span>
                      <span className="font-bold text-slate-800">{log.user_nombre}</span>
                      {log.empresa_nombre && (
                        <span className="text-sky-700 font-semibold">{log.empresa_nombre}</span>
                      )}
                      <span className="text-slate-500">{log.detalle}</span>
                    </div>
                    <span className="text-slate-400 font-mono text-[11px] shrink-0">
                      {log.anio && log.mes ? `${String(log.mes).padStart(2, '0')}/${log.anio} · ` : ''}
                      {new Date(log.creado_en + 'Z').toLocaleString('es-ES', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-rose-200 shadow-sm p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Vaciar Empresas y Datos de Demostración
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Genera primero una copia de seguridad y vacía todas las empresas actuales antes de importar tu listado real.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 shrink-0 cursor-pointer"
            >
              Vaciar Empresas
            </button>
          </div>
        </>
      )}

      {/* Create / Edit User Modal */}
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

      {/* Modal Restaurar Base de Datos */}
      <Modal
        open={restoreModalOpen}
        onClose={() => !restoringDb && setRestoreModalOpen(false)}
        title="Restaurar Copia de Seguridad (.sqlite)"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleRestoreDb} className="p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-800 space-y-1">
              <p className="font-bold">Acción crítica de administración</p>
              <p>
                El archivo subido reemplazará el estado actual. El sistema comprobará primero la integridad (PRAGMA quick_check) y creará automáticamente una copia de seguridad previa antes de aplicar los cambios.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Seleccionar archivo de base de datos (.sqlite) *
            </label>
            <input
              type="file"
              accept=".sqlite,.db"
              required
              disabled={restoringDb}
              onChange={(e) => setRestoreFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer border border-slate-200 rounded-xl p-1.5"
            />
            {restoreFile && (
              <p className="text-[11px] text-slate-500 font-mono mt-1">
                Fichero: {restoreFile.name} ({(restoreFile.size / 1024).toFixed(1)} KB)
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={restoringDb}
              onClick={() => setRestoreModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={restoringDb || !restoreFile}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer disabled:opacity-50 shadow-sm"
            >
              <Upload className="w-3.5 h-3.5" />
              {restoringDb ? 'Verificando y restaurando...' : 'Restaurar y Reiniciar'}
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

      <ConfirmModal
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={handleClearEmpresas}
        loading={clearingDemo}
        title="Vaciar todas las empresas"
        message="Esta acción eliminará todas las empresas, notas y marcas mensuales actuales (tras guardar un backup automático en el servidor). Tus perfiles y convenios se conservarán."
        confirmLabel="Vaciar Empresas"
        requireText="VACIAR"
      />
    </div>
  );
}

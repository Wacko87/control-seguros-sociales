'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth, useToast } from '@/components/AppProviders';
import { AdminMaintenancePanel } from '@/components/ajustes/AdminMaintenancePanel';
import { ProfilePanel } from '@/components/ajustes/ProfilePanel';
import { UsersPanel } from '@/components/ajustes/UsersPanel';
import { WhatsAppPanel } from '@/components/ajustes/WhatsAppPanel';
import { api, type DbDiagnostics } from '@/lib/api-client';
import type { AppUser, AuditLogEntry } from '@/lib/types';

export default function AjustesPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const isAdmin = currentUser?.role === 'admin';
  const isOscar = currentUser?.username === 'oscar';

  const [users, setUsers] = useState<AppUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbDiagnostics, setDbDiagnostics] = useState<DbDiagnostics | null>(null);
  const [loadingDiagnostics, setLoadingDiagnostics] = useState(false);

  const loadDiagnostics = useCallback(async () => {
    if (!isOscar) return;
    setLoadingDiagnostics(true);
    try {
      const json = await api.audit.diagnostics();
      if (json.diagnostics) {
        setDbDiagnostics(json.diagnostics);
      }
    } catch {
      // Silencioso en carga inicial
    } finally {
      setLoadingDiagnostics(false);
    }
  }, [isOscar]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [usrJson, auditJson] = await Promise.all([
        api.users.list(),
        isOscar ? api.audit.listRecent(40) : Promise.resolve(null),
      ]);
      setUsers(usrJson.users || []);
      if (auditJson) {
        setAuditLogs(auditJson.logs || []);
      }
      if (isOscar) {
        loadDiagnostics();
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

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
          Ajustes y Equipo
        </h1>
        <p className="text-sm text-slate-500">
          Gestión de perfiles del equipo, cambio de contraseña y auditoría de actividad
        </p>
      </div>

      <ProfilePanel onUpdated={loadData} />

      <UsersPanel users={users} loading={loading} isAdmin={isAdmin} onChanged={loadData} />

      {isAdmin && <WhatsAppPanel />}

      {isOscar && (
        <AdminMaintenancePanel
          auditLogs={auditLogs}
          dbDiagnostics={dbDiagnostics}
          loadingDiagnostics={loadingDiagnostics}
          onRefreshDiagnostics={loadDiagnostics}
          onReloadAll={loadData}
        />
      )}
    </div>
  );
}

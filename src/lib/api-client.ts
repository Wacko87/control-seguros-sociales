import type {
  AppUser,
  AuditLogEntry,
  Convenio,
  DashboardMensualResponse,
  Empresa,
  ModalidadPago,
  UserRole,
} from './types';

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  redirectOn401?: boolean;
}

function handleUnauthorized(status: number, redirectOn401 = true) {
  if (
    status === 401 &&
    redirectOn401 &&
    typeof window !== 'undefined' &&
    window.location.pathname !== '/login'
  ) {
    window.location.href = '/login';
  }
}

export async function requestJson<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, redirectOn401 = true, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const finalHeaders = new Headers(headers);
  if (!isFormData && body !== undefined && !finalHeaders.has('Content-Type')) {
    finalHeaders.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...rest,
    headers: finalHeaders,
    body:
      body === undefined
        ? undefined
        : isFormData
          ? (body as FormData)
          : JSON.stringify(body),
  });

  handleUnauthorized(res.status, redirectOn401);

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (data && typeof data === 'object' && 'error' in data && typeof (data as any).error === 'string'
        ? (data as any).error
        : null) || `Error HTTP ${res.status}`;
    throw new ApiError(msg, res.status, data);
  }

  return data as T;
}

export async function requestBlob(
  url: string,
  options: Omit<RequestOptions, 'body'> & { body?: unknown } = {}
): Promise<{ blob: Blob; contentDisposition: string | null }> {
  const { body, headers, redirectOn401 = true, ...rest } = options;
  const res = await fetch(url, {
    ...rest,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  handleUnauthorized(res.status, redirectOn401);

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const msg =
      (data && typeof data === 'object' && 'error' in data && typeof (data as any).error === 'string'
        ? (data as any).error
        : null) || `Error HTTP ${res.status}`;
    throw new ApiError(msg, res.status, data);
  }

  return {
    blob: await res.blob(),
    contentDisposition: res.headers.get('content-disposition'),
  };
}

export interface DbDiagnostics {
  dbPath: string;
  dbSizeFormatted: string;
  walSizeFormatted: string;
  integrity: string;
  totalEmpresas: number;
  totalMarcas: number;
  totalUsuarios: number;
  journalMode: string;
}

export interface WhatsAppConfig {
  phone: string;
  status: 'assigned' | 'pending_assignment';
  gatewayUrl?: string;
  templateConvenio: string;
  templateJornadas: string;
  defaultTemplateConvenio: string;
  defaultTemplateJornadas: string;
}

export interface WhatsAppConfigResponse {
  success: boolean;
  config: WhatsAppConfig;
}

export interface ImportEmpresasResult {
  created: number;
  updated: number;
  skipped: number;
  createdConvenios: string[];
  errors: string[];
}

export const api = {
  auth: {
    me: () =>
      requestJson<{ authenticated?: boolean; user: AppUser | null }>('/api/auth/me', {
        redirectOn401: false,
      }),
    updateMe: (payload: {
      display_name: string;
      currentPassword?: string;
      newPassword?: string;
    }) => requestJson<{ success: boolean; user: AppUser }>('/api/auth/me', { method: 'PATCH', body: payload }),
    login: (payload: { username: string; password: string; turnstileToken?: string }) =>
      requestJson<{ user: AppUser }>('/api/auth/login', {
        method: 'POST',
        body: payload,
        redirectOn401: false,
      }),
    logout: () =>
      requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST', redirectOn401: false }),
  },

  controles: {
    getDashboard: (anio: number, mes: number, signal?: AbortSignal) =>
      requestJson<DashboardMensualResponse>(
        `/api/controles-mensuales?anio=${anio}&mes=${mes}`,
        { cache: 'no-store', signal }
      ),
    getDashboardWithEtag: async (
      anio: number,
      mes: number,
      opts?: { etag?: string | null; signal?: AbortSignal }
    ): Promise<{ notModified: true } | { notModified: false; data: DashboardMensualResponse; etag: string | null }> => {
      const headers: Record<string, string> = {};
      if (opts?.etag) headers['If-None-Match'] = opts.etag;

      const res = await fetch(`/api/controles-mensuales?anio=${anio}&mes=${mes}`, {
        signal: opts?.signal,
        headers,
      });
      handleUnauthorized(res.status, true);
      if (res.status === 304) {
        return { notModified: true };
      }
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        const msg =
          (json && typeof json.error === 'string' ? json.error : null) ||
          `Error HTTP ${res.status}`;
        throw new ApiError(msg, res.status, json);
      }
      return {
        notModified: false,
        data: json as DashboardMensualResponse,
        etag: res.headers.get('etag'),
      };
    },
    toggleSingle: (payload: {
      mode: 'single';
      anio: number;
      mes: number;
      empresa_id: number;
      control_id: number;
      completado: boolean;
    }) => requestJson<{ success: boolean }>('/api/controles-mensuales', { method: 'POST', body: payload }),
    toggleAllForEmpresa: (payload: {
      mode: 'all';
      anio: number;
      mes: number;
      empresa_id: number;
      completado: boolean;
    }) => requestJson<{ success: boolean }>('/api/controles-mensuales', { method: 'POST', body: payload }),
    toggleBatch: (payload: {
      mode: 'batch';
      anio: number;
      mes: number;
      empresa_ids: number[];
      control_id: number;
      completado: boolean;
    }) =>
      requestJson<{ success: boolean; updated: number }>('/api/controles-mensuales', {
        method: 'POST',
        body: payload,
      }),
    saveNota: (payload: {
      anio: number;
      mes: number;
      empresa_id: number;
      nota?: string;
      sin_movimiento: boolean;
      expected_actualizado_en?: string | null;
    }) =>
      requestJson<{
        success: boolean;
        nota?: string;
        actualizado_por?: string | null;
        actualizado_en?: string | null;
        sin_movimiento?: boolean;
      }>('/api/controles-mensuales', { method: 'PUT', body: payload }),
    setPeriodoEstado: (payload: { action: 'cerrar' | 'reabrir'; anio: number; mes: number }) =>
      requestJson<{ success: boolean }>('/api/controles-mensuales', { method: 'PATCH', body: payload }),
  },

  empresas: {
    list: (params: URLSearchParams) =>
      requestJson<{ empresas: Empresa[]; total: number }>(`/api/empresas?${params.toString()}`),
    create: (payload: {
      nombre: string;
      cif: string;
      ccc: string;
      telefono: string;
      convenio_id: number;
      trabajadora_id: number | null;
      modalidad_pago: ModalidadPago;
      notas_fijas: string;
      activa: boolean;
    }) => requestJson<{ empresa: Empresa }>('/api/empresas', { method: 'POST', body: payload }),
    update: (
      id: number,
      payload: Partial<{
        nombre: string;
        cif: string;
        ccc: string;
        telefono: string;
        convenio_id: number;
        trabajadora_id: number | null;
        modalidad_pago: ModalidadPago;
        notas_fijas: string;
        activa: boolean;
      }>
    ) => requestJson<{ empresa: Empresa }>(`/api/empresas/${id}`, { method: 'PUT', body: payload }),
    bulkUpdate: (payload: {
      ids: number[];
      trabajadora_id?: number | null;
      convenio_id?: number;
      modalidad_pago?: ModalidadPago;
    }) =>
      requestJson<{ success: boolean; updatedCount: number }>('/api/empresas', {
        method: 'PATCH',
        body: payload,
      }),
    remove: (id: number) => requestJson<{ ok: boolean }>(`/api/empresas/${id}`, { method: 'DELETE' }),
    clearAll: () =>
      requestJson<{ success: boolean }>('/api/empresas?scope=all', {
        method: 'DELETE',
        body: { confirm: 'VACIAR' },
      }),
    importFile: (formData: FormData) =>
      requestJson<ImportEmpresasResult>('/api/empresas/import', {
        method: 'POST',
        body: formData,
      }),
  },

  convenios: {
    list: () => requestJson<{ convenios: Convenio[] }>('/api/convenios'),
    create: (payload: {
      nombre: string;
      codigo: string;
      descripcion: string;
      color: string;
    }) => requestJson<{ convenio: Convenio }>('/api/convenios', { method: 'POST', body: payload }),
    update: (
      id: number,
      payload: {
        nombre: string;
        codigo: string;
        descripcion: string;
        color: string;
      }
    ) => requestJson<{ convenio: Convenio }>(`/api/convenios/${id}`, { method: 'PUT', body: payload }),
    remove: (id: number) =>
      requestJson<{ ok: boolean }>(`/api/convenios/${id}`, { method: 'DELETE' }),
    addControl: (convenioId: number, payload: { nombre: string; descripcion: string }) =>
      requestJson<{ ok: boolean }>(`/api/convenios/${convenioId}/controles`, {
        method: 'POST',
        body: payload,
      }),
    updateControl: (
      convenioId: number,
      payload: { controlId: number; nombre?: string; descripcion?: string; activo?: boolean }
    ) =>
      requestJson<{ ok: boolean }>(`/api/convenios/${convenioId}/controles`, {
        method: 'PUT',
        body: payload,
      }),
    reorderControls: (convenioId: number, orderedIds: number[]) =>
      requestJson<{ ok: boolean }>(`/api/convenios/${convenioId}/controles`, {
        method: 'PUT',
        body: { orderedIds },
      }),
    deleteControl: (convenioId: number, controlId: number) =>
      requestJson<{ ok?: boolean; archived?: boolean }>(
        `/api/convenios/${convenioId}/controles?controlId=${controlId}`,
        { method: 'DELETE' }
      ),
  },

  users: {
    list: () => requestJson<{ users: AppUser[] }>('/api/users'),
    create: (payload: {
      username: string;
      display_name: string;
      role: UserRole;
      color: string;
      active?: boolean;
      password?: string;
    }) => requestJson<{ success: boolean; user: AppUser }>('/api/users', { method: 'POST', body: payload }),
    update: (
      id: number,
      payload: {
        username?: string;
        display_name: string;
        role: UserRole;
        color: string;
        active: boolean;
        password?: string;
      }
    ) => requestJson<{ success: boolean; user: AppUser }>(`/api/users/${id}`, { method: 'PUT', body: payload }),
    remove: (id: number) =>
      requestJson<{ success: boolean }>(`/api/users/${id}`, { method: 'DELETE' }),
  },

  whatsapp: {
    getConfig: () => requestJson<WhatsAppConfigResponse>('/api/whatsapp'),
    update: (payload: {
      phone?: string;
      templateConvenio?: string;
      templateJornadas?: string;
    }) => requestJson<WhatsAppConfigResponse>('/api/whatsapp', { method: 'POST', body: payload }),
  },

  audit: {
    listRecent: (limit = 40) =>
      requestJson<{ logs: AuditLogEntry[] }>(`/api/audit?limit=${limit}`),
    listForEmpresa: (empresaId: number, limit = 50) =>
      requestJson<{ logs: AuditLogEntry[] }>(
        `/api/audit?action=empresa&empresaId=${empresaId}&limit=${limit}`
      ),
    diagnostics: () =>
      requestJson<{ diagnostics: DbDiagnostics }>('/api/audit?action=diagnostics'),
    optimize: () =>
      requestJson<{ message?: string }>('/api/audit?action=optimize', { method: 'POST' }),
    downloadBackup: (encrypted = false) =>
      requestBlob(`/api/audit?action=backup${encrypted ? '&encrypted=1' : ''}`, {
        method: 'POST',
      }),
    restoreBackup: (formData: FormData) =>
      requestJson<{ message?: string }>('/api/audit?action=restore', {
        method: 'POST',
        body: formData,
      }),
  },
};

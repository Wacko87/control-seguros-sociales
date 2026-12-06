'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Building2,
  Plus,
  Search,
  UploadCloud,
  Download,
  Edit3,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  CheckSquare,
  RotateCcw,
  UserCheck,
  Users,
  Phone,
  Eye,
} from 'lucide-react';
import { useAuth, useToast } from '@/components/AppProviders';
import { ConfirmModal, Modal } from '@/components/Modal';
import { CccCopyButton } from '@/components/CccCopyButton';
import { MODALIDAD_PAGO_LABELS } from '@/lib/constants';
import type { AppUser, Convenio, Empresa, ModalidadPago } from '@/lib/types';

export default function EmpresasPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [totalEmpresas, setTotalEmpresas] = useState(0);
  const [convenios, setConvenios] = useState<Convenio[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const isReadOnly = currentUser?.role === 'lector';

  // Filters & Server Pagination
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [convenioFilter, setConvenioFilter] = useState('all');
  const [trabajadoraFilter, setTrabajadoraFilter] = useState<string>(() => {
    if (!currentUser) return 'all';
    return currentUser.role === 'lector' ? 'all' : String(currentUser.id);
  });
  const initialFilterSetRef = React.useRef(false);

  useEffect(() => {
    if (currentUser && !initialFilterSetRef.current) {
      initialFilterSetRef.current = true;
      setTrabajadoraFilter(currentUser.role === 'lector' ? 'all' : String(currentUser.id));
    }
  }, [currentUser]);
  const [modalidadFilter, setModalidadFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all'>('active');
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(1);

  // Selection for bulk actions
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkTrabajadora, setBulkTrabajadora] = useState<string>('');
  const [bulkConvenio, setBulkConvenio] = useState<string>('');
  const [bulkModalidad, setBulkModalidad] = useState<string>('');
  const [bulkWorking, setBulkWorking] = useState(false);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Empresa | null>(null);
  const [formNombre, setFormNombre] = useState('');
  const [formCif, setFormCif] = useState('');
  const [formCcc, setFormCcc] = useState('');
  const [formTelefono, setFormTelefono] = useState('');
  const [formConvenioId, setFormConvenioId] = useState<string>('');
  const [formTrabajadoraId, setFormTrabajadoraId] = useState<string>('');
  const [formModalidadPago, setFormModalidadPago] = useState<ModalidadPago>('domiciliacion');
  const [formNotas, setFormNotas] = useState('');
  const [formActiva, setFormActiva] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Confirm delete modal
  const [deletingEmpresa, setDeletingEmpresa] = useState<Empresa | null>(null);
  const [deletingWorking, setDeletingWorking] = useState(false);

  // Import Excel Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [updateExisting, setUpdateExisting] = useState(true);
  const [createConvenios, setCreateConvenios] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    created: number;
    updated: number;
    skipped: number;
    createdConvenios: string[];
    errors: string[];
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Global keyboard shortcut: / or Cmd+K / Ctrl+K focuses search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !isInput)) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadMeta = useCallback(async () => {
    try {
      const [convRes, usrRes] = await Promise.all([fetch('/api/convenios'), fetch('/api/users')]);
      const [convJson, usrJson] = await Promise.all([convRes.json(), usrRes.json()]);
      if (convJson.success) setConvenios(convJson.convenios || []);
      if (usrJson.success) setUsers(usrJson.users || []);
    } catch {
      toast.error('Error al cargar convenios o equipo.');
    }
  }, [toast]);

  const loadEmpresas = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
      });
      if (statusFilter === 'active') params.set('onlyActive', '1');
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      if (convenioFilter !== 'all') params.set('convenioId', convenioFilter);
      if (trabajadoraFilter !== 'all') params.set('trabajadoraId', trabajadoraFilter);
      if (modalidadFilter !== 'all') params.set('modalidadPago', modalidadFilter);

      const res = await fetch(`/api/empresas?${params.toString()}`);
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Error al cargar empresas');
      }
      setEmpresas(json.empresas || []);
      setTotalEmpresas(json.total ?? 0);
    } catch (err: any) {
      toast.error(err?.message || 'Error al cargar empresas.');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, statusFilter, debouncedSearch, convenioFilter, trabajadoraFilter, modalidadFilter, toast]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadEmpresas();
  }, [loadEmpresas]);

  const trabajadoras = useMemo(
    () => users.filter((u) => u.active && u.role !== 'lector'),
    [users]
  );

  const isAdmin = currentUser?.role === 'admin';
  const totalPages = Math.max(1, Math.ceil(totalEmpresas / pageSize));

  const openCreateModal = () => {
    setEditing(null);
    setFormNombre('');
    setFormCif('');
    setFormCcc('');
    setFormTelefono('');
    setFormConvenioId(convenios[0] ? String(convenios[0].id) : '');
    setFormTrabajadoraId(currentUser ? String(currentUser.id) : '');
    setFormModalidadPago('domiciliacion');
    setFormNotas('');
    setFormActiva(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (emp: Empresa) => {
    setEditing(emp);
    setFormNombre(emp.nombre);
    setFormCif(emp.cif || '');
    setFormCcc(emp.ccc || '');
    setFormTelefono(emp.telefono || '');
    setFormConvenioId(String(emp.convenio_id));
    setFormTrabajadoraId(emp.trabajadora_id ? String(emp.trabajadora_id) : '');
    setFormModalidadPago(emp.modalidad_pago || 'sin_especificar');
    setFormNotas(emp.notas_fijas || '');
    setFormActiva(emp.activa);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formNombre.trim() || !formConvenioId) {
      setFormError('El nombre y el convenio son obligatorios.');
      return;
    }

    setSaving(true);
    try {
      const payload: any = {
        nombre: formNombre,
        cif: formCif,
        ccc: formCcc,
        telefono: formTelefono,
        modalidad_pago: formModalidadPago,
        notas_fijas: formNotas,
      };
      if (!editing || isAdmin) {
        payload.convenio_id = Number(formConvenioId);
      }
      if (isAdmin) {
        payload.trabajadora_id = formTrabajadoraId ? Number(formTrabajadoraId) : null;
        payload.activa = formActiva;
      }

      const res = await fetch(editing ? `/api/empresas/${editing.id}` : '/api/empresas', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFormError(json?.error || 'No se pudo guardar la empresa.');
        return;
      }
      setModalOpen(false);
      toast.success(editing ? 'Empresa actualizada.' : 'Empresa creada.');
      await loadEmpresas();
    } catch {
      setFormError('Error de red al guardar.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEmpresa = async () => {
    if (!isAdmin || !deletingEmpresa) return;
    setDeletingWorking(true);
    try {
      const res = await fetch(`/api/empresas/${deletingEmpresa.id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'No se pudo eliminar');
      }
      setSelectedIds((prev) => prev.filter((id) => id !== deletingEmpresa.id));
      toast.success(`Empresa "${deletingEmpresa.nombre}" eliminada.`);
      setDeletingEmpresa(null);
      await loadEmpresas();
    } catch (err: any) {
      toast.error(err?.message || 'Error al eliminar la empresa.');
    } finally {
      setDeletingWorking(false);
    }
  };

  const toggleSelectAllPage = () => {
    const pageIds = empresas.map((e) => e.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkApply = async () => {
    if (!isAdmin || selectedIds.length === 0) return;
    const patch: any = { ids: selectedIds };
    if (bulkTrabajadora === 'unassign') patch.trabajadora_id = null;
    else if (bulkTrabajadora) patch.trabajadora_id = Number(bulkTrabajadora);
    if (bulkConvenio) patch.convenio_id = Number(bulkConvenio);
    if (bulkModalidad) patch.modalidad_pago = bulkModalidad;

    if (
      patch.trabajadora_id === undefined &&
      patch.convenio_id === undefined &&
      patch.modalidad_pago === undefined
    ) {
      return;
    }

    setBulkWorking(true);
    try {
      const res = await fetch('/api/empresas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Error en la actualización masiva');
      }
      toast.success(`${json.updatedCount} empresa(s) actualizada(s).`);
      setSelectedIds([]);
      setBulkTrabajadora('');
      setBulkConvenio('');
      setBulkModalidad('');
      await loadEmpresas();
    } catch (err: any) {
      toast.error(err?.message || 'Error al aplicar los cambios en bloque.');
    } finally {
      setBulkWorking(false);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;
    setImporting(true);
    setImportError(null);
    setImportResult(null);

    try {
      const fd = new FormData();
      fd.append('file', importFile);
      fd.append('updateExisting', String(updateExisting));
      fd.append('createConvenios', String(createConvenios));

      const res = await fetch('/api/empresas/import', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setImportError(json?.error || 'Error al importar el archivo.');
        return;
      }
      setImportResult({
        created: json.created,
        updated: json.updated,
        skipped: json.skipped,
        createdConvenios: json.createdConvenios || [],
        errors: json.errors || [],
      });
      toast.success(`Importación completada: ${json.created} creadas, ${json.updated} actualizadas.`);
      await Promise.all([loadMeta(), loadEmpresas()]);
    } catch {
      setImportError('Error de conexión al subir el archivo.');
    } finally {
      setImporting(false);
    }
  };

  const hasFilters =
    searchInput !== '' ||
    convenioFilter !== 'all' ||
    trabajadoraFilter !== 'all' ||
    modalidadFilter !== 'all' ||
    statusFilter !== 'active';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div data-tour="empresas-header" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Directorio de Empresas ({totalEmpresas})
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {isAdmin
              ? 'Organiza las empresas por convenio, modalidad de pago y cartera del equipo'
              : 'Consulta el directorio y edita los datos de tus empresas asignadas'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <button
              type="button"
              data-tour="empresas-excel-actions"
              onClick={() => {
                setImportFile(null);
                setImportResult(null);
                setImportError(null);
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors cursor-pointer"
            >
              <UploadCloud className="w-4 h-4" />
              Importar Excel / CSV
            </button>
          )}
          {!isReadOnly && (
            <button
              type="button"
              data-tour="empresas-add-btn"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 shadow-sm shadow-sky-600/20 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nueva Empresa
            </button>
          )}
        </div>
      </div>

      {/* 1-Click Quick Toggle: Solo mis empresas / Ver todas */}
      <div data-tour="empresas-quick-toggle" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider pl-1">
            Vista rápida:
          </span>
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => {
                setTrabajadoraFilter(currentUser ? String(currentUser.id) : 'all');
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                currentUser && trabajadoraFilter === String(currentUser.id)
                  ? 'bg-sky-600 text-white shadow-sm ring-2 ring-sky-500/20'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-300'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              Solo mis empresas
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setTrabajadoraFilter('all');
              setPage(1);
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              trabajadoraFilter === 'all'
                ? 'bg-slate-900 text-white shadow-sm ring-2 ring-slate-900/20'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-300'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            Ver todas las empresas
          </button>
        </div>

        <div className="text-xs text-slate-500 font-medium sm:text-right">
          {currentUser && trabajadoraFilter === String(currentUser.id) ? (
            <span className="text-sky-700 font-semibold inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0"></span>
              Mostrando tu cartera asignada ({currentUser.display_name})
            </span>
          ) : trabajadoraFilter === 'all' ? (
            <span className="text-slate-600 inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0"></span>
              Mostrando todas las empresas del directorio
            </span>
          ) : (
            <span className="text-slate-600 inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0"></span>
              Filtrando por otra trabajadora
            </span>
          )}
        </div>
      </div>

      {/* Filters */}
      <div data-tour="empresas-filters" className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar por nombre, CIF, CCC o notas..."
            className="w-full pl-10 pr-12 py-2 rounded-xl border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <kbd className="hidden sm:inline-block absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-white border border-slate-200 rounded shadow-xs pointer-events-none">
            /
          </kbd>
        </div>

        <select
          value={convenioFilter}
          onChange={(e) => {
            setConvenioFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
        >
          <option value="all">Todos los convenios</option>
          {convenios.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.nombre}
            </option>
          ))}
        </select>

        <select
          value={trabajadoraFilter}
          onChange={(e) => {
            setTrabajadoraFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
        >
          <option value="all">Todas las trabajadoras</option>
          {trabajadoras.map((w) => (
            <option key={w.id} value={String(w.id)}>
              {w.display_name}
            </option>
          ))}
          <option value="unassigned">Sin asignar</option>
        </select>

        <select
          value={modalidadFilter}
          onChange={(e) => {
            setModalidadFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
        >
          <option value="all">Todos los pagos</option>
          <option value="domiciliacion">Domiciliación</option>
          <option value="electronico">Pago electrónico</option>
          <option value="sin_especificar">Sin especificar</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'active' | 'all');
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
        >
          <option value="active">Solo activas</option>
          <option value="all">Activas y bajas</option>
        </select>

        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              setDebouncedSearch('');
              setConvenioFilter('all');
              setTrabajadoraFilter('all');
              setModalidadFilter('all');
              setStatusFilter('active');
              setPage(1);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Limpiar
          </button>
        )}
      </div>

      {/* Bulk Action Bar (Admin) */}
      {isAdmin && selectedIds.length > 0 && (
        <div className="bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-bold flex-wrap">
            <CheckSquare className="w-4 h-4 text-sky-400" />
            <span>{selectedIds.length} empresa(s) seleccionada(s)</span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-normal text-slate-400 hover:text-white underline ml-2 cursor-pointer"
            >
              Deseleccionar
            </button>
            <button
              type="button"
              onClick={() => {
                const unassignedVisible = empresas.filter((e) => !e.trabajadora_id).map((e) => e.id);
                setSelectedIds(unassignedVisible);
              }}
              className="text-xs font-normal text-sky-300 hover:text-sky-200 underline cursor-pointer"
            >
              Seleccionar sin asignar visibles ({empresas.filter((e) => !e.trabajadora_id).length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkTrabajadora}
              onChange={(e) => setBulkTrabajadora(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white focus:outline-none"
            >
              <option value="">-- Reasignar trabajadora --</option>
              {trabajadoras.map((w) => (
                <option key={w.id} value={String(w.id)}>
                  {w.display_name}
                </option>
              ))}
              <option value="unassign">Quitar asignación</option>
            </select>

            <select
              value={bulkConvenio}
              onChange={(e) => setBulkConvenio(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white focus:outline-none"
            >
              <option value="">-- Cambiar convenio --</option>
              {convenios.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.nombre}
                </option>
              ))}
            </select>

            <select
              value={bulkModalidad}
              onChange={(e) => setBulkModalidad(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white focus:outline-none"
            >
              <option value="">-- Modalidad pago --</option>
              <option value="domiciliacion">Domiciliación</option>
              <option value="electronico">Pago electrónico</option>
              <option value="sin_especificar">Sin especificar</option>
            </select>

            <button
              type="button"
              disabled={bulkWorking || (!bulkTrabajadora && !bulkConvenio && !bulkModalidad)}
              onClick={handleBulkApply}
              className="px-4 py-1.5 rounded-lg text-xs font-bold bg-sky-500 hover:bg-sky-600 text-white disabled:opacity-50 cursor-pointer"
            >
              {bulkWorking ? 'Aplicando...' : 'Aplicar a seleccionadas'}
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Cargando empresas...</div>
        ) : totalEmpresas === 0 ? (
          <div className="p-16 text-center space-y-3">
            <Building2 className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-800">Aún no hay empresas en el directorio</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Empieza creando tu primera empresa con el botón &quot;Nueva Empresa&quot; o importa masivamente desde un archivo Excel o CSV.
            </p>
          </div>
        ) : empresas.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">No hay empresas registradas con ese filtro</p>
          </div>
        ) : (
          <div data-tour="empresas-table" className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {!isReadOnly && isAdmin && (
                    <th className="py-3 pl-5 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={
                          empresas.length > 0 &&
                          empresas.every((e) => selectedIds.includes(e.id))
                        }
                        onChange={toggleSelectAllPage}
                        className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                      />
                    </th>
                  )}
                  <th className="py-3 px-4">Empresa</th>
                  <th className="py-3 px-3">CIF / CCC</th>
                  <th className="py-3 px-3">Convenio</th>
                  <th className="py-3 px-3">Trabajadora</th>
                  <th className="py-3 px-3">Pago TGSS</th>
                  <th className="py-3 px-3">Notas fijas</th>
                  <th className="py-3 pl-3 pr-5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {empresas.map((emp) => {
                  const canEdit = !isReadOnly && (isAdmin || emp.trabajadora_id === currentUser?.id);
                  return (
                    <tr
                      key={emp.id}
                      className={`hover:bg-slate-50 transition-colors ${
                        !emp.activa ? 'opacity-55 bg-slate-50/50' : ''
                      }`}
                    >
                      {!isReadOnly && isAdmin && (
                        <td className="py-3 pl-5 pr-2">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(emp.id)}
                            onChange={() => toggleSelectOne(emp.id)}
                            className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          <span>{emp.nombre}</span>
                          {!emp.activa && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-200 text-slate-600">
                              BAJA
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600">
                        <div>{emp.cif || '—'}</div>
                        {emp.ccc && (
                          <div className="text-[11px] text-slate-400 flex items-center gap-1">
                            <span>CCC {emp.ccc}</span>
                            <CccCopyButton ccc={emp.ccc} />
                          </div>
                        )}
                        {emp.telefono && (
                          <div className="text-[11px] text-slate-500 font-sans mt-0.5 flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <a href={`tel:${emp.telefono}`} className="hover:text-sky-600 hover:underline">
                              {emp.telefono}
                            </a>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: emp.convenio_color || '#0284c7' }}
                          />
                          {emp.convenio_nombre}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        {emp.trabajadora_nombre ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: emp.trabajadora_color || '#0284c7' }}
                            />
                            {emp.trabajadora_nombre}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Sin asignar</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {emp.modalidad_pago === 'domiciliacion' ? (
                          <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-semibold border border-sky-200">
                            Domiciliación
                          </span>
                        ) : emp.modalidad_pago === 'electronico' ? (
                          <span className="px-2 py-0.5 rounded bg-violet-50 text-violet-700 font-semibold border border-violet-200">
                            Electrónico
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td
                        className="py-3 px-3 text-xs text-slate-500 max-w-[200px] truncate"
                        title={emp.notas_fijas || undefined}
                      >
                        {emp.notas_fijas || '—'}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isReadOnly && (
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              className="p-2 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 transition-colors cursor-pointer"
                              title="Ver ficha de empresa"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              className="p-2 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 transition-colors cursor-pointer"
                              title="Editar empresa"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeletingEmpresa(emp)}
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Eliminar empresa"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalEmpresas > 0 && (
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span>
                Mostrando {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, totalEmpresas)} de{' '}
                <strong>{totalEmpresas}</strong> empresas
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs"
              >
                <option value={50}>50 / pág</option>
                <option value={100}>100 / pág</option>
                <option value={250}>250 / pág</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Anterior
              </button>
              <span className="px-2 font-semibold">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isReadOnly ? 'Ficha de Empresa (Solo Lectura)' : editing ? 'Editar Empresa' : 'Nueva Empresa'}
      >
        <form onSubmit={handleSaveEmpresa} className="p-6 space-y-4">
          {isReadOnly && (
            <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 font-medium">
              Modo supervisión: Este perfil es de solo lectura y no puede modificar los datos.
            </div>
          )}
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Nombre o Razón Social *
            </label>
            <input
              type="text"
              required
              disabled={isReadOnly}
              value={formNombre}
              onChange={(e) => setFormNombre(e.target.value)}
              placeholder="Ej. Restaurante La Brasa S.L."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                CIF / NIF
              </label>
              <input
                type="text"
                disabled={isReadOnly}
                value={formCif}
                onChange={(e) => setFormCif(e.target.value)}
                placeholder="B12345678"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                CCC Seg. Social
              </label>
              <input
                type="text"
                disabled={isReadOnly}
                value={formCcc}
                onChange={(e) => setFormCcc(e.target.value)}
                placeholder="08123456789"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Teléfono
              </label>
              <input
                type="tel"
                disabled={isReadOnly}
                value={formTelefono}
                onChange={(e) => setFormTelefono(e.target.value)}
                placeholder="Ej: 952 12 34 56"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Convenio *
              </label>
              <select
                required
                disabled={isReadOnly || Boolean(editing && !isAdmin)}
                value={formConvenioId}
                onChange={(e) => setFormConvenioId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
              >
                <option value="">Selecciona convenio...</option>
                {convenios.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Modalidad Pago TGSS
              </label>
              <select
                disabled={isReadOnly}
                value={formModalidadPago}
                onChange={(e) => setFormModalidadPago(e.target.value as ModalidadPago)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
              >
                {Object.entries(MODALIDAD_PAGO_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isAdmin && (
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Trabajadora Asignada
              </label>
              <select
                disabled={isReadOnly}
                value={formTrabajadoraId}
                onChange={(e) => setFormTrabajadoraId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
              >
                <option value="">Sin asignar</option>
                {trabajadoras.map((w) => (
                  <option key={w.id} value={String(w.id)}>
                    {w.display_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Notas fijas (siempre visibles)
            </label>
            <textarea
              rows={2}
              disabled={isReadOnly}
              value={formNotas}
              onChange={(e) => setFormNotas(e.target.value)}
              placeholder="Ej. Envían partes el día 25..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100"
            />
          </div>

          {isAdmin && (
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                disabled={isReadOnly}
                checked={formActiva}
                onChange={(e) => setFormActiva(e.target.checked)}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              Empresa activa (incluir en el control mensual)
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              {isReadOnly ? 'Cerrar' : 'Cancelar'}
            </button>
            {!isReadOnly && (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Guardando...' : 'Guardar Empresa'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      {/* Import Excel / CSV Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importación Masiva desde Excel / CSV"
        subtitle="Carga hasta 2.500 empresas (máx. 5 MB) preservando ceros iniciales en CCC"
        maxWidthClass="max-w-xl"
        icon={
          <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
        }
      >
        <form onSubmit={handleImportSubmit} className="p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-sky-900">
              <p className="font-bold">Columnas recomendadas:</p>
              <p className="text-sky-700 mt-0.5">
                <code>Nombre</code>, <code>CIF</code>, <code>CCC</code>, <code>Convenio</code>,{' '}
                <code>Trabajadora</code>, <code>Modalidad_Pago</code>, <code>Notas</code>
              </p>
            </div>
            <a
              href="/api/empresas/import"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-sky-700 border border-sky-300 hover:bg-sky-100 shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar Plantilla
            </a>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Archivo Excel (.xlsx, .xls) o CSV
            </label>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              required
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 border border-slate-300 rounded-xl p-2 cursor-pointer"
            />
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={updateExisting}
                onChange={(e) => setUpdateExisting(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Actualizar existentes si coincide CIF o Nombre (sin borrar campos si vienen vacíos)
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={createConvenios}
                onChange={(e) => setCreateConvenios(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Crear automáticamente convenios nuevos si no existen aún
            </label>
          </div>

          {importError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {importError}
            </div>
          )}

          {importResult && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                <CheckCircle2 className="w-4 h-4" />
                Importación completada
              </div>
              <p>
                Creadas: <strong>{importResult.created}</strong> &bull; Actualizadas:{' '}
                <strong>{importResult.updated}</strong> &bull; Omitidas:{' '}
                <strong>{importResult.skipped}</strong>
              </p>
              {importResult.createdConvenios.length > 0 && (
                <p>
                  Convenios creados automáticamente:{' '}
                  <strong>{importResult.createdConvenios.join(', ')}</strong>
                </p>
              )}
              {importResult.errors.length > 0 && (
                <div className="mt-2 pt-2 border-t border-emerald-200 text-rose-700 space-y-1">
                  <p className="font-bold">
                    Avisos/errores ({importResult.errors.length}, mostrando primeros 15):
                  </p>
                  <div className="max-h-28 overflow-y-auto space-y-0.5">
                    {importResult.errors.slice(0, 15).map((err, i) => (
                      <div key={i}>• {err}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="submit"
              disabled={importing || !importFile}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              {importing ? 'Importando...' : 'Importar Empresas'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete Modal */}
      <ConfirmModal
        open={Boolean(deletingEmpresa)}
        onClose={() => setDeletingEmpresa(null)}
        onConfirm={handleDeleteEmpresa}
        loading={deletingWorking}
        title="Eliminar empresa"
        message={`¿Seguro que quieres eliminar definitivamente "${deletingEmpresa?.nombre}" y todo su historial mensual? Si solo ha dejado de operar, es recomendable editarla y desmarcar "Empresa activa".`}
        confirmLabel="Sí, eliminar empresa"
        danger
      />
    </div>
  );
}

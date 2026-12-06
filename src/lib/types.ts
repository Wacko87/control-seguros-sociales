export type UserRole = 'admin' | 'trabajadora' | 'lector';

export type ModalidadPago = 'domiciliacion' | 'electronico' | 'sin_especificar';

export interface AppUser {
  id: number;
  username: string;
  display_name: string;
  role: UserRole;
  color: string;
  active: boolean;
  token_version: number;
  creado_en: string;
  empresas_count?: number;
}

export interface ConvenioControl {
  id: number;
  convenio_id: number;
  nombre: string;
  descripcion: string;
  orden: number;
  activo: boolean;
  creado_en?: string;
}

export interface Convenio {
  id: number;
  nombre: string;
  codigo: string;
  descripcion: string;
  color: string;
  activo: boolean;
  orden: number;
  creado_en?: string;
  controles: ConvenioControl[];
  empresas_count?: number;
}

export interface Empresa {
  id: number;
  nombre: string;
  cif: string;
  ccc: string;
  telefono: string;
  convenio_id: number;
  convenio_nombre?: string;
  convenio_color?: string;
  trabajadora_id: number | null;
  trabajadora_nombre?: string | null;
  trabajadora_color?: string | null;
  modalidad_pago: ModalidadPago;
  activa: boolean;
  notas_fijas: string;
  creado_en?: string;
  actualizado_en?: string;
}

export interface ControlEstado {
  control_id: number;
  nombre: string;
  descripcion: string;
  orden: number;
  completado: boolean;
  completado_por: number | null;
  completado_por_nombre: string | null;
  completado_en: string | null;
}

export type EstadoLiquidacion = 'pendiente' | 'en_progreso' | 'completada' | 'sin_movimiento';

export interface EmpresaControlMensual {
  empresa_id: number;
  nombre: string;
  cif: string;
  ccc: string;
  telefono: string;
  convenio_id: number;
  convenio_nombre: string;
  convenio_color: string;
  trabajadora_id: number | null;
  trabajadora_nombre: string | null;
  trabajadora_color: string | null;
  modalidad_pago: ModalidadPago;
  notas_fijas: string;
  nota_mensual: string;
  nota_actualizada_por: string | null;
  nota_actualizada_en: string | null;
  sin_movimiento: boolean;
  prev_sin_movimiento: boolean;
  controles: ControlEstado[];
  total_controles: number;
  completados_controles: number;
  estado: EstadoLiquidacion;
}

export interface TrabajadoraResumen {
  id: number;
  display_name: string;
  username: string;
  color: string;
  total_empresas: number;
  completadas: number;
  en_progreso: number;
  pendientes: number;
  sin_movimiento: number;
  porcentaje: number;
}

export interface ConvenioResumen {
  id: number;
  nombre: string;
  codigo: string;
  color: string;
  total_empresas: number;
  completadas: number;
  en_progreso: number;
  pendientes: number;
  sin_movimiento: number;
  porcentaje: number;
  controles_count: number;
}

export interface DashboardMensualResponse {
  anio: number;
  mes: number;
  cerrado: boolean;
  cerrado_por_nombre: string | null;
  cerrado_en: string | null;
  resumen_global: {
    total_empresas: number;
    completadas: number;
    en_progreso: number;
    pendientes: number;
    sin_movimiento: number;
    total_checks: number;
    checks_completados: number;
    porcentaje_empresas: number;
    porcentaje_checks: number;
  };
  por_trabajadora: TrabajadoraResumen[];
  por_convenio: ConvenioResumen[];
  empresas: EmpresaControlMensual[];
}

export interface AuditLogEntry {
  id: number;
  anio: number | null;
  mes: number | null;
  empresa_id: number | null;
  empresa_nombre?: string | null;
  control_id: number | null;
  accion: string;
  detalle: string;
  user_id: number | null;
  user_nombre: string;
  creado_en: string;
}

export const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export const MODALIDAD_PAGO_LABELS: Record<string, string> = {
  domiciliacion: 'Domiciliación bancaria',
  electronico: 'Pago electrónico',
  sin_especificar: 'Sin especificar',
};

export const CONTROLES_ESTANDAR = [
  { nombre: 'Liquidacion', descripcion: 'Revisión y cálculo de liquidación' },
  { nombre: 'Confirmacion', descripcion: 'Confirmación de liquidación RLC / RNT' },
  { nombre: 'CRA', descripcion: 'Comunicación de Conceptos Retributivos Abonados' },
] as const;

export function getControlesForConvenio(nombreConvenio: string): { nombre: string; descripcion: string }[] {
  const norm = nombreConvenio
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (norm.includes('agricultura')) {
    return [
      { nombre: 'Jornadas reales', descripcion: 'Declaración y comunicación de jornadas reales trabajadas' },
      { nombre: 'Liquidacion', descripcion: 'Revisión y cálculo de liquidación' },
      { nombre: 'Confirmacion', descripcion: 'Confirmación de liquidación RLC / RNT' },
      { nombre: 'CRA', descripcion: 'Comunicación de Conceptos Retributivos Abonados' },
    ];
  }

  if (norm.includes('construccion')) {
    return [
      { nombre: 'Plan de Pensiones', descripcion: 'Aportaciones y gestión del Plan de Pensiones de la Construcción' },
      { nombre: 'Liquidacion', descripcion: 'Revisión y cálculo de liquidación' },
      { nombre: 'Confirmacion', descripcion: 'Confirmación de liquidación RLC / RNT' },
      { nombre: 'CRA', descripcion: 'Comunicación de Conceptos Retributivos Abonados' },
    ];
  }

  return [
    { nombre: 'Liquidacion', descripcion: 'Revisión y cálculo de liquidación' },
    { nombre: 'Confirmacion', descripcion: 'Confirmación de liquidación RLC / RNT' },
    { nombre: 'CRA', descripcion: 'Comunicación de Conceptos Retributivos Abonados' },
  ];
}

export const CONVENIOS_CATALOG = [
  {
    nombre: 'Agricultura',
    codigo: 'CONV-AGRI',
    descripcion: 'Empresas y explotaciones agrícolas, cooperativas del campo y recolección',
    color: '#16a34a',
  },
  {
    nombre: 'Gestion y mediacion Inmobiliaria',
    codigo: 'CONV-INMOB',
    descripcion: 'Agencias inmobiliarias, intermediación y administración de fincas',
    color: '#0284c7',
  },
  {
    nombre: 'Publicidad',
    codigo: 'CONV-PUBLI',
    descripcion: 'Agencias de publicidad, marketing, creativos y medios de comunicación',
    color: '#db2777',
  },
  {
    nombre: 'Aparcamientos, garages y lavaderos',
    codigo: 'CONV-PARK',
    descripcion: 'Parkings, garajes públicos/privados y centros de lavado de vehículos',
    color: '#475569',
  },
  {
    nombre: 'Construccion',
    codigo: 'CONV-CONST',
    descripcion: 'Edificación, obras, reformas, albañilería y subcontratas',
    color: '#d97706',
  },
  {
    nombre: 'Industria Siderometalurgica',
    codigo: 'CONV-SIDER',
    descripcion: 'Talleres mecánicos, carpintería metálica e industria siderometalúrgica',
    color: '#dc2626',
  },
  {
    nombre: 'Hosteleria',
    codigo: 'CONV-HOST',
    descripcion: 'Bares, cafeterías, restaurantes, hoteles y establecimientos hosteleros',
    color: '#ea580c',
  },
  {
    nombre: 'Actividades veterinarias',
    codigo: 'CONV-VET',
    descripcion: 'Clínicas veterinarias, hospitales de animales y cuidado de mascotas',
    color: '#0d9488',
  },
  {
    nombre: 'Oficinas y despachos',
    codigo: 'CONV-OFIC',
    descripcion: 'Despachos profesionales, asesorías, consultorías y servicios de oficina',
    color: '#7c3aed',
  },
  {
    nombre: 'Transporte de mercancias por carretera',
    codigo: 'CONV-TRANS',
    descripcion: 'Logística, flotas de camiones, furgonetas y distribución por carretera',
    color: '#2563eb',
  },
  {
    nombre: 'Dependencia Mercantil',
    codigo: 'CONV-DEP',
    descripcion: 'Comercio mayorista, distribuidores y auxiliares de dependencia mercantil',
    color: '#4f46e5',
  },
  {
    nombre: 'Peluquerías y Gimnasios',
    codigo: 'CONV-PELUGYM',
    descripcion: 'Salones de peluquería, centros de estética, spas, gimnasios e instalaciones deportivas',
    color: '#c026d3',
  },
  {
    nombre: 'Actividades Recreativas y entretenimiento',
    codigo: 'CONV-REC',
    descripcion: 'Salas de ocio, espectáculos, parques infantiles y recreativos',
    color: '#e11d48',
  },
  {
    nombre: 'Comercio de Malaga',
    codigo: 'CONV-COMMAL',
    descripcion: 'Comercio general, tiendas minoristas y distribución de Málaga',
    color: '#059669',
  },
  {
    nombre: 'Industrias Carnicas',
    codigo: 'CONV-CARN',
    descripcion: 'Mataderos, salas de despiece y elaboración de productos cárnicos',
    color: '#991b1b',
  },
  {
    nombre: 'Agencia de Viajes',
    codigo: 'CONV-VIAJES',
    descripcion: 'Agencias de viajes mayoristas y minoristas y servicios turísticos',
    color: '#0891b2',
  },
  {
    nombre: 'Maquinaria Industrial de Sevilla',
    codigo: 'CONV-MAQSEV',
    descripcion: 'Venta, alquiler, reparación y mantenimiento de maquinaria industrial en Sevilla',
    color: '#854d0e',
  },
] as const;

/**
 * Neutralize Excel/CSV formula injection prefixes (=, +, -, @, \t, \r)
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Returns the Social Security settlement period currently in presentation (M - 1).
 * E.g. during November 2026, TGSS/SILTRA settles October 2026.
 */
export function getPeriodoEnPresentacion(refDate = new Date()): { anio: number; mes: number } {
  const m = refDate.getMonth() + 1;
  const y = refDate.getFullYear();
  if (m === 1) return { anio: y - 1, mes: 12 };
  return { anio: y, mes: m - 1 };
}

export const DEFAULT_WHATSAPP_TEMPLATE_CONVENIO =
  'Estimado/a cliente de {empresa}: Le informamos de que se han publicado actualizaciones en las tablas salariales / condiciones de su convenio colectivo ({convenio}). Desde la asesoría estamos procediendo a su aplicación y regularización correspondiente. Quedamos a su disposición para cualquier duda.';

export const DEFAULT_WHATSAPP_TEMPLATE_JORNADAS =
  'Estimado/a cliente de {empresa}: Le recordamos que para la confección de las nóminas y Seguros Sociales del mes de {mes} de {anio} en el Régimen Agrario, necesitamos que nos remita a la mayor brevedad las jornadas reales trabajadas. Muchas gracias.';


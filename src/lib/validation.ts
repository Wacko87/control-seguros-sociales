import { z } from 'zod';

const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Color hexadecimal inválido')
  .default('#0284c7');

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Usuario obligatorio').max(64),
  password: z.string().min(1, 'Contraseña obligatoria').max(128),
});

export const updateSelfSchema = z.object({
  display_name: z.string().trim().min(1, 'El nombre visible no puede estar vacío').max(80).optional(),
  currentPassword: z.string().max(128).optional(),
  newPassword: z
    .string()
    .min(6, 'La nueva contraseña debe tener al menos 6 caracteres')
    .max(128)
    .optional()
    .or(z.literal('')),
});

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, 'Usuario mínimo 2 caracteres')
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'El usuario solo puede contener letras, números, puntos o guiones'),
  display_name: z.string().trim().min(1, 'Nombre visible obligatorio').max(80),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres').max(128),
  role: z.enum(['admin', 'trabajadora', 'lector']).default('trabajadora'),
  color: hexColorSchema.optional(),
});

export const updateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Usuario con caracteres no permitidos')
    .optional(),
  display_name: z.string().trim().min(1, 'El nombre visible no puede estar vacío').max(80).optional(),
  role: z.enum(['admin', 'trabajadora', 'lector']).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color inválido').optional(),
  active: z.boolean().optional(),
  password: z
    .string()
    .min(6, 'La contraseña debe tener al menos 6 caracteres')
    .max(128)
    .optional()
    .or(z.literal('')),
});

export const createConvenioSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre del convenio es obligatorio').max(120),
  codigo: z.string().trim().max(40).optional(),
  descripcion: z.string().trim().max(400).optional(),
  color: hexColorSchema.optional(),
  controles: z
    .array(
      z.object({
        nombre: z.string().trim().min(1).max(120),
        descripcion: z.string().trim().max(300).optional(),
      })
    )
    .optional(),
});

export const updateConvenioSchema = z.object({
  nombre: z.string().trim().min(1).max(120).optional(),
  codigo: z.string().trim().max(40).optional(),
  descripcion: z.string().trim().max(400).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  activo: z.boolean().optional(),
});

export const addControlSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre del control es obligatorio').max(120),
  descripcion: z.string().trim().max(300).optional(),
});

export const updateControlSchema = z.union([
  z.object({
    orderedIds: z.array(z.number().int().positive()).min(1),
  }),
  z.object({
    controlId: z.number().int().positive(),
    nombre: z.string().trim().min(1).max(120).optional(),
    descripcion: z.string().trim().max(300).optional(),
    orden: z.number().int().nonnegative().optional(),
    activo: z.boolean().optional(),
  }),
]);

export const modalidadPagoSchema = z.enum(['domiciliacion', 'electronico', 'sin_especificar']);

export const createEmpresaSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre de la empresa es obligatorio').max(160),
  cif: z.string().trim().max(30).optional(),
  ccc: z.string().trim().max(30).optional(),
  telefono: z.string().trim().max(35).optional(),
  convenio_id: z.coerce.number().int().positive('Convenio obligatorio'),
  trabajadora_id: z.union([z.coerce.number().int().positive(), z.null()]).optional(),
  modalidad_pago: modalidadPagoSchema.optional(),
  activa: z.boolean().optional(),
  notas_fijas: z.string().trim().max(500).optional(),
});

export const updateEmpresaSchema = z.object({
  nombre: z.string().trim().min(1).max(160).optional(),
  cif: z.string().trim().max(30).optional(),
  ccc: z.string().trim().max(30).optional(),
  telefono: z.string().trim().max(35).optional(),
  convenio_id: z.coerce.number().int().positive().optional(),
  trabajadora_id: z.union([z.coerce.number().int().positive(), z.null()]).optional(),
  modalidad_pago: modalidadPagoSchema.optional(),
  activa: z.boolean().optional(),
  notas_fijas: z.string().trim().max(500).optional(),
});

export const bulkEmpresaPatchSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1, 'Selecciona al menos una empresa').max(1000),
  trabajadora_id: z.union([z.number().int().positive(), z.null()]).optional(),
  convenio_id: z.number().int().positive().optional(),
  modalidad_pago: modalidadPagoSchema.optional(),
  activa: z.boolean().optional(),
});

export const periodoSchema = z.object({
  anio: z.coerce.number().int().min(2020).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
});

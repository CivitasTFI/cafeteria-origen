import { z } from 'zod';

import type { UsuarioPublico } from '../../services/usuarios.service';

export const usuariosPaginacionSchema = z.object({
  limit: z.number().int().min(1).max(50).nullish().transform(valor => valor ?? 20),
  offset: z.number().int().nonnegative().nullish().transform(valor => valor ?? 0),
});

const esquemaIdUsuario = z.union([
  z.string().regex(/^[0-9]+$/).transform(Number),
  z.number(),
]).pipe(z.number().int().min(1).max(2_147_483_647));

export const esquemaCambiarRolAdmin = z.object({
  usuarioId: esquemaIdUsuario,
  rol: z.enum(['ADMIN', 'BARISTA', 'MOZO', 'CLIENTE']),
});

const esquemaFechaIsoConZona = z.string().datetime({ offset: true });
const esquemaPaginacionReporte = z.object({
  limit: z.number().int().min(1).max(50).nullish().transform(valor => valor ?? 20),
  offset: z.number().int().nonnegative().nullish().transform(valor => valor ?? 0),
});

export const reporteAdminSchema = esquemaPaginacionReporte.extend({
  desde: esquemaFechaIsoConZona.nullish(),
  hasta: esquemaFechaIsoConZona.nullish(),
  origen: z.enum(['Brasil', 'Colombia', 'Etiopía']).nullish(),
}).strict().superRefine((entrada, contexto) => {
  if (entrada.desde && entrada.hasta && Date.parse(entrada.desde) >= Date.parse(entrada.hasta)) {
    contexto.addIssue({
      code: 'custom',
      path: ['hasta'],
      message: 'La fecha final debe ser posterior a la fecha inicial.',
    });
  }
});

export const productosReporteOrigenSchema = esquemaPaginacionReporte.strict();

export const hostConexionSchema = z.enum(['127.0.0.1', '::1']);

export const productoAdminSchema = z.object({
  nombre: z.string().trim().min(1).max(100),
  tipo: z.enum(['EXPRESO', 'FILTRADO', 'PASTELERIA']),
  variedad: z.enum(['Brasil', 'Colombia', 'Etiopía']).nullish().transform(valor => valor ?? null),
  tamanio: z.enum(['Pocillo', 'Mediano', 'Taza grande']).nullish().transform(valor => valor ?? null),
  gramosCafe: z.number().int().min(0).max(2_147_483_647).nullish().transform(valor => valor ?? null),
  precioBase: z.number().int().min(0).max(2_147_483_647),
  precioPorGramo: z.number().int().min(0).max(2_147_483_647),
  descripcion: z.string().max(500).nullish().transform(valor => valor ?? ''),
}).strict();

export const idProductoAdminSchema = z.union([
  z.string().regex(/^[0-9]+$/).transform(Number),
  z.number(),
]).pipe(z.number().int().min(1).max(2_147_483_647));

export function presentarUsuario<T extends Pick<UsuarioPublico, 'id' | 'username' | 'nombre' | 'rol'>>(usuario: T): T {
  return { ...usuario, nombre: usuario.nombre?.trim() || usuario.username };
}

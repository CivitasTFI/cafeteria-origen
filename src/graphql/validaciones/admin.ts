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

export function presentarUsuario<T extends Pick<UsuarioPublico, 'id' | 'username' | 'nombre' | 'rol'>>(usuario: T): T {
  return { ...usuario, nombre: usuario.nombre?.trim() || usuario.username };
}

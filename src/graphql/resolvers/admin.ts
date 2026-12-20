import * as usuarios from '../../services/usuarios.service';
import { ErrorPublicoGraphQL, validarEntrada } from '../errores';
import { Rol as RolGraphql, type Resolvers } from '../generado/resolvers';
import { presentarUsuario, esquemaCambiarRolAdmin, usuariosPaginacionSchema } from '../validaciones/admin';
import type { ContextoGraphQL } from '../contexto';
import type { Rol } from '../../tipos';

const rolPersistido: Record<RolGraphql, Rol> = {
  [RolGraphql.Admin]: 'admin',
  [RolGraphql.Barista]: 'barista',
  [RolGraphql.Mozo]: 'mozo',
  [RolGraphql.Cliente]: 'cliente',
};

function exigirAdmin(
  contexto: ContextoGraphQL,
): asserts contexto is ContextoGraphQL & { usuario: NonNullable<ContextoGraphQL['usuario']> } {
  if (!contexto.usuario) {
    throw new ErrorPublicoGraphQL('UNAUTHENTICATED', 'Tenés que iniciar sesión para gestionar usuarios.');
  }
  if (contexto.usuario.rol !== 'admin') {
    throw new ErrorPublicoGraphQL('FORBIDDEN', 'No tenés permiso para gestionar usuarios.');
  }
}

export const resolversAdmin = {
  Query: {
    usuarios: async (_padre, args, contexto: ContextoGraphQL) => {
      exigirAdmin(contexto);
      const { limit, offset } = validarEntrada(
        usuariosPaginacionSchema,
        args,
        'Los límites del listado de usuarios no son válidos.',
      );
      const filas = await usuarios.listarPublicos(limit, offset);
      return filas.map(presentarUsuario);
    },
  },
  Mutation: {
    cambiarRol: async (_padre, args, contexto: ContextoGraphQL) => {
      exigirAdmin(contexto);
      const entrada = validarEntrada(
        esquemaCambiarRolAdmin,
        args,
        'La entrada para cambiar el rol no es válida.',
      );
      if (entrada.usuarioId === contexto.usuario.id) {
        throw new ErrorPublicoGraphQL('FORBIDDEN', 'No podés cambiar tu propio rol.');
      }

      const usuario = await usuarios.cambiarRol(entrada.usuarioId, rolPersistido[entrada.rol]);
      if (!usuario) throw new ErrorPublicoGraphQL('NOT_FOUND', 'El usuario no existe.');
      return presentarUsuario(usuario);
    },
  },
} satisfies Resolvers;

import { z } from 'zod';

import { revocarCsrfSesion } from '../../middleware/csrf';
import { destruirSesion, leerCookies, limpiarCookieSesion } from '../../middleware/sesion';
import * as usuarios from '../../services/usuarios.service';
import type { ContextoGraphQL } from '../contexto';
import { ErrorPublicoGraphQL, validarEntrada } from '../errores';
import type { Resolvers } from '../generado/resolvers';

const esquemaCambioPasswordPropio = z.object({
  nueva: z.string()
    .refine(password => usuarios.esFormatoPasswordValido(password))
    .refine(password => !usuarios.excedeLimitePassword(password)),
}).strict();

export const resolversContrasena = {
  Mutation: {
    cambiarContrasenaPropia: async (_padre, args, contexto: ContextoGraphQL) => {
      const usuario = contexto.usuario;
      if (!usuario) {
        throw new ErrorPublicoGraphQL('UNAUTHENTICATED', 'Tenés que iniciar sesión para cambiar tu contraseña.');
      }
      const { nueva } = validarEntrada(
        esquemaCambioPasswordPropio,
        args,
        'La contraseña nueva no tiene un formato válido.',
      );
      const actualizado = await usuarios.cambiarPassword(usuario.id, nueva);
      if (!actualizado) throw new ErrorPublicoGraphQL('NOT_FOUND', 'La cuenta ya no existe.');
      const sid = leerCookies(contexto.req).sid;
      if (sid) revocarCsrfSesion(sid);
      destruirSesion(contexto.req);
      limpiarCookieSesion(contexto.res);
      return true;
    },
  },
} satisfies Resolvers;

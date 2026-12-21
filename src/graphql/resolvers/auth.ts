import { z } from 'zod';

import { revocarCsrfSesion } from '../../middleware/csrf';
import { crearSesion, destruirSesion, leerCookies, limpiarCookieSesion } from '../../middleware/sesion';
import * as usuarios from '../../services/usuarios.service';
import type { Rol, UsuarioSesion } from '../../tipos';
import { ErrorPublicoGraphQL, validarEntrada } from '../errores';
import { Rol as RolGraphql, type Resolvers } from '../generado/resolvers';

const esquemaLogin = z.object({
  usuario: z.string().refine(valor => valor.trim().length > 0),
  contrasena: z.string().refine(valor => usuarios.esFormatoPasswordValido(valor) && !usuarios.excedeLimitePassword(valor)),
});

const rolGraphql: Record<Rol, RolGraphql> = {
  admin: RolGraphql.Admin,
  barista: RolGraphql.Barista,
  mozo: RolGraphql.Mozo,
  cliente: RolGraphql.Cliente,
};

export const resolversAuth = {
  Query: {
    yo: (_padre, _args, { usuario }) => usuario,
  },
  Mutation: {
    login: async (_padre, args, { req, res, intentoLogin }) => {
      let credenciales: z.infer<typeof esquemaLogin>;
      try {
        credenciales = validarEntrada(
          esquemaLogin,
          args,
          'El usuario o la contraseña no tienen un formato válido.',
        );
      } catch (error: unknown) {
        if (intentoLogin && error instanceof ErrorPublicoGraphQL && error.codigo === 'BAD_USER_INPUT') {
          intentoLogin.limitador.confirmarFallo(intentoLogin.ip, intentoLogin.id);
        }
        throw error;
      }
      const { usuario, contrasena } = credenciales;
      const sidAnterior = leerCookies(req).sid;

      const autenticado = await usuarios.autenticar(usuario, contrasena, usuarioSesion => {
        if (sidAnterior) revocarCsrfSesion(sidAnterior);
        crearSesion(req, res, usuarioSesion);
      });
      if (intentoLogin) {
        if (autenticado) intentoLogin.limitador.liberar(intentoLogin.ip, intentoLogin.id);
        else intentoLogin.limitador.confirmarFallo(intentoLogin.ip, intentoLogin.id);
      }
      if (!autenticado) {
        throw new ErrorPublicoGraphQL('UNAUTHENTICATED', 'Usuario o contraseña incorrectos.');
      }
      return autenticado;
    },
    logout: (_padre, _args, { req, res }) => {
      const sid = leerCookies(req).sid;
      if (sid) revocarCsrfSesion(sid);
      destruirSesion(req);
      limpiarCookieSesion(res);
      return true;
    },
  },
  Usuario: {
    id: (usuario: UsuarioSesion) => String(usuario.id),
    usuario: (usuario: UsuarioSesion) => usuario.username,
    nombre: (usuario: UsuarioSesion) => usuario.nombre?.trim() || null,
    rol: (usuario: UsuarioSesion) => rolGraphql[usuario.rol],
  },
} satisfies Resolvers;

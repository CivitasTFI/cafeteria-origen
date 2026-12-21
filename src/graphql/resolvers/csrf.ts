import { obtenerTokenCsrf } from '../../middleware/csrf';
import type { Resolvers } from '../generado/resolvers';

export const resolversCsrf = {
  Query: {
    csrfToken: (_padre, _args, contexto) =>
      contexto.csrfToken ??= obtenerTokenCsrf(contexto.req, contexto.res),
  },
} satisfies Resolvers;

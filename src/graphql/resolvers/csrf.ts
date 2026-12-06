import { obtenerTokenCsrf } from '../../middleware/csrf';
import type { Resolvers } from '../generado/resolvers';

export const resolversCsrf = {
  Query: {
    csrfToken: (_padre, _args, { req, res }) => obtenerTokenCsrf(req, res),
  },
} satisfies Resolvers;

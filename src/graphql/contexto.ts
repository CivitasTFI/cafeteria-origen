import type { ExpressContextFunctionArgument } from '@apollo/server/express4';

import { obtenerSesion } from '../middleware/sesion';
import type { UsuarioSesion } from '../tipos';
import { crearLoaders, type LoadersGraphQL } from './loaders';
import type { LimitadorIntentosLogin } from './seguridad/intentos-login';

export interface ContextoGraphQL {
  usuario: UsuarioSesion | null;
  loaders?: LoadersGraphQL;
  csrfToken?: string;
  req: Pick<ExpressContextFunctionArgument['req'], 'headers' | 'get'> & Partial<Pick<ExpressContextFunctionArgument['req'], 'ip'>>;
  res: Pick<ExpressContextFunctionArgument['res'], 'cookie' | 'clearCookie' | 'set'>;
  intentoLogin?: { ip: string; id: string; limitador: LimitadorIntentosLogin };
}

export function crearContexto({ req, res }: ExpressContextFunctionArgument): ContextoGraphQL {
  return { req, res, usuario: obtenerSesion(req)?.usuario ?? null, loaders: crearLoaders() };
}

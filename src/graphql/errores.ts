import { ApolloServerErrorCode, ApolloServerValidationErrorCode, unwrapResolverError } from '@apollo/server/errors';
import type { Response } from 'express';
import { GraphQLError, type GraphQLFormattedError } from 'graphql';
import type { ZodType } from 'zod';

type CodigoPublico = 'BAD_USER_INPUT' | 'NOT_FOUND' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'TOO_MANY_REQUESTS';

export const mensajeErrorInterno = 'Error interno.';

const codigosProtocolo = new Set<string>([
  ...Object.values(ApolloServerErrorCode).filter(codigo => codigo !== ApolloServerErrorCode.INTERNAL_SERVER_ERROR),
  ...Object.values(ApolloServerValidationErrorCode),
]);

const mensajeOperacionInvalida = 'La operación GraphQL no es válida.';
const mensajesProtocoloProduccion = new Map<string, string>([
  [ApolloServerErrorCode.GRAPHQL_PARSE_FAILED, mensajeOperacionInvalida],
  [ApolloServerErrorCode.GRAPHQL_VALIDATION_FAILED, mensajeOperacionInvalida],
  [ApolloServerErrorCode.BAD_USER_INPUT, 'Las variables de la operación no son válidas.'],
  [ApolloServerErrorCode.OPERATION_RESOLUTION_FAILURE, 'No se pudo seleccionar la operación GraphQL.'],
]);

export class ErrorPublicoGraphQL extends GraphQLError {
  constructor(readonly codigo: CodigoPublico, mensaje: string, estadoHttp?: number) {
    super(mensaje, {
      extensions: estadoHttp === undefined ? { code: codigo } : { code: codigo, http: { status: estadoHttp } },
    });
  }
}

export function validarEntrada<T>(esquema: ZodType<T>, entrada: unknown, mensaje: string): T {
  const resultado = esquema.safeParse(entrada);
  if (!resultado.success) throw new ErrorPublicoGraphQL('BAD_USER_INPUT', mensaje);
  return resultado.data;
}

export function formatearError(
  formateado: GraphQLFormattedError,
  error: unknown,
  nodeEnv?: string,
): GraphQLFormattedError {
  const causa = unwrapResolverError(error);
  // Apollo también puede envolver los errores de guardia sin un path.
  const original = error && typeof error === 'object' && 'originalError' in error ? error.originalError : undefined;
  const publico = causa instanceof ErrorPublicoGraphQL ? causa : original;
  const { path, locations } = formateado;
  if (publico instanceof ErrorPublicoGraphQL) {
    return { message: publico.message, path, locations, extensions: { code: publico.codigo } };
  }

  const codigo = formateado.extensions?.code;
  if (!path && codigo === 'TOO_MANY_REQUESTS' && typeof formateado.message === 'string') {
    return { message: formateado.message, locations, extensions: { code: 'TOO_MANY_REQUESTS' } };
  }
  if (!path && typeof codigo === 'string' && codigosProtocolo.has(codigo)) {
    const mensaje = nodeEnv === 'production' ? mensajesProtocoloProduccion.get(codigo) : undefined;
    if (mensaje !== undefined) return { message: mensaje, extensions: { code: codigo } };
    return { message: formateado.message, locations, extensions: { code: codigo } };
  }

  console.error('[graphql] Error interno', { path });
  return { message: mensajeErrorInterno, path, locations, extensions: { code: 'INTERNAL_SERVER_ERROR' } };
}

export function responderErrorGraphQL(
  res: Response,
  estado: number,
  codigo: CodigoPublico | 'INTERNAL_SERVER_ERROR',
  mensaje: string,
): void {
  res.status(estado).json({ errors: [{ message: mensaje, extensions: { code: codigo } }] });
}

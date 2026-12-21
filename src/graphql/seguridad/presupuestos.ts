import type { ApolloServerPlugin } from '@apollo/server';
import type { GraphQLSchema } from 'graphql';
import { contarAliasOperacion } from './alias';

import { ErrorPublicoGraphQL } from '../errores';
import { COSTO_MAXIMO, costoDocumentoSinVariables, mensajeCostoExcedido } from './costo';
import {
  PROFUNDIDAD_MAXIMA,
  mensajeProfundidadExcedida,
  profundidadMaximaDocumento,
} from './profundidad';

/**
 * Profundidad y costo en serie en un solo hook (Apollo ejecuta varios plugins en paralelo).
 * El esquema de costo debe ser `buildSchema(typeDefs)` del mismo proceso, no `requestContext.schema`
 * (Vitest puede cargar dos instancias de `graphql` y romper `isListType` sobre tipos de Apollo).
 */
export function crearControlarPresupuestosOperacion(
  esquemaCosto: GraphQLSchema,
  contarAlias = contarAliasOperacion,
): ApolloServerPlugin {
  return {
    async requestDidStart() {
      return {
        async didResolveOperation({ document, operation }) {
          if (operation && contarAlias(document, operation) > 5) {
            throw new ErrorPublicoGraphQL('TOO_MANY_REQUESTS', 'La operación supera la cantidad de alias permitida.', 200);
          }
          if (profundidadMaximaDocumento(document) > PROFUNDIDAD_MAXIMA) {
            throw new ErrorPublicoGraphQL('TOO_MANY_REQUESTS', mensajeProfundidadExcedida, 200);
          }
          const costo = costoDocumentoSinVariables(esquemaCosto, document);
          if (costo > COSTO_MAXIMO) {
            throw new ErrorPublicoGraphQL('TOO_MANY_REQUESTS', mensajeCostoExcedido, 400);
          }
        },
      };
    },
  };
}

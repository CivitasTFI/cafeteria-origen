import type { ApolloServerPlugin } from '@apollo/server';
import {
  Kind,
  type DocumentNode,
  type FragmentDefinitionNode,
  type SelectionSetNode,
} from 'graphql';

import { ErrorPublicoGraphQL } from '../errores';

const PROFUNDIDAD_MAXIMA_INTERNA = 6;

export const mensajeProfundidadExcedida = 'La operación supera la profundidad permitida.';

function mapaFragmentos(documento: DocumentNode): Record<string, FragmentDefinitionNode> {
  const fragmentos: Record<string, FragmentDefinitionNode> = {};
  for (const definicion of documento.definitions) {
    if (definicion.kind === Kind.FRAGMENT_DEFINITION) {
      fragmentos[definicion.name.value] = definicion;
    }
  }
  return fragmentos;
}

function profundidadMaximaSeleccion(
  seleccion: SelectionSetNode,
  fragmentos: Record<string, FragmentDefinitionNode>,
  profundidadActual: number,
): number {
  let maxima = profundidadActual;
  for (const hijo of seleccion.selections) {
    switch (hijo.kind) {
      case Kind.FIELD: {
        const siguiente = profundidadActual + 1;
        maxima = Math.max(maxima, siguiente);
        if (hijo.selectionSet) {
          maxima = Math.max(
            maxima,
            profundidadMaximaSeleccion(hijo.selectionSet, fragmentos, siguiente),
          );
        }
        break;
      }
      case Kind.INLINE_FRAGMENT: {
        const siguiente = profundidadActual + 1;
        maxima = Math.max(maxima, siguiente);
        maxima = Math.max(
          maxima,
          profundidadMaximaSeleccion(hijo.selectionSet, fragmentos, siguiente),
        );
        break;
      }
      case Kind.FRAGMENT_SPREAD: {
        const fragmento = fragmentos[hijo.name.value];
        if (!fragmento) break;
        const siguiente = profundidadActual + 1;
        maxima = Math.max(maxima, siguiente);
        maxima = Math.max(
          maxima,
          profundidadMaximaSeleccion(fragmento.selectionSet, fragmentos, siguiente),
        );
        break;
      }
      default:
        break;
    }
  }
  return maxima;
}

export function profundidadMaximaDocumento(documento: DocumentNode): number {
  const fragmentos = mapaFragmentos(documento);
  let maxima = 0;
  for (const definicion of documento.definitions) {
    if (definicion.kind === Kind.OPERATION_DEFINITION && definicion.selectionSet) {
      maxima = Math.max(
        maxima,
        profundidadMaximaSeleccion(definicion.selectionSet, fragmentos, 0),
      );
    }
  }
  return maxima;
}

function topeProfundidad(): number {
  return PROFUNDIDAD_MAXIMA_INTERNA;
}

export const controlarProfundidad: ApolloServerPlugin = {
  async requestDidStart() {
    return {
      async didResolveOperation({ document }) {
        if (profundidadMaximaDocumento(document) > topeProfundidad()) {
          throw new ErrorPublicoGraphQL('TOO_MANY_REQUESTS', mensajeProfundidadExcedida, 200);
        }
      },
    };
  },
};
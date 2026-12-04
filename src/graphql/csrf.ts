import type { ApolloServerPlugin } from '@apollo/server';
import { Kind, type DocumentNode, type OperationDefinitionNode, type SelectionSetNode } from 'graphql';

import { tokenCsrfValido } from '../middleware/csrf';
import type { ContextoGraphQL } from './contexto';
import { ErrorPublicoGraphQL } from './errores';

function exigeCsrf(operacion: OperationDefinitionNode, documento: DocumentNode): boolean {
  if (operacion.operation !== 'mutation') return false;

  const fragmentos = new Map<string, SelectionSetNode>();
  for (const definicion of documento.definitions) {
    if (definicion.kind === Kind.FRAGMENT_DEFINITION) {
      fragmentos.set(definicion.name.value, definicion.selectionSet);
    }
  }

  const visitados = new Set<string>();
  const pendientes = [operacion.selectionSet];
  for (const conjunto of pendientes) {
    for (const seleccion of conjunto.selections) {
      if (seleccion.kind === Kind.FIELD) {
        if (seleccion.name.value !== 'login') return true;
      } else if (seleccion.kind === Kind.INLINE_FRAGMENT) {
        pendientes.push(seleccion.selectionSet);
      } else if (!visitados.has(seleccion.name.value)) {
        visitados.add(seleccion.name.value);
        const fragmento = fragmentos.get(seleccion.name.value);
        if (fragmento) pendientes.push(fragmento);
      }
    }
  }
  return false;
}

export const controlarCsrf: ApolloServerPlugin<ContextoGraphQL> = {
  async requestDidStart() {
    return {
      async didResolveOperation({ operation, document, contextValue: { req } }) {
        if (operation && exigeCsrf(operation, document) && !tokenCsrfValido(req, req.get('X-CSRF-Token'))) {
          throw new ErrorPublicoGraphQL('FORBIDDEN', 'Token CSRF inválido o faltante.', 403);
        }
      },
    };
  },
};

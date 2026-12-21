import type { ApolloServerPlugin } from '@apollo/server';
import { Kind, type DocumentNode, type OperationDefinitionNode, type SelectionSetNode } from 'graphql';

import { tokenCsrfValido } from '../middleware/csrf';
import type { ContextoGraphQL } from './contexto';
import { ErrorPublicoGraphQL } from './errores';

const MUTACIONES_SIN_SESION = new Set(['login']);
const MUTACIONES_CON_SESION = new Set(['crearResena']);

function camposMutacion(operacion: OperationDefinitionNode, documento: DocumentNode): string[] {
  const fragmentos = new Map<string, SelectionSetNode>();
  for (const definicion of documento.definitions) {
    if (definicion.kind === Kind.FRAGMENT_DEFINITION) {
      fragmentos.set(definicion.name.value, definicion.selectionSet);
    }
  }

  const campos: string[] = [];
  const visitados = new Set<string>();
  const pendientes = [operacion.selectionSet];
  for (const conjunto of pendientes) {
    for (const seleccion of conjunto.selections) {
      if (seleccion.kind === Kind.FIELD) {
        campos.push(seleccion.name.value);
      } else if (seleccion.kind === Kind.INLINE_FRAGMENT) {
        pendientes.push(seleccion.selectionSet);
      } else if (!visitados.has(seleccion.name.value)) {
        visitados.add(seleccion.name.value);
        const fragmento = fragmentos.get(seleccion.name.value);
        if (fragmento) pendientes.push(fragmento);
      }
    }
  }
  return campos;
}

function exigeCsrf(operacion: OperationDefinitionNode, documento: DocumentNode): boolean {
  if (operacion.operation !== 'mutation') return false;
  const campos = camposMutacion(operacion, documento);
  return campos.some(campo => !MUTACIONES_SIN_SESION.has(campo));
}

function exigeSesion(operacion: OperationDefinitionNode, documento: DocumentNode): boolean {
  if (operacion.operation !== 'mutation') return false;
  const campos = camposMutacion(operacion, documento);
  return campos.some(campo => MUTACIONES_CON_SESION.has(campo));
}

export const controlarCsrf: ApolloServerPlugin<ContextoGraphQL> = {
  async requestDidStart() {
    return {
      async didResolveOperation({ operation, document, contextValue: { req, usuario } }) {
        if (!operation) return;

        if (exigeSesion(operation, document) && !usuario) {
          throw new ErrorPublicoGraphQL('UNAUTHENTICATED', 'Tenés que iniciar sesión para publicar una reseña.');
        }

        if (exigeCsrf(operation, document) && !tokenCsrfValido(req, req.get('X-CSRF-Token'))) {
          throw new ErrorPublicoGraphQL('FORBIDDEN', 'Token CSRF inválido o faltante.', 403);
        }
      },
    };
  },
};

import type { GraphQLSchema } from 'graphql';

import { crearReglaPresupuestoCosto } from './costo';

/** V027 podrá registrar `controlarProfundidad` en `plugins` de Apollo sin modificar estas reglas. */
export function reglasValidacionSeguridad(schema: GraphQLSchema) {
  return [crearReglaPresupuestoCosto(schema)];
}
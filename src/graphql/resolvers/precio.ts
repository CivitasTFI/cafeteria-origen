import { validarPrecioProducto } from '../../catalogo';
import type { ProductoConPrecio } from '../../tipos';
import type { ContextoGraphQL } from '../contexto';
import type { ResolverFn, Scalars } from '../generado/resolvers';

const precio: ResolverFn<Scalars['Int']['output'], ProductoConPrecio, ContextoGraphQL, Record<string, never>> =
  validarPrecioProducto;

export const resolversPrecio = { Producto: { precio } };

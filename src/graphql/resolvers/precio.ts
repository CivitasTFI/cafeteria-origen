import { validarPrecioProducto } from '../../catalogo';
import type { Resolvers } from '../generado/resolvers';

export const resolversPrecio = { Producto: { precio: validarPrecioProducto } } satisfies Resolvers;

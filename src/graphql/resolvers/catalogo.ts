import { z } from 'zod';

import { NOTAS_ORIGEN } from '../../catalogo';
import { obtenerProductoPublico, seleccionarCatalogoPublico, type FiltrosCatalogoPublico } from '../../services/catalogo.service';
import type { ProductoConPrecio, TipoProducto as TipoPersistido } from '../../tipos';
import type { ContextoGraphQL } from '../contexto';
import { ErrorPublicoGraphQL, validarEntrada } from '../errores';
import { TipoProducto, type Resolvers } from '../generado/resolvers';

const tipoPersistido: Record<TipoProducto, TipoPersistido> = {
  [TipoProducto.Expreso]: 'espresso',
  [TipoProducto.Filtrado]: 'filtrado',
  [TipoProducto.Pasteleria]: 'pasteleria',
};

const tipoPublico: Record<TipoPersistido, TipoProducto> = {
  espresso: TipoProducto.Expreso,
  filtrado: TipoProducto.Filtrado,
  pasteleria: TipoProducto.Pasteleria,
};

const esquemaFiltro = z.object({
  tipo: z.enum(TipoProducto).nullish(),
  origen: z.union([z.literal(''), z.enum(Object.keys(NOTAS_ORIGEN))]).nullish(),
  texto: z.string().max(100).nullish(),
  precioMax: z.number().int().nonnegative().nullish(),
});

const esquemaLista = z.object({
  filtro: esquemaFiltro.nullish(),
  limit: z.number().int().min(1).max(50).nullish(),
  offset: z.number().int().nonnegative().nullish(),
});
const esquemaConteo = esquemaLista.pick({ filtro: true });
const esquemaDetalle = z.object({
  id: z.string().regex(/^[0-9]+$/).transform(Number).pipe(z.number().int().min(1).max(2_147_483_647)),
});

// Lista y total comparten la consulta para el mismo filtro dentro de la petición.
const selecciones = new WeakMap<ContextoGraphQL, Map<string, Promise<ProductoConPrecio[]>>>();

function seleccionarEnPeticion(contexto: ContextoGraphQL, filtro: z.output<typeof esquemaFiltro> | null | undefined) {
  const filtros: FiltrosCatalogoPublico = {
    tipo: filtro?.tipo ? tipoPersistido[filtro.tipo] : undefined,
    variedad: filtro?.origen || undefined,
    q: filtro?.texto || undefined,
    precioMax: filtro?.precioMax ?? undefined,
  };
  let consultas = selecciones.get(contexto);
  if (!consultas) {
    consultas = new Map();
    selecciones.set(contexto, consultas);
  }

  const clave = JSON.stringify(filtros);
  const pendiente = consultas.get(clave);
  if (pendiente) return pendiente;

  const consulta = seleccionarCatalogoPublico(filtros);
  consultas.set(clave, consulta);
  return consulta;
}

export const resolversCatalogo = {
  Query: {
    productos: async (_padre, args, contexto) => {
      const { filtro, limit, offset } = validarEntrada(esquemaLista, args, 'Los filtros o la página del catálogo no son válidos.');
      const desde = offset ?? 0;
      const candidatos = await seleccionarEnPeticion(contexto, filtro);
      return candidatos.slice(desde, desde + (limit ?? 20));
    },
    producto: (_padre, args) => {
      const { id } = validarEntrada(esquemaDetalle, args, 'El ID del producto no es válido.');
      return obtenerProductoPublico(id);
    },
    totalProductos: async (_padre, args, contexto) => {
      const { filtro } = validarEntrada(esquemaConteo, args, 'Los filtros del catálogo no son válidos.');
      return (await seleccionarEnPeticion(contexto, filtro)).length;
    },
  },
  Producto: {
    id: ({ id }) => String(id),
    tipo: ({ tipo }) => tipoPublico[tipo],
    tamanio: ({ tamano }) => tamano,
    gramosCafe: ({ gramos }) => gramos,
    variedad: ({ variedad }) => variedad === null ? null : { nombre: variedad, descripcion: NOTAS_ORIGEN[variedad] },
    precioBase: (producto: { precio_base: number | string }, _args, contexto: ContextoGraphQL) => {
      if (!contexto.usuario) throw new ErrorPublicoGraphQL('UNAUTHENTICATED', 'Tenés que iniciar sesión para consultar el precio base.');
      if (contexto.usuario.rol !== 'admin') throw new ErrorPublicoGraphQL('FORBIDDEN', 'No tenés permiso para consultar el precio base.');
      return Number(producto.precio_base);
    },
    precioPorGramo: (producto: { precio_por_gramo: number | string }, _args, contexto: ContextoGraphQL) => {
      if (!contexto.usuario) throw new ErrorPublicoGraphQL('UNAUTHENTICATED', 'Tenés que iniciar sesión para consultar el precio por gramo.');
      if (contexto.usuario.rol !== 'admin') throw new ErrorPublicoGraphQL('FORBIDDEN', 'No tenés permiso para consultar el precio por gramo.');
      return Number(producto.precio_por_gramo);
    },
  },
} satisfies Resolvers;

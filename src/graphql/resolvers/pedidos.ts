import { crear, obtenerPorId } from '../../services/pedidos.service';
import type { Pedido, PedidoConItems } from '../../tipos';
import type { ContextoGraphQL } from '../contexto';
import { ErrorPublicoGraphQL, validarEntrada } from '../errores';
import { EstadoPedido, type Resolvers } from '../generado/resolvers';
import { esquemaIdPedido } from '../validaciones/ids';
import { esquemaNuevoPedido } from '../validaciones/pedidos';

const estadosPersistidos: Record<string, EstadoPedido> = {
  abierto: EstadoPedido.Pendiente,
  preparando: EstadoPedido.EnPreparacion,
  listo: EstadoPedido.Listo,
  entregado: EstadoPedido.Entregado,
  cancelado: EstadoPedido.Cancelado,
};

export const resolversConsultaPedido = {
  Query: {
    pedido: async (_padre, args, contexto) => {
      const id = validarEntrada(esquemaIdPedido, args.id, 'El ID del pedido no es válido.');
      const pedido = await obtenerPorId(id);
      if (!pedido) throw new ErrorPublicoGraphQL('NOT_FOUND', 'El pedido no existe.');
      const loader = contexto.loaders?.itemsPorPedidoId;
      if (!loader) throw new Error('Falta el loader de ítems del contexto.');
      const items = await loader.load(pedido.id);
      return { ...pedido, items };
    },
  },
} satisfies Resolvers;

export const resolversPedidos = {
  Mutation: {
    crearPedido: async (_padre, args, _contexto) => {
      const input = validarEntrada(esquemaNuevoPedido, args.input, 'La entrada del pedido no es válida.');
      const pedido = await crear({
        mesaId: input.mesaId,
        cliente: input.cliente,
        items: input.items,
      });
      if (!pedido) throw new Error('No se pudo recuperar el pedido recién creado.');
      return pedido;
    },
  },
} satisfies Resolvers;

export const resolversClientePedido = {
  Pedido: {
    cliente: (pedido: Pedido, _args, contexto: ContextoGraphQL) => {
      if (!contexto.usuario) {
        throw new ErrorPublicoGraphQL('UNAUTHENTICATED', 'Tenés que iniciar sesión para consultar el cliente del pedido.');
      }
      if (contexto.usuario.rol !== 'admin') {
        throw new ErrorPublicoGraphQL('FORBIDDEN', 'No tenés permiso para consultar el cliente del pedido.');
      }
      return pedido.cliente;
    },
  },
} satisfies Resolvers;

export const resolversCamposPedido = {
  Mesa: {
    id: (mesa: { numero: number }) => String(mesa.numero),
  },
  Pedido: {
    id: (pedido: PedidoConItems) => String(pedido.id),
    estado: (pedido: PedidoConItems) => {
      const estado = estadosPersistidos[pedido.estado];
      if (!estado) throw new Error('El pedido contiene un estado no reconocido.');
      return estado;
    },
    mesa: (pedido: PedidoConItems, _args, contexto: ContextoGraphQL) => {
      if (pedido.mesa_id == null) {
        if (pedido.mesa !== null) throw new Error('La mesa histórica del pedido requiere revisión.');
        return null;
      }
      const loader = contexto.loaders?.mesaPorNumero;
      if (!loader) throw new Error('Falta el loader de mesas del contexto.');
      return loader.load(pedido.mesa_id);
    },
    items: async (pedido: PedidoConItems, _args, contexto: ContextoGraphQL) => {
      if (Array.isArray(pedido.items)) {
        return pedido.items;
      }
      const loader = contexto.loaders?.itemsPorPedidoId;
      if (!loader) throw new Error('Falta el loader de ítems del contexto.');
      return loader.load(pedido.id);
    },
    total: (pedido: PedidoConItems) => Number(pedido.total),
    creadoEn: (pedido: PedidoConItems) => pedido.creado_en.toISOString(),
  },
  ItemPedido: {
    producto: async (item, _args, contexto: ContextoGraphQL) => {
      const producto = await contexto.loaders?.productoPorId.load(item.producto_id);
      if (!producto) throw new Error('No se pudo resolver el producto del pedido.');
      return producto;
    },
    subtotal: item => Number(item.subtotal),
  },
} satisfies Resolvers;

import { listarPedidos, cambiarEstadoGraphQL } from '../../services/pedidos.service';
import type { ContextoGraphQL } from '../contexto';
import type { PedidoConItems } from '../../tipos';
import { ErrorPublicoGraphQL, validarEntrada } from '../errores';
import { EstadoPedido, type Resolvers } from '../generado/resolvers';
import { esquemaCambiarEstadoPedido, esquemaListarPedidos } from '../validaciones/cola';

const ROLES_PERMITIDOS_COLA: readonly string[] = ['barista', 'mozo', 'admin'];
const ROLES_PREPARACION: readonly string[] = ['barista', 'admin'];
const ROLES_ENTREGA_CANCELACION: readonly string[] = ['admin'];

function autorizarCola(usuario: ContextoGraphQL['usuario']): void {
  if (!usuario) throw new ErrorPublicoGraphQL('UNAUTHENTICATED', 'Tenés que iniciar sesión para consultar la cola.');
  if (!ROLES_PERMITIDOS_COLA.includes(usuario.rol)) throw new ErrorPublicoGraphQL('FORBIDDEN', 'No tenés permiso para consultar la cola.');
}

function autorizarCambioEstado(usuario: ContextoGraphQL['usuario'] | null, estadoNuevo: EstadoPedido): void {
  if (!usuario) throw new ErrorPublicoGraphQL('UNAUTHENTICATED', 'Tenés que iniciar sesión para cambiar el estado del pedido.');
  if (estadoNuevo === EstadoPedido.EnPreparacion || estadoNuevo === EstadoPedido.Listo) {
    if (!ROLES_PREPARACION.includes(usuario.rol)) throw new ErrorPublicoGraphQL('FORBIDDEN', 'No tenés permiso para preparar pedidos.');
  } else if (estadoNuevo === EstadoPedido.Entregado || estadoNuevo === EstadoPedido.Cancelado) {
    if (!ROLES_ENTREGA_CANCELACION.includes(usuario.rol)) throw new ErrorPublicoGraphQL('FORBIDDEN', 'No tenés permiso para entregar o cancelar pedidos.');
  } else {
    throw new ErrorPublicoGraphQL('FORBIDDEN', 'Transición de estado no permitida para tu rol.');
  }
}

async function cargarPedidosConItems(pedidos: { id: number }[], contexto: ContextoGraphQL): Promise<PedidoConItems[]> {
  const loader = contexto.loaders?.itemsPorPedidoId;
  if (!loader) throw new Error('Falta el loader de ítems del contexto.');
  const itemsPorPedido = await loader.loadMany(pedidos.map(p => p.id));
  return pedidos.map((pedido, i) => ({ ...pedido, items: itemsPorPedido[i] ?? [] })) as PedidoConItems[];
}

export const resolversCola = {
  Query: {
    pedidos: async (_padre, args, contexto: ContextoGraphQL) => {
      autorizarCola(contexto.usuario);
      const filtros = validarEntrada(esquemaListarPedidos, args, 'Los filtros de la cola no son válidos.');
      const pedidos = await listarPedidos(filtros);
      return cargarPedidosConItems(pedidos, contexto);
    },
  },
  Mesa: {
    pedidos: async (mesa: { numero: number }, args, contexto: ContextoGraphQL) => {
      autorizarCola(contexto.usuario);
      const filtros = validarEntrada(esquemaListarPedidos, { ...args, mesaId: mesa.numero }, 'Los filtros de la cola no son válidos.');
      const pedidos = await listarPedidos(filtros);
      return cargarPedidosConItems(pedidos, contexto);
    },
  },
  Mutation: {
    cambiarEstadoPedido: async (_padre, args, contexto: ContextoGraphQL) => {
      const entrada = validarEntrada(esquemaCambiarEstadoPedido, args, 'La entrada para cambiar el estado no es válida.');
      const estadoNuevo = entrada.estado as EstadoPedido;
      autorizarCambioEstado(contexto.usuario, estadoNuevo);
      const pedido = await cambiarEstadoGraphQL(entrada.id, entrada.estado);
      if (!pedido) throw new ErrorPublicoGraphQL('NOT_FOUND', 'El pedido no existe.');
      const conItems = await cargarPedidosConItems([pedido], contexto);
      return conItems[0];
    },
  },
} satisfies Resolvers;
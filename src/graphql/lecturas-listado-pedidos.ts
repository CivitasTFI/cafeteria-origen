import type { PedidoConItems } from '../tipos';
import type { ContextoGraphQL } from './contexto';

/**
 * Precarga ítems en lote para listados GraphQL (`Query.pedidos`, `Mesa.pedidos`).
 * Responsabilidad 011 fase B: una tanda por `itemsPorPedidoId` por petición.
 */
export async function cargarPedidosConRelacionesEnLote(
  pedidos: { id: number }[],
  contexto: ContextoGraphQL,
): Promise<PedidoConItems[]> {
  const loader = contexto.loaders?.itemsPorPedidoId;
  if (!loader) {
    throw new Error('Falta el loader de ítems del contexto.');
  }
  const itemsPorPedido = await loader.loadMany(pedidos.map(pedido => pedido.id));
  return pedidos.map((pedido, indice) => ({
    ...pedido,
    items: itemsPorPedido[indice] ?? [],
  })) as PedidoConItems[];
}
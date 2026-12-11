import DataLoader from 'dataloader';

import { calcularPrecio } from '../catalogo';
import * as db from '../db';
import type { MesaPersistida, PedidoItem, Producto, ProductoConPrecio } from '../tipos';

export interface LoadersGraphQL {
  productoPorId: DataLoader<number, ProductoConPrecio | null>;
  mesaPorNumero: DataLoader<number, MesaPersistida | null>;
  itemsPorPedidoId: DataLoader<number, PedidoItem[]>;
}

export function crearLoaders(): LoadersGraphQL {
  return {
    productoPorId: new DataLoader(async ids => {
      const { rows } = await db.query<Producto>(
        'SELECT * FROM productos WHERE id = ANY($1::integer[])',
        [Array.from(new Set(ids))],
      );
      const productos = new Map(rows.map(producto => [producto.id, { ...producto, precio: calcularPrecio(producto) }]));
      return ids.map(id => productos.get(id) ?? null);
    }),
    mesaPorNumero: new DataLoader(async numeros => {
      const { rows } = await db.query<MesaPersistida>(
        'SELECT numero FROM mesas WHERE numero = ANY($1::integer[])',
        [Array.from(new Set(numeros))],
      );
      const mesas = new Map(rows.map(mesa => [mesa.numero, mesa]));
      return numeros.map(numero => mesas.get(numero) ?? null);
    }),
    itemsPorPedidoId: new DataLoader(async ids => {
      const { rows } = await db.query<PedidoItem>(
        `SELECT pi.*, pi.precio_unitario * pi.cantidad AS subtotal, p.nombre AS producto_nombre
           FROM pedido_items pi
           JOIN productos p ON p.id = pi.producto_id
          WHERE pi.pedido_id = ANY($1::integer[])
          ORDER BY pi.pedido_id, pi.id`,
        [Array.from(new Set(ids))],
      );
      const itemsPorPedido = new Map<number, PedidoItem[]>(ids.map(id => [id, []]));
      for (const item of rows) itemsPorPedido.get(item.pedido_id)?.push(item);
      return ids.map(id => itemsPorPedido.get(id) ?? []);
    }),
  };
}

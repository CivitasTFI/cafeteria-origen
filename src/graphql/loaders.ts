import DataLoader from 'dataloader';

import { calcularPrecio } from '../catalogo';
import * as db from '../db';
import { obtenerProductosPorOrigen, type ClaveProductosReporteOrigen, type ProductoReporteOrigen } from '../services/reportes.service';
import type { MesaPersistida, Pedido, PedidoItem, Producto, ProductoConPrecio } from '../tipos';

export interface LoadersGraphQL {
  productoPorId: DataLoader<number, ProductoConPrecio | null>;
  mesaPorNumero: DataLoader<number, MesaPersistida | null>;
  itemsPorPedidoId: DataLoader<number, PedidoItem[]>;
  pedidosPorMesa: DataLoader<ClavePedidosMesa, Pedido[]>;
  productosPorOrigen?: DataLoader<ClaveProductosReporteOrigen, ProductoReporteOrigen[], string>;
}

export interface ClavePedidosMesa {
  mesaId: number | null;
  estado: string | null;
  limit: number;
  offset: number;
}

function clavePedidosMesa(clave: ClavePedidosMesa): string {
  return `${clave.mesaId ?? 'null'}|${clave.estado ?? 'null'}|${clave.limit}|${clave.offset}`;
}

function claveProductosReporteOrigen(clave: ClaveProductosReporteOrigen): string {
  return JSON.stringify([clave.desde, clave.hasta, clave.origen, clave.limit, clave.offset]);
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
        `SELECT pi.*, pi.precio_unitario * pi.cantidad AS subtotal
           FROM pedido_items pi
          WHERE pi.pedido_id = ANY($1::integer[])
          ORDER BY pi.pedido_id, pi.id`,
        [Array.from(new Set(ids))],
      );
      const itemsPorPedido = new Map<number, PedidoItem[]>(ids.map(id => [id, []]));
      for (const item of rows) itemsPorPedido.get(item.pedido_id)?.push(item);
      return ids.map(id => itemsPorPedido.get(id) ?? []);
    }),
    pedidosPorMesa: new DataLoader<ClavePedidosMesa, Pedido[]>(
      async claves => {
        const clavesUnicas = Array.from(new Map(claves.map(k => [clavePedidosMesa(k), k])).values());
        const placeholders = clavesUnicas.map((_, i) => `($${i * 4 + 1}, $${i * 4 + 2}, $${i * 4 + 3}, $${i * 4 + 4})`).join(', ');
        const parametros = clavesUnicas.flatMap(k => [k.mesaId, k.estado, k.limit, k.offset]);

        const consulta = `
          SELECT p.*, km.mesa_id, km.estado AS filtro_estado, km.limit, km.offset
          FROM pedidos p
          JOIN (VALUES ${placeholders}) AS km(mesa_id, estado, limit, offset)
            ON (km.mesa_id IS NULL OR p.mesa_id = km.mesa_id)
            AND (km.estado IS NULL OR p.estado = km.estado)
          ORDER BY p.creado_en DESC, p.id DESC
          LIMIT km.limit OFFSET km.offset
        `;
        const { rows } = await db.query<Pedido & { mesa_id: number | null; filtro_estado: string | null; limit: number; offset: number }>(consulta, parametros);

        const resultadosPorClave = new Map<string, Pedido[]>();
        for (const row of rows) {
          const claveStr = `${row.mesa_id ?? 'null'}|${row.filtro_estado ?? 'null'}|${row.limit}|${row.offset}`;
          if (!resultadosPorClave.has(claveStr)) resultadosPorClave.set(claveStr, []);
          const { mesa_id, filtro_estado, limit, offset, ...pedido } = row;
          resultadosPorClave.get(claveStr)!.push(pedido);
        }

        return clavesUnicas.map(k => resultadosPorClave.get(clavePedidosMesa(k)) ?? []);
      },
      { cacheKeyFn: clavePedidosMesa as unknown as (clave: ClavePedidosMesa) => ClavePedidosMesa },
    ),
    productosPorOrigen: new DataLoader<ClaveProductosReporteOrigen, ProductoReporteOrigen[], string>(
      claves => obtenerProductosPorOrigen(claves),
      { cacheKeyFn: claveProductosReporteOrigen },
    ),
  };
}

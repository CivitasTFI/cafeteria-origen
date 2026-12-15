import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';

export interface OpcionesSembrarMedicionPedidos {
  cantidadPedidos: number;
  itemsPorPedido: number;
  etiqueta?: string;
}

export interface ResultadoSembrarMedicionPedidos {
  mesaNumero: number;
  pedidoIdsAsc: number[];
  pedidoIdsEnListado: number[];
}

const precioUnitario = 2500;

export async function sembrarMedicionPedidos(
  cliente: PoolClient,
  opciones: OpcionesSembrarMedicionPedidos,
): Promise<ResultadoSembrarMedicionPedidos> {
  const { cantidadPedidos, itemsPorPedido } = opciones;
  if (cantidadPedidos < 1 || itemsPorPedido < 1) {
    throw new Error('La fixture de medición requiere al menos un pedido y un ítem por pedido.');
  }

  const etiqueta = opciones.etiqueta ?? randomUUID().slice(0, 8);
  const mesaNumero = 70_000 + Math.floor(Math.random() * 10_000);
  await cliente.query('INSERT INTO mesas(numero) VALUES ($1) ON CONFLICT (numero) DO NOTHING', [mesaNumero]);

  const productosNecesarios = cantidadPedidos * itemsPorPedido;
  const productoIds: number[] = [];
  for (let indice = 0; indice < productosNecesarios; indice += 1) {
    const { rows: [fila] } = await cliente.query<{ id: number }>(
      `INSERT INTO productos (nombre, tipo, variedad, tamano, gramos, precio_base, precio_por_gramo, descripcion, activo)
       VALUES ($1, 'espresso', 'Colombia', 'Pocillo', 18, 2500, 180, $2, TRUE)
       RETURNING id`,
      [`Medición ${etiqueta} #${indice}`, `Fixture 011 ${etiqueta}`],
    );
    productoIds.push(fila.id);
  }

  const pedidoIdsAsc: number[] = [];
  const base = Date.UTC(2026, 0, 1, 12, 0, 0);

  for (let pedidoIndice = 0; pedidoIndice < cantidadPedidos; pedidoIndice += 1) {
    const total = precioUnitario * itemsPorPedido;
    const creadoEn = new Date(base + pedidoIndice * 60_000);
    const { rows: [pedido] } = await cliente.query<{ id: number }>(
      `INSERT INTO pedidos (mesa, mesa_id, estado, total, creado_en)
       VALUES ($1, $2, 'abierto', $3, $4)
       RETURNING id`,
      [String(mesaNumero), mesaNumero, total, creadoEn],
    );
    pedidoIdsAsc.push(pedido.id);

    for (let itemIndice = 0; itemIndice < itemsPorPedido; itemIndice += 1) {
      const productoId = productoIds[pedidoIndice * itemsPorPedido + itemIndice];
      await cliente.query(
        `INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario)
         VALUES ($1, $2, 1, $3)`,
        [pedido.id, productoId, precioUnitario],
      );
    }
  }

  const pedidoIdsEnListado = [...pedidoIdsAsc].reverse();
  return { mesaNumero, pedidoIdsAsc, pedidoIdsEnListado };
}

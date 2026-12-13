import * as db from '../db';
import type { PoolClient } from 'pg';
import { calcularPrecio } from '../catalogo';
import { ErrorPublicoGraphQL } from '../graphql/errores';
import type { Pedido, PedidoConItems, PedidoItem, Producto } from '../tipos';

/** Un renglón del pedido, tal como llega en el cuerpo de la petición. */
export interface ItemPedido {
  productoId: number;
  cantidad: number;
}

/** Pedido nuevo, tal como llega en el cuerpo de la petición. */
export interface NuevoPedido {
  mesa: string;
  cliente: string;
  items: ItemPedido[];
}

export interface NuevoPedidoGraphQL {
  mesaId?: number;
  cliente?: string;
  items: readonly ItemPedido[];
}

/** Id tal como llega en la URL (texto) o ya convertido. */
type Id = number | string;

function validarIdPedido(id: Id): number {
  const numero = typeof id === 'string' && /^[0-9]+$/.test(id) ? Number(id) : id;
  if (typeof numero !== 'number' || !Number.isSafeInteger(numero) || numero < 1 || numero > 2_147_483_647) {
    throw Object.assign(new Error('ID de pedido inválido'), { status: 400 });
  }
  return numero;
}

/**
 * Servicio de pedidos.
 *
 * -----------------------------------------------------------------------------
 * FALLA — Validación de entrada débil o insuficiente (OWASP A04:2021)
 * -----------------------------------------------------------------------------
 *
 * La corrección es validar TIPO (entero), RANGO (1..N), LONGITUD y FORMATO
 * de cada campo en el servidor, usando listas blancas.
 * -----------------------------------------------------------------------------
 */

/**
 * Crea un pedido a partir de una lista de items { productoId, cantidad }.
 * Total = suma de calcularPrecio(producto) x cantidad
 */
export async function crear(entrada: NuevoPedido | NuevoPedidoGraphQL): Promise<PedidoConItems | null> {
  const esGraphQL = 'mesaId' in entrada;
  const items = entrada.items;
  const mesaId = esGraphQL ? entrada.mesaId : undefined;
  const mesaLegada = 'mesa' in entrada ? entrada.mesa : undefined;
  const cliente = entrada.cliente;

  const cantidadMaxima = esGraphQL ? 20 : 100;
  const cantidadItemsMaxima = esGraphQL ? 20 : 50;
  if (!Array.isArray(items) || items.length < 1 || items.length > cantidadItemsMaxima ||
      items.some(item => item == null || !Number.isInteger(item.cantidad) || item.cantidad < 1 || item.cantidad > cantidadMaxima)) {
    return rechazarEntrada(esGraphQL, 'Los ítems del pedido no son válidos.');
  }
  if (esGraphQL && mesaId !== undefined &&
      (!Number.isInteger(mesaId) || mesaId < 1 || mesaId > 2_147_483_647)) {
    return rechazarEntrada(true, 'La mesa seleccionada no es válida.');
  }
  if (!esGraphQL && (typeof mesaLegada !== 'string' || mesaLegada.trim().length < 1 || mesaLegada.trim().length > 10)) {
    return rechazarEntrada(false, 'Mesa inválida');
  }
  if ((!esGraphQL && (typeof cliente !== 'string' || cliente.trim().length < 2 || cliente.trim().length > 40)) ||
      (esGraphQL && cliente !== undefined && (cliente.trim().length < 2 || cliente.trim().length > 40))) {
    return rechazarEntrada(esGraphQL, 'El nombre del cliente no es válido.');
  }

  const filas: { productoId: number; cantidad: number; precioUnitario: number; subtotal: number }[] = [];
  const conexion = await db.pool.connect();
  let pedidoId: number;

  try {
    await conexion.query('BEGIN');
    if (esGraphQL && mesaId !== undefined) {
      const { rows } = await conexion.query<{ numero: number }>(
        'SELECT numero FROM mesas WHERE numero = $1', [mesaId],
      );
      if (rows.length === 0) return rechazarEntrada(true, 'La mesa seleccionada no existe.');
    }

    for (const item of items) {
      const productoId = normalizarId(item.productoId);
      if (productoId === null) return rechazarEntrada(esGraphQL, 'El ID del producto no es válido.');
      const producto = await buscarProducto(conexion, productoId);
      if (producto === undefined || !producto.activo) {
        return rechazarEntrada(esGraphQL, esGraphQL ? 'El producto no existe o no está disponible.' : 'Producto no encontrado');
      }
      const precioUnitario = calcularPrecio(producto);
      const subtotal = precioUnitario * item.cantidad;
      if (!Number.isSafeInteger(precioUnitario) || precioUnitario < 0 ||
          !Number.isSafeInteger(subtotal) || subtotal < 0) {
        return rechazarEntrada(esGraphQL, 'El importe del pedido no es válido.');
      }
      filas.push({ productoId: producto.id, cantidad: item.cantidad, precioUnitario, subtotal });
    }

    const total = filas.reduce((acumulado, fila) => acumulado + fila.subtotal, 0);
    if (esGraphQL && (!Number.isSafeInteger(total) || total > 2_147_483_647)) {
      return rechazarEntrada(true, 'El total del pedido excede el rango permitido.');
    }

    const resultadoPedido = esGraphQL
      ? await conexion.query<Pedido>(
        `INSERT INTO pedidos (mesa, mesa_id, cliente, estado, total)
         VALUES ($1, $2, $3, 'abierto', $4)
         RETURNING *`,
        [mesaId === undefined ? null : String(mesaId), mesaId ?? null, cliente ?? null, total],
      )
      : await conexion.query<Pedido>(
        `INSERT INTO pedidos (mesa, cliente, estado, total)
         VALUES ($1, $2, 'abierto', $3)
         RETURNING *`,
        [mesaLegada?.trim(), cliente?.trim(), total],
      );

    pedidoId = resultadoPedido.rows[0].id;
    for (const fila of filas) {
      await conexion.query(
        `INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario)
         VALUES ($1, $2, $3, $4)
         RETURNING *, $5::numeric AS subtotal`,
        [pedidoId, fila.productoId, fila.cantidad, fila.precioUnitario, fila.subtotal],
      );
    }

    await conexion.query('COMMIT');
  } catch (error) {
    await conexion.query('ROLLBACK');
    throw error;
  } finally {
    conexion.release();
  }
  return obtenerConItems(pedidoId);
}

function normalizarId(id: string | number): number | null {
  const numero = typeof id === 'string' && /^[0-9]+$/.test(id) ? Number(id) : id;
  if (typeof numero !== 'number' || !Number.isSafeInteger(numero) || numero < 1 || numero > 2_147_483_647) return null;
  return numero;
}

function rechazarEntrada(esGraphQL: boolean, mensaje: string): never {
  if (esGraphQL) throw new ErrorPublicoGraphQL('BAD_USER_INPUT', mensaje);
  throw Object.assign(new Error(mensaje), { status: 400 });
}
/** Busca un producto por id (helper interno). */
async function buscarProducto(conexion: PoolClient, productoId: number): Promise<Producto> {
  const { rows } = await conexion.query<Producto>('SELECT * FROM productos WHERE id = $1', [productoId]);
  return rows[0];
}

/** Lista pedidos (con filtro opcional por mesa). */
export async function listar(mesa?: string): Promise<Pedido[]> {
  if (mesa){
    if (typeof mesa!== 'string' || mesa.trim().length < 1 || mesa.trim().length > 10) {
      throw Object.assign(new Error('Mesa inválida'), { status: 400 });
    }
    const { rows } = await db.query<Pedido>('SELECT * FROM pedidos WHERE mesa = $1 ORDER BY id DESC', [mesa.trim()]);
    return rows;
  }
  else {
    const { rows } = await db.query<Pedido>('SELECT * FROM pedidos ORDER BY id DESC');
    return rows;
  }
}

/** Devuelve la cabecera de un pedido sin recalcular importes ni cargar relaciones. */
export async function obtenerPorId(id: Id): Promise<Pedido | null> {
  const pedidoId = validarIdPedido(id);
  const { rows } = await db.query<Pedido>(
    'SELECT * FROM pedidos WHERE id = $1',
    [pedidoId],
  );
  return rows[0] ?? null;
}

/** Devuelve un pedido con sus items. */
export async function obtenerConItems(id: Id): Promise<PedidoConItems | null> {
  const pedidoId = validarIdPedido(id);
  const { rows: pedidos } = await db.query<Pedido>(
    'SELECT * FROM pedidos WHERE id = $1',
    [pedidoId]
  );
  const pedido = pedidos[0];
  if (!pedido) return null;

  const { rows: items } = await db.query<PedidoItem>(
    `SELECT pi.*, pi.precio_unitario * pi.cantidad AS subtotal, pr.nombre AS producto_nombre
       FROM pedido_items pi
       JOIN productos pr ON pr.id = pi.producto_id
      WHERE pi.pedido_id = $1
      ORDER BY pi.id`,
    [pedidoId]
  );

  return { ...pedido, items };
}

/** Cambia el estado de un pedido. */
export async function cambiarEstado(id: Id, estado: string): Promise<Pedido | null> {
  const pedidoId = validarIdPedido(id);
  const estadosPermitidos = ['abierto', 'preparando', 'listo', 'entregado'];
  if (typeof estado !== 'string' || !estadosPermitidos.includes(estado)) {
    throw Object.assign(new Error('Estado inválido'), { status: 400 });
  }
  const { rows } = await db.query<Pedido>(
    'UPDATE pedidos SET estado = $1 WHERE id = $2 RETURNING *',
    [estado, pedidoId]
  );
  return rows[0] || null;
}

const ESTADOS_PERSISTIDOS: Record<string, string> = {
  PENDIENTE: 'abierto',
  EN_PREPARACION: 'preparando',
  LISTO: 'listo',
  ENTREGADO: 'entregado',
  CANCELADO: 'cancelado',
};

const TRANSICIONES_VALIDAS: Record<string, string[]> = {
  abierto: ['EN_PREPARACION', 'CANCELADO'],
  preparando: ['LISTO'],
  listo: ['ENTREGADO'],
};

export interface FiltrosListarPedidos {
  mesaId?: number | null;
  estado?: string | null;
  limit: number;
  offset: number;
}

export async function listarPedidos(filtros: FiltrosListarPedidos): Promise<Pedido[]> {
  const { mesaId, estado, limit, offset } = filtros;
  let estadoPersistido: string | null = null;

  if (estado !== undefined && estado !== null) {
    estadoPersistido = ESTADOS_PERSISTIDOS[estado] ?? null;
    if (!estadoPersistido) {
      throw new ErrorPublicoGraphQL('BAD_USER_INPUT', 'Estado de pedido no válido.');
    }
  }

  const { rows } = await db.query<Pedido>(
    `SELECT *
       FROM pedidos
      WHERE ($1::int IS NULL OR mesa_id = $1)
        AND ($2::text IS NULL OR estado = $2)
      ORDER BY creado_en DESC, id DESC
      LIMIT $3 OFFSET $4`,
    [mesaId ?? null, estadoPersistido, limit, offset]
  );
  return rows;
}

export async function cambiarEstadoGraphQL(id: number, estadoNuevo: string): Promise<Pedido | null> {
  const estadoActualPersistido = ESTADOS_PERSISTIDOS[estadoNuevo];
  if (!estadoActualPersistido) {
    throw new ErrorPublicoGraphQL('BAD_USER_INPUT', 'Estado de pedido no válido.');
  }

  const conexion = await db.pool.connect();
  try {
    await conexion.query('BEGIN');

    const { rows: pedidosActuales } = await conexion.query<Pedido>(
      'SELECT estado FROM pedidos WHERE id = $1 FOR UPDATE',
      [id]
    );
    const pedidoActual = pedidosActuales[0];
    if (!pedidoActual) {
      await conexion.query('ROLLBACK');
      throw new ErrorPublicoGraphQL('NOT_FOUND', 'El pedido no existe.');
    }

    const estadoActual = pedidoActual.estado;
    const transicionesPermitidas = TRANSICIONES_VALIDAS[estadoActual];
    if (!transicionesPermitidas || !transicionesPermitidas.includes(estadoNuevo)) {
      await conexion.query('ROLLBACK');
      throw new ErrorPublicoGraphQL('BAD_USER_INPUT', 'El pedido no se puede cambiar a ese estado desde su estado actual.');
    }

    const { rows } = await conexion.query<Pedido>(
      'UPDATE pedidos SET estado = $1 WHERE id = $2 RETURNING *',
      [estadoActualPersistido, id]
    );

    await conexion.query('COMMIT');
    return rows[0] ?? null;
  } catch (error) {
    await conexion.query('ROLLBACK');
    throw error;
  } finally {
    conexion.release();
  }
}

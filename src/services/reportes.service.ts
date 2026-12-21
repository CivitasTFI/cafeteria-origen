import * as db from '../db';
import type { Numerico, TipoProducto } from '../tipos';

export interface Facturacion {
  facturado: Numerico;
  pedidos: Numerico;
}

export interface ProductoMasVendido {
  id: number;
  nombre: string;
  tipo: string;
  unidades: Numerico;
}

export interface VentaPorVariedad {
  variedad: string | null;
  nombre: string;
  unidades: Numerico;
  total: Numerico;
}

export interface ResumenAdmin {
  facturado: number;
  pedidosRegistrados: number;
  unidadesPorTipo: Array<{ tipo: TipoProducto; unidades: number }>;
  masVendido: { nombre: string; unidades: number } | null;
  ticketPromedio: number;
}

export interface ReporteOrigenAdmin {
  origen: string;
  unidades: number;
  facturado: number;
}

export interface FiltrosReporteOrigen {
  desde: string | null;
  hasta: string | null;
  origen: string | null;
  limit: number;
  offset: number;
}

export interface ProductoReporteOrigen {
  nombre: string;
  unidades: number;
  facturado: number;
}

export interface ClaveProductosReporteOrigen extends FiltrosReporteOrigen {}

/** Facturación total: suma de los totales de todos los pedidos. */
export async function facturacion(): Promise<Facturacion> {
  const { rows } = await db.query<Facturacion>(
    'SELECT COALESCE(SUM(total), 0) AS facturado, COUNT(*) AS pedidos FROM pedidos'
  );
  return rows[0];
}

/** Cantidad vendida por producto, agrupada por tipo. */
export async function cantidadVendidaPorTipo(): Promise<Record<string, number>> {
  const { rows } = await db.query<{ tipo: string; unidades: Numerico }>(
    `SELECT pr.tipo, SUM(pi.cantidad) AS unidades
       FROM pedido_items pi
       JOIN productos pr ON pr.id = pi.producto_id
      GROUP BY pr.tipo
      ORDER BY unidades DESC`
  );
  const resultado: Record<string, number> = {};
  for (const fila of rows) {
    resultado[fila.tipo] = Number(fila.unidades);
  }
  return resultado;
}

/** Producto más vendido. */
export async function masVendido(): Promise<ProductoMasVendido | null> {
  const { rows } = await db.query<ProductoMasVendido>(
    `SELECT pr.id, pr.nombre, pr.tipo, SUM(pi.cantidad) AS unidades
       FROM pedido_items pi
       JOIN productos pr ON pr.id = pi.producto_id
      GROUP BY pr.id, pr.nombre, pr.tipo
      ORDER BY unidades DESC
      LIMIT 1`
  );
  return rows[0] || null;
}

/** Ventas por origen (variedad). */
export async function ventasPorVariedad(variedad: string): Promise<VentaPorVariedad[]> {
  const origenesPermitidos = ['Brasil', 'Colombia', 'Etiopía'];

  let sql = `
      SELECT pr.variedad, pr.nombre, SUM(pi.cantidad) AS unidades,
            SUM(pi.cantidad * pi.precio_unitario) AS total
        FROM pedido_items pi
        JOIN productos pr ON pr.id = pi.producto_id
      GROUP BY pr.variedad, pr.nombre`;

  const parametros: string[] = [];
  
  if (variedad !== undefined && variedad !== '') {
    if (typeof variedad !== 'string' || !origenesPermitidos.includes(variedad)) {
      throw Object.assign(new Error('Origen inválido'), { status: 400 });
    }
    sql += ' HAVING pr.variedad = $1';
    parametros.push(variedad);
  }
  const { rows } = await db.query<VentaPorVariedad>(sql, parametros);
  return rows;
}

/** Ticket promedio por pedido. */
export async function ticketPromedio(): Promise<{ promedio: Numerico }> {
  const { rows } = await db.query<{ promedio: Numerico }>(
    'SELECT COALESCE(AVG(total), 0) AS promedio FROM pedidos'
  );
  return rows[0];
}

/** Indicadores administrativos con pedidos cancelados fuera de las métricas de venta. */
export async function obtenerResumenAdmin(): Promise<ResumenAdmin> {
  const [totales, unidades, masVendido] = await Promise.all([
    db.query<{
      pedidos_registrados: Numerico;
      facturado: Numerico;
      ticket_promedio: Numerico;
    }>(
      `SELECT COUNT(*)::INTEGER AS pedidos_registrados,
              COALESCE(SUM(total) FILTER (WHERE estado <> 'cancelado'), 0)::INTEGER AS facturado,
              COALESCE(AVG(total) FILTER (WHERE estado <> 'cancelado'), 0) AS ticket_promedio
         FROM pedidos`,
    ),
    db.query<{ tipo: TipoProducto; unidades: Numerico }>(
      `SELECT pr.tipo, SUM(pi.cantidad)::INTEGER AS unidades
         FROM pedidos p
         JOIN pedido_items pi ON pi.pedido_id = p.id
         JOIN productos pr ON pr.id = pi.producto_id
        WHERE p.estado <> 'cancelado'
        GROUP BY pr.tipo
        ORDER BY pr.tipo`,
    ),
    db.query<{ nombre: string; unidades: Numerico }>(
      `SELECT pr.id, pr.nombre, SUM(pi.cantidad)::INTEGER AS unidades
         FROM pedidos p
         JOIN pedido_items pi ON pi.pedido_id = p.id
         JOIN productos pr ON pr.id = pi.producto_id
        WHERE p.estado <> 'cancelado'
        GROUP BY pr.id, pr.nombre
        ORDER BY unidades DESC, pr.id ASC
        LIMIT 1`,
    ),
  ]);

  const totalesAdmin = totales.rows[0];
  return {
    facturado: Number(totalesAdmin?.facturado ?? 0),
    pedidosRegistrados: Number(totalesAdmin?.pedidos_registrados ?? 0),
    unidadesPorTipo: unidades.rows.map(fila => ({ tipo: fila.tipo, unidades: Number(fila.unidades) })),
    masVendido: masVendido.rows[0]
      ? { nombre: masVendido.rows[0].nombre, unidades: Number(masVendido.rows[0].unidades) }
      : null,
    ticketPromedio: Number(totalesAdmin?.ticket_promedio ?? 0),
  };
}

/** Agrupa facturación histórica por origen en un período semiabierto. */
export async function obtenerReportePorOrigen(
  filtros: FiltrosReporteOrigen,
): Promise<ReporteOrigenAdmin[]> {
  const { rows } = await db.query<{
    origen: string;
    unidades: Numerico;
    facturado: Numerico;
  }>(
    `SELECT COALESCE(pr.variedad, 'Sin origen') AS origen,
            COALESCE(SUM(pi.cantidad) FILTER (WHERE p.estado <> 'cancelado'), 0)::INTEGER AS unidades,
            COALESCE(SUM(pi.cantidad * pi.precio_unitario) FILTER (WHERE p.estado <> 'cancelado'), 0)::INTEGER AS facturado
       FROM pedidos p
       JOIN pedido_items pi ON pi.pedido_id = p.id
       JOIN productos pr ON pr.id = pi.producto_id
      WHERE ($1::TIMESTAMPTZ IS NULL OR p.creado_en >= $1::TIMESTAMPTZ)
        AND ($2::TIMESTAMPTZ IS NULL OR p.creado_en < $2::TIMESTAMPTZ)
        AND ($3::TEXT IS NULL OR pr.variedad = $3)
      GROUP BY COALESCE(pr.variedad, 'Sin origen')
      ORDER BY origen ASC
      LIMIT $4 OFFSET $5`,
    [filtros.desde, filtros.hasta, filtros.origen, filtros.limit, filtros.offset],
  );
  return rows.map(fila => ({
    origen: fila.origen,
    unidades: Number(fila.unidades),
    facturado: Number(fila.facturado),
  }));
}

/** Detalle por producto para claves agrupadas por el DataLoader de la petición. */
export async function obtenerProductosPorOrigen(
  claves: readonly ClaveProductosReporteOrigen[],
): Promise<ProductoReporteOrigen[][]> {
  if (claves.length === 0) return [];

  const valores = [
    claves.map((_clave, indice) => indice),
    claves.map(clave => clave.desde),
    claves.map(clave => clave.hasta),
    claves.map(clave => clave.origen),
    claves.map(clave => clave.limit),
    claves.map(clave => clave.offset),
  ];

  const { rows } = await db.query<{
    indice_clave: number;
    nombre: string;
    unidades: Numerico;
    facturado: Numerico;
  }>(
    `WITH claves AS (
       SELECT *
         FROM UNNEST(
           $1::INTEGER[], $2::TIMESTAMPTZ[], $3::TIMESTAMPTZ[],
           $4::TEXT[], $5::INTEGER[], $6::INTEGER[]
         ) AS c(indice_clave, desde, hasta, origen, limite, desplazamiento)
     ), agregados AS (
       SELECT c.indice_clave, pr.nombre,
              SUM(pi.cantidad)::INTEGER AS unidades,
              SUM(pi.cantidad * pi.precio_unitario)::INTEGER AS facturado
         FROM claves c
         JOIN pedidos p
           ON p.estado <> 'cancelado'
          AND (c.desde IS NULL OR p.creado_en >= c.desde)
          AND (c.hasta IS NULL OR p.creado_en < c.hasta)
         JOIN pedido_items pi ON pi.pedido_id = p.id
         JOIN productos pr ON pr.id = pi.producto_id
        WHERE COALESCE(pr.variedad, 'Sin origen') = c.origen
        GROUP BY c.indice_clave, pr.id, pr.nombre
     ), ordenados AS (
       SELECT agregados.*,
              ROW_NUMBER() OVER (PARTITION BY indice_clave ORDER BY nombre ASC) AS numero_fila
         FROM agregados
     )
     SELECT ordenados.indice_clave, ordenados.nombre, ordenados.unidades, ordenados.facturado
       FROM ordenados
       JOIN claves USING (indice_clave)
      WHERE ordenados.numero_fila > claves.desplazamiento
        AND ordenados.numero_fila <= claves.desplazamiento + claves.limite
      ORDER BY ordenados.indice_clave, ordenados.nombre ASC`,
    valores,
  );

  const resultado = claves.map((): ProductoReporteOrigen[] => []);
  for (const fila of rows) {
    resultado[fila.indice_clave]?.push({
      nombre: fila.nombre,
      unidades: Number(fila.unidades),
      facturado: Number(fila.facturado),
    });
  }
  return resultado;
}

import * as db from '../db';
import { conPrecioCalculado, NOTAS_ORIGEN, validarPrecioProducto } from '../catalogo';
import type { DatosProducto, Producto, ProductoConPrecio, TipoProducto } from '../tipos';

/** Filtros del menú, tal como llegan en la query string. */
export interface FiltrosCatalogo {
  tipo?: string;
  variedad?: string;
  q?: string;
}

export interface FiltrosCatalogoPublico extends FiltrosCatalogo {
  precioMax?: number;
}

/** Datos que manda el panel de administración al crear o editar. */
export type DatosProductoEntrada = Partial<DatosProducto> & { activo?: boolean };

/** Id tal como llega en la URL (texto) o ya convertido. */
type Id = number | string;

const tiposPermitidos: ReadonlySet<string> = new Set<TipoProducto>(['espresso', 'filtrado', 'pasteleria']);

function validarTipo(tipo: unknown): void {
  if (typeof tipo !== 'string' || !tiposPermitidos.has(tipo)) {
    throw Object.assign(new Error('Tipo de producto inválido'), { status: 400 });
  }
}

function validarVariedad(variedad: unknown): void {
  if (typeof variedad !== 'string' || (variedad !== '' && !Object.hasOwn(NOTAS_ORIGEN, variedad))) {
    throw Object.assign(new Error('Variedad inválida'), { status: 400 });
  }
}

/**
 * Servicio de catálogo.
 *
 * -----------------------------------------------------------------------------
 * FALLA — Inyección SQL (OWASP A03:2021)
 * -----------------------------------------------------------------------------
 * Los filtros del catálogo (tipo, variedad, búsqueda) se concatenan en el
 * texto SQL. Un valor con comillas rompe la consulta y permite modificar su
 * lógica: ampliar el conjunto de resultados, leer otras tablas mediante UNION
 * o incluso borrar datos.
 *
 * Corrección: consultas parametrizadas con $1, $2, ... y listas blancas
 * (validar que `tipo` sea uno de los valores conocidos antes de usarlo).
 * -----------------------------------------------------------------------------
 */

/** Lista productos aplicando los filtros del menú. */
export async function listar(filtros: FiltrosCatalogo = {}): Promise<ProductoConPrecio[]> {
  const { tipo, variedad, q } = filtros;
  if (tipo !== undefined && tipo !== '') validarTipo(tipo);
  if (variedad !== undefined) validarVariedad(variedad);
  if (q !== undefined && (typeof q !== 'string' || q.length > 100)) {
    throw Object.assign(new Error('Búsqueda no válida'), {status: 400});
  }
  const parametros: string[] = [];
  let sql = 'SELECT * FROM productos WHERE activo = true';

  if (tipo){
    parametros.push(tipo);
    sql+= ` AND tipo = $${parametros.length}`;
  }
  if (variedad){
    parametros.push(variedad);
    sql+= ` AND variedad = $${parametros.length}`;
  }
  if (q){
    parametros.push(`%${q}%`);
    const posicion = parametros.length;
    sql += ` AND (nombre ILIKE $${posicion} OR descripcion ILIKE $${posicion})`;
  }

  sql += ' ORDER BY tipo, variedad NULLS FIRST, id';

  const { rows } = await db.query<Producto>(sql, parametros);

  return rows.map(conPrecioCalculado);
}

export async function seleccionarCatalogoPublico({ precioMax, ...filtros }: FiltrosCatalogoPublico): Promise<ProductoConPrecio[]> {
  const candidatos = await listar(filtros);
  return precioMax === undefined
    ? candidatos
    : candidatos.filter(producto => validarPrecioProducto(producto) <= precioMax);
}

/** Obtiene un producto por id. */
export async function obtener(id: Id): Promise<ProductoConPrecio | null> {
  if (typeof id === 'string' && /^[0-9]+$/.test(id)) {
        id = Number(id);
      }
  if (typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id > 2_147_483_647) {
        throw Object.assign(new Error('ID de producto inválido'), { status: 400 });
  }
  const { rows } = await db.query<Producto>(`SELECT * FROM productos WHERE id = $1`, [id]);
  if (!rows[0]) return null;
  return conPrecioCalculado(rows[0]);
}

export async function obtenerProductoPublico(id: number): Promise<ProductoConPrecio | null> {
  const producto = await obtener(id);
  return producto?.activo === true ? producto : null;
}

async function escribirProducto(sql: string, parametros: unknown[]): Promise<Producto[]> {
  return db.enTransaccion(async cliente => {
    const { rows } = await cliente.query<Producto>(sql, parametros);
    const producto = rows[0];
    // Validar los NUMERIC que devuelve PostgreSQL antes de confirmar la escritura.
    if (producto?.activo) {
      try {
        validarPrecioProducto(conPrecioCalculado(producto));
      } catch {
        throw Object.assign(new Error('El precio del producto no es representable.'), { status: 400 });
      }
    }
    return rows;
  });
}

/** Crea un producto nuevo. */
export async function crear(datos: DatosProductoEntrada): Promise<Producto> {
  validarTipo(datos.tipo);
  validarVariedad(datos.variedad ?? '');
  const rows = await escribirProducto(
    `INSERT INTO productos (nombre, tipo, variedad, tamano, gramos, precio_base, precio_por_gramo, descripcion)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      datos.nombre,
      datos.tipo,
      datos.variedad || null,
      datos.tamano || null,
      datos.gramos ?? null,
      datos.precio_base ?? 0,
      datos.precio_por_gramo ?? 0,
      datos.descripcion || '',
    ]
  );
  return rows[0];
}

/** Actualiza un producto. */
export async function actualizar(id: Id, datos: DatosProductoEntrada): Promise<Producto | null> {
  validarTipo(datos.tipo);
  validarVariedad(datos.variedad ?? '');
  const rows = await escribirProducto(
    `UPDATE productos
        SET nombre = $1, tipo = $2, variedad = $3, tamano = $4, gramos = $5,
            precio_base = $6, precio_por_gramo = $7, descripcion = $8,
            activo = COALESCE($9, activo)
      WHERE id = $10
      RETURNING *`,
    [
      datos.nombre,
      datos.tipo,
      datos.variedad || null,
      datos.tamano || null,
      datos.gramos ?? null,
      datos.precio_base ?? 0,
      datos.precio_por_gramo ?? 0,
      datos.descripcion || '',
      datos.activo ?? null,
      id,
    ]
  );
  return rows[0] || null;
}

/** Elimina (desactiva) un producto. */
export async function eliminar(id: Id): Promise<Producto | null> {
  const { rows } = await db.query<Producto>(
    'UPDATE productos SET activo = false WHERE id = $1 RETURNING *',
    [id]
  );
  return rows[0] || null;
}

/** Lista las variedades disponibles en el catálogo. */
export async function variedades(): Promise<string[]> {
  const { rows } = await db.query<{ variedad: string }>(
    "SELECT DISTINCT variedad FROM productos WHERE variedad IS NOT NULL ORDER BY variedad"
  );
  return rows.map((r) => r.variedad);
}

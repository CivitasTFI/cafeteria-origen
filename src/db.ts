import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import config from './config';

export const pool = new Pool({
  host: config.db.host,
  port: config.db.port,
  database: config.db.database,
  user: config.db.user,
  password: config.db.password,
  max: 10,
  idleTimeoutMillis: 30000,
});

pool.on('error', (err) => {
  console.error('[db] error inesperado en el pool:', err.message);
});

/**
 * Ejecuta una consulta y devuelve el resultado de `pg`.
 * @param text   Consulta SQL (preferiblemente parametrizada: $1, $2, ...)
 * @param params Valores de los parámetros
 *
 * El tipo `T` describe la forma de cada fila: `db.query<Producto>(...)`.
 */
export async function query<T extends QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params);
}

export async function enTransaccion<T>(operar: (cliente: PoolClient) => Promise<T>): Promise<T> {
  const cliente = await pool.connect();
  let descartarConexion = false;
  try {
    await cliente.query('BEGIN');
    const resultado = await operar(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    try {
      await cliente.query('ROLLBACK');
    } catch {
      descartarConexion = true;
    }
    throw error;
  } finally {
    cliente.release(descartarConexion);
  }
}

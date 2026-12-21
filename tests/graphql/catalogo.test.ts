import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { NOTAS_ORIGEN } from '../../src/catalogo';
import { query } from '../../src/db';
import { crearServidorGraphQL } from '../../src/graphql';
import type { Producto } from '../../src/tipos';

vi.mock('../../src/db', () => ({ query: vi.fn() }));

const espresso: Producto = {
  id: 1, activo: true, nombre: 'Espresso Mediano Colombia', tipo: 'espresso',
  variedad: 'Colombia', tamano: 'Mediano', gramos: 27, descripcion: 'Café de Colombia.',
  precio_base: '2500.00', precio_por_gramo: '180.00',
};
const muffin: Producto = {
  id: 2, activo: true, nombre: 'Muffin de chocolate', tipo: 'pasteleria',
  variedad: null, tamano: null, gramos: null, descripcion: 'Muffin de prueba.',
  precio_base: '2500.00', precio_por_gramo: '0.00',
};
const consultaLista = `query Lista($filtro: FiltroProductos, $limit: Int, $offset: Int) {
  productos(filtro: $filtro, limit: $limit, offset: $offset) { id precio }
}`;
const consultaConteo = 'query Conteo($filtro: FiltroProductos) { totalProductos(filtro: $filtro) }';
const consultaDetalle = 'query Detalle($id: ID!) { producto(id: $id) { id nombre tipo precio } }';
const consultaCombinada = `query Catalogo($filtro: FiltroProductos, $limit: Int, $offset: Int) {
  productos(filtro: $filtro, limit: $limit, offset: $offset) { id precio }
  totalProductos(filtro: $filtro)
}`;

let servidor: Awaited<ReturnType<typeof crearServidorGraphQL>>['servidor'];

beforeAll(async () => {
  ({ servidor } = await crearServidorGraphQL());
});

beforeEach(() => {
  vi.mocked(query).mockReset();
});

afterAll(async () => {
  await servidor?.stop();
});

function devolverFilas(...filas: Producto[]) {
  vi.mocked(query).mockResolvedValue({ command: 'SELECT', rowCount: filas.length, oid: 0, fields: [], rows: filas });
}

async function ejecutar(documento: string, variables?: Record<string, unknown>) {
  const { body } = await servidor.executeOperation({ query: documento, variables });
  if (body.kind !== 'single') throw new Error('Se esperaba una respuesta GraphQL individual.');
  return body.singleResult;
}

test('003 CA-1 y 004 CA-1 · proyecta la carta pública y el precio de dominio', async () => {
  devolverFilas(espresso, muffin);
  const respuesta = await ejecutar(`query Carta {
    productos { id tipo nombre tamanio gramosCafe variedad { nombre descripcion } precio descripcion }
  }`);

  expect(respuesta).toEqual({ data: { productos: [
    {
      id: '1', tipo: 'EXPRESO', nombre: espresso.nombre, tamanio: 'Mediano', gramosCafe: 27,
      variedad: { nombre: 'Colombia', descripcion: NOTAS_ORIGEN.Colombia },
      precio: 7360, descripcion: espresso.descripcion,
    },
    {
      id: '2', tipo: 'PASTELERIA', nombre: muffin.nombre, tamanio: null, gramosCafe: null,
      variedad: null, precio: 2500, descripcion: muffin.descripcion,
    },
  ] } });
  expect(query).toHaveBeenCalledWith(expect.stringContaining('WHERE activo = true'), []);
});

test('003 CA-2 · intersecta filtros y admite un precio igual al máximo antes de paginar', async () => {
  devolverFilas({ ...espresso, id: 3, precio_base: '2501.00' }, espresso);
  const respuesta = await ejecutar(consultaCombinada, {
    filtro: { tipo: 'EXPRESO', origen: 'Colombia', texto: 'CAFÉ', precioMax: 7360 }, limit: 1,
  });

  expect(respuesta).toEqual({ data: { productos: [{ id: '1', precio: 7360 }], totalProductos: 1 } });
  expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('WHERE activo = true'), ['espresso', 'Colombia', '%CAFÉ%']);
});

test('003 CA-2 · admite campos nulos y vacíos y comparte la selección con el conteo', async () => {
  devolverFilas(espresso);
  const respuesta = await ejecutar(`query Opcionales($filtro: FiltroProductos) {
    productos(filtro: $filtro, limit: null, offset: null) { id }
    totalProductos(filtro: null)
  }`, { filtro: { tipo: null, origen: '', texto: '', precioMax: null } });

  expect(respuesta).toEqual({ data: { productos: [{ id: '1' }], totalProductos: 1 } });
  expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('WHERE activo = true'), []);
});

test('003 CA-2 y 004 CA-2 · compara los extremos representables con el precio validado', async () => {
  const sinCargo = { ...espresso, gramos: 0, precio_base: '0.00' };
  const maximo = { ...espresso, id: 3, gramos: 21_474_836, precio_base: '47.00', precio_por_gramo: '100.00' };
  devolverFilas(sinCargo, maximo);

  const resultado = await ejecutar(consultaCombinada, { filtro: { precioMax: 0 } });
  expect.soft(resultado).toEqual({ data: { productos: [{ id: '1', precio: 0 }], totalProductos: 1 } });
  const hastaMaximo = await ejecutar(consultaCombinada, { filtro: { precioMax: 2_147_483_647 } });
  expect(hastaMaximo).toEqual({ data: {
    productos: [{ id: '1', precio: 0 }, { id: '3', precio: 2_147_483_647 }], totalProductos: 2,
  } });
});

test('003 CA-3 · conserva el orden, los límites de página y el total anterior al corte', async () => {
  const filas = Array.from({ length: 56 }, (_, indice) => ({ ...espresso, id: indice + 1 }));
  devolverFilas(...filas);
  const respuesta = await ejecutar(`query Paginas {
    productos { id }
    pagina: productos(limit: 50, offset: 2) { id }
    fuera: productos(offset: 56) { id }
    totalProductos
  }`);
  const ids = filas.map(({ id }) => ({ id: String(id) }));

  expect(respuesta).toEqual({ data: {
    productos: ids.slice(0, 20), pagina: ids.slice(2, 52), fuera: [], totalProductos: 56,
  } });
  expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('ORDER BY tipo, variedad NULLS FIRST, id'), []);
});

test('003 CA-3 · devuelve lista vacía y total cero para una búsqueda de 100 caracteres', async () => {
  devolverFilas();
  const texto = 'a'.repeat(100);
  const respuesta = await ejecutar(consultaCombinada, { filtro: { texto } });

  expect(respuesta).toEqual({ data: { productos: [], totalProductos: 0 } });
  expect(query).toHaveBeenCalledExactlyOnceWith(expect.any(String), [`%${texto}%`]);
});

test('003 CA-3 · una nueva petición vuelve a consultar el catálogo', async () => {
  devolverFilas(espresso);
  expect.soft(await ejecutar(consultaCombinada)).toEqual({ data: { productos: [{ id: '1', precio: 7360 }], totalProductos: 1 } });
  devolverFilas(muffin);
  expect(await ejecutar(consultaCombinada)).toEqual({ data: { productos: [{ id: '2', precio: 2500 }], totalProductos: 1 } });
  expect(query).toHaveBeenCalledTimes(2);
});

test.each([
  { caso: 'origen desconocido', variables: { filtro: { origen: 'Perú' } } },
  { caso: 'texto mayor a 100 caracteres', variables: { filtro: { texto: 'a'.repeat(101) } } },
  { caso: 'precio negativo', variables: { filtro: { precioMax: -1 } } },
  { caso: 'límite cero', variables: { limit: 0 } },
  { caso: 'límite mayor a 50', variables: { limit: 51 } },
  { caso: 'offset negativo', variables: { offset: -1 } },
])('003 CA-6 · valida $caso antes de consultar el listado', async ({ variables }) => {
  const respuesta = await ejecutar(consultaLista, variables);

  expect(respuesta).toMatchObject({ data: null, errors: [{ path: ['productos'], extensions: { code: 'BAD_USER_INPUT' } }] });
  expect(query).not.toHaveBeenCalled();
});

test('003 CA-6 · valida los argumentos del conteo antes de consultar', async () => {
  const respuesta = await ejecutar(consultaConteo, { filtro: { origen: 'Perú' } });

  expect(respuesta).toMatchObject({ data: null, errors: [{ path: ['totalProductos'], extensions: { code: 'BAD_USER_INPUT' } }] });
  expect(query).not.toHaveBeenCalled();
});

test('003 CA-5 · devuelve la proyección de un producto activo', async () => {
  devolverFilas(espresso);
  const respuesta = await ejecutar(consultaDetalle, { id: '1' });

  expect(respuesta).toEqual({ data: { producto: { id: '1', nombre: espresso.nombre, tipo: 'EXPRESO', precio: 7360 } } });
  expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('WHERE id = $1'), [1]);
});

test.each([
  { caso: 'inactivo', id: '1', filas: [{ ...espresso, activo: false }] },
  { caso: 'inexistente', id: '2147483647', filas: [] },
])('003 CA-5 · devuelve null sin error si el producto está $caso', async ({ id, filas }) => {
  devolverFilas(...filas);
  const respuesta = await ejecutar(consultaDetalle, { id });

  expect(respuesta).toEqual({ data: { producto: null } });
  expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('WHERE id = $1'), [Number(id)]);
});

test('003 CA-5 · importes de edición nullable: anónimo recibe null y UNAUTHENTICATED', async () => {
  devolverFilas(espresso);
  const respuesta = await ejecutar('query CamposDeEdicion { productos { precioBase precioPorGramo } }');

  expect(respuesta.data).toEqual({ productos: [{ precioBase: null, precioPorGramo: null }] });
  expect(respuesta.errors).toMatchObject([
    { path: ['productos', 0, 'precioBase'], extensions: { code: 'UNAUTHENTICATED' } },
    { path: ['productos', 0, 'precioPorGramo'], extensions: { code: 'UNAUTHENTICATED' } },
  ]);
  expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('WHERE activo = true'), []);
});

test.each(['', '0', '-1', '1.0', ' 1', '1e2', 'texto', '2147483648'])(
  '003 CA-6 · rechaza el ID %j antes de consultar',
  async id => {
    const respuesta = await ejecutar(consultaDetalle, { id });

    expect(respuesta).toMatchObject({
      data: { producto: null }, errors: [{ path: ['producto'], extensions: { code: 'BAD_USER_INPUT' } }],
    });
    expect(query).not.toHaveBeenCalled();
  },
);

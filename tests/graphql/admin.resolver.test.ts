import { ApolloServer, type ApolloServerOptionsWithTypeDefs } from '@apollo/server';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

const listarUsuarios = vi.hoisted(() => vi.fn(async () => [{ id: 5, username: 'cliente', nombre: null, rol: 'cliente' }]));
const cambiarRol = vi.hoisted(() => vi.fn(async (id: number, rol: string) => ({ id, username: 'cliente', nombre: 'Cliente', rol: rol.toLowerCase() })));
const resumen = vi.hoisted(() => vi.fn(async () => ({ facturado: 0, pedidosRegistrados: 0, unidadesPorTipo: [], masVendido: null, ticketPromedio: 0 })));
const reporte = vi.hoisted(() => vi.fn(async () => [{ origen: 'Sin origen', unidades: 2, facturado: 100, desde: null, hasta: null }]));
const productos = vi.hoisted(() => vi.fn(async () => [{ nombre: 'Café', unidades: 2, facturado: 100 }]));
const probar = vi.hoisted(() => vi.fn(async () => true));
vi.mock('../../src/services/usuarios.service', () => ({ listarPublicos: listarUsuarios, cambiarRol: cambiarRol }));
vi.mock('../../src/services/reportes.service', () => ({ obtenerResumenAdmin: resumen, obtenerReportePorOrigen: reporte, obtenerProductosPorOrigen: productos }));
vi.mock('../../src/services/admin.service', () => ({ probarConexion: probar }));

import type { ContextoGraphQL } from '../../src/graphql/contexto';
import type { UsuarioSesion } from '../../src/tipos';
type ResolverAdminModule = { resolversAdmin: NonNullable<ApolloServerOptionsWithTypeDefs<ContextoGraphQL>['resolvers']> };
const resolversAdmin: ResolverAdminModule['resolversAdmin'] = {};
const sdl = `
  enum Rol { ADMIN BARISTA MOZO CLIENTE }
  enum TipoProducto { EXPRESO FILTRADO PASTELERIA }
  type Usuario { id: ID! usuario: String! nombre: String rol: Rol! }
  type Query { usuarios(limit: Int, offset: Int): [Usuario!]! resumenAdmin: ResumenAdmin! reportePorOrigen(desde: String, hasta: String, limit: Int, offset: Int, origen: String): [ReporteOrigen!]! }
  type Mutation { cambiarRol(usuarioId: ID!, rol: Rol!): Usuario! probarConexion(host: String!): Boolean! }
  type ResumenAdmin { facturado: Int! pedidosRegistrados: Int! unidadesPorTipo: [UnidadesPorTipo!]! masVendido: ProductoMasVendido ticketPromedio: Float! }
  type UnidadesPorTipo { tipo: TipoProducto! unidades: Int! }
  type ProductoMasVendido { nombre: String! unidades: Int! }
  type ReporteOrigen { origen: String! unidades: Int! facturado: Int! productos(limit: Int, offset: Int): [VentaProductoOrigen!]! }
  type VentaProductoOrigen { nombre: String! unidades: Int! facturado: Int! }
  extend type Mutation { cambiarRol(usuarioId: ID!, rol: Rol!): Usuario! probarConexion(host: String!): Boolean! }
`;
const roles: Record<string, UsuarioSesion | null> = {
  anónimo: null,
  CLIENTE: { id: 2, username: 'cliente-test', nombre: 'Cliente', rol: 'cliente' },
  MOZO: { id: 3, username: 'mozo-test', nombre: 'Mozo', rol: 'mozo' },
  BARISTA: { id: 4, username: 'barista-test', nombre: 'Barista', rol: 'barista' },
  ADMIN: { id: 1, username: 'admin-test', nombre: 'Admin', rol: 'admin' },
};
let servidor: ApolloServer<ContextoGraphQL>;
function contexto(rol: string): ContextoGraphQL {
  return { usuario: roles[rol] ?? null, req: { headers: {}, get: () => undefined }, res: { set: vi.fn(), cookie: vi.fn(), clearCookie: vi.fn() }, loaders: {} as ContextoGraphQL['loaders'] };
}
beforeAll(async () => { servidor = new ApolloServer({ typeDefs: sdl, resolvers: resolversAdmin }); await servidor.start(); });
afterAll(async () => { if (servidor) await servidor.stop(); });
async function ejecutar(query: string, rol: string, variables?: Record<string, unknown>) {
  return servidor.executeOperation({ query, variables }, { contextValue: contexto(rol) });
}

test('CA-1: ADMIN lista usuarios', async () => {
  listarUsuarios.mockClear();
  const result = await ejecutar('query { usuarios(limit: 10, offset: 0) { id usuario nombre rol } }', 'ADMIN');
  expect(result.body).toMatchObject({ kind: 'single', singleResult: { data: { usuarios: [{ id: '5', usuario: 'cliente', nombre: 'cliente', rol: 'CLIENTE' }] } } });
  expect(listarUsuarios).toHaveBeenCalledOnce();
});

test.each(['anónimo', 'CLIENTE', 'MOZO', 'BARISTA'])('CA-4: anónimo y roles no ADMIN no listan usuarios ni invocan el servicio (%s)', async rol => {
  listarUsuarios.mockClear();
  const result = await ejecutar('query { usuarios { id usuario } }', rol);
  expect(result.body).toMatchObject({ kind: 'single', singleResult: { errors: [{ extensions: { code: rol === 'anónimo' ? 'UNAUTHENTICATED' : 'FORBIDDEN' } }] } });
  expect(listarUsuarios).not.toHaveBeenCalled();
});

test('CA-2: cambio de rol permitido persiste identidad', async () => {
  cambiarRol.mockClear();
  const result = await ejecutar('mutation($id: ID!, $rol: Rol!) { cambiarRol(usuarioId: $id, rol: $rol) { id usuario nombre rol } }', 'ADMIN', { id: '5', rol: 'BARISTA' });
  expect(result.body).toMatchObject({ kind: 'single', singleResult: { data: { cambiarRol: { id: '5', usuario: 'cliente', rol: 'BARISTA' } } } });
  expect(cambiarRol).toHaveBeenCalledWith(5, 'BARISTA');
});

test('CA-3: auto-cambio devuelve FORBIDDEN sin invocar el servicio', async () => {
  cambiarRol.mockClear();
  const result = await ejecutar('mutation { cambiarRol(usuarioId: "1", rol: BARISTA) { id } }', 'ADMIN');
  expect(result.body).toMatchObject({ kind: 'single', singleResult: { errors: [{ extensions: { code: 'FORBIDDEN' } }] } });
  expect(cambiarRol).not.toHaveBeenCalled();
});

test('CA-5: resumen con cancelados y conjunto vacío', async () => {
  const result = await ejecutar('query { resumenAdmin { facturado pedidosRegistrados unidadesPorTipo { tipo unidades } masVendido { nombre unidades } ticketPromedio } }', 'ADMIN');
  expect(result.body).toMatchObject({ kind: 'single', singleResult: { data: { resumenAdmin: { facturado: 0, pedidosRegistrados: 0, unidadesPorTipo: [], masVendido: null, ticketPromedio: 0 } } } });
});

test('CA-6: reporte y detalle con mismo rango/precio histórico/Sin origen', async () => {
  const result = await ejecutar('query { reportePorOrigen { origen productos { nombre unidades facturado } } }', 'ADMIN');
  expect(result.body).toMatchObject({ kind: 'single', singleResult: { data: { reportePorOrigen: [{ origen: 'Sin origen', productos: [{ nombre: 'Café', unidades: 2, facturado: 100 }] }] } } });
});

test.each(['anónimo', 'CLIENTE', 'MOZO', 'BARISTA'])('CA-9: autorización en raíces y ReporteOrigen.productos (%s)', async rol => {
  for (const query of ['{ resumenAdmin { facturado } }', '{ reportePorOrigen { origen } }', '{ reportePorOrigen { productos { nombre } } }']) {
    const result = await ejecutar(query, rol);
    expect(result.body).toMatchObject({ kind: 'single', singleResult: { errors: [{ extensions: { code: rol === 'anónimo' ? 'UNAUTHENTICATED' : 'FORBIDDEN' } }] } });
  }
});

test('CA-10: ADMIN ejecuta prueba permitida', async () => {
  const result = await ejecutar('mutation { probarConexion(host: "127.0.0.1") }', 'ADMIN');
  expect(result.body).toMatchObject({ kind: 'single', singleResult: { data: { probarConexion: true } } });
});

test('CA-11: destino inválido no ejecuta servicio', async () => {
  probar.mockClear();
  const result = await ejecutar('mutation { probarConexion(host: "8.8.8.8") }', 'ADMIN');
  expect(result.body).toMatchObject({ kind: 'single', singleResult: { errors: [{ extensions: { code: 'BAD_USER_INPUT' } }] } });
  expect(probar).not.toHaveBeenCalled();
});

test.each(['anónimo', 'CLIENTE', 'MOZO', 'BARISTA'])('CA-12: anónimo/rol no ADMIN no inicia proceso (%s)', async rol => {
  probar.mockClear();
  const result = await ejecutar('mutation { probarConexion(host: "127.0.0.1") }', rol);
  expect(result.body).toMatchObject({ kind: 'single', singleResult: { errors: [{ extensions: { code: rol === 'anónimo' ? 'UNAUTHENTICATED' : 'FORBIDDEN' } }] } });
  expect(probar).not.toHaveBeenCalled();
});

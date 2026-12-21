import { execFile, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { buildSchema, isObjectType } from 'graphql';
import request from 'supertest';
import { expect, expectTypeOf, test } from 'vitest';

import type { query } from '../../src/db';
import type { ContextoGraphQL } from '../../src/graphql/contexto';
import type { ResolverFn } from '../../src/graphql/generado/resolvers';
import { montarAplicacion } from './servidor-prueba';

const rutaSdl = 'src/graphql/schema.graphql';
const rutaTipos = 'src/graphql/generado/resolvers.ts';
const sdlDePrueba = 'type Query { csrfToken: String!, sondaContexto: String! }';

function consultarSinProyeccion(consultar: typeof query) {
  return consultar('SELECT 1 AS id');
}

test('002 CA-6 · el proyecto completo conserva el contrato de tipos estricto', () => {
  const resultado = spawnSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--noEmit', '--pretty', 'false'], {
    encoding: 'utf8',
    timeout: 30_000,
    windowsHide: true,
  });
  if (resultado.error) throw resultado.error;
  expect(resultado.status, resultado.stdout + resultado.stderr).toBe(0);

  type FilaSinProyeccion = Awaited<ReturnType<typeof consultarSinProyeccion>>['rows'][number];
  expectTypeOf<FilaSinProyeccion['id']>().toBeUnknown();
}, 35_000);

test('002 CA-6 · publica el SDL ejecutable sin campos de la fixture', () => {
  expect(existsSync(rutaSdl), 'El SDL ejecutable debe estar versionado').toBe(true);
  expect(existsSync(rutaTipos)).toBe(true);
  expect(existsSync('codegen.ts')).toBe(true);

  const campos = buildSchema(readFileSync(rutaSdl, 'utf8')).getQueryType()?.getFields();
  expect(campos?.csrfToken?.type.toString()).toBe('String!');
  expect(campos).not.toHaveProperty('sondaContexto');
});

test('002 CA-6 · Codegen reproduce en una ruta temporal los tipos del SDL ejecutable', async () => {
  const directorio = await mkdtemp(path.join(tmpdir(), 'origen-codegen-prueba-'));
  const salida = path.join(directorio, path.basename(rutaTipos));
  const normalizarSaltos = (contenido: string) => contenido.replace(/\r\n/g, '\n');
  const generar = `
    const { generate } = require('@graphql-codegen/cli');
    const { default: config } = require('./codegen.ts');
    const [, ruta, destino] = process.argv;
    const objetivo = config.generates[ruta];
    if (!objetivo) throw new Error('Falta la configuración de Codegen de ' + ruta);
    generate({ ...config, silent: true, generates: { [destino]: objetivo } }).catch(error => {
      console.error(error);
      process.exitCode = 1;
    });
  `;

  try {
    await promisify(execFile)(process.execPath, ['--eval', generar, rutaTipos, salida], { timeout: 30_000 });
    const [generado, actual] = await Promise.all([readFile(salida, 'utf8'), readFile(rutaTipos, 'utf8')]);
    expect(normalizarSaltos(generado)).toBe(normalizarSaltos(actual));
  } finally {
    await rm(salida, { force: true });
    await rmdir(directorio);
  }
}, 35_000);

test('002 CA-6 y 004 CA-4 · compone un único resolver efectivo de Producto.precio', async () => {
  const { validarPrecioProducto } = await import('../../src/catalogo.js');
  const { componerResolvers, resolversBase } = await import('../../src/graphql/resolvers/index.js');
  const modulos = componerResolvers(readFileSync(rutaSdl, 'utf8'), resolversBase);
  const precio = modulos.filter(modulo => modulo.Producto && Object.hasOwn(modulo.Producto, 'precio'));

  expect(precio).toHaveLength(1);
  expect(precio[0].Producto).toEqual({ precio: validarPrecioProducto });
});

test('002 CA-6 · compone un módulo tipado y crea un contexto por petición', async () => {
  const contextos: ContextoGraphQL[] = [];
  const sondaContexto: ResolverFn<string, unknown, ContextoGraphQL, Record<string, never>> =
    (_padre, _args, contexto) => {
      contextos.push(contexto);
      return contexto.req.get('X-Prueba') ?? '';
    };

  const aplicacion = await montarAplicacion({
    typeDefs: sdlDePrueba,
    modulos: [{ Query: { sondaContexto } }],
  });

  try {
    for (const valor of ['primera', 'segunda']) {
      const respuesta = await request(aplicacion.http)
        .post('/graphql')
        .set('X-Prueba', valor)
        .send({ query: 'query Sonda { sondaContexto }' });

      expect(respuesta.status).toBe(200);
      expect(respuesta.body).toEqual({ data: { sondaContexto: valor } });
    }
    expect(contextos.map(contexto => contexto.usuario)).toEqual([null, null]);
    expect(contextos[0]).not.toBe(contextos[1]);
  } finally {
    await aplicacion.cerrar();
  }
});

test('002 CA-6 · detecta un campo raíz sin resolver y resolvers duplicados', async () => {
  expect('crearApp' in await import('../../src/app.js')).toBe(true);
  const { crearServidorGraphQL } = await import('../../src/graphql/index.js');

  await expect(crearServidorGraphQL({ typeDefs: sdlDePrueba })).rejects.toThrow(/Query\.sondaContexto/);

  const modulo = { Query: { sondaContexto: () => 'prueba' } };
  await expect(crearServidorGraphQL({ typeDefs: sdlDePrueba, modulos: [modulo, modulo] }))
    .rejects.toThrow(/Query\.sondaContexto/);
});

test('CA-1, CA-4, CA-5 y CA-9: conserva las firmas GraphQL de la cola acordadas en 001', () => {
  const esquema = buildSchema(readFileSync(rutaSdl, 'utf8'));
  const pedidos = esquema.getQueryType()?.getFields().pedidos;
  const mesa = esquema.getType('Mesa');
  const pedidosMesa = mesa && isObjectType(mesa) ? mesa.getFields().pedidos : undefined;
  const cambiarEstado = esquema.getMutationType()?.getFields().cambiarEstadoPedido;

  expect(pedidos?.type.toString()).toBe('[Pedido!]!');
  expect(pedidos?.args.map(arg => [arg.name, arg.type.toString(), arg.defaultValue])).toEqual([
    ['mesaId', 'Int', undefined],
    ['estado', 'EstadoPedido', undefined],
    ['limit', 'Int', 20],
    ['offset', 'Int', 0],
  ]);
  expect(pedidosMesa?.type.toString()).toBe('[Pedido!]!');
  expect(cambiarEstado?.type.toString()).toBe('Pedido!');
  expect(cambiarEstado?.args.map(arg => [arg.name, arg.type.toString()])).toEqual([
    ['id', 'ID!'],
    ['estado', 'EstadoPedido!'],
  ]);
});

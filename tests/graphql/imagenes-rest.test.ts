import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import request from 'supertest';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

import { montarAplicacion } from './servidor-prueba';

const rutaFinal = '/api/admin/imagenes';
const rutaHeredada = '/api/admin/subir-archivo';
const limiteImagen = 512 * 1024;
const sidAdmin = randomUUID();
const sidCliente = randomUUID();
const cookieAdmin = `sid=${sidAdmin}`;
const cookieCliente = `sid=${sidCliente}`;

let directorio: string;
let origen: string;
let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;

beforeAll(async () => {
  directorio = await mkdtemp(path.join(tmpdir(), 'origen-f1-imagenes-'));
  vi.stubEnv('UPLOADS_DIR', directorio);
  const { default: config } = await import('../../src/config');
  const { sesiones } = await import('../../src/middleware/sesion');
  origen = `http://127.0.0.1:${config.port}`;
  sesiones.set(sidAdmin, {
    usuario: { id: 1, username: 'admin-prueba', rol: 'admin', nombre: 'Admin de prueba' },
    creadaEn: Date.now(),
    expiraEn: Date.now() + 60_000,
  });
  sesiones.set(sidCliente, {
    usuario: { id: 2, username: 'cliente-prueba', rol: 'cliente', nombre: 'Cliente de prueba' },
    creadaEn: Date.now(),
    expiraEn: Date.now() + 60_000,
  });
  aplicacion = await montarAplicacion();
});

afterAll(async () => {
  await aplicacion?.cerrar();
  if (directorio) {
    for (const archivo of await readdir(directorio)) await unlink(path.join(directorio, archivo));
    await rmdir(directorio);
  }
  vi.unstubAllEnvs();
});

function bloquePng(tipo: string, contenido: Buffer): Buffer {
  const bloque = Buffer.alloc(contenido.length + 12);
  bloque.writeUInt32BE(contenido.length, 0);
  bloque.write(tipo, 4, 'ascii');
  contenido.copy(bloque, 8);
  bloque.writeUInt32BE(crc32(bloque.subarray(4, -4)), bloque.length - 4);
  return bloque;
}

function pngDePrueba(tamano?: number): Buffer {
  const firma = Buffer.from('89504e470d0a1a0a', 'hex');
  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(1, 0);
  cabecera.writeUInt32BE(1, 4);
  cabecera[8] = 8;
  cabecera[9] = 2;
  const inicio = Buffer.concat([firma, bloquePng('IHDR', cabecera)]);
  const pixeles = bloquePng('IDAT', deflateSync(Buffer.from([0, 135, 86, 56])));
  const fin = bloquePng('IEND', Buffer.alloc(0));
  if (tamano === undefined) return Buffer.concat([inicio, pixeles, fin]);

  const texto = Buffer.alloc(tamano - inicio.length - pixeles.length - fin.length - 12, 'a');
  texto.write('Comentario\0', 0, 'ascii');
  return Buffer.concat([inicio, bloquePng('tEXt', texto), pixeles, fin]);
}

function cuerpoDeImagen(imagen = pngDePrueba(), nombre = 'cafe.png') {
  return { nombre, contenidoBase64: imagen.toString('base64') };
}

async function tokenDeSesion(cookie: string): Promise<string> {
  const respuesta = await request(aplicacion.http).post('/graphql').set('Cookie', cookie)
    .send({ query: 'query Token { csrfToken }' }).expect(200);
  const token: unknown = respuesta.body.data.csrfToken;
  if (typeof token !== 'string') throw new Error('Falta el token CSRF de la sesión de prueba.');
  return token;
}

async function subirComoAdmin(ruta: string, cuerpo: ReturnType<typeof cuerpoDeImagen>) {
  return request(aplicacion.http).post(ruta).set('Cookie', cookieAdmin).set('Origin', origen)
    .set('X-CSRF-Token', await tokenDeSesion(cookieAdmin)).send(cuerpo);
}

test.each([rutaFinal, rutaHeredada])(
  '002 CA-3 · guarda y sirve una imagen válida de 512 KiB desde %s',
  async ruta => {
    const imagen = pngDePrueba(limiteImagen);
    const cuerpo = cuerpoDeImagen(imagen);
    expect(imagen.length).toBe(limiteImagen);
    expect(Buffer.byteLength(JSON.stringify(cuerpo))).toBeGreaterThan(100 * 1024);

    const respuesta = await subirComoAdmin(ruta, cuerpo);
    expect(respuesta.status).toBe(200);
    const { url, bytes }: { url: string; bytes: number } = respuesta.body;
    expect(url).toMatch(/^\/uploads\/[0-9a-f-]+\.png$/);
    expect(bytes).toBe(limiteImagen);
    const guardada = await readFile(path.join(directorio, path.basename(url)));
    expect(guardada.equals(imagen)).toBe(true);
    const archivo = await request(aplicacion.http).get(url).expect(200).expect('Content-Type', /image\/png/);
    expect(Buffer.isBuffer(archivo.body) && archivo.body.equals(imagen)).toBe(true);
  },
);

test('002 CA-3 · conserva los requisitos de sesión y rol admin', async () => {
  const anonimo = request.agent(aplicacion.http);
  const token = await anonimo.get('/api/csrf-token').expect(200);
  await anonimo.post(rutaFinal).set('X-CSRF-Token', token.body.token).send(cuerpoDeImagen()).expect(401);

  await request(aplicacion.http).post(rutaFinal).set('Cookie', cookieCliente)
    .set('X-CSRF-Token', await tokenDeSesion(cookieCliente)).send(cuerpoDeImagen()).expect(403);
});

test('002 CA-3 · conserva los controles de origen y CSRF de la subida REST', async () => {
  const antes = await readdir(directorio);
  const http = request(aplicacion.http);
  await http.post(rutaFinal).set('Cookie', cookieAdmin).set('Origin', origen).send(cuerpoDeImagen()).expect(403);
  await http.post(rutaFinal).set('Cookie', cookieAdmin).set('Origin', 'https://otro-sitio.test')
    .set('X-CSRF-Token', await tokenDeSesion(cookieAdmin)).send(cuerpoDeImagen()).expect(403);
  expect(await readdir(directorio)).toEqual(antes);
});

test.each([
  ['cafe.gif', 415],
  ['cafe.jpg', 415],
  ['carpeta/cafe.png', 400],
] as const)('002 CA-3 · rechaza el formato o nombre %s', async (nombre, estado) => {
  const antes = await readdir(directorio);
  const respuesta = await subirComoAdmin(rutaFinal, cuerpoDeImagen(pngDePrueba(), nombre));
  expect(respuesta.status).toBe(estado);
  expect(await readdir(directorio)).toEqual(antes);
});

test('002 CA-3 · rechaza un byte por encima de 512 KiB antes de guardar', async () => {
  const antes = await readdir(directorio);
  const respuesta = await subirComoAdmin(rutaFinal, cuerpoDeImagen(pngDePrueba(limiteImagen + 1)));
  expect(respuesta.status).toBe(413);
  expect(await readdir(directorio)).toEqual(antes);
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { before, test, type TestContext } from 'node:test';

const proyecto = path.resolve(__dirname, '../..');
type Variante = 'sin-lockfile' | 'lockfile-incompatible' | 'valido';

function docker(argumentos: string[], cwd = proyecto, env = process.env) {
  const resultado = spawnSync('docker', argumentos, {
    cwd,
    env,
    encoding: 'utf8',
    timeout: 300_000,
    windowsHide: true,
  });
  if (resultado.error) throw resultado.error;
  assert.notEqual(resultado.status, null, 'Docker debe devolver un código de salida.');
  return {
    estado: resultado.status,
    stdout: resultado.stdout,
    salida: resultado.stdout + resultado.stderr,
  };
}

function verificar(resultado: ReturnType<typeof docker>): string {
  assert.equal(resultado.estado, 0, resultado.salida);
  return resultado.stdout.trim();
}

let contexto: string;
before(() => {
  contexto = verificar(docker(['context', 'show']));
  const endpoint = verificar(docker(['context', 'inspect', contexto, '--format', '{{.Endpoints.docker.Host}}']));
  assert.match(endpoint, /^(npipe:\/\/|unix:\/\/|tcp:\/\/(127\.0\.0\.1|localhost):)/, 'Se requiere un Docker local.');
});

function entornoCompose(t: TestContext, variante: Variante) {
  const directorio = mkdtempSync(path.join(tmpdir(), 'origen-002-'));
  const nombre = `origen-002-${randomUUID()}`;
  const env = {
    ...process.env,
    POSTGRES_PASSWORD: randomUUID(),
    DB_PASSWORD: randomUUID(),
    ADMIN_PASSWORD: randomUUID(),
    DEMO_MODE: 'false',
    APP_PORT: '3000',
    APP_ORIGIN: 'http://localhost:3000',
    UPLOADS_STORAGE: 'archivos_origen',
  };
  const compose = (...comando: string[]) => docker([
    '--context', contexto, 'compose', '--progress', 'plain', '-p', nombre,
    '-f', 'docker-compose.yml', '-f', 'compose.002.yml', ...comando,
  ], directorio, env);

  let preparado = false;
  t.after(() => {
    try {
      if (preparado) verificar(compose('down', '--rmi', 'local', '--timeout', '10'));
    } finally {
      const destino = realpathSync(directorio);
      assert.equal(path.dirname(destino), realpathSync(tmpdir()));
      assert.match(path.basename(destino), /^origen-002-/);
      rmSync(destino, { recursive: true });
    }
  });

  const archivos = [
    '.dockerignore', 'Dockerfile', 'docker-compose.yml', 'package.json', 'tsconfig.json',
    'codegen.ts', 'vitest.config.mts', 'src', 'scripts', 'tests',
    'docker/initdb', 'docker/migrations',
  ];
  for (const archivo of archivos) {
    cpSync(path.join(proyecto, archivo), path.join(directorio, archivo), { recursive: true });
  }
  if (variante !== 'sin-lockfile') {
    const lockfile = readFileSync(path.join(proyecto, 'package-lock.json'), 'utf8');
    const destino = path.join(directorio, 'package-lock.json');
    if (variante === 'lockfile-incompatible') {
      const lock: { packages: Record<string, unknown> } = JSON.parse(lockfile);
      assert.ok(lock.packages['node_modules/graphql']);
      delete lock.packages['node_modules/graphql'];
      writeFileSync(destino, JSON.stringify(lock, null, 2));
    } else {
      writeFileSync(destino, lockfile);
    }
  }

  writeFileSync(path.join(directorio, 'compose.002.yml'), `
services:
  db:
    container_name: ${nombre}-db
    restart: "no"
    volumes: !override
      - ./docker/initdb:/docker-entrypoint-initdb.d:ro
    tmpfs:
      - /var/lib/postgresql/data
  app:
    container_name: ${nombre}-app
    restart: "no"
    volumes: !reset []
    ports: !override
      - "127.0.0.1::3000"
networks:
  red_origen:
    name: ${nombre}-red
    ipam: !reset null
volumes: !reset {}
`.trimStart());

  verificar(compose('config', '--quiet'));
  preparado = true;
  return compose;
}

test('002 CA-5 · el build exige package-lock.json', t => {
  const compose = entornoCompose(t, 'sin-lockfile');
  const build = compose('build', 'app');
  assert.notEqual(build.estado, 0, 'El build terminó correctamente con un lockfile ausente.');
  assert.match(build.salida, /package-lock\.json["']?:\s*not found/i);
});

test('002 CA-5 · la instalación rechaza un lockfile incompatible', t => {
  const compose = entornoCompose(t, 'lockfile-incompatible');
  const build = compose('build', 'app');
  assert.notEqual(build.estado, 0, 'El build terminó correctamente con un lockfile incompatible.');
  assert.match(build.salida, /Missing: graphql@16\.14\.2 from lock file/);
});

test('002 CA-5 · el build con lockfile válido arranca en Compose', async t => {
  const compose = entornoCompose(t, 'valido');
  verificar(compose('build', 'app'));
  verificar(compose('up', '-d', '--wait', '--wait-timeout', '90'));
  t.diagnostic(verificar(compose('ps')));

  const direccion = verificar(compose('port', 'app', '3000'));
  assert.match(direccion, /^127\.0\.0\.1:\d+$/);
  const url = `http://${direccion}`;
  const salud = await fetch(`${url}/api/salud`, { signal: AbortSignal.timeout(5_000) });
  assert.equal(salud.status, 200);
  assert.equal((await salud.json() as { ok: boolean }).ok, true);

  const gql = await fetch(`${url}/graphql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'query Token { csrfToken }' }),
    signal: AbortSignal.timeout(5_000),
  });
  assert.equal(gql.status, 200);
  const respuesta = await gql.json() as { data?: { csrfToken?: string } };
  assert.match(respuesta.data?.csrfToken ?? '', /^[0-9a-f]{64}$/);
  assert.equal(gql.headers.get('cache-control'), 'no-store');

  const listado = verificar(compose('exec', '-T', 'app', 'npm', 'ls', '--depth=0', '--json',
    '@apollo/server', 'graphql', 'express'));
  const { dependencies }: { dependencies: Record<string, { version: string }> } = JSON.parse(listado);
  const versiones = Object.fromEntries(Object.entries(dependencies).map(([paquete, info]) => [paquete, info.version]));
  assert.deepEqual(versiones, { '@apollo/server': '4.13.0', graphql: '16.14.2', express: '4.22.3' });
  t.diagnostic(`Versiones verificadas en el contenedor: ${JSON.stringify(versiones)}`);
});

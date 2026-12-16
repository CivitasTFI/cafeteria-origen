import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { crearApp } from '../../src/app';
import config from '../../src/config';
import { enTransaccion, pool } from '../../src/db';
import { crearServidorGraphQL } from '../../src/graphql';
import { resolversBase, type ModuloResolvers } from '../../src/graphql/resolvers';
import { inicializarBase } from '../../src/inicializar';
import { hashPassword } from '../../src/services/usuarios.service';
import {
  clienteBarraE2E,
  mesaBarraE2E,
  productoBarraE2E,
  usuarioBaristaE2E,
} from './constantes';

const BASE_E2E = 'origen_e2e_test';

function validarEntornoE2E(): void {
  if (config.nodeEnv !== 'test' || config.db.database !== BASE_E2E || config.db.host !== '127.0.0.1') {
    throw new Error('El servidor E2E sólo puede usar NODE_ENV=test y PostgreSQL local origen_e2e_test.');
  }
}

function cargarSDL(): string {
  const sdlAplicacion = readFileSync(path.resolve(__dirname, '../../src/graphql/schema.graphql'), 'utf8');
  const sdlE2E = readFileSync(path.resolve(__dirname, './schema.graphql'), 'utf8');
  return `${sdlAplicacion}\n${sdlE2E}`;
}

type ResolversE2E = ModuloResolvers & {
  Mutation: NonNullable<ModuloResolvers['Mutation']> & {
    resetearE2E: () => Promise<boolean>;
    sembrarPedidoBarraE2E: () => Promise<string>;
  };
};

const resolversE2E = {
  Mutation: {
    resetearE2E: async () => {
      await enTransaccion(async cliente => {
        await cliente.query('DELETE FROM pedidos WHERE cliente = $1', [clienteBarraE2E]);
        await cliente.query('DELETE FROM productos WHERE nombre = $1', [productoBarraE2E]);
        await cliente.query('DELETE FROM mesas WHERE numero = $1', [mesaBarraE2E]);
        await cliente.query('DELETE FROM usuarios WHERE username = $1', [usuarioBaristaE2E.username]);
      });
      return true;
    },
    sembrarPedidoBarraE2E: async () => {
      const passwordHash = await hashPassword(usuarioBaristaE2E.password);
      return enTransaccion(async cliente => {
        const { rows: productos } = await cliente.query<{ id: number }>(
          `INSERT INTO productos (
             nombre, tipo, variedad, tamano, gramos, precio_base, precio_por_gramo, descripcion, activo
           )
           VALUES ($1, 'espresso', 'Colombia', 'Pocillo', 18, 2500, 180, 'Fixture de la cola E2E.', TRUE)
           ON CONFLICT (nombre) DO UPDATE SET
             tipo = EXCLUDED.tipo,
             variedad = EXCLUDED.variedad,
             tamano = EXCLUDED.tamano,
             gramos = EXCLUDED.gramos,
             precio_base = EXCLUDED.precio_base,
             precio_por_gramo = EXCLUDED.precio_por_gramo,
             descripcion = EXCLUDED.descripcion,
             activo = EXCLUDED.activo
           RETURNING id`,
          [productoBarraE2E],
        );
        const producto = productos[0];
        if (!producto) throw new Error('No se pudo crear el producto fixture de E2E.');

        await cliente.query('INSERT INTO mesas (numero) VALUES ($1) ON CONFLICT (numero) DO NOTHING', [
          mesaBarraE2E,
        ]);
        await cliente.query(
          `INSERT INTO usuarios (username, password, rol, nombre)
           VALUES ($1, $2, 'barista', 'Barista E2E')
           ON CONFLICT (username) DO UPDATE SET
             password = EXCLUDED.password,
             rol = EXCLUDED.rol,
             nombre = EXCLUDED.nombre`,
          [usuarioBaristaE2E.username, passwordHash],
        );

        const { rows: pedidos } = await cliente.query<{ id: number }>(
          `INSERT INTO pedidos (mesa, mesa_id, cliente, estado, total)
           VALUES ($1, $2, $3, 'abierto', 5740)
           RETURNING id`,
          [String(mesaBarraE2E), mesaBarraE2E, clienteBarraE2E],
        );
        const pedido = pedidos[0];
        if (!pedido) throw new Error('No se pudo crear el pedido fixture de E2E.');

        await cliente.query(
          `INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario)
           VALUES ($1, $2, 1, 5740)`,
          [pedido.id, producto.id],
        );
        return String(pedido.id);
      });
    },
  },
} satisfies ResolversE2E;

async function arrancarServidorE2E(): Promise<void> {
  validarEntornoE2E();
  await inicializarBase();

  const { servidor: graphql, router } = await crearServidorGraphQL({
    typeDefs: cargarSDL(),
    modulos: [...resolversBase, resolversE2E],
  });
  const http = createServer(crearApp(router));

  await new Promise<void>((resolver, rechazar) => {
    http.once('error', rechazar);
    http.listen(config.port, '127.0.0.1', resolver);
  });

  const detener = async () => {
    await new Promise<void>((resolver, rechazar) => {
      http.close(error => error ? rechazar(error) : resolver());
    });
    await graphql.stop();
    await pool.end();
  };
  const cerrar = () => {
    void detener().catch((error: unknown) => {
      console.error(
        '[origen-e2e] no se pudo cerrar el servidor:',
        error instanceof Error ? error.message : 'Error interno.',
      );
      process.exitCode = 1;
    });
  };
  process.once('SIGINT', cerrar);
  process.once('SIGTERM', cerrar);
  console.log(`[origen-e2e] servidor local escuchando en http://127.0.0.1:${config.port}`);
}

void arrancarServidorE2E().catch(async (error: unknown) => {
  console.error(
    '[origen-e2e] no se pudo iniciar el servidor:',
    error instanceof Error ? error.message : 'Error interno.',
  );
  await pool.end();
  process.exitCode = 1;
});

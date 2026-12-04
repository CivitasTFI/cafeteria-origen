import { once } from 'node:events';
import { createServer } from 'node:http';

import type { OpcionesGraphQL } from '../../src/graphql';

export async function montarAplicacion(opciones?: OpcionesGraphQL) {
  const { crearApp } = await import('../../src/app');
  const { crearServidorGraphQL } = await import('../../src/graphql');
  const { servidor, router } = await crearServidorGraphQL(opciones);
  const http = createServer(crearApp(router));
  http.listen(0, '127.0.0.1');
  try {
    await once(http, 'listening');
  } catch (error) {
    await servidor.stop();
    throw error;
  }

  return {
    http,
    async cerrar() {
      try {
        await new Promise<void>((resolve, reject) => {
          http.close(error => error ? reject(error) : resolve());
        });
      } finally {
        await servidor.stop();
      }
    },
  };
}

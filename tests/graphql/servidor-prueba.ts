import { once } from 'node:events';
import { createServer } from 'node:http';

import type { OpcionesGraphQL } from '../../src/graphql';

export async function montarAplicacion(opciones?: OpcionesGraphQL, confiarProxy = false) {
  const { crearApp } = await import('../../src/app.js');
  const { crearServidorGraphQL } = await import('../../src/graphql/index.js');
  const { servidor, router } = await crearServidorGraphQL(opciones);
  const app = crearApp(router);
  if (confiarProxy) app.set('trust proxy', true);
  const http = createServer(app);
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

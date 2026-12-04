import { once } from 'node:events';
import { createServer } from 'node:http';

import type { OpcionesGraphQL } from '../../src/graphql';

export async function montarAplicacion(opciones?: OpcionesGraphQL) {
  const express = await import('../../src/app');
  let app = express.default;
  let detenerApollo: (() => Promise<void>) | undefined;

  // En la línea de base REST, los casos HTTP observan la ausencia del montaje.
  if ('crearApp' in express) {
    const { crearServidorGraphQL } = await import('../../src/graphql');
    const { servidor, router } = await crearServidorGraphQL(opciones);
    app = express.crearApp(router);
    detenerApollo = () => servidor.stop();
  }

  const http = createServer(app);
  http.listen(0, '127.0.0.1');
  try {
    await once(http, 'listening');
  } catch (error) {
    await detenerApollo?.();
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
        await detenerApollo?.();
      }
    },
  };
}

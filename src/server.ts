import { crearApp } from './app';
import config from './config';
import { crearServidorGraphQL } from './graphql';
import { inicializarBase } from './inicializar';

export async function arrancar(): Promise<void> {
  try {
    await inicializarBase();
    console.log('[origen] datos iniciales verificados en la base de datos');
  } catch (err) {
    console.error('[origen] no se pudieron cargar los datos iniciales:', (err as Error).message);
    process.exit(1);
  }

  const { router } = await crearServidorGraphQL();
  const app = crearApp(router);
  app.listen(config.port, () => {
    // Puerto publicado en el host (docker-compose.yml). Fuera de Docker el
    // puerto real es el de la app; dentro del contenedor se usa APP_PORT.
    const puertoHost = process.env.APP_PORT || config.port;
    console.log(`[origen] Cafetería Origen escuchando en http://localhost:${puertoHost}`);
    console.log(`[origen] panel de administración: http://localhost:${puertoHost}/admin.html`);
  });
}

void arrancar().catch((error: unknown) => {
  console.error('[origen] no se pudo iniciar GraphQL:', error instanceof Error ? error.message : 'Error interno.');
  process.exit(1);
});

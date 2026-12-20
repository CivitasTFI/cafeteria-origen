import { spawn } from 'node:child_process';
import { GraphQLError } from 'graphql';
import { ErrorPublicoGraphQL } from '../graphql/errores';

const HOSTS_PRUEBA_CONEXION: ReadonlySet<string> = new Set(['127.0.0.1', '::1']);
const TIEMPO_MAXIMO_CONEXION_MS = 5_000;

function errorInterno(mensaje: string): GraphQLError {
  return new GraphQLError(mensaje, { extensions: { code: 'INTERNAL_SERVER_ERROR' } });
}

/** Prueba sólo los destinos locales admitidos y devuelve un resultado booleano. */
export function probarConexion(host: string): Promise<boolean> {
  if (!HOSTS_PRUEBA_CONEXION.has(host)) {
    return Promise.reject(new ErrorPublicoGraphQL('BAD_USER_INPUT', 'El destino de conectividad no está permitido.'));
  }

  return new Promise<boolean>((resolve, reject) => {
    const argumentos = process.platform === 'win32'
      ? ['-n', '3', '-w', '4000', host]
      : ['-c', '3', '-W', '4', host];
    const proceso = spawn('ping', argumentos, {
      shell: false,
      stdio: ['ignore', 'ignore', 'ignore'],
      windowsHide: true,
    });
    let finalizado = false;
    const temporizador = setTimeout(() => {
      if (finalizado) return;
      finalizado = true;
      proceso.kill('SIGKILL');
      reject(errorInterno('La prueba de conectividad excedió el límite de tiempo.'));
    }, TIEMPO_MAXIMO_CONEXION_MS);

    proceso.once('error', () => {
      if (finalizado) return;
      finalizado = true;
      clearTimeout(temporizador);
      reject(errorInterno('No se pudo iniciar la prueba de conectividad.'));
    });

    proceso.once('close', (codigo, senal) => {
      if (finalizado) return;
      finalizado = true;
      clearTimeout(temporizador);
      if (senal !== null) {
        reject(errorInterno('La prueba de conectividad se interrumpió inesperadamente.'));
        return;
      }
      resolve(codigo === 0);
    });
  });
}

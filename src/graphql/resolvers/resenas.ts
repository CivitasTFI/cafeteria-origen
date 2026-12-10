import { crear, listarPaginado } from '../../services/comentarios.service';
import type { Comentario, UsuarioSesion } from '../../tipos';
import type { ContextoGraphQL } from '../contexto';
import { ErrorPublicoGraphQL, validarEntrada } from '../errores';
import type { Resena, Resolvers } from '../generado/resolvers';
import { esquemaArgsListarResenas, esquemaCrearResena } from '../validaciones/resenas';

const MAX_AUTOR_VISIBLE = 40;

function fechaIsoUtc(creadoEn: Comentario['creado_en']): string {
  const fecha = creadoEn instanceof Date ? creadoEn : new Date(creadoEn);
  return fecha.toISOString();
}

export function mapearComentarioAResena(fila: Comentario): Resena {
  return {
    __typename: 'Resena',
    id: String(fila.id),
    autor: fila.autor ?? '',
    texto: fila.texto ?? '',
    puntaje: fila.calificacion ?? 0,
    creadaEn: fechaIsoUtc(fila.creado_en),
  };
}

function autorDesdeSesion(usuario: UsuarioSesion): string {
  const visible = usuario.nombre?.trim() || usuario.username;
  return visible.slice(0, MAX_AUTOR_VISIBLE);
}

function errorHttpEsEntradaInvalida(error: unknown): error is Error & { status: number } {
  return Boolean(error && typeof error === 'object' && 'status' in error && (error as { status: unknown }).status === 400);
}

export const resolversResenas = {
  Query: {
    resenas: async (_padre, args) => {
      const { limit, offset } = validarEntrada(
        esquemaArgsListarResenas,
        args,
        'Argumentos de listado de reseñas inválidos.',
      );
      const filas = await listarPaginado(limit, offset);
      return filas.map(mapearComentarioAResena);
    },
  },
  Mutation: {
    crearResena: async (_padre, args, { usuario }: ContextoGraphQL) => {
      if (!usuario) {
        throw new ErrorPublicoGraphQL('UNAUTHENTICATED', 'Tenés que iniciar sesión para publicar una reseña.');
      }

      const { texto, puntaje } = validarEntrada(
        esquemaCrearResena,
        args,
        'Texto o puntaje de reseña inválidos.',
      );

      try {
        const fila = await crear({
          autor: autorDesdeSesion(usuario),
          texto,
          calificacion: puntaje,
        });
        return mapearComentarioAResena(fila);
      } catch (error) {
        if (errorHttpEsEntradaInvalida(error)) {
          throw new ErrorPublicoGraphQL('BAD_USER_INPUT', error.message);
        }
        throw error;
      }
    },
  },
} satisfies Resolvers;
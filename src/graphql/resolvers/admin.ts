import * as usuarios from '../../services/usuarios.service';
import * as reportes from '../../services/reportes.service';
import * as admin from '../../services/admin.service';
import * as catalogo from '../../services/catalogo.service';
import { conPrecioCalculado } from '../../catalogo';
import { ErrorPublicoGraphQL, validarEntrada } from '../errores';
import { Rol as RolGraphql, TipoProducto as TipoProductoGraphql, type ReporteOrigen, type Resolvers } from '../generado/resolvers';
import {
  presentarUsuario,
  productosReporteOrigenSchema,
  hostConexionSchema,
  idProductoAdminSchema,
  productoAdminSchema,
  reporteAdminSchema,
  esquemaCambiarRolAdmin,
  usuariosPaginacionSchema,
} from '../validaciones/admin';
import type { ContextoGraphQL } from '../contexto';
import type { Rol, TipoProducto as TipoProductoPersistido } from '../../tipos';

const rolPersistido: Record<RolGraphql, Rol> = {
  [RolGraphql.Admin]: 'admin',
  [RolGraphql.Barista]: 'barista',
  [RolGraphql.Mozo]: 'mozo',
  [RolGraphql.Cliente]: 'cliente',
};

const tipoProductoGraphql: Record<TipoProductoPersistido, TipoProductoGraphql> = {
  espresso: TipoProductoGraphql.Expreso,
  filtrado: TipoProductoGraphql.Filtrado,
  pasteleria: TipoProductoGraphql.Pasteleria,
};

const tipoProductoPersistido: Record<TipoProductoGraphql, TipoProductoPersistido> = {
  [TipoProductoGraphql.Expreso]: 'espresso',
  [TipoProductoGraphql.Filtrado]: 'filtrado',
  [TipoProductoGraphql.Pasteleria]: 'pasteleria',
};

type ReporteOrigenConFiltros = ReporteOrigen & {
  desde?: string | null;
  hasta?: string | null;
};


function exigirAdmin(
  contexto: ContextoGraphQL,
): asserts contexto is ContextoGraphQL & { usuario: NonNullable<ContextoGraphQL['usuario']> } {
  if (!contexto.usuario) {
    throw new ErrorPublicoGraphQL('UNAUTHENTICATED', 'Tenés que iniciar sesión para gestionar usuarios.');
  }
  if (contexto.usuario.rol !== 'admin') {
    throw new ErrorPublicoGraphQL('FORBIDDEN', 'No tenés permiso para gestionar usuarios.');
  }
}

function datosProductoPersistido(entrada: ReturnType<typeof productoAdminSchema.parse>): catalogo.DatosProductoEntrada {
  return {
    nombre: entrada.nombre,
    tipo: tipoProductoPersistido[entrada.tipo as TipoProductoGraphql],
    variedad: entrada.variedad,
    tamano: entrada.tamanio,
    gramos: entrada.gramosCafe,
    precio_base: entrada.precioBase,
    precio_por_gramo: entrada.precioPorGramo,
    descripcion: entrada.descripcion,
  };
}

function errorProducto(error: unknown): never {
  if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
    throw new ErrorPublicoGraphQL('BAD_USER_INPUT', 'Ya existe un producto con ese nombre.');
  }
  if (error && typeof error === 'object' && 'status' in error && error.status === 400) {
    throw new ErrorPublicoGraphQL('BAD_USER_INPUT', error instanceof Error ? error.message : 'Los datos del producto no son válidos.');
  }
  throw error;
}

export const resolversAdmin = {
  Query: {
    usuarios: async (_padre, args, contexto: ContextoGraphQL) => {
      exigirAdmin(contexto);
      const { limit, offset } = validarEntrada(
        usuariosPaginacionSchema,
        args,
        'Los límites del listado de usuarios no son válidos.',
      );
      const filas = await usuarios.listarPublicos(limit, offset);
      return filas.map(presentarUsuario);
    },
    resumenAdmin: async (_padre, _args, contexto: ContextoGraphQL) => {
      exigirAdmin(contexto);
      const resumen = await reportes.obtenerResumenAdmin();
      return {
        ...resumen,
        unidadesPorTipo: resumen.unidadesPorTipo.map(fila => ({
          tipo: tipoProductoGraphql[fila.tipo],
          unidades: fila.unidades,
        })),
      };
    },
    reportePorOrigen: async (_padre, args, contexto: ContextoGraphQL) => {
      exigirAdmin(contexto);
      const filtros = validarEntrada(
        reporteAdminSchema,
        args,
        'Los filtros del reporte por origen no son válidos.',
      );
      const filas = await reportes.obtenerReportePorOrigen({
        desde: filtros.desde ?? null,
        hasta: filtros.hasta ?? null,
        origen: filtros.origen ?? null,
        limit: filtros.limit,
        offset: filtros.offset,
      });
      return filas.map(fila => ({
        ...fila,
        productos: [],
        desde: filtros.desde ?? null,
        hasta: filtros.hasta ?? null,
      }));
    },
  },
  Mutation: {
    cambiarRol: async (_padre, args, contexto: ContextoGraphQL) => {
      exigirAdmin(contexto);
      const entrada = validarEntrada(
        esquemaCambiarRolAdmin,
        args,
        'La entrada para cambiar el rol no es válida.',
      );
      if (entrada.usuarioId === contexto.usuario.id) {
        throw new ErrorPublicoGraphQL('FORBIDDEN', 'No podés cambiar tu propio rol.');
      }

      const usuario = await usuarios.cambiarRol(entrada.usuarioId, rolPersistido[entrada.rol]);
      if (!usuario) throw new ErrorPublicoGraphQL('NOT_FOUND', 'El usuario no existe.');
      return presentarUsuario(usuario);
    },
    crearProducto: async (_padre, args, contexto: ContextoGraphQL) => {
      exigirAdmin(contexto);
      const entrada = validarEntrada(productoAdminSchema, args.input, 'Los datos del producto no son válidos.');
      try {
        return conPrecioCalculado(await catalogo.crear(datosProductoPersistido(entrada)));
      } catch (error) {
        return errorProducto(error);
      }
    },
    actualizarProducto: async (_padre, args, contexto: ContextoGraphQL) => {
      exigirAdmin(contexto);
      const id = validarEntrada(idProductoAdminSchema, args.id, 'El ID del producto no es válido.');
      const entrada = validarEntrada(productoAdminSchema, args.input, 'Los datos del producto no son válidos.');
      try {
        const producto = await catalogo.actualizar(id, datosProductoPersistido(entrada));
        if (!producto) throw new ErrorPublicoGraphQL('NOT_FOUND', 'El producto no existe.');
        contexto.loaders?.productoPorId.clear(id);
        return conPrecioCalculado(producto);
      } catch (error) {
        return errorProducto(error);
      }
    },
    darDeBajaProducto: async (_padre, args, contexto: ContextoGraphQL) => {
      exigirAdmin(contexto);
      const id = validarEntrada(idProductoAdminSchema, args.id, 'El ID del producto no es válido.');
      try {
        const producto = await catalogo.eliminar(id);
        if (!producto) throw new ErrorPublicoGraphQL('NOT_FOUND', 'El producto no existe.');
        contexto.loaders?.productoPorId.clear(id);
        return true;
      } catch (error) {
        return errorProducto(error);
      }
    },
    probarConexion: async (_padre, args, contexto: ContextoGraphQL) => {
      exigirAdmin(contexto);
      const host = validarEntrada(
        hostConexionSchema,
        args.host,
        'El destino debe ser 127.0.0.1 o ::1.',
      );
      return admin.probarConexion(host);
    },
  },
  ReporteOrigen: {
    productos: async (reporte: ReporteOrigenConFiltros, args, contexto: ContextoGraphQL) => {
      exigirAdmin(contexto);
      const paginacion = validarEntrada(
        productosReporteOrigenSchema,
        args,
        'La página de productos del reporte no es válida.',
      );
      const loader = contexto.loaders?.productosPorOrigen;
      if (!loader) throw new Error('Falta el loader de productos por origen del contexto.');
      return loader.load({
        desde: reporte.desde ?? null,
        hasta: reporte.hasta ?? null,
        origen: reporte.origen,
        limit: paginacion.limit,
        offset: paginacion.offset,
      });
    },
  },
} satisfies Resolvers;

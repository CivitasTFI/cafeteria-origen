import type { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import { getOperationAST, Kind, parse, type DocumentNode, type OperationDefinitionNode, type SelectionSetNode } from 'graphql';

import { errorOrigenCruzado } from '../middleware/csrf';
import { tokenCsrfValido } from '../middleware/csrf';
import { crearContexto, type ContextoGraphQL } from './contexto';
import { mensajeErrorInterno, responderErrorGraphQL } from './errores';
import { intentosLogin } from './seguridad/intentos-login';

const validarMetodo: RequestHandler = (req, res, next) => {
  if (req.method !== 'POST') {
    res.set('Allow', 'POST');
    responderErrorGraphQL(res, 405, 'BAD_USER_INPUT', 'El endpoint GraphQL requiere POST.');
    return;
  }
  next();
};

const validarContenido: RequestHandler = (req, res, next) => {
  const tipo = req.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
  if (tipo !== 'application/json') {
    responderErrorGraphQL(res, 415, 'BAD_USER_INPUT', 'El endpoint GraphQL requiere application/json.');
    return;
  }
  next();
};

const validarOrigen: RequestHandler = (req, res, next) => {
  const mensaje = errorOrigenCruzado(req);
  if (mensaje) {
    responderErrorGraphQL(res, 403, 'FORBIDDEN', mensaje);
    return;
  }
  next();
};

function camposRaizOperacionLogin(cuerpo: unknown): { cantidad: number; cantidadLogin: number } | null {
  if (!cuerpo || typeof cuerpo !== 'object' || !('query' in cuerpo) || typeof cuerpo.query !== 'string') return null;

  let documento: DocumentNode;
  try {
    documento = parse(cuerpo.query);
  } catch {
    return null;
  }

  const nombreOperacion = 'operationName' in cuerpo && typeof cuerpo.operationName === 'string'
    ? cuerpo.operationName
    : undefined;
  const operacion = getOperationAST(documento, nombreOperacion);
  if (!operacion || operacion.operation !== 'mutation') return null;

  const fragmentos = new Map<string, SelectionSetNode>();
  for (const definicion of documento.definitions) {
    if (definicion.kind === Kind.FRAGMENT_DEFINITION) {
      fragmentos.set(definicion.name.value, definicion.selectionSet);
    }
  }

  const pendientes: SelectionSetNode[] = [operacion.selectionSet];
  const fragmentosVisitados = new Set<string>();
  let cantidad = 0;
  let cantidadLogin = 0;
  for (const seleccionSet of pendientes) {
    for (const seleccion of seleccionSet.selections) {
      if (seleccion.kind === Kind.FIELD) {
        cantidad += 1;
        if (seleccion.name.value === 'login') cantidadLogin += 1;
      } else if (seleccion.kind === Kind.INLINE_FRAGMENT) {
        pendientes.push(seleccion.selectionSet);
      } else if (!fragmentosVisitados.has(seleccion.name.value)) {
        fragmentosVisitados.add(seleccion.name.value);
        const fragmento = fragmentos.get(seleccion.name.value);
        if (fragmento) pendientes.push(fragmento);
      }
    }
  }

  return { cantidad, cantidadLogin };
}

function crearRechazoBatchingYControlLogin(): RequestHandler {
  return (req, res, next) => {
    if (Array.isArray(req.body)) {
      responderErrorGraphQL(res, 400, 'BAD_USER_INPUT', 'Enviá una sola operación GraphQL por petición');
      return;
    }

    const campos = camposRaizOperacionLogin(req.body);
    if (!campos || campos.cantidadLogin === 0) {
      next();
      return;
    }
    if (campos.cantidadLogin !== 1 || campos.cantidad !== 1) {
      const soloLoginDuplicado = campos.cantidadLogin > 1 && campos.cantidad === campos.cantidadLogin;
      if (!soloLoginDuplicado && !tokenCsrfValido(req, req.get('X-CSRF-Token'))) {
        next();
        return;
      }
      responderErrorGraphQL(res, 400, 'BAD_USER_INPUT', 'La operación login debe ejecutarse sin otros campos raíz.');
      return;
    }
    const ip = req.ip ?? 'desconocida';
    const id = intentosLogin.reservar(ip);
    if (!id) {
      responderErrorGraphQL(res, 429, 'TOO_MANY_REQUESTS', 'Demasiados intentos de inicio de sesión. Intentá nuevamente más tarde.');
      return;
    }
    res.locals.intentoLogin = { ip, id };
    res.once('finish', () => {
      const intento = res.locals.intentoLogin;
      if (intento) intentosLogin.cancelar(intento.ip, intento.id);
    });
    next();
  };
}

const manejarErrorHttp: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(new Error('Error interno después de iniciar la respuesta GraphQL.'));
    return;
  }

  const detalles = error && typeof error === 'object' ? error : {};
  if ('type' in detalles && detalles.type === 'entity.too.large') {
    responderErrorGraphQL(res, 413, 'BAD_USER_INPUT', 'El cuerpo de la solicitud supera 100 KiB');
    return;
  }

  const estado = 'status' in detalles ? detalles.status : undefined;
  switch (estado) {
    case 400:
      responderErrorGraphQL(res, 400, 'BAD_USER_INPUT', 'El cuerpo de la solicitud no es JSON válido.');
      break;
    case 413:
      responderErrorGraphQL(res, 413, 'BAD_USER_INPUT', 'El cuerpo de la solicitud es demasiado grande.');
      break;
    case 415:
      responderErrorGraphQL(res, 415, 'BAD_USER_INPUT', 'La codificación del cuerpo no está admitida.');
      break;
    default:
      responderErrorGraphQL(res, 500, 'INTERNAL_SERVER_ERROR', mensajeErrorInterno);
  }
};

export function crearRouterGraphQL(servidor: ApolloServer<ContextoGraphQL>) {
  const router = express.Router();
  const rechazarBatching = crearRechazoBatchingYControlLogin();
  // El parser de GraphQL precede a los de REST.
  const parsearJson = express.json({ limit: 100 * 1024 });
  router.all(
    '/',
    validarMetodo,
    validarOrigen,
    validarContenido,
    parsearJson,
    rechazarBatching,
    expressMiddleware(servidor, { context: async entrada => {
      const contexto = crearContexto(entrada);
      const intento: unknown = entrada.res.locals.intentoLogin;
      if (intento && typeof intento === 'object' && 'ip' in intento && 'id' in intento) {
        contexto.intentoLogin = { ip: String(intento.ip), id: String(intento.id), limitador: intentosLogin };
      }
      return contexto;
    } }),
  );
  router.use(manejarErrorHttp);
  return router;
}

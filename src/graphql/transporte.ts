import type { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';

import { errorOrigenCruzado } from '../middleware/csrf';
import { crearContexto, type ContextoGraphQL } from './contexto';
import { mensajeErrorInterno, responderErrorGraphQL } from './errores';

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

const rechazarBatching: RequestHandler = (req, res, next) => {
  if (Array.isArray(req.body)) {
    responderErrorGraphQL(res, 400, 'BAD_USER_INPUT', 'Enviá una sola operación GraphQL por petición');
    return;
  }
  next();
};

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
  // El parser de GraphQL precede a los de REST.
  const parsearJson = express.json({ limit: 100 * 1024 });
  router.all(
    '/',
    validarMetodo,
    validarOrigen,
    validarContenido,
    parsearJson,
    rechazarBatching,
    expressMiddleware(servidor, { context: async entrada => crearContexto(entrada) }),
  );
  router.use(manejarErrorHttp);
  return router;
}

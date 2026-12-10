import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ApolloServer } from '@apollo/server';
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled';

import config from '../config';
import type { ContextoGraphQL } from './contexto';
import { controlarCsrf } from './csrf';
import { formatearError } from './errores';
import { componerResolvers, modulosProduccion, type ModuloResolvers } from './resolvers';
import { resolversCatalogo } from './resolvers/catalogo';
import { crearRouterGraphQL } from './transporte';

export interface OpcionesGraphQL {
  typeDefs?: string;
  modulos?: readonly ModuloResolvers[];
  nodeEnv?: string;
}

export async function crearServidorGraphQL(opciones: OpcionesGraphQL = {}) {
  const typeDefs = opciones.typeDefs ?? readFileSync(path.join(__dirname, 'schema.graphql'), 'utf8');
  const basePorDefecto = opciones.typeDefs === undefined
    ? [resolversCatalogo, ...modulosProduccion]
    : modulosProduccion;
  const modulos = opciones.modulos ?? basePorDefecto;
  const resolvers = componerResolvers(typeDefs, modulos);
  const nodeEnv = opciones.nodeEnv ?? config.nodeEnv;
  const servidor = new ApolloServer<ContextoGraphQL>({
    typeDefs,
    resolvers,
    allowBatchedHttpRequests: false,
    introspection: nodeEnv !== 'production',
    csrfPrevention: true,
    includeStacktraceInErrorResponses: false,
    status400ForVariableCoercionErrors: true,
    formatError: (formateado, error) => formatearError(formateado, error, nodeEnv),
    plugins: [controlarCsrf, ApolloServerPluginLandingPageDisabled()],
  });

  await servidor.start();
  return { servidor, router: crearRouterGraphQL(servidor) };
}

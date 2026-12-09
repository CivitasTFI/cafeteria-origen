import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ApolloServer } from '@apollo/server';

import type { ContextoGraphQL } from './contexto';
import { controlarCsrf } from './csrf';
import { formatearError } from './errores';
import { componerResolvers, modulosProduccion, type ModuloResolvers } from './resolvers';
import { crearRouterGraphQL } from './transporte';

export interface OpcionesGraphQL {
  typeDefs?: string;
  modulos?: readonly ModuloResolvers[];
}

export async function crearServidorGraphQL(opciones: OpcionesGraphQL = {}) {
  const typeDefs = opciones.typeDefs ?? readFileSync(path.join(__dirname, 'schema.graphql'), 'utf8');
  const resolvers = componerResolvers(typeDefs, opciones.modulos ?? modulosProduccion);
  const servidor = new ApolloServer<ContextoGraphQL>({
    typeDefs,
    resolvers,
    csrfPrevention: true,
    includeStacktraceInErrorResponses: false,
    status400ForVariableCoercionErrors: true,
    formatError: formatearError,
    plugins: [controlarCsrf],
  });

  await servidor.start();
  return { servidor, router: crearRouterGraphQL(servidor) };
}

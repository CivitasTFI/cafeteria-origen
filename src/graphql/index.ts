import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ApolloServer } from '@apollo/server';
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled';
import { buildSchema } from 'graphql';

import config from '../config';
import type { ContextoGraphQL } from './contexto';
import { controlarCsrf } from './csrf';
import { formatearError } from './errores';
import { componerResolvers, resolversBase, type ModuloResolvers } from './resolvers';
import { reglasValidacionSeguridad } from './seguridad/reglas';
import { crearControlarPresupuestosOperacion } from './seguridad/presupuestos';
import type { contarAliasOperacion } from './seguridad/alias';
import { crearRouterGraphQL } from './transporte';

export interface OpcionesGraphQL {
  typeDefs?: string;
  modulos?: readonly ModuloResolvers[];
  nodeEnv?: string;
  contarAlias?: typeof contarAliasOperacion;
}

export async function crearServidorGraphQL(opciones: OpcionesGraphQL = {}) {
  const typeDefs = opciones.typeDefs ?? readFileSync(path.join(__dirname, 'schema.graphql'), 'utf8');
  const adicionales = opciones.modulos ?? [];
  const modulos = opciones.typeDefs === undefined ? [...resolversBase, ...adicionales] : adicionales;
  const resolvers = componerResolvers(typeDefs, modulos);
  const nodeEnv = opciones.nodeEnv ?? config.nodeEnv;
  const esquemaValidacion = buildSchema(typeDefs);
  const servidor = new ApolloServer<ContextoGraphQL>({
    typeDefs,
    resolvers,
    validationRules: reglasValidacionSeguridad(esquemaValidacion),
    allowBatchedHttpRequests: false,
    introspection: nodeEnv !== 'production',
    csrfPrevention: true,
    includeStacktraceInErrorResponses: false,
    status400ForVariableCoercionErrors: true,
    formatError: (formateado, error) => formatearError(formateado, error, nodeEnv),
    plugins: [
      controlarCsrf,
      crearControlarPresupuestosOperacion(esquemaValidacion, opciones.contarAlias),
      ApolloServerPluginLandingPageDisabled(),
    ],
  });

  await servidor.start();
  return { servidor, router: crearRouterGraphQL(servidor) };
}

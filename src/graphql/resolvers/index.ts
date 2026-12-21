import type { ApolloServerOptionsWithTypeDefs } from '@apollo/server';
import { buildSchema, isObjectType } from 'graphql';

import type { ContextoGraphQL } from '../contexto';
import { resolversAuth } from './auth';
import { resolversContrasena } from './contrasena';
import { resolversCatalogo } from './catalogo';
import { resolversCola } from './cola';
import { resolversCsrf } from './csrf';
import { resolversAdmin } from './admin';
import { resolversCamposPedido, resolversClientePedido, resolversConsultaPedido, resolversPedidos } from './pedidos';
import { resolversPrecio } from './precio';
import { resolversResenas } from './resenas';

type ResolversApollo = NonNullable<ApolloServerOptionsWithTypeDefs<ContextoGraphQL>['resolvers']>;
export type ModuloResolvers = Exclude<ResolversApollo, readonly unknown[]>;

export const resolversBase: readonly ModuloResolvers[] = [
  resolversAuth,
  resolversContrasena,
  resolversAdmin,
  resolversCatalogo,
  resolversConsultaPedido,
  resolversPedidos,
  resolversCamposPedido,
  resolversClientePedido,
  resolversResenas,
  resolversCola,
];

export function componerResolvers(typeDefs: string, adicionales: readonly ModuloResolvers[]): ModuloResolvers[] {
  const esquema = buildSchema(typeDefs);
  const modulos: ModuloResolvers[] = [resolversCsrf];
  const producto = esquema.getType('Producto');
  if (isObjectType(producto) && producto.getFields().precio) {
    modulos.push(resolversPrecio);
  }
  modulos.push(...adicionales);

  const tiposRaiz = [esquema.getQueryType(), esquema.getMutationType(), esquema.getSubscriptionType()];

  for (const tipo of tiposRaiz) {
    if (!tipo) continue;
    for (const campo of Object.keys(tipo.getFields())) {
      const cantidad = modulos.filter(modulo => {
        const resolvers = modulo[tipo.name];
        if (!resolvers) return false;
        const resolver: unknown = Object.getOwnPropertyDescriptor(resolvers, campo)?.value;
        return typeof resolver === 'function' || (resolver !== null && typeof resolver === 'object' &&
          (('resolve' in resolver && typeof resolver.resolve === 'function') ||
            ('subscribe' in resolver && typeof resolver.subscribe === 'function')));
      }).length;
      if (cantidad === 0) throw new Error(`Falta el resolver de ${tipo.name}.${campo}.`);
      if (cantidad > 1) throw new Error(`Resolver duplicado para ${tipo.name}.${campo}.`);
    }
  }

  return modulos;
}

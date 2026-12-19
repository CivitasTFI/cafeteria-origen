import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: 'src/graphql/schema.graphql',
  generates: {
    'src/graphql/generado/resolvers.ts': {
      plugins: ['typescript', 'typescript-resolvers'],
      config: {
        contextType: '../contexto#ContextoGraphQL',
        useTypeImports: true,
        defaultScalarType: 'unknown',
        mappers: {
          ItemPedido: '../../tipos#PedidoItem',
          Mesa: '../../tipos#MesaPersistida',
          Pedido: '../../tipos#PedidoConItems',
          Producto: '../../tipos#ProductoConPrecio',
          Usuario: '../../tipos#UsuarioSesion',
        },
      },
      hooks: {
        // El plugin emite estas firmas de suscripción incluso sin suscripciones en el SDL.
        beforeOneFileWrite: (_ruta: string, contenido: string) => {
          const tipos = contenido
            .replace('SubscriptionSubscribeFn<any,', 'SubscriptionSubscribeFn<unknown,')
            .replace('SubscriptionResolveFn<TResult, any,', 'SubscriptionResolveFn<TResult, unknown,')
            .replace('(...args: any[])', '(parent: TParent, args: TArgs, context: TContext, info: GraphQLResolveInfo)');
          return `${tipos.trimEnd()}\n`;
        },
      },
    },
  },
};

export default config;

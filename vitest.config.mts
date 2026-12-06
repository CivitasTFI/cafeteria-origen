import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/graphql/**/*.test.ts'],
    env: {
      DB_HOST: '127.0.0.1',
      DB_PORT: '1',
      DB_NAME: 'origen_graphql_test',
      DB_USER: 'origen_app',
      DB_PASSWORD: 'sin-base-de-datos',
    },
  },
});

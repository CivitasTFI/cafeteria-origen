import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    dedupe: ['graphql'],
  },
  test: {
    include: ['tests/graphql/**/*.test.ts'],
    fsModuleCache: false,
    env: {
      DB_HOST: process.env.DB_HOST ?? '127.0.0.1',
      DB_PORT: process.env.DB_PORT ?? '1',
      DB_NAME: process.env.DB_NAME ?? 'origen_test',
      DB_USER: process.env.DB_USER ?? 'origen_app',
      DB_PASSWORD: process.env.DB_PASSWORD ?? 'sin-base-de-datos',
    },
  },
});

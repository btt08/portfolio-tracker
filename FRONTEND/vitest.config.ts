import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      '@components': resolve(__dirname, 'src/app/components'),
      '@environments': resolve(__dirname, 'src/environments'),
      '@forms': resolve(__dirname, 'src/app/components/forms'),
      '@interfaces': resolve(__dirname, 'src/app/interfaces'),
      '@modals': resolve(__dirname, 'src/app/components/modals'),
      '@services': resolve(__dirname, 'src/app/services'),
      '@utils': resolve(__dirname, 'src/app/utils'),
      '@appTypes': resolve(__dirname, 'src/app/types'),
      app: resolve(__dirname, 'src/app'),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    globals: true,
  },
});

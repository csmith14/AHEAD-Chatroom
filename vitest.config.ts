import { defineConfig } from 'vitest/config';

// Two test projects: client tests run in a simulated browser (jsdom),
// server and shared tests run in Node.
export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'client',
          include: ['src/client/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['src/client/testing/setup.ts'],
        },
      },
      {
        extends: true,
        test: { name: 'server', include: ['src/{server,shared}/**/*.test.ts'], environment: 'node' },
      },
    ],
  },
});

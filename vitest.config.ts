import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { tsconfigPaths: true },
        test: {
          name: 'server',
          environment: 'node',
          include: [
            'apps/server/**/*.test.ts',
            'packages/api-schema/**/*.test.ts',
            'scripts/**/*.test.ts',
            '*.test.ts',
          ],
        },
      },
      {
        resolve: { tsconfigPaths: true },
        test: {
          name: 'client',
          environment: 'happy-dom',
          // Its ESM build imports without file extensions, which only a bundler resolves.
          server: { deps: { inline: ['react-selective-context'] } },
          include: ['apps/client/**/*.test.{ts,tsx}'],
          setupFiles: ['apps/client/vitest.setup.ts'],
        },
      },
    ],
  },
})

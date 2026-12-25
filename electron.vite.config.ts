import { resolve } from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'

import { recordBundledFiles } from './scripts/third-party-notices/bundled-files.plugin'
import { leaveOutGrammars } from './scripts/third-party-notices/leave-out-grammars.plugin'

const server = resolve(import.meta.dirname, 'apps/server')
const client = resolve(import.meta.dirname, 'apps/client')

export default defineConfig({
  main: {
    resolve: { tsconfigPaths: true },
    build: {
      rolldownOptions: {
        input: { index: resolve(server, 'src/main.ts') },
      },
    },
    plugins: [recordBundledFiles(import.meta.dirname, 'main')],
  },
  preload: {
    resolve: { tsconfigPaths: true },
    build: {
      // A sandboxed preload cannot require node_modules, so its dependencies are bundled.
      externalizeDeps: false,
      rolldownOptions: {
        input: { index: resolve(server, 'src/preload.ts') },
      },
    },
    plugins: [recordBundledFiles(import.meta.dirname, 'preload')],
  },
  renderer: {
    root: client,
    resolve: { tsconfigPaths: true },
    build: {
      rolldownOptions: {
        input: { index: resolve(client, 'index.html') },
      },
    },
    plugins: [
      tanstackRouter({
        target: 'react',
        autoCodeSplitting: true,
        routesDirectory: resolve(client, 'src/routes'),
        generatedRouteTree: resolve(client, 'src/routeTree.gen.ts'),
        routeFileIgnorePattern: '\\.test\\.tsx$',
      }),
      react(),
      tailwindcss(),
      relaxCspForDevServer(),
      leaveOutGrammars(),
      recordBundledFiles(import.meta.dirname, 'renderer'),
    ],
  },
})

// Vite's dev client needs inline scripts (the React refresh preamble) and a websocket back
// to the dev server, which the strict CSP forbids; the built page keeps the strict policy.
function relaxCspForDevServer(): Plugin {
  return {
    name: 'dojo:relax-csp-for-dev-server',
    apply: 'serve',
    transformIndexHtml(html, { server }) {
      const devServerUrl = server?.resolvedUrls?.local[0]
      if (devServerUrl === undefined) return html
      const { host } = new URL(devServerUrl)
      return html
        .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
        .replace("connect-src 'self'", `connect-src 'self' http://${host} ws://${host}`)
    },
  }
}

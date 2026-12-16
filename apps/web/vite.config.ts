import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import { z } from 'zod/mini'

import { envSchema } from './src/env.ts'

export default defineConfig(({ mode }) => {
  // Fail before serving or building instead of shipping broken `%VITE_*%`
  // placeholders in index.html.
  const env = envSchema.safeParse(loadEnv(mode, import.meta.dirname, 'VITE_'))
  if (!env.success) {
    throw new Error(
      `Invalid env for mode "${mode}" (see .env.example):\n${z.prettifyError(env.error)}`,
    )
  }

  return {
    server: {
      sourcemapIgnoreList: false,
    },
    plugins: [
      // React Compiler runs natively in Oxc; no manual memoization needed.
      react({ compiler: true }),
      tailwindcss(),
      // Web3 SDKs expect Node globals in the browser; nothing else from the
      // Node stdlib is polyfilled.
      nodePolyfills({
        include: ['buffer', 'process'],
        globals: {
          Buffer: true,
          global: true,
          process: true,
        },
      }),
    ],
    // Vite DevTools: inspector in dev (toggle with Shift+Alt+D). `analyze` mode
    // runs the Rolldown build analysis (chunks, packages, duplicates) and keeps
    // its UI server running, so it never applies to a regular build.
    devtools: {
      apply: mode === 'analyze' ? 'build' : 'serve',
      embeddedVisibility: 'passive',
    },
    resolve: {
      tsconfigPaths: true,
      dedupe: ['react', 'react-dom'],
    },
    build: {
      // Real floor: Promise.withResolvers in our code and dependencies is a
      // runtime API that no syntax transform can lower.
      target: ['chrome119', 'edge119', 'firefox121', 'safari17.4', 'ios17.4'],
      sourcemap: true,
    },
  }
})

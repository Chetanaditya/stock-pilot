import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Agentified copy only (original suppliers/techsource keeps the plain config).
// Multi-entry build: the app (index.html), the runtime's site-actions entry
// and the peer bridge entry are built in ONE Rollup pass, so src/domain/*,
// src/data/* and src/service.ts are emitted as a single shared chunk imported
// at the same URL by the app bundle and by site-actions.js. That keeps exactly
// one techSourceService instance in the visitor's browser (see the WorkSpace
// agentification-compatibility investigation this pattern follows).
// Entry names are stable because the official runtime loads
// ./site-actions.js and bridge/bridge-actions.js by fixed paths.
export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
  preview: { host: '127.0.0.1', port: 4174, strictPort: true },
  build: {
    rollupOptions: {
      // Keep the entries' exports: the runtime imports registerActions
      // from site-actions.js / bridge-actions.js by name. Without this,
      // Rollup tree-shakes the (side-effect-free) entry exports away.
      preserveEntrySignatures: 'strict',
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        'site-actions': fileURLToPath(new URL('./src/agent/site-actions.ts', import.meta.url)),
        'bridge-actions': fileURLToPath(new URL('./src/agent/bridge-actions.ts', import.meta.url)),
      },
      output: {
        entryFileNames: (chunk) => {
          if (chunk.name === 'site-actions') return 'site-actions.js'
          if (chunk.name === 'bridge-actions') return 'bridge/bridge-actions.js'
          return 'assets/[name]-[hash].js'
        },
        chunkFileNames: 'assets/chunk-[hash].js',
      },
    },
  },
})

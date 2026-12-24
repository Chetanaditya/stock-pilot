import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const entry = (path:string) => fileURLToPath(new URL(path,import.meta.url))
export default defineConfig({
  plugins:[react()],
  build:{rollupOptions:{
    preserveEntrySignatures:'strict',
    input:{main:entry('./index.html'),'site-actions':entry('./src/agent/site-actions.ts')},
    output:{entryFileNames:chunk=>chunk.name==='site-actions' ? 'site-actions.js' : 'assets/[name]-[hash].js'},
  }},
})

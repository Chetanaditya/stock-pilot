import { copyFile, access } from 'node:fs/promises'
import { existsSync } from 'node:fs'

for (const path of ['index.html','site-actions.js','site.js','runtime/index.js','_headers'])
  await access('dist/'+path)
if (existsSync('dist/bridge/bridge-actions.js')) throw Error('A closed bridge must have no action module')
for (const file of ['agent-manifest.json','links.json','supplyhub_assistant.hocon'])
  await copyFile('agent-src/'+file,'dist/'+file)
console.log('SupplyHub assembly complete. No shared actions.')

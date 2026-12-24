import assert from 'node:assert/strict'
import { readdirSync,readFileSync } from 'node:fs'
import { join } from 'node:path'

function compare(source,target) {
  const list = dir => readdirSync(dir,{recursive:true,withFileTypes:true})
    .filter(entry=>entry.isFile()).map(entry=>join(entry.parentPath,entry.name).slice(join(dir).length+1)).sort()
  const files = list(source)
  assert.deepEqual(list(target),files)
  for (const name of files) assert.ok(readFileSync(join(source,name)).equals(readFileSync(join(target,name))),name)
  console.log(target,files.length,'files byte-identical')
}
for (const folder of ['public','dist']) {
  compare('../../.opencode/skills/agentify-website/runtime',folder+'/runtime')
  compare('../supplyhub/public/images',folder+'/images')
}
compare('../supplyhub/domain-tests','domain-tests')

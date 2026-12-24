import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { ActionRegistry } from '../dist/runtime/actions.js'
import { AgentNetwork, validateNetwork } from '../dist/runtime/kernel.js'
import { runAgent, websiteToolRefusal } from '../dist/runtime/runner.js'
import { TraceBus } from '../dist/runtime/trace.js'
import { AssistantMount } from '../dist/site.js'
import { registerActions, reviewActions } from '../dist/site-actions.js'
import { ScriptedModel } from './scripted_model.mjs'
import { StubDocument } from './stub_document.mjs'

const load = file=>JSON.parse(readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'))
const manifest = load('agent-manifest.json')
const base = 'https://supplyhub.example'
const id = 'supplyhub_assistant'
const network = new AgentNetwork(load(id+'.network.json'),id)
const actions = new ActionRegistry()
const refs = {}
registerActions({register(def){ refs[def.name]=actions.register({base,network:id},def) }})
const sku = 'SH-PP-001'
const line = (quantityPacks,code=sku)=>({sku:code,quantityPacks})
const plan = (name,args={})=>actions.prepare({kind:'action',action:refs[name],arguments:args})
const read = async(name,args)=>{
  const prepared = plan(name,args)
  assert.equal(prepared[0].entry.effect,'read')
  const [receipt] = await actions.execute(prepared,async()=>true,'test')
  assert.equal(receipt.status,'succeeded',receipt.error)
  assert.equal(receipt.result.ok,true,receipt.result.reason)
  return receipt.result.data
}
const quote = ()=>read('get_quotation')
const review = decision=>items=>reviewActions(items,base,async details=>{
  assert.match(details.sentence,/exclude GST/)
  assert.ok(details.details['Total excl. GST'])
  return decision
})
const write = async(name,args,confirm=review(true))=>{
  const receipts = await actions.execute(plan(name,args),confirm,'write')
  if (!receipts) return null
  assert.equal(receipts[0].status,'succeeded',receipts[0].error)
  return receipts[0].result
}

test('one validated network, exact action inventory, BYOK and no public actions',()=>{
  assert.deepEqual(validateNetwork(network).errors,[])
  assert.equal(network.findFrontMan(),id)
  assert.equal(manifest.brand,'SupplyHub Assistant')
  assert.equal(manifest.deployment.direct_byok,true)
  assert.equal(manifest.llm_router.mock,false)
  assert.deepEqual(manifest.allowed_peers,[])
  assert.equal(manifest.peer_policy.mode,'closed')
  assert.deepEqual(manifest.linking.imports,[])
  assert.deepEqual(load('links.json').networks,{[id]:{}})
  assert.deepEqual(load('bridge/agent-manifest.json').actions,{version:1})
  assert.ok(!existsSync(new URL('../dist/bridge/bridge-actions.js',import.meta.url)))
  assert.equal(actions.entries.size,14)
  assert.deepEqual(Object.keys(refs).sort(),manifest.actions.agentTools.slice().sort())
  assert.equal(manifest.actions.hostPage,undefined)
  assert.equal(manifest.actions.pages,undefined)
  for(const entry of actions.entries.values()) {
    assert.deepEqual(entry.callerOrigins,[])
    assert.equal(entry.availability,'local-only')
    assert.ok(websiteToolRefusal({manifest,isTop:false},entry))
    assert.equal(entry.inputSchema.additionalProperties,false)
    if(entry.effect==='irreversible') assert.ok(websiteToolRefusal({manifest,isTop:true},entry))
  }
  assert.equal([...actions.entries.values()].filter(e=>e.effect==='irreversible').length,5)
})

test('no mutation can start with a guessed revision before quotation read',async()=>{
  await assert.rejects(write('add_to_quote',{...line(1),expectedRevision:0}),/Read the current/)
})
test('catalogue facets, availability, filters, pagination and SKU terms',async()=>{
  const search = await read('search_products',{category:'PP',query:'A4',filters:{gsm:'75'},limit:1,maxPackPaise:30000})
  assert.equal(search.products[0].sku,sku)
  assert.equal(search.totalMatches,1)
  assert.equal((await read('search_products',{availability:'stock'})).totalMatches,40)
  assert.equal((await read('search_products',{offset:47})).returnedCount,1)
  const product = await read('get_product_details',{sku})
  assert.equal(product.packPaise,28500)
  assert.deepEqual(product.tiers.map(t=>t.packs),[1,5,15,30])
})
test('replenishment, conversions and discontinuous pricing',async()=>{
  const stock = await read('check_availability',line(3,'SH-ST-007'))
  assert.equal(stock.replenishmentDays,null)
  assert.equal(stock.shortfallPacks,1)
  const converted = await read('convert_quantities',{sku,from:'unit',count:6050})
  assert.deepEqual([converted.packs,converted.cases,converted.loosePacks,converted.surplusUnits],[13,2,3,450])
  assert.equal((await read('calculate_bulk_pricing',line(29))).netPaise,743850)
  assert.equal((await read('calculate_bulk_pricing',line(30))).netPaise,726750)
})
test('consumption uses storefront monthly semantics and retains excessive demand',async()=>{
  const result = await read('estimate_consumption',{sku,count:50})
  assert.deepEqual([result.bufferedUnits,result.packs,result.netPaise],[6050,13,351975])
  assert.equal((await read('estimate_consumption',{sku:'SH-PA-002',count:100,months:3,safetyPercent:0})).packs,2)
  assert.equal((await read('estimate_consumption',{sku,count:10000})).packs,2420)
})
test('explicit quotations and delivery leave the local draft untouched',async()=>{
  const before = await quote()
  const mixed = await read('calculate_quotation',{lines:[line(15),line(20,'SH-ST-001'),line(10,'SH-PA-001'),line(10,'SH-HK-006')],zoneId:'regional'})
  assert.equal(mixed.totalPaise,1163750)
  assert.deepEqual(mixed.delivery.businessDays,[7,9])
  assert.equal((await read('calculate_quotation',{lines:[line(2)]})).totalPaise,null)
  const delivery = await read('estimate_delivery',{lines:[line(3,'SH-ST-007')],zoneId:'local'})
  assert.equal(delivery.businessDays,null)
  assert.equal(delivery.fullFulfilmentKnown,false)
  assert.deepEqual(await quote(),before)
})
test('schema and domain reject illegal quantities, excess keys, private fields and unknown products',async()=>{
  for(const count of [0,-1,1.5,'1e2',1000]) assert.throws(()=>plan('add_to_quote',{...line(count),expectedRevision:0}))
  assert.throws(()=>plan('get_quotation',{email:'private@example.org'}))
  assert.throws(()=>plan('calculate_quotation',{lines:[{...line(1),phone:'private'}]}))
  assert.throws(()=>plan('set_delivery_zone',{zoneId:'invalid',expectedRevision:0}))
  for(const [name,args] of [['get_product_details',{sku:'unknown'}],['calculate_quotation',{lines:[line(999),line(1)]}],
    ['search_products',{category:'PP',filters:{colour:'Red'}}],['estimate_consumption',{sku:'SH-PA-002',count:4,days:5}]]){
    const [receipt]=await actions.execute(plan(name,args),async()=>true,'bad')
    assert.equal(receipt.result.ok,false)
  }
})
test('scripted front agent sees 14 tools with confirmation and only reads without it',async()=>{
  for(const confirmWebsiteActions of [undefined,review(false)]) {
    const model = new ScriptedModel([{tool:'website_get_quotation',arguments:{}},{text:'Reviewed'}])
    const ctx = {network,manifest,actions,baseOrigin:base,displayOrigin:new URL(base).host,
      trace:new TraceBus(),isTop:true,frontMan:id,history:[],llm:model,confirmWebsiteActions}
    await runAgent(ctx,id,'Read my quotation',null,[])
    assert.equal(model.toolNames(0).filter(n=>n.startsWith('website_')).length,confirmWebsiteActions?14:9)
    assert.equal(model.toolResults(1)[0].result.ok,true)
  }
})
test('foreign origins, bundled actions and estimate mismatches fail before prompting',async()=>{
  const {revision:expectedRevision}=await quote()
  const args = {...line(1),expectedRevision}
  const item = {action:'add_to_quote',arguments:args,origin:base}
  await assert.rejects(review(true)([item,item]),/single local/)
  await assert.rejects(review(true)([{...item,origin:'https://other.example'}]),/single local/)
  await assert.rejects(write('add_consumption_recommendation',{sku,count:50,expectedPacks:14,expectedRevision}),/Recalculate/)
  await assert.rejects(write('remove_quote_line',{sku,expectedRevision}),/existing line/)
})
test('approval cannot be reused for different arguments or replayed',async()=>{
  const {revision:expectedRevision}=await quote()
  const args = {...line(1),expectedRevision}
  await review(true)([{action:'add_to_quote',origin:base,arguments:args}])
  const bypass = async()=>true
  assert.equal((await write('add_to_quote',{...args,quantityPacks:2},bypass)).code,'CONFIRMATION_REQUIRED')
  assert.equal((await write('add_to_quote',args,bypass)).ok,false)
  assert.equal((await quote()).revision,expectedRevision)
})
test('real site dialog escape cancels without mutation',async()=>{
  globalThis.document = new StubDocument(null,new Set(),base+'/')
  try {
    const before = await quote()
    const pending = write('add_to_quote',{...line(2),expectedRevision:before.revision},AssistantMount.review)
    const dialog = document.body.children.at(-1)
    assert.ok(dialog.open)
    dialog.pressEscape()
    assert.equal(await pending,null)
    assert.deepEqual(await quote(),before)
  } finally {delete globalThis.document}
})

for(const [name,args,packs] of [
  ['add_to_quote',line(2),2],
  ['add_consumption_recommendation',{sku,count:50,expectedPacks:13},15],
  ['set_quote_quantity',line(13),13],
  ['set_delivery_zone',{zoneId:'local'},13],
  ['remove_quote_line',{sku},0],
]) test(name+' requires review, cancellation preserves state, approval changes exactly once',async()=>{
  const before = await quote()
  const input = {...args,expectedRevision:before.revision}
  assert.equal((await write(name,input,async()=>true)).code,'CONFIRMATION_REQUIRED')
  globalThis.document = new StubDocument(null,new Set(),base+'/')
  try {
    const cancelled = write(name,input,AssistantMount.review)
    const dialog = document.body.children.at(-1)
    assert.ok(dialog.open)
    dialog.close('decline')
    assert.equal(await cancelled,null)
  } finally {delete globalThis.document}
  assert.deepEqual(await quote(),before)
  globalThis.document = new StubDocument(null,new Set(),base+'/')
  let result
  try {
    const pending = write(name,input,AssistantMount.review)
    const dialog = document.body.children.at(-1)
    assert.ok(dialog.open)
    assert.equal((await quote()).revision,before.revision)
    dialog.close('confirm')
    result = await pending
  } finally {delete globalThis.document}
  assert.equal(result.ok,true)
  const after = await quote()
  assert.equal(after.revision,before.revision+1)
  assert.equal(after.lines[0]?.quantityPacks ?? 0,packs)
  if(name==='set_delivery_zone') assert.equal(after.totalPaise,366975)
  if(name==='add_consumption_recommendation') assert.equal(after.subtotalPaise,384750)
  assert.doesNotMatch(JSON.stringify(result),/email|phone|notes|organization|apiKey|byok/i)
  await assert.rejects(write(name,input),/Read the current/)
})

test('scripted model dispatches separate read and confirmed addition through the real runner',async()=>{
  const before = await quote()
  const llm = new ScriptedModel([
    {tool:'website_get_quotation',arguments:{}},
    {tool:'website_add_to_quote',arguments:{...line(999),expectedRevision:before.revision}},
    {text:'Draft updated.'},
  ])
  let reviews = 0
  const ctx = {network,manifest,actions,baseOrigin:base,displayOrigin:new URL(base).host,
    trace:new TraceBus(),isTop:true,frontMan:id,history:[],llm,
    confirmWebsiteActions:items=>{reviews++;return review(true)(items)}}
  await runAgent(ctx,id,'Add these packs',null,[])
  assert.equal(reviews,1)
  assert.equal(llm.toolResults(2).at(-1).result.changed,true)
  const after = await quote()
  assert.equal(after.lines[0].quantityPacks,999)
  await assert.rejects(write('add_to_quote',{...line(1),expectedRevision:after.revision}),/999/)
  assert.deepEqual(await quote(),after)
})

test('one shared service module, preserved storefront entry and no credential-bearing configuration',()=>{
  const file = path=>readFileSync(new URL('../dist/'+path,import.meta.url),'utf8')
  const html = file('index.html')
  const shared = html.match(/rel="modulepreload"[^>]*href="\/assets\/([^"]+)"/)[1]
  const main = file(html.match(/src="\/(assets\/main-[^"]+\.js)"/)[1])
  assert.ok(main.includes(shared) && file('site-actions.js').includes(shared))
  assert.ok(main.includes('Ask SupplyHub') && main.includes('#assistant'))
  assert.ok(html.includes('id="assistant"') && html.includes('id="agent-app"'))
  assert.deepEqual(Object.keys(manifest.llm_router).sort(),['base_url','byok_router','mock'])
  assert.match(file('_headers'),/connect-src 'none'/)
  assert.ok(load('.well-known/nsdeploy.json'))
  assert.ok(load('.well-known/nsdeploy-agent.json'))
})

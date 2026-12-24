import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createService } from '../src/domain/service.ts'
import { categories } from '../src/domain/types.ts'
import { discountPaise } from '../src/domain/pricing.ts'
import { line, paper, value } from './helpers.ts'

const s = createService()
const items = s.search()
test('catalogue identity, categories and stock fixtures',()=>{
  assert.equal(items.length,48)
  assert.equal(new Set(items.map(p=>p.sku)).size,48)
  assert.equal(Object.keys(categories).length,6)
  for (const p of items) {
    assert.match(p.sku,new RegExp('^SH-'+p.category+'-00[1-8]$'))
    assert.equal(items.filter(q=>q.category===p.category).length,8)
    assert.ok(Object.isFrozen(p) && Object.isFrozen(p.specs) && Object.isFrozen(p.profile))
    assert.ok(Object.values(p.specs).every(Boolean))
    for (const n of [p.packPaise,p.unitsPerPack,p.packsPerCase]) assert.ok(Number.isSafeInteger(n) && n>0)
  }
  assert.deepEqual([items.filter(p=>p.availablePacks>4).length,
    items.filter(p=>p.availablePacks>0 && p.availablePacks<=4).length,
    items.filter(p=>!p.availablePacks && p.replenishmentDays).length,
    items.filter(p=>!p.availablePacks && !p.replenishmentDays).length],[30,10,6,2])
  const cloth = value(s.details('SH-HK-008'))
  assert.deepEqual([cloth.name,cloth.packPaise,cloth.unitsPerPack,cloth.packsPerCase],['LintFern Cleaning Cloths',25000,10,10])
})
for (const p of items) test(p.sku+' purchase bounds, pack conversion and every discount threshold',()=>{
  const service = createService()
  assert.equal(service.add(p.sku,0,0).ok,false)
  assert.equal(service.add(p.sku,'1',0).ok,true)
  assert.equal(service.add(p.sku,998,1).ok,true)
  const state = service.getSnapshot()
  assert.equal(service.add(p.sku,1,2).ok,false)
  assert.equal(service.update(p.sku,1000,2).ok,false)
  assert.equal(service.getSnapshot(),state)
  const c = p.packsPerCase
  assert.equal(value(s.convert(p.sku,2,'case')).units,2*c*p.unitsPerPack)
  assert.equal(value(s.convert(p.sku,p.unitsPerPack+1,'unit')).packs,2)
  assert.equal(value(s.convert(p.sku,c+1,'pack')).loosePacks,1)
  for (const [n,bps] of [[c-1,0],[c,500],[3*c-1,500],[3*c,1000],[6*c-1,1000],[6*c,1500]] as const) {
    const result = value(s.calculateLinePrice(p.sku,n))
    assert.equal(result.discountBps,bps)
    assert.equal(result.netPaise,p.packPaise*n*(10000-bps)/10000)
  }
})
test('facets, category filters, search tokens, stock and deterministic order',()=>{
  assert.deepEqual(s.facets('PP').gsm,['70','75','80','90'])
  assert.equal(s.search({category:'PP',filters:{gsm:'75',size:'A4'}}).length,2)
  assert.equal(s.search({query:'a4   printpure 75'})[0]?.sku,paper)
  assert.equal(s.search({query:'sh-hk-008'}).length,1)
  assert.equal(s.search({category:'PA',filters:{gsm:'75'}}).length,0)
  assert.equal(s.search({inStock:true}).length,40)
  assert.equal(s.search({sort:'priceAsc'})[0]?.packPaise,7200)
  assert.equal(s.search({sort:'priceDesc'})[0]?.packPaise,110000)
  assert.equal(s.search({sort:'stock'})[0]?.availablePacks,80)
  assert.equal(s.search({sort:'name'})[0]?.sku,'SH-FO-001')
})
test('half-up once, unsafe values refused',()=>{
  assert.equal(value(discountPaise(9,500)),0)
  assert.equal(value(discountPaise(10,500)),1)
  assert.equal(value(discountPaise(30,500)),2)
  assert.equal(discountPaise(Number.MAX_SAFE_INTEGER,500).ok,false)
  assert.equal(discountPaise(-1,100).ok,false)
})
test('example A: 50 employees, monthly A4 demand with safety stock',()=>{
  const plan = value(s.estimateConsumption(paper,{count:50}))
  assert.deepEqual(plan.baseDemand,{numerator:5500,denominator:1})
  assert.deepEqual([plan.bufferedUnits,plan.packs,plan.cases,plan.loosePacks,plan.surplusUnits],[6050,13,2,3,450])
  const q = value(s.calculateQuotation([line(paper,13)],'local'))
  assert.deepEqual([q.grossPaise,q.discountPaise,q.subtotalPaise,q.delivery.feePaise,q.totalPaise],
    [370500,18525,351975,15000,366975])
  assert.equal(plan.netPaise,351975)
})
test('example B: whole-line discounts including the price drop at 30',()=>{
  assert.deepEqual([4,5,14,15,29,30].map(n=>value(s.calculateLinePrice(paper,n)).netPaise),
    [114000,135375,379050,384750,743850,726750])
  assert.equal(value(s.calculateLinePrice(paper,13)).packsToNextTier,2)
  assert.equal(value(s.calculateLinePrice(paper,30)).packsToNextTier,null)
})
test('example C: mixed regional quotation and concurrent fulfilment',()=>{
  const q = value(s.calculateQuotation([line(paper,15),line('SH-ST-001',20),
    line('SH-PA-001',10),line('SH-HK-006',10)],'regional'))
  assert.deepEqual(q.lines.map(l=>l.netPaise),[384750,171000,304000,304000])
  assert.deepEqual([q.grossPaise,q.discountPaise,q.subtotalPaise,q.delivery.feePaise,q.totalPaise],
    [1247500,83750,1163750,0,1163750])
  assert.deepEqual(q.delivery.businessDays,[7,9])
  assert.equal(q.gstIncluded,false)
  assert.equal(q.currency,'INR')
})
test('delivery uses discounted subtotal in every zone',()=>{
  for (const [zone,count,fee] of [['local',18,15000],['regional',36,35000],['national',53,65000]] as const) {
    const below = value(s.calculateQuotation([line(paper,count)],zone))
    assert.equal(below.delivery.feePaise,fee)
    assert.equal(value(s.calculateQuotation([line(paper,count+10)],zone)).delivery.feePaise,0)
  }
  assert.equal(value(s.calculateQuotation([])).totalPaise,0)
  assert.equal(value(s.calculateQuotation([line(paper,1)])).totalPaise,null)
  assert.equal(s.calculateQuotation([],'constructor').ok,false)
})
test('stock covers full, partial, unknown and backordered requests without reservations',()=>{
  assert.equal(value(s.checkAvailability(paper,42)).status,'IN_STOCK')
  const partial = value(s.checkAvailability('SH-HK-006',20))
  assert.deepEqual([partial.status,partial.immediatePacks,partial.shortfallPacks,partial.replenishmentDays],
    ['PARTIAL_STOCK',4,16,4])
  assert.equal(value(s.checkAvailability('SH-PA-008',5)).status,'BACKORDER')
  assert.equal(value(s.checkAvailability('SH-FO-007',1)).status,'UNAVAILABLE')
  for (const sku of ['SH-ST-007','SH-FO-007']) {
    const q = value(s.calculateQuotation([line(sku,3),line(paper,50)],'regional'))
    assert.equal(q.delivery.businessDays,null)
    assert.equal(q.delivery.status,'UNKNOWN_REPLENISHMENT')
  }
  const q = value(s.calculateQuotation([line(paper,50),line('SH-HK-006',20)],'regional'))
  assert.deepEqual(q.delivery.businessDays,[8,10])
  assert.equal(value(s.checkAvailability(paper,42)).availablePacks,42)
})
test('duplicate lines pool only identical SKUs',()=>{
  const quote = value(s.calculateQuotation([line(paper,3),line('SH-PP-002',3),line(paper,2)]))
  assert.deepEqual(quote.lines.map(l=>l.discountBps),[500,0])
  assert.equal(s.calculateQuotation([line(paper,999),line(paper,1)]).ok,false)
  assert.equal(s.calculateQuotation([line('missing',1)]).ok,false)
  assert.equal(s.convert(paper,1.5,'case').ok,false)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { count, deliveryTime, packSizeLabel } from '../src/counts.ts'
import { savingsPreview, contents, shop } from '../src/shop.ts'
import { stockMessage } from '../src/workflows.ts'
import { quantityField } from '../src/domain/quantityField.ts'
import { draft } from '../src/domain/storage.ts'

const product = shop.details('SH-ST-001').data
const {sku} = product
function field(text,committed=0,revision=1) {
  const quote = draft(1,null,committed ? [{sku,quantityPacks:committed}] : [])
  return quantityField(quote,sku,'add',{text,revision})
}

test('assistant uses a native focusable fragment without input redirection',()=>{
  const read = path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
  const app = read('src/App.tsx')
  assert.match(app,/<a className="ask" href="#assistant">/)
  assert.doesNotMatch(app,/#ns-input/)
  assert.match(read('dist/index.html'),/<section[^>]*id="assistant"[^>]*tabindex="-1"[^>]*aria-labelledby="assistant-heading"/)
  assert.match(read('dist/site.js'),/#ns-input.*focus/)
})

test('invalid, stale and over-limit fields cannot advertise discounts',()=>{
  for (const committed of [0,1,20]) {
    for (const text of ['', '0','-1','2.5','abc','1000']) {
      const invalid = field(text,committed)
      assert.ok(invalid.error)
      assert.equal(savingsPreview(product,invalid.projectedPacks),null)
    }
  }
  for (const invalid of [field('1',0,0),field('2',998),field('1',999)]) {
    assert.ok(invalid.error)
    assert.equal(savingsPreview(product,invalid.projectedPacks),null)
  }
  assert.equal(field('2',998).error,'Only 1 more pack can be added.')
  assert.equal(field('3',997).error,'Only 2 more packs can be added.')
})

test('valid edits immediately use cumulative packs and the correct commercial tier',()=>{
  for (const [total,percent] of [[1,0],[19,0],[20,5],[21,5],[59,5],[60,10],[61,10],[119,10],[120,15],[121,15]]) {
    const projected = field('1',total-1).projectedPacks
    assert.equal(projected,total)
    const preview = savingsPreview(product,projected)
    if (percent) {
      assert.ok(preview.startsWith(percent+'% off'))
      assert.ok(preview.endsWith('for '+total+' packs'))
    } else assert.equal(preview,'Save 5% from 20 packs')
  }
  assert.equal(shop.tiers(product)[0].discountBps,0)
})

test('count labels, stock, pack sizes and filters preserve units and raw catalogue values',()=>{
  for (const noun of ['pack','loose pack','full case','product line','month','workday']) {
    for (const n of [0,1,2]) assert.equal(count(n,noun),n+' '+noun+(n===1?'':'s'))
  }
  for (const unit of ['ml','g','m']) assert.equal(count(500,unit),'500 '+unit)
  assert.equal(count(2,'box'),'2 boxes')
  assert.equal(deliveryTime([1,1]),'1 business day')
  assert.equal(deliveryTime([1,3]),'1–3 business days')
  assert.equal(stockMessage(shop.checkAvailability(sku,1).data),'1 pack available now.')
  assert.equal(contents(product),'10 pens')
  const raw = product.specs.packSize
  assert.equal(packSizeLabel(raw),'10 pens')
  assert.equal(raw,'10 pen')
  assert.ok(shop.search({category:'ST',filters:{packSize:raw}}).some(p=>p.sku===sku))
})

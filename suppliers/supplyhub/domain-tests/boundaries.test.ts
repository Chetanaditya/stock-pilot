import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createService } from '../src/domain/service.ts'
import { line,paper,value } from './helpers.ts'

for (const [zone,pens,sku,count,target] of [
  ['local',50,'SH-ST-005',5,500000],
  ['regional',100,'SH-FO-002',4,1000000],
  ['national',8,'SH-ST-007',80,1500000],
] as const) test(zone+' free delivery is inclusive at the exact discounted threshold',()=>{
  const s = createService()
  const q = value(s.calculateQuotation([line('SH-ST-001',pens),line(sku,count)],zone))
  assert.equal(q.subtotalPaise,target)
  assert.equal(q.delivery.feePaise,0)
  const below = value(s.calculateQuotation([line('SH-ST-001',pens-1),line(sku,count)],zone))
  assert.ok(below.subtotalPaise < target && below.delivery.feePaise)
})
test('idle field follows shared changes, active input keeps text but cannot apply stale quantities',()=>{
  const s = createService()
  value(s.add(paper,5,0))
  const edit = {text:'17',revision:1}
  assert.equal(value(s.quantityField(paper,'edit',edit)).projectedPacks,17)
  value(s.update(paper,9,1))
  const stale = value(s.quantityField(paper,'edit',edit))
  assert.equal(stale.projectedPacks,null)
  assert.equal(stale.conflict,true)
  assert.equal(stale.text,'17')
  assert.equal(value(s.quantityField(paper,'edit')).text,'9')
  value(s.remove(paper,2))
  assert.ok(value(s.quantityField(paper,'edit')).error)
})
test('invalid inline input, cumulative limit and maximum feedback exclude price previews',()=>{
  const s = createService()
  value(s.add(paper,998,0))
  for (const text of ['2','1.5','','0']) {
    const field = value(s.quantityField(paper,'add',{text,revision:1}))
    assert.ok(field.error)
    assert.equal(field.projectedPacks,null)
  }
  assert.equal(value(s.quantityField(paper,'add')).projectedPacks,999)
  value(s.add(paper,1,1))
  const full = value(s.quantityField(paper,'add'))
  assert.ok(full.atLimit && full.error)
  assert.equal(full.projectedPacks,null)
  assert.equal(value(s.quantityField(paper,'edit')).error,null)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createService } from '../src/domain/service.ts'
import { memoryStorage } from '../src/domain/storage.ts'
import { focusAfterRemoval,parseWhole,stockMessage } from '../src/workflows.ts'
import { line,paper,value } from './helpers.ts'

test('planner accepts zero stock but never coerces empty, decimal or exponential text',()=>{
  assert.equal(parseWhole('0'),0)
  assert.equal(parseWhole('12'),12)
  for (const invalid of ['',' ','-1','+2','02','2.5','1e2','20 ','9007199254740992'])
    assert.ok(Number.isNaN(parseWhole(invalid)))
})

test('monthly activity mode multiplies servings, shipment rates and direct demand across months',()=>{
  const s = createService()
  const plan = {count:20,monthlyActivity:true,months:12,safetyPercent:0}
  assert.equal(value(s.estimateConsumption('SH-PA-002',plan)).netUnits,480)
  assert.equal(value(s.estimateConsumption('SH-PM-004',plan)).netUnits,5)
  assert.equal(value(s.estimateConsumption('SH-FO-001',plan)).netUnits,240)
  assert.equal(s.estimateConsumption('SH-FO-001',{...plan,months:13}).ok,false)
  assert.equal(value(s.estimateConsumption(paper,plan)).netUnits,26400)
})

test('planner does not mutate and an existing line changes the discount on explicit addition',()=>{
  const s = createService()
  value(s.add(paper,2,0))
  const plan = value(s.estimateConsumption(paper,{count:50}))
  assert.equal(plan.netPaise,351975)
  assert.equal(s.getSnapshot().revision,1)
  const projected = value(s.quantityField(paper,'add',{text:String(plan.packs),revision:1}))
  assert.equal(projected.projectedPacks,15)
  value(s.add(paper,plan.packs,1))
  assert.equal(value(s.getQuotation()).subtotalPaise,384750)
  assert.equal(s.add(paper,plan.packs,1).ok,false)
})

test('cumulative overflow is refused despite a valid recommendation',()=>{
  const s = createService()
  value(s.add(paper,990,0))
  const plan = value(s.estimateConsumption(paper,{count:50}))
  const projected = value(s.quantityField(paper,'add',{text:String(plan.packs),revision:1}))
  assert.ok(projected.error)
  assert.equal(projected.projectedPacks,null)
  assert.equal(s.add(paper,plan.packs,1).ok,false)
  assert.equal(s.getSnapshot().revision,1)
})

test('changing the zone prevents stale quantity edits and persists the valid draft',()=>{
  const store = memoryStorage()
  const s = createService(store)
  value(s.add(paper,13,0))
  const edit = {text:'15',revision:1}
  assert.equal(value(s.getQuotation()).totalPaise,null)
  value(s.setDeliveryZone('local',1))
  assert.equal(value(s.quantityField(paper,'edit',edit)).conflict,true)
  assert.equal(s.update(paper,15,1).ok,false)
  const restored = createService(store)
  assert.equal(restored.getSnapshot().revision,2)
  assert.equal(value(restored.getQuotation()).totalPaise,366975)
  value(restored.setDeliveryZone(null,2))
  assert.equal(value(restored.getQuotation()).totalPaise,null)
})

test('removal focus chooses next, previous, then empty-state heading',()=>{
  const lines = [line('a',2),line('b',1),line('c',3)]
  assert.equal(focusAfterRemoval(lines,'a'),'b')
  assert.equal(focusAfterRemoval(lines,'c'),'b')
  assert.equal(focusAfterRemoval([line('a',1)],'a'),undefined)
})

test('stock feedback exposes partial quantities and avoids promises on unknown restock',()=>{
  const s = createService()
  assert.match(stockMessage(value(s.checkAvailability('SH-HK-006',10))),/4 available now · 6 short.*4 business days/)
  assert.match(stockMessage(value(s.checkAvailability('SH-ST-007',3))),/2 available now · 1 short.*unknown/)
  assert.match(stockMessage(value(s.checkAvailability(paper,13))),/All 13 packs available/)
})

test('inline enquiry failures align with the service and leave stored data unchanged',()=>{
  const store = memoryStorage()
  const s = createService(store)
  value(s.add(paper,1,0))
  value(s.setDeliveryZone('local',1))
  const saved = store.read()
  const fields = {name:' ',organization:'',email:'invalid',phone:'bad',notes:'x'.repeat(2001)}
  assert.deepEqual(Object.keys(s.enquiryErrors(fields)),Object.keys(fields))
  assert.equal(s.validateEnquiry(fields).ok,false)
  const valid = {name:'Demo',organization:'Example',email:'office@example.org'}
  assert.deepEqual(s.enquiryErrors(valid),{})
  assert.equal(value(s.validateEnquiry(valid)).transmitted,false)
  assert.equal(store.read(),saved)
})

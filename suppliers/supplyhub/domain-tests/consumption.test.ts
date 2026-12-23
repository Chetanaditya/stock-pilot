import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createService } from '../src/domain/service.ts'
import { paper,value } from './helpers.ts'

const s = createService()
test('editable daily assumptions, inventory subtraction and exact pack boundaries',()=>{
  const plan = {count:25,days:20,months:2,units:2,safetyPercent:25,existingUnits:500}
  const result = value(s.estimateConsumption(paper,plan))
  assert.deepEqual([result.bufferedUnits,result.netUnits,result.packs,result.surplusUnits],[2500,2000,4,0])
  assert.equal(value(s.estimateConsumption(paper,{...plan,existingUnits:499})).packs,5)
  const covered = value(s.estimateConsumption(paper,{...plan,existingUnits:3000}))
  assert.deepEqual([covered.packs,covered.netPaise,covered.stock],[0,0,null])
})
test('rates stay rational until safety stock is included',()=>{
  const tape = value(s.estimateConsumption('SH-PM-004',{count:40}))
  assert.deepEqual(tape.baseDemand,{numerator:40,denominator:50})
  assert.equal(tape.bufferedUnits,1)
  assert.equal(tape.surplusUnits,5)
})
test('employee, bin, serving, direct and shipment bases use their own units',()=>{
  for (const [sku,count,units] of [['SH-ST-001',15,15],['SH-HK-006',4,88],
    ['SH-PA-002',150,300],['SH-FO-001',5,5],['SH-PM-001',35,35],['SH-HK-003',10,1100]] as const) {
    const result = value(s.estimateConsumption(sku,{count,safetyPercent:0}))
    assert.equal(result.netUnits,units)
    assert.equal(result.stock?.source,'DEMO_SNAPSHOT')
  }
})
test('above-limit demand is retained without price or mutation',()=>{
  const before = s.getSnapshot()
  const plan = value(s.estimateConsumption(paper,{count:10000}))
  assert.equal(plan.packs,2420)
  assert.equal(plan.requiresBulkEnquiry,true)
  assert.equal(plan.netPaise,null)
  assert.equal(plan.stock?.shortfallPacks,2378)
  assert.equal(s.getSnapshot(),before)
})
test('invalid assumptions refused without coercion',()=>{
  for (const invalid of [{count:0},{months:13},{months:0},{days:32},{per:0},{units:0.5},
    {safetyPercent:101},{existingUnits:-1},{count:Infinity}])
    assert.equal(s.estimateConsumption(paper,{count:5,...invalid}).ok,false)
  assert.equal(s.estimateConsumption('SH-PM-001',{count:2,months:2}).ok,false)
})

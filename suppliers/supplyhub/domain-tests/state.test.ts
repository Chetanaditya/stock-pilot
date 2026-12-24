import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createService } from '../src/domain/service.ts'
import { browserStorage, key, memoryStorage } from '../src/domain/storage.ts'
import { line, paper, value } from './helpers.ts'

test('strict quantity text and numeric inputs never mutate on refusal',()=>{
  const s = createService()
  value(s.add(paper,5,0))
  const before = s.getSnapshot()
  for (const invalid of [0,-1,2.5,NaN,Infinity,'0','-3','2.5','1e3','1e2','+5','12abc',
    '', '1000','003',' 5','5 ','5\n',true,[],{},null,undefined]) {
    for (const operation of [s.add,s.update]) {
      const result = operation(paper,invalid,1)
      assert.equal(result.ok,false,String(invalid))
      assert.equal(result.changed,false)
      assert.equal(s.getSnapshot(),before)
    }
  }
  assert.equal(s.remove('missing',1).ok,false)
  assert.equal(s.update('missing',1,1).ok,false)
  assert.equal(s.add('missing',1,1).ok,false)
  assert.equal(s.setDeliveryZone('invalid',1).ok,false)
  assert.equal(s.getSnapshot(),before)
  assert.equal(value(s.remove(paper,1)).lines.length,0)
})
test('only material changes notify; snapshots and old references stay immutable',()=>{
  const s = createService()
  const initial = s.getSnapshot()
  const events:number[] = []
  const unsubscribe = s.subscribe(()=>events.push(s.getSnapshot().revision))
  assert.equal(s.clear(0).changed,false)
  value(s.add(paper,4,0))
  const first = s.getSnapshot()
  assert.ok(Object.isFrozen(first) && Object.isFrozen(first.draft) &&
    Object.isFrozen(first.draft.lines) && Object.isFrozen(first.draft.lines[0]))
  assert.equal(s.update(paper,'4',1).changed,false)
  value(s.update(paper,5,1))
  assert.equal(value(s.getQuotation()).discountPaise,7125)
  assert.deepEqual(first.draft.lines,[line(paper,4)])
  assert.equal(initial.draft.lines.length,0)
  value(s.setDeliveryZone('regional',2))
  assert.equal(s.setDeliveryZone('regional',3).changed,false)
  unsubscribe()
  value(s.remove(paper,3))
  assert.deepEqual(events,[1,2,3])
})
test('stale calls cannot overwrite newer state',()=>{
  const s = createService()
  value(s.add(paper,1,0))
  for (const result of [s.update(paper,3,0),s.add(paper,2,0),s.clear(0),s.remove(paper,0),
    s.setDeliveryZone('local',0)]) {
    assert.ok(!result.ok && result.code==='STALE_REVISION')
    assert.equal(result.revision,1)
  }
  assert.deepEqual(s.getSnapshot().draft.lines,[line(paper,1)])
})
test('browser adapter stores only canonical references and restores clear revisions',()=>{
  const data = new Map<string,string>()
  const adapter = browserStorage({getItem:k=>data.get(k)??null,setItem:(k,v)=>{data.set(k,v)}})
  const s = createService(adapter)
  value(s.add(paper,15,0))
  value(s.setDeliveryZone('national',1))
  assert.deepEqual([...data.keys()],[key])
  assert.deepEqual(JSON.parse(data.get(key)!),{schemaVersion:1,catalogueVersion:'sh-v1',
    revision:2,zoneId:'national',lines:[line(paper,15)]})
  const next = createService(adapter)
  assert.deepEqual(next.getSnapshot(),s.getSnapshot())
  assert.equal(value(next.getQuotation()).subtotalPaise,384750)
  value(next.clear(2))
  const cleared = createService(adapter)
  assert.equal(cleared.getSnapshot().revision,3)
  assert.equal(cleared.getSnapshot().draft.zoneId,null)
  assert.equal(cleared.getSnapshot().draft.lines.length,0)
})
test('externally replaced draft blocks writes even at the same revision',()=>{
  const store = memoryStorage()
  const s = createService(store)
  value(s.add(paper,1,0))
  const replacement = JSON.stringify({...s.getSnapshot().draft,lines:[line(paper,4)]})
  store.write(replacement)
  assert.equal(s.update(paper,2,1).ok,false)
  assert.equal(s.getSnapshot().persistence,'conflict')
  assert.equal(s.clear(1).ok,false)
  assert.equal(store.read(),replacement)
})
test('unreadable and malformed drafts are preserved and isolated',()=>{
  const valid = {schemaVersion:1,catalogueVersion:'sh-v1',revision:9,zoneId:null,lines:[line(paper,2)]}
  for (const raw of ['{','null','[]',...[
    {schemaVersion:2},{catalogueVersion:'old'},{revision:-1},{revision:2.5},{zoneId:'unknown'},
    {lines:[line('bad',2)]},{lines:[line(paper,0)]},{lines:[line(paper,1),line(paper,2)]},
    {lines:[{sku:paper,quantityPacks:'1'}]},{lines:[{...line(paper,2),price:10}]},{email:'private'}
  ].map(patch=>JSON.stringify({...valid,...patch}))]) {
    const store = memoryStorage(raw)
    const s = createService(store)
    assert.equal(s.getSnapshot().persistence,'invalid')
    assert.equal(s.getSnapshot().draft.lines.length,0)
    value(s.add(paper,3,0))
    assert.equal(store.read(),raw)
  }
})
test('storage read and write exceptions allow memory-only changes',()=>{
  for (const readFails of [true,false]) {
    let writes = 0
    const s = createService({
      read(){ if (readFails) throw Error('blocked'); return null },
      write(){ writes++; throw Error('full') },
    })
    value(s.add(paper,1,0))
    value(s.add(paper,2,1))
    assert.equal(s.getSnapshot().persistence,'unavailable')
    assert.equal(s.getSnapshot().draft.lines[0]?.quantityPacks,3)
    assert.equal(writes,readFails ? 0 : 1)
  }
})
test('local enquiry checks line and zone, rejects invalid details and never stores or echoes contacts',()=>{
  const adapter = memoryStorage()
  const s = createService(adapter)
  const fields = {name:'Visitor',organization:'Office',email:'visitor@example.org',phone:'+919876543210',notes:'Private'}
  assert.equal(s.validateEnquiry(fields).ok,false)
  value(s.add(paper,1,0))
  assert.equal(s.validateEnquiry(fields).ok,false)
  value(s.setDeliveryZone('local',1))
  const before = adapter.read()
  const snapshot = s.getSnapshot()
  for (const bad of [{name:' '},{organization:''},{email:'bad'},{phone:'123'},{notes:'x'.repeat(2001)}])
    assert.equal(s.validateEnquiry({...fields,...bad}).ok,false)
  const receipt = value(s.validateEnquiry(fields))
  assert.equal(receipt.transmitted,false)
  assert.equal(receipt.orderPlaced,false)
  for (const detail of Object.values(fields)) assert.ok(!JSON.stringify(receipt).includes(detail))
  assert.equal(adapter.read(),before)
  assert.equal(s.getSnapshot(),snapshot)
})

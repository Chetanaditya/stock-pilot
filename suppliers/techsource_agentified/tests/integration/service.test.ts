import assert from 'node:assert/strict'
import test from 'node:test'
import { createTechSourceService } from '../../src/domain/service.ts'
import { createDraftStorage } from '../../src/domain/storage.ts'
import { fixture, policy } from '../fixtures/draft.ts'

test('snapshots are stable and clearing commits once before notification', () => {
  const storage = createDraftStorage()
  storage.write(fixture)
  const service = createTechSourceService(storage, policy)
  const initial = service.getSnapshot()
  assert.equal(initial, service.getSnapshot())
  assert.deepEqual(initial.draft, fixture)
  assert.ok(Object.isFrozen(initial.draft.lines[0]))
  const revisions: number[] = []
  service.subscribe(() => revisions.push(service.getSnapshot().revision))
  const unsubscribe = service.subscribe(() => assert.fail('unsubscribed'))
  unsubscribe()
  service.clearDraft()
  service.clearDraft()
  assert.deepEqual(revisions, [1])
  assert.equal(storage.read(), null)
  assert.deepEqual(service.getSnapshot().draft, { lines: [], zoneId: null })
  assert.deepEqual(initial.draft, fixture)
})

test('restoration checks policy, deduplicates and excludes unrelated data', () => {
  const line = fixture.lines[0]
  const raw = {
    zoneId: 'obsolete',
    lines: [null, {}, { sku: 'TS-TEST-002', quantity: 1 },
      ...[0, -1, 1.5, '2', 5, Infinity, NaN].map(quantity => ({ ...line, quantity })),
      { ...line, privateNote: 'omit' }, { ...line, quantity: 3 }],
  }
  const service = createTechSourceService({ read: () => raw, write() {}, clear() {} }, policy)
  assert.deepEqual(service.getSnapshot().draft, { lines: [line], zoneId: null })
})

test('reading a draft with no matching catalogue leaves storage unchanged', () => {
  const storage = createDraftStorage()
  storage.write(fixture)
  const service = createTechSourceService(storage, {
    acceptsLine: () => false, acceptsZone: () => false,
  })
  assert.deepEqual(service.getSnapshot().draft, { lines: [], zoneId: null })
  assert.deepEqual(storage.read(), fixture)
})

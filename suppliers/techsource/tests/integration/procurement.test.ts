import assert from 'node:assert/strict'
import test from 'node:test'
import { createProcurementService } from '../../src/domain/service.ts'
import { createDraftStorage } from '../../src/domain/storage.ts'
import { catalogue } from '../../src/data/catalog.ts'

const laptop = 'TS-LAP-001'
const keyboard = 'TS-PER-001'

test('rejections and no-ops preserve snapshot identity, persisted draft and notifications', () => {
  const storage = createDraftStorage()
  const s = createProcurementService(storage)
  assert.equal(s.addLine(keyboard, 995).ok, true)
  assert.equal(s.addLine(keyboard, '5').ok, true)
  const state = s.getSnapshot()
  assert.equal(state.draft.lines[0]?.quantity, 1000)
  const saved = storage.read()
  let notices = 0
  s.subscribe(() => notices++)
  for (const value of ['1e2', '0.1', '-0', 0.1, 1, 6, 1005, null, '', false]) {
    assert.equal(s.setLineQuantity(keyboard, value).ok, false)
  }
  assert.equal(s.addLine(keyboard, 5).ok, false)
  assert.equal(s.addLine(keyboard, 0).ok, false)
  assert.equal(s.setLineQuantity(laptop, 0).ok, false)
  assert.equal(s.addLine('TS-XXX-999', 1).ok, false)
  assert.equal(s.setDeliveryZone('missing').ok, false)
  assert.equal(s.setLineQuantity(keyboard, 1000).ok, true)
  assert.equal(s.getSnapshot(), state)
  assert.deepEqual(storage.read(), saved)
  assert.equal(notices, 0)
  assert.equal(s.setLineQuantity(keyboard, '0').ok, true)
  assert.equal(s.getSnapshot().draft.lines.length, 0)
  assert.equal(notices, 1)
})

test('commits synchronize snapshots, recalculation, subscribers and reload without persisting totals', () => {
  const storage = createDraftStorage()
  const s = createProcurementService(storage)
  const revisions: number[] = []
  const stop = s.subscribe(() => {
    const snapshot = s.getSnapshot()
    assert.equal(snapshot, s.getSnapshot())
    assert.deepEqual(storage.read(), snapshot.draft)
    assert.deepEqual(snapshot.quote, s.calculateQuote(snapshot.draft))
    revisions.push(snapshot.revision)
  })
  s.addLine(keyboard, '5')
  s.addLine(keyboard, 5)
  s.addLine(laptop, 1)
  s.setDeliveryZone('regional')
  s.setDeliveryZone('regional')
  assert.deepEqual(revisions, [1, 2, 3, 4])
  const { quote, draft } = s.getSnapshot()
  assert.equal(quote.listPaise, 4_945_000)
  assert.equal(quote.discountPaise, 13_900)
  assert.equal(quote.totalExGstPaise, 4_981_100)
  assert.equal(quote.deliveryDays, 4)
  assert.deepEqual(createProcurementService(storage).getSnapshot().quote, quote)
  assert.ok(Object.isFrozen(quote.lines[0]))
  stop()
  s.setLineQuantity(laptop, 0)
  assert.equal(s.getSnapshot().draft.zoneId, 'regional')
  assert.equal(draft.lines.length, 2)
  s.clearDraft()
  assert.equal(storage.read(), null)
  assert.equal(s.getSnapshot().quote.totalExGstPaise, 0)
  assert.equal(revisions.length, 4)
})

test('simulations use the slowest known lead and propagate unknown waits without mutating drafts', () => {
  const s = createProcurementService(createDraftStorage())
  const initial = s.getSnapshot()
  const lines = [{ sku: laptop, quantity: 19 }, { sku: 'TS-LAP-003', quantity: 2 }] as const
  assert.equal(s.calculateQuote({ zoneId: 'national', lines }).deliveryDays, 19)
  const unknown = s.calculateQuote({ zoneId: 'national', lines: [...lines, { sku: 'TS-LAP-007', quantity: 5 }] })
  assert.equal(unknown.deliveryDays, null)
  assert.equal(unknown.lines[2]?.availability.remaining, 1)
  assert.throws(() => s.calculateQuote({ zoneId: null, lines: [...lines, lines[0]] }))
  assert.throws(() => s.calculateQuote({ zoneId: null, lines: [{ sku: keyboard, quantity: 4 }] }))
  assert.equal(s.getSnapshot(), initial)
})

test('reload applies current SKUs, packs, maxima, prices and zone policy', () => {
  const storage = createDraftStorage()
  storage.write({ zoneId: 'retired', lines: [
    { sku: 'TS-OLD-001', quantity: 1 }, { sku: keyboard, quantity: 6 },
    { sku: laptop, quantity: 201 }, { sku: laptop, quantity: 1 }, { sku: laptop, quantity: 2 },
  ] })
  const changed = catalogue.map(p => p.sku === laptop ? { ...p, terms: { ...p.terms, unitPaise: 12345 } } : p)
  const state = createProcurementService(storage, changed).getSnapshot()
  assert.deepEqual(state.draft, { zoneId: null, lines: [{ sku: laptop, quantity: 1 }] })
  assert.equal(state.quote.subtotalPaise, 12345)
  assert.equal(state.quote.totalExGstPaise, null)
})

test('every product can be quoted at both limits and rejects one extra pack', () => {
  const s = createProcurementService(createDraftStorage())
  for (const { sku, terms } of catalogue) {
    assert.equal(s.addLine(sku, terms.minimum).ok, true)
    assert.equal(s.setLineQuantity(sku, terms.maximum).ok, true)
    assert.equal(s.addLine(sku, terms.pack).ok, false)
  }
  assert.equal(s.getSnapshot().quote.lines.length, 50)
  assert.ok(Number.isSafeInteger(s.getSnapshot().quote.subtotalPaise))
})

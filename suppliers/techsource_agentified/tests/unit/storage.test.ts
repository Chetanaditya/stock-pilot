import assert from 'node:assert/strict'
import test from 'node:test'
import { createDraftStorage, draftKey } from '../../src/domain/storage.ts'
import { fixture } from '../fixtures/draft.ts'

test('stores only permitted fields in the TechSource namespace', () => {
  const data = new Map([['other', 'untouched']])
  const storage = createDraftStorage(() => ({
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  }))
  const input = { ...fixture, email: 'private', lines: [{ ...fixture.lines[0], price: 9 }] }
  storage.write(input)
  assert.equal(draftKey, 'techsource-quote-draft-v1')
  assert.deepEqual(JSON.parse(data.get(draftKey) ?? 'null'), fixture)
  storage.clear()
  assert.deepEqual([...data], [['other', 'untouched']])
})

test('malformed JSON does not prevent startup', () => {
  const storage = createDraftStorage(() => ({
    getItem: () => '{', setItem() {}, removeItem() {},
  }))
  assert.equal(storage.read(), null)
})

test('blocked storage retains session data and allows clearing', () => {
  const storage = createDraftStorage(() => { throw new Error('denied') })
  assert.equal(storage.read(), null)
  storage.write(fixture)
  assert.deepEqual(storage.read(), fixture)
  storage.clear()
  assert.equal(storage.read(), null)
})

test('a failed write cannot reload stale data into the same session', () => {
  const storage = createDraftStorage(() => ({
    getItem: () => '{}', setItem() { throw new Error('quota') }, removeItem() {},
  }))
  storage.write(fixture)
  assert.deepEqual(storage.read(), fixture)
})

test('memory adapters are independent', () => {
  const a = createDraftStorage()
  const b = createDraftStorage()
  a.write(fixture)
  assert.equal(b.read(), null)
  assert.deepEqual(a.read(), fixture)
  assert.notEqual(a.read(), a.read())
})

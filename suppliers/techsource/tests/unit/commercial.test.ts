import assert from 'node:assert/strict'
import test from 'node:test'
import { availabilityFor } from '../../src/domain/availability.ts'
import { priceLine } from '../../src/domain/pricing.ts'
import { calculateQuote } from '../../src/domain/quotation.ts'
import { parseQuantityInput, quantityError } from '../../src/domain/validation.ts'
import { product } from '../fixtures/products.ts'

test('only unsigned decimal integers survive parsing, including explicit zero', () => {
  for (const bad of [null, undefined, true, [], {}, -0, -1, NaN, Infinity, 1.1, '', ' ', '+1', '-0',
    '1e2', '2.0', '0x10', '1 0', '1,000', '１２', '9007199254740992']) {
    assert.equal(parseQuantityInput(bad), null)
  }
  assert.equal(parseQuantityInput(' 002 '), 2)
  assert.equal(parseQuantityInput('0'), 0)
  const terms = { minimum: 10, maximum: 30, pack: 5, unitPaise: 20 }
  assert.match(quantityError(terms, 5) ?? '', /Minimum/)
  assert.match(quantityError(terms, 11) ?? '', /multiples/)
  assert.equal(quantityError(terms, 30), null)
  assert.match(quantityError(terms, 35) ?? '', /Maximum/)
})

test('tier boundaries reprice the entire SKU and round discounts once to a paise', () => {
  const p = product('TS-LAP-001')
  const cases = [[1, 0], [9, 0], [10, 200], [24, 200], [25, 400], [49, 400],
    [50, 600], [99, 600], [100, 800], [200, 800]] as const
  for (const [units, rate] of cases) assert.equal(priceLine(p, units).discountBps, rate)
  assert.deepEqual(priceLine(p, 10), {
    listPaise: 42_500_000, discountBps: 200, discountPaise: 850_000, netPaise: 41_650_000,
  })
  const cheap = { ...p, terms: { ...p.terms, unitPaise: 101 } }
  assert.equal(priceLine(cheap, 12).discountPaise, 24)
  assert.equal(priceLine(cheap, 13).discountPaise, 26)
  assert.equal(priceLine(cheap, 24).discountPaise, 48)
  assert.equal(priceLine({ ...cheap, terms: { ...cheap.terms, unitPaise: 103 } }, 10).discountPaise, 21)
  assert.throws(() => priceLine(p, 201))
  assert.throws(() => priceLine(product('TS-PER-001'), 7))
})

test('stock at threshold, large shortfall, known and unknown backorders', () => {
  const p = product('TS-LAP-001')
  assert.deepEqual(availabilityFor(p, 18), { fulfilment: 'full', now: 18, remaining: 0, replenishmentDays: 0 })
  assert.deepEqual(availabilityFor(p, 100), { fulfilment: 'partial', now: 18, remaining: 82, replenishmentDays: 7 })
  assert.deepEqual(availabilityFor(product('TS-LAP-003'), 1),
    { fulfilment: 'backorder', now: 0, remaining: 1, replenishmentDays: 12 })
  assert.equal(availabilityFor(product('TS-LAP-008'), 1).replenishmentDays, null)
  assert.equal(availabilityFor(product('TS-LAP-007'), 4).replenishmentDays, 0)
  assert.throws(() => availabilityFor(p, 0))
})

test('shipping threshold is inclusive after discounts, with no invented zone or empty fees', () => {
  const p = product('TS-LAP-001')
  function quote(unitPaise: number, zoneId: string | null, quantity = 1) {
    const item = { ...p, terms: { ...p.terms, unitPaise } }
    return calculateQuote({ lines: [{ sku: p.sku, quantity }], zoneId }, new Map([[p.sku, item]]))
  }
  assert.equal(quote(9_999_999, 'metro').totalExGstPaise, 10_024_999)
  assert.equal(quote(10_000_000, 'regional').deliveryPaise, 0)
  assert.equal(quote(1_000_000, 'national', 10).deliveryPaise, 95_000)
  assert.equal(quote(100, null).totalExGstPaise, null)
  assert.equal(calculateQuote({ lines: [], zoneId: 'metro' }, new Map()).totalExGstPaise, 0)
  assert.throws(() => quote(100, 'unknown'))
})

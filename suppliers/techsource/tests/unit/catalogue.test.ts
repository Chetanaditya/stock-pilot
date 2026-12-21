import assert from 'node:assert/strict'
import test from 'node:test'
import { catalogue } from '../../src/data/catalog.ts'
import { categories } from '../../src/data/categories.ts'
import { checkCompatibility } from '../../src/domain/compatibility.ts'
import { compareProducts, searchProducts } from '../../src/domain/search.ts'
import { validateCatalogue } from '../../src/domain/validation.ts'
import { product } from '../fixtures/products.ts'

test('50 demonstration SKUs meet category counts, identity and policy constraints', () => {
  assert.equal(catalogue.length, 50)
  assert.deepEqual(categories.map(c => catalogue.filter(p => p.category === c).length),
    [8, 6, 6, 6, 6, 6, 4, 4, 4])
  validateCatalogue(catalogue)
  for (const p of catalogue) {
    assert.ok(p.demonstration)
    assert.deepEqual(searchProducts(catalogue, { query: p.sku }), [p])
    assert.ok(searchProducts(catalogue, { query: p.model }).includes(p))
  }
})

test('bad identities, stock, warranties, commercial values and references fail validation', () => {
  const p = product('TS-LAP-001')
  const bad = [
    { ...p, inventory: { onHand: -1, replenishmentDays: 4 } },
    { ...p, inventory: { onHand: 0, replenishmentDays: 0 } },
    { ...p, terms: { ...p.terms, pack: 3 } },
    { ...p, terms: { ...p.terms, unitPaise: 0.1 } },
    { ...p, terms: { ...p.terms, unitPaise: Number.MAX_SAFE_INTEGER } },
    { ...p, warranty: { ...p.warranty, months: 0 } },
    { ...p, qualifiedHosts: ['TS-DES-999'] as const },
  ]
  assert.throws(() => validateCatalogue([p, p]), /Duplicate SKU/)
  assert.throws(() => validateCatalogue([p, { ...p, sku: 'TS-LAP-999' }]), /part number/)
  for (const item of bad) assert.throws(() => validateCatalogue([item]))
  const power = product('TS-UPS-001')
  assert.ok(power.category === 'ups-power')
  assert.throws(() => validateCatalogue([{ ...power, specs: { ratingVA: 600, outputW: 700 } }]))
  assert.throws(() => validateCatalogue([{ ...power, specs: { ratingVA: NaN, outputW: 400 } }]))
})

test('queries tolerate model punctuation and combine specifications and exact category filters', () => {
  assert.deepEqual(searchProducts(catalogue, { query: 'air14b 16 gb 512GB' }), [product('TS-LAP-002')])
  assert.deepEqual(searchProducts(catalogue, {
    category: 'monitors', query: '2560x1440', specs: { refreshHz: 100, videoInput: 'displayport' },
  }), [product('TS-MON-004')])
  assert.equal(searchProducts(catalogue, { category: 'laptops', specs: { ramGB: 16 } }).length, 4)
  assert.deepEqual(searchProducts(catalogue, { query: 'DDR5 so-dimm', inStockOnly: true }), [])
  assert.deepEqual(searchProducts(catalogue, { query: 'DDR5 so-dimm' }), [product('TS-MEM-003')])
})

test('measurements must match one value and unit together, including decimals', () => {
  const laptops = searchProducts(catalogue, { category: 'laptops', query: '16 GB' })
  assert.deepEqual(laptops, searchProducts(catalogue, { category: 'laptops', specs: { ramGB: 16 } }))
  assert.deepEqual(searchProducts(catalogue, { query: '15.6 in' }), [product('TS-LAP-003')])
  assert.deepEqual(searchProducts(catalogue, { query: '2GB' }), [])
  assert.deepEqual(searchProducts(catalogue, { query: '1920 x 1080 75 Hz' }),
    [product('TS-MON-002'), product('TS-MON-003')])
})

test('comparison preserves requested order and common units, excluding mixed or duplicate products', () => {
  const a = product('TS-LAP-002')
  const b = product('TS-LAP-001')
  const result = compareProducts([a, b])
  assert.deepEqual(result.skus, [a.sku, b.sku])
  assert.deepEqual(result.rows.find(r => r.key === 'ramGB'), { key: 'ramGB', unit: 'GB', values: [16, 8] })
  assert.throws(() => compareProducts([a, product('TS-DES-001')]))
  assert.throws(() => compareProducts([a, a]))
})

test('compatibility requires pair evidence, handles both orders and scopes direct conflicts', () => {
  const laptop = product('TS-LAP-001')
  const ram = product('TS-MEM-001')
  assert.equal(checkCompatibility(laptop, ram).status, 'compatible')
  assert.equal(checkCompatibility(ram, laptop).status, 'compatible')
  assert.equal(checkCompatibility(product('TS-LAP-002'), ram).status, 'unverified')
  assert.equal(checkCompatibility(laptop, product('TS-MON-001')).status, 'unverified')
  assert.equal(checkCompatibility(product('TS-MON-004'), laptop).status, 'incompatible')
  assert.equal(checkCompatibility(product('TS-DOC-001'), product('TS-MON-001')).status, 'incompatible')
})

import { categories } from '../data/categories.ts'
import { fields } from './types.ts'
import type { CommercialPolicy, Product } from './types.ts'

export function parseQuantityInput(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0) ? value : null
  }
  if (typeof value !== 'string' || !/^[0-9]+$/.test(value.trim())) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : null
}

export function quantityError(terms: CommercialPolicy, quantity: number): string | null {
  if (!Number.isSafeInteger(quantity)) return 'Enter a whole number.'
  if (quantity < terms.minimum) return `Minimum order is ${terms.minimum} units.`
  if (quantity > terms.maximum) return `Maximum per SKU is ${terms.maximum} units.`
  if (quantity % terms.pack !== 0) return `Order in multiples of ${terms.pack} units.`
  return null
}

const positive = (n: number) => Number.isSafeInteger(n) && n > 0
const text = (s: unknown) => typeof s === 'string' && s.trim().length > 0

export function validateCatalogue(items: readonly Product[]): void {
  const bySku = new Map(items.map(p => [p.sku, p]))
  const parts = new Set<string>()
  if (bySku.size !== items.length) throw new Error('Duplicate SKU')
  for (const p of items) {
    const fail = (field: string): never => { throw new Error(`${p.sku}: invalid ${field}`) }
    if (!/^TS-[A-Z]+-[0-9]{3}$/.test(p.sku) || !categories.includes(p.category) ||
        p.demonstration !== true || ![p.name, p.model, p.manufacturerPartNumber, p.brand].every(text)) fail('identity')
    const part = p.manufacturerPartNumber.trim().toUpperCase()
    if (parts.has(part)) fail('duplicate part number')
    parts.add(part)
    const { unitPaise, pack, minimum, maximum } = p.terms
    if (![unitPaise, pack, minimum, maximum].every(positive) || minimum > maximum ||
        minimum % pack || maximum % pack || !Number.isSafeInteger(unitPaise * maximum * 10000 * items.length)) fail('terms')
    const { onHand, replenishmentDays } = p.inventory
    if (!Number.isSafeInteger(onHand) || onHand < 0 || onHand % pack ||
        (replenishmentDays !== null && !positive(replenishmentDays))) fail('inventory')
    if (!positive(p.warranty.months) || !['on-site', 'return-to-base'].includes(p.warranty.coverage)) fail('warranty')
    const schema = fields[p.category]
    if (Object.keys(schema).length !== Object.keys(p.specs).length) fail('spec count')
    for (const [key, unit] of Object.entries(schema)) {
      const value: unknown = Reflect.get(p.specs, key)
      if (unit === 'text') {
        if (!text(value)) fail(key)
      } else if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 ||
        (value === 0 && !['poeW', 'chargingW'].includes(key)) ||
        (unit !== 'in' && !Number.isSafeInteger(value))) fail(key)
    }
    if (p.category === 'ups-power' && p.specs.outputW > p.specs.ratingVA) fail('power rating')
    for (const id of p.qualifiedHosts ?? []) {
      const host = bySku.get(id)
      if (!host || !['laptops', 'desktops'].includes(host.category) ||
          !['storage-memory', 'docks-connectivity'].includes(p.category)) fail('host qualification')
    }
  }
}

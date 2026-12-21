import { findZone, freeDeliveryFromPaise } from '../data/delivery.ts'
import type { Product, QuoteDraft, Sku } from './types.ts'
import { availabilityFor } from './availability.ts'
import { priceLine } from './pricing.ts'

export function calculateQuote(draft: QuoteDraft, products: ReadonlyMap<Sku, Product>) {
  const zone = draft.zoneId === null ? null : findZone(draft.zoneId)
  if (zone === undefined) throw new RangeError('Unknown delivery zone')
  const seen = new Set<Sku>()
  const lines = draft.lines.map(({ sku, quantity }) => {
    const product = products.get(sku)
    if (!product || seen.has(sku)) throw new RangeError('Unknown or duplicate SKU')
    seen.add(sku)
    return Object.freeze({
      sku, quantity, ...priceLine(product, quantity), availability: availabilityFor(product, quantity),
    })
  })
  const listPaise = lines.reduce((n, line) => n + line.listPaise, 0)
  const discountPaise = lines.reduce((n, line) => n + line.discountPaise, 0)
  const subtotalPaise = listPaise - discountPaise
  const deliveryPaise = !lines.length ? 0 : !zone ? null
    : subtotalPaise >= freeDeliveryFromPaise ? 0 : zone.feePaise
  const waits = lines.map(line => line.availability.replenishmentDays)
  const deliveryDays = !zone || !lines.length || waits.includes(null) ? null
    : zone.transitDays + Math.max(...waits.map(wait => wait ?? 0))
  return Object.freeze({
    lines: Object.freeze(lines), listPaise, discountPaise, subtotalPaise, deliveryPaise, deliveryDays,
    totalExGstPaise: deliveryPaise === null ? null : subtotalPaise + deliveryPaise,
  })
}

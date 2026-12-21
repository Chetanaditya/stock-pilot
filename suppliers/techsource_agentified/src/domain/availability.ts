import type { Product } from './types.ts'
import { quantityError } from './validation.ts'

export function availabilityFor(product: Product, quantity: number) {
  const error = quantityError(product.terms, quantity)
  if (error) throw new RangeError(error)
  const now = Math.min(product.inventory.onHand, quantity)
  const remaining = quantity - now
  const fulfilment = remaining === 0 ? 'full' : now === 0 ? 'backorder' : 'partial'
  return Object.freeze({
    fulfilment, now, remaining,
    replenishmentDays: remaining ? product.inventory.replenishmentDays : 0,
  })
}

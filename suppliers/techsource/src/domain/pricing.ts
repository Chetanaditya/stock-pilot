import type { Product } from './types.ts'
import { quantityError } from './validation.ts'

const tiers = [
  { units: 100, basisPoints: 800 },
  { units: 50, basisPoints: 600 },
  { units: 25, basisPoints: 400 },
  { units: 10, basisPoints: 200 },
] as const

export function priceLine(product: Product, quantity: number) {
  const error = quantityError(product.terms, quantity)
  if (error) throw new RangeError(error)
  const discountBps = tiers.find(t => quantity >= t.units)?.basisPoints ?? 0
  const listPaise = product.terms.unitPaise * quantity
  // Round once on the extended line, half up to the next paise.
  const discountPaise = Math.floor((listPaise * discountBps + 5000) / 10000)
  return { listPaise, discountBps, discountPaise, netPaise: listPaise - discountPaise }
}

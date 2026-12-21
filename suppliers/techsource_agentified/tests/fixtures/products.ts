import { catalogue } from '../../src/data/catalog.ts'
import type { Sku } from '../../src/domain/types.ts'

export function product(sku: Sku) {
  const item = catalogue.find(p => p.sku === sku)
  if (!item) throw new Error('Missing fixture ' + sku)
  return item
}

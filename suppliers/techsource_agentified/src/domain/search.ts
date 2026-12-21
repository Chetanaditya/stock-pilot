import type { CategoryId } from '../data/categories.ts'
import { fields } from './types.ts'
import type { Product, Specs } from './types.ts'

type CategoryFilter = {
  [C in CategoryId]: { category: C; specs?: Partial<Specs<C>> }
}[CategoryId]

export type SearchCriteria = {
  query?: string
  inStockOnly?: boolean
} & (CategoryFilter | { category?: never; specs?: never })

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '')
const label = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()

function attributes(product: Product) {
  return Object.entries(product.specs).map(([key, value]) => {
    const unit = Reflect.get(fields[product.category], key) as string
    return { key, value: value as string | number, unit: unit === 'text' || unit === 'count' ? '' : unit }
  })
}

export function searchProducts(items: readonly Product[], criteria: SearchCriteria = {}) {
  const query = (criteria.query ?? '').toLowerCase()
    .replace(/(\d)\s+(gb|hz|in|px|va|w|mbps|ppm)\b/g, '$1$2')
    .replace(/(\d+)\s*x\s*(\d+)/g, '$1x$2')
  const tokens = query.split(/\s+/).filter(Boolean)
  return items.filter(p => {
    if (criteria.category && p.category !== criteria.category) return false
    if (criteria.inStockOnly && !p.inventory.onHand) return false
    const values = attributes(p)
    for (const [key, expected] of Object.entries(criteria.specs ?? {})) {
      const field = values.find(v => v.key === key)
      if (!field) return false
      if (typeof expected === 'string' && typeof field.value === 'string') {
        if (normalize(expected) !== normalize(field.value)) return false
      } else if (field.value !== expected) return false
    }
    const terms = [p.sku, p.name, p.category, p.brand, p.model, p.manufacturerPartNumber,
      ...values.flatMap(v => [label(v.key), String(v.value) + v.unit])]
    if (p.category === 'monitors') terms.push(`${p.specs.widthPx}x${p.specs.heightPx}`)
    const normalized = terms.map(normalize)
    return tokens.every(token => {
      const measurement = /^(\d+(?:\.\d+)?)(gb|hz|in|px|va|w|mbps|ppm)$/.exec(token)
      if (measurement) {
        return values.some(v => v.unit.toLowerCase() === measurement[2] && v.value === Number(measurement[1]))
      }
      const part = normalize(token)
      return part.length > 0 && normalized.some(term => term.includes(part))
    })
  })
}

export function compareProducts(products: readonly Product[]) {
  const first = products[0]
  if (!first || products.length < 2 || new Set(products.map(p => p.sku)).size !== products.length ||
      products.some(p => p.category !== first.category)) {
    throw new RangeError('Choose distinct products from one category.')
  }
  return {
    skus: products.map(p => p.sku),
    rows: attributes(first).map(({ key, unit }) => ({
      key, unit, values: products.map(p => Reflect.get(p.specs, key) as string | number),
    })),
  }
}

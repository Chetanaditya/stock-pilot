import type { CategoryId } from './data/categories.ts'
import { fields, type Product } from './domain/types.ts'
import { catalogue } from './data/catalog.ts'
import { categories } from './data/categories.ts'

export const categoryNames: Record<CategoryId, string> = {
  laptops: 'Business laptops', desktops: 'Desktop computers', monitors: 'Monitors & displays',
  networking: 'Networking', 'storage-memory': 'Storage & memory', peripherals: 'Peripherals',
  'printers-scanners': 'Printers & scanners', 'ups-power': 'UPS & power', 'docks-connectivity': 'Docks & connectivity',
}
const labels: Record<string, string> = {
  cpu: 'Processor', ramGB: 'Memory', storageGB: 'Storage', videoOutput: 'Video output',
  screenInches: 'Screen size', formFactor: 'Form factor', widthPx: 'Width', heightPx: 'Height',
  refreshHz: 'Refresh rate', videoInput: 'Video input', kind: 'Type', ports: 'Ports', speedMbps: 'Port speed',
  poeW: 'PoE budget', capacityGB: 'Capacity', connector: 'Interface', pagesPerMinute: 'Throughput',
  ratingVA: 'Power rating', outputW: 'Output', host: 'Host interface', chargingW: 'Charging power',
}
export const fieldLabel = (key: string) => labels[key] ?? key
export function specValue(category: CategoryId, key: string, value: string | number) {
  const unit = (fields[category] as Record<string,string>)[key]
  return unit === 'text' || unit === 'count' ? String(value) : value + ' ' + unit
}
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const money = (paise: number) => currency.format(paise / 100)
export const productsBySku = new Map(catalogue.map(p => [p.sku, p]))
// Show the first configuration in each equipment family before the next configuration.
const families = categories.map(category => catalogue.filter(p => p.category === category))
export const featuredCatalogue = catalogue.map((_, index) =>
  families.flatMap(family => family[index] ?? [])
).flat()
export function stock(p: Product) {
  if (p.inventory.onHand) return p.inventory.onHand + ' units in stock'
  return p.inventory.replenishmentDays === null ? 'Backorder · date unknown' : 'Backorder · ' + p.inventory.replenishmentDays + ' days'
}

import { details } from './catalogue.ts'
import { availability, parsePacks, price } from './pricing.ts'
import { fail, MAX_PACKS, money, record, success } from './types.ts'

export const zones = Object.freeze({
  local:Object.freeze({min:1,max:2,fee:15000,freeAt:500000}),
  regional:Object.freeze({min:3,max:5,fee:35000,freeAt:1000000}),
  national:Object.freeze({min:5,max:8,fee:65000,freeAt:1500000}),
})
export type Zone = keyof typeof zones
export type Line = Readonly<{sku:string;quantityPacks:number}>
export function isZone(value:unknown):value is Zone {
  return typeof value === 'string' && Object.hasOwn(zones,value)
}
function delivery(zone:Zone|null, subtotal:number, delay:number|null) {
  if (!subtotal) return {feePaise:0,businessDays:null,status:'EMPTY'}
  if (!zone) return {feePaise:null,businessDays:null,status:'ZONE_PENDING'}
  const policy = zones[zone]
  return {feePaise:subtotal >= policy.freeAt ? 0 : policy.fee,
    businessDays:delay === null ? null : [policy.min+delay,policy.max+delay],
    status:delay === null ? 'UNKNOWN_REPLENISHMENT' : 'ESTIMATED'}
}

export function calculateQuotation(input:unknown,zone:unknown=null) {
  if (zone !== null && !isZone(zone)) return fail('INVALID_ZONE','Choose a listed delivery zone.')
  if (!Array.isArray(input)) return fail('INVALID_LINES','Expected a list of products.')
  const quantities = new Map<string,number>()
  for (const item of input) {
    if (!record(item)) return fail('INVALID_LINE','Expected a quotation line.')
    const product = details(item.sku)
    if (!product.ok) return product
    const parsed = parsePacks(item.quantityPacks)
    if (!parsed.ok) return parsed
    const sku = product.data.sku
    const total = (quantities.get(sku) ?? 0)+parsed.data
    if (total > MAX_PACKS) return fail('QUANTITY_LIMIT_EXCEEDED','Maximum 999 packs per SKU.')
    quantities.set(sku,total)
  }
  const lines = []
  let grossPaise = 0
  let discountPaise = 0
  let delay:number|null = 0
  for (const [sku,count] of quantities) {
    const product = details(sku)
    if (!product.ok) return product
    const priced = price(product.data,count)
    if (!priced.ok) return priced
    const stock = availability(product.data,count)
    lines.push({...priced.data,stock})
    grossPaise += priced.data.grossPaise
    discountPaise += priced.data.discountPaise
    delay = stock.replenishmentDays === null || delay === null ? null : Math.max(delay,stock.replenishmentDays)
  }
  const subtotalPaise = grossPaise-discountPaise
  const shipping = delivery(zone,subtotalPaise,delay)
  return success({...money,lines,grossPaise,discountPaise,subtotalPaise,delivery:shipping,
    totalPaise:shipping.feePaise === null ? null : subtotalPaise+shipping.feePaise})
}

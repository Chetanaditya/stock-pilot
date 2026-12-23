import { fail, integer, MAX_PACKS, money, success, type Product } from './types.ts'

export function parsePacks(input:unknown) {
  const value = typeof input === 'string' && /^[1-9][0-9]{0,2}$/.test(input) ? Number(input) : input
  return integer(value,1,MAX_PACKS) ? success(value)
    : fail('INVALID_QUANTITY','Enter 1–999 whole sale packs, using plain digits.')
}

// Conversions describe demand, even when it exceeds the purchase limit.
export function convert(p:Product, count:unknown, from:'unit'|'pack'|'case') {
  if (!integer(count,0,1_000_000_000) || !['unit','pack','case'].includes(from))
    return fail('INVALID_COUNT','Use a whole, non-negative count and a valid measure.')
  const packs = from === 'unit' ? Math.ceil(count/p.unitsPerPack)
    : from === 'case' ? count*p.packsPerCase : count
  return success({packs, units:packs*p.unitsPerPack, cases:Math.floor(packs/p.packsPerCase),
    loosePacks:packs%p.packsPerCase, unit:p.unit})
}

export function discountPaise(gross:number,bps:number) {
  if (!integer(gross,0,Math.floor((Number.MAX_SAFE_INTEGER-5000)/10000)) || !integer(bps,0,10000))
    return fail('INVALID_AMOUNT','Amount or discount outside safe range.')
  return success(Math.floor((gross*bps+5000)/10000))
}

export function tiers(p:Product) {
  return [[0,0],[1,500],[3,1000],[6,1500]].map(([cases=0,discountBps=0])=>({
    cases, discountBps, packs: Math.max(1,cases*p.packsPerCase)
  }))
}

export function price(p:Product,input:unknown) {
  const parsed = parsePacks(input)
  if (!parsed.ok) return parsed
  const quantityPacks = parsed.data
  const cases = Math.floor(quantityPacks/p.packsPerCase)
  const bands = tiers(p)
  const discountBps = bands.findLast(band=>cases >= band.cases)!.discountBps
  const next = bands.find(band=>band.cases > cases)?.cases
  const grossPaise = quantityPacks*p.packPaise
  const discount = discountPaise(grossPaise,discountBps)
  if (!discount.ok) return discount
  return success({...money,sku:p.sku,quantityPacks,cases,loosePacks:quantityPacks%p.packsPerCase,
    units:quantityPacks*p.unitsPerPack,unit:p.unit,grossPaise,discountBps,
    discountPaise:discount.data,netPaise:grossPaise-discount.data,
    packsToNextTier:next ? next*p.packsPerCase-quantityPacks : null})
}

export function availability(p:Product,requestedPacks:number) {
  const {availablePacks,replenishmentDays} = p
  const immediatePacks = Math.min(requestedPacks,availablePacks)
  const shortfallPacks = requestedPacks-immediatePacks
  const delay = shortfallPacks ? replenishmentDays : 0
  const status = !shortfallPacks ? 'IN_STOCK' : immediatePacks ? 'PARTIAL_STOCK'
    : delay === null ? 'UNAVAILABLE' : 'BACKORDER'
  return {source:'DEMO_SNAPSHOT',status,requestedPacks,availablePacks,immediatePacks,
    shortfallPacks,replenishmentDays:delay,fullFulfilmentKnown:delay !== null}
}

import { count } from './counts.ts'
import type { availability } from './domain/pricing.ts'
import type { Line } from './domain/quotation.ts'
import type { Basis } from './domain/types.ts'

export const bases:Record<Basis,[string,string]> = {
  employeeDay:['Employees','employee-days'],
  employeeMonth:['Employees','employee-months'],
  binDay:['Bins','bin-days'],
  serving:['Servings per month','servings'],
  shipment:['Shipments per month','shipments'],
  direct:['Requirements per month','requirements'],
}

export function parseWhole(text:string) {
  return /^(0|[1-9][0-9]*)$/.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : NaN
}

export function stockMessage(stock:ReturnType<typeof availability>) {
  if (!stock.shortfallPacks) {
    const prefix = stock.requestedPacks===1 ? '' : 'All '
    return prefix+count(stock.requestedPacks,'pack')+' available now.'
  }
  return stock.immediatePacks+' available now · '+stock.shortfallPacks+' short. '+
    (stock.replenishmentDays===null ? 'Complete replenishment unknown.' :
      'Replenishment in '+count(stock.replenishmentDays,'business day')+'.')
}

export function focusAfterRemoval(lines:readonly Line[],sku:string) {
  const index = lines.findIndex(line=>line.sku===sku)
  return index<0 ? undefined : (lines[index+1] ?? lines[index-1])?.sku
}

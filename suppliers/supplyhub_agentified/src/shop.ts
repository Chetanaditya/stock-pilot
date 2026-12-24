import { count } from './counts.ts'
import { createService } from './domain/service.ts'
import { browserStorage } from './domain/storage.ts'
import type { Product, Category } from './domain/types.ts'

function start() {
  try { return createService(browserStorage(window.localStorage)) }
  catch { return createService() }
}
export const shop = start()
export const names:Record<Category,string> = {
  ST:'Stationery', PP:'Paper & printing', FO:'Filing & organization',
  HK:'Housekeeping', PA:'Pantry', PM:'Packaging & mailing',
}
export const groups = Object.keys(names) as Category[]
export function price(paise:number,precise=false) {
  return '₹'+(paise/100).toLocaleString('en-IN',{
    minimumFractionDigits:precise || paise%100 ? 2 : 0,maximumFractionDigits:precise ? 4 : 2,
  })
}
export function contents(p:Product) {
  return count(p.unitsPerPack,p.unit)
}
export function savingsPreview(p:Product,projectedPacks:number|null) {
  if (projectedPacks===null) return null
  const result = shop.calculateLinePrice(p.sku,projectedPacks)
  if (!result.ok) return null
  const current = result.data
  if (current.discountBps>0) {
    return current.discountBps/100+'% off · '+price(current.netPaise)+' for '+count(current.quantityPacks,'pack')
  }
  const next = shop.tiers(p).find(b=>b.discountBps>0 && b.packs>projectedPacks)
  return next ? 'Save '+next.discountBps/100+'% from '+count(next.packs,'pack') : null
}

export const label = (key:string) => key==='gsm' ? 'GSM' : key==='packSize' ? 'Pack size'
  : key[0]!.toUpperCase()+key.slice(1)

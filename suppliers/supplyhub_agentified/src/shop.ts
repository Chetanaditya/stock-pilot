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
export const units = (n:number) => n.toLocaleString('en-IN')
export function price(paise:number,precise=false) {
  return '₹'+(paise/100).toLocaleString('en-IN',{
    minimumFractionDigits:precise || paise%100 ? 2 : 0,maximumFractionDigits:precise ? 4 : 2,
  })
}
export function contents(p:Product) {
  const {unit,unitsPerPack:n} = p
  const suffix = ['ml','g','m'].includes(unit) ? '' : unit==='box' ? 'es' : 's'
  return units(n)+' '+unit+suffix
}
export const label = (key:string) => key==='gsm' ? 'GSM' : key==='packSize' ? 'Pack size'
  : key[0]!.toUpperCase()+key.slice(1)

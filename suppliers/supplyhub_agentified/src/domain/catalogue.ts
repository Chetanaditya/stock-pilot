import { catalogue } from '../data/catalog.ts'
import { categories, fail, success, type Category, type Product, type Result } from './types.ts'

export function details(sku:unknown):Result<Product> {
  const product = catalogue.find(item => item.sku === sku)
  return product ? success(product) : fail('UNKNOWN_SKU','Choose a catalogue SKU.')
}

export function facets(category:Category) {
  const options = new Map<string, Set<string>>()
  for (const item of catalogue.filter(p => p.category === category)) {
    for (const [key,value] of Object.entries(item.specs)) {
      if (!options.has(key)) options.set(key,new Set())
      options.get(key)?.add(value)
    }
  }
  return Object.fromEntries([...options].map(([key,values]) => [key,[...values].sort()]))
}

export interface Search {
  query?:string
  category?:Category
  filters?:Record<string,string>
  inStock?:boolean
  availability?:'stock'|'back'|'unknown'
  minPackPaise?:number
  maxPackPaise?:number
  sort?:'sku'|'name'|'priceAsc'|'priceDesc'|'stock'
}
export function search({query='',category,filters={},inStock=false,availability,minPackPaise=0,maxPackPaise=Infinity,sort='sku'}:Search={}) {
  const terms = query.trim().toLowerCase().split(/\s+/)
  return catalogue.filter(p => {
    if (category && p.category !== category || inStock && !p.availablePacks) return false
    if (p.packPaise<minPackPaise || p.packPaise>maxPackPaise) return false
    if (availability && availability!==(p.availablePacks ? 'stock' : p.replenishmentDays===null ? 'unknown' : 'back')) return false
    const text = [p.sku,p.name,categories[p.category],...Object.values(p.specs)].join(' ').toLowerCase()
    return terms.every(term => text.includes(term)) &&
      Object.entries(filters).every(([key,value]) => Object.hasOwn(p.specs,key) && p.specs[key] === value)
  }).sort((a,b) => {
    const order = {sku:0, name:a.name.localeCompare(b.name,'en'),priceAsc:a.packPaise-b.packPaise,
      priceDesc:b.packPaise-a.packPaise,stock:b.availablePacks-a.availablePacks}
    return order[sort] || a.sku.localeCompare(b.sku,'en')
  })
}

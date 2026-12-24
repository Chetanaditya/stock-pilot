import type { Search } from '../domain/catalogue.ts'
import type { Plan } from '../domain/consumption.ts'
import type { createService } from '../domain/service.ts'
import { zones, type Zone, type Line } from '../domain/quotation.ts'
import { categories, fail, MAX_PACKS, money, success } from '../domain/types.ts'

export type Service = ReturnType<typeof createService>
export type Schema = Record<string,unknown>
export interface Registry {
  register<T>(definition:{
    name:string
    description:string
    inputSchema:Schema
    effect:'read'|'irreversible'
    availability:'local-only'
    execute:(args:T)=>unknown
  }):void
}
export const object = (properties:Schema,required=Object.keys(properties)) =>
  ({type:'object',properties,required,additionalProperties:false})
export const choice = (...values:string[])=>({type:'string',enum:values})
export const int = (minimum:number,maximum:number)=>({type:'integer',minimum,maximum})
export const sku = {type:'string',minLength:1,maxLength:32,description:'Exact SKU from catalogue search'}
export const quantityPacks = int(1,MAX_PACKS)
export const planFields = {
  sku, count:{...int(1,100000),description:'Employees, bins or monthly servings, shipments or direct requirements according to the product profile'},
  months:int(1,12),days:{...int(1,31),description:'Working days per month for daily usage only'},
  units:int(1,10000),per:int(1,10000),safetyPercent:int(0,100),existingUnits:int(0,1000000000),
}
export type Demand = Omit<Plan,'monthlyActivity'> & {sku:string}
export function demand(service:Service,args:Demand) {
  const product = service.details(args.sku)
  if (!product.ok) return product
  const {count,months=1,days,units,per,safetyPercent=10,existingUnits=0} = args
  const {basis} = product.data.profile
  const daily = basis==='employeeDay' || basis==='binDay'
  if (!daily && days!==undefined) return fail('INVALID_PERIOD','Working days apply only to daily profiles.')
  return service.estimateConsumption(args.sku,{
    count,months,safetyPercent,existingUnits,monthlyActivity:!daily && basis!=='employeeMonth',
    ...(days===undefined ? {} : {days}),...(units===undefined ? {} : {units}),...(per===undefined ? {} : {per}),
  })
}

// Candidates for future public reads. Registration stays local, with no bridge entry.
export function registerCatalogue(actions:Registry, service:Service) {
  function read<T>(name:string,description:string,inputSchema:Schema,execute:(args:T)=>unknown) {
    actions.register({name,description,inputSchema,execute,effect:'read',availability:'local-only'})
  }
  const categoryKeys = Object.keys(categories) as (keyof typeof categories)[]
  const facets = Object.fromEntries(categoryKeys.map(k=>[k,service.facets(k)]))
  const keys = new Set(Object.values(facets).flatMap(options=>Object.keys(options)))
  const filterProperties = Object.fromEntries([...keys].map(key=>[key,{type:'string',minLength:1,maxLength:80}]))
  read<Search & {offset?:number;limit?:number}>('search_products',
    'Find catalogue products by name, specifications or SKU. Use category codes and exact returned facet values. Prices in paise per sale pack excluding GST.',
    object({
      query:{type:'string',maxLength:160},category:{...choice(...categoryKeys),description:JSON.stringify(categories)},
      filters:object(filterProperties,[]),availability:choice('stock','back','unknown'),
      sort:choice('sku','name','priceAsc','priceDesc','stock'),limit:int(1,20),offset:int(0,48),
      minPackPaise:int(0,Number.MAX_SAFE_INTEGER),maxPackPaise:int(0,Number.MAX_SAFE_INTEGER),
    },[]), args=>{
      const {category,filters={},offset=0,limit=8} = args
      if ((args.minPackPaise ?? 0) > (args.maxPackPaise ?? Infinity))
        return fail('INVALID_RANGE','Minimum price exceeds maximum.')
      if (Object.entries(filters).some(([k,v])=>!category || !facets[category]?.[k]?.includes(v)))
        return fail('INVALID_FILTER','Choose a category and one of its listed facet values.')
      const matches = service.search(args)
      const products = matches.slice(offset,offset+limit)
      return success({...money,categories,products,totalMatches:matches.length,returnedCount:products.length,
        availableFilters:category ? facets[category] : facets,stockSource:'DEMO_SNAPSHOT'})
    })
  read<{sku:string}>('get_product_details','Read exact specifications, pack sizes, discount tiers and fictional usage profile.',
    object({sku}),args=>{
      const result = service.details(args.sku)
      return result.ok ? success({...money,...result.data,tiers:service.tiers(result.data),maxPacks:MAX_PACKS,stockSource:'DEMO_SNAPSHOT'}) : result
    })
  read<Line>('check_availability','Check demonstration stock, immediate packs, shortfall and restock days. Null means unknown.',
    object({sku,quantityPacks}),args=>service.checkAvailability(args.sku,args.quantityPacks))
  read<{sku:string;count:number;from:'pack'|'unit'|'case'}>('convert_quantities',
    'Convert whole units, sale packs or cases. Unit demand rounds up to complete packs. Conversion does not imply purchase eligibility.',
    object({sku,count:int(0,1000000000),from:choice('unit','pack','case')}),args=>{
      const result = service.convert(args.sku,args.count,args.from)
      return result.ok ? success({...result.data,sku:args.sku,sourceCount:args.count,sourceMeasure:args.from,
        surplusUnits:args.from==='unit' ? result.data.units-args.count : 0}) : result
    })
  read<Line>('calculate_bulk_pricing','Calculate one entire SKU line in paise excluding GST, including discount and next tier.',
    object({sku,quantityPacks}),args=>service.calculateLinePrice(args.sku,args.quantityPacks))
  read<Demand>('estimate_consumption','Estimate fictional demand. Start with product profile defaults. State all assumptions, estimated surplus, net merchandise and demonstration stock.',
    object(planFields,['sku','count']),args=>demand(service,args))
  const quoteFields = {lines:{type:'array',items:object({sku,quantityPacks}),minItems:1,maxItems:48},
    zoneId:choice(...Object.keys(zones))}
  read<{lines:Line[];zoneId?:Zone}>('calculate_quotation','Calculate a hypothetical quote using explicit lines. Does not read or alter the saved quotation.',
    object(quoteFields,['lines']),args=>service.calculateQuotation(args.lines,args.zoneId))
  read<{lines:Line[];zoneId:Zone}>('estimate_delivery','Estimate full delivery for explicit lines. Report pending timing if any replenishment is unknown.',
    object(quoteFields),args=>{
      const result = service.calculateQuotation(args.lines,args.zoneId)
      if (!result.ok) return result
      const {delivery,lines,subtotalPaise,totalPaise} = result.data
      return success({...money,...delivery,zoneId:args.zoneId,subtotalPaise,totalPaise,freeAtPaise:zones[args.zoneId].freeAt,
        outstandingLines:lines.filter(l=>l.stock.shortfallPacks).map(l=>({sku:l.sku,...l.stock})),
        fullFulfilmentKnown:lines.every(l=>l.stock.fullFulfilmentKnown)})
    })
}

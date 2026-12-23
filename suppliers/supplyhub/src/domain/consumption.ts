import { availability, price } from './pricing.ts'
import { fail, integer, MAX_PACKS, money, success, type Product } from './types.ts'

export interface Plan {
  count:number
  months?:number
  days?:number
  units?:number
  per?:number
  safetyPercent?:number
  existingUnits?:number
  monthlyActivity?:boolean
}

// Activity counts cover the period unless explicitly entered as monthly rates.
export function estimate(p:Product, plan:Plan) {
  if (!plan || typeof plan !== 'object') return fail('INVALID_CONSUMPTION_INPUT','Supply a demand plan.')
  const {count,months=1,days=22,units=p.profile.units,per=p.profile.per,
    safetyPercent=10,existingUnits=0} = plan
  const {basis} = p.profile
  const daily = basis === 'employeeDay' || basis === 'binDay'
  const monthly = basis === 'employeeMonth'
  if (!integer(count,1,100000) || !integer(months,1,12) || !integer(days,1,31) ||
      !integer(units,1,10000) || !integer(per,1,10000) || !integer(safetyPercent,0,100) ||
      !integer(existingUnits,0,1_000_000_000) || (!daily && days !== 22) ||
      (plan.monthlyActivity !== undefined && typeof plan.monthlyActivity !== 'boolean') ||
      (!daily && !monthly && !plan.monthlyActivity && months !== 1))
    return fail('INVALID_CONSUMPTION_INPUT','Check whole counts, period, stock, rate and safety percentage.')
  const events = count * (monthly || daily || plan.monthlyActivity ? months : 1) * (daily ? days : 1)
  const numerator = events*units
  const bufferedUnits = Math.ceil(numerator*(100+safetyPercent)/(100*per))
  const netUnits = Math.max(0,bufferedUnits-existingUnits)
  const packs = Math.ceil(netUnits/p.unitsPerPack)
  const pricing = packs && packs <= MAX_PACKS ? price(p,packs) : null
  if (pricing && !pricing.ok) return pricing
  return success({...money,sku:p.sku,unit:p.unit,estimated:true,
    assumptions:{basis,count,months,days,units,per,safetyPercent,existingUnits,monthlyActivity:plan.monthlyActivity ?? false},
    baseDemand:{numerator,denominator:per},bufferedUnits,netUnits,packs,
    cases:Math.floor(packs/p.packsPerCase),loosePacks:packs%p.packsPerCase,
    surplusUnits:packs*p.unitsPerPack-netUnits,requiresBulkEnquiry:packs > MAX_PACKS,
    pricing:pricing?.data ?? null,netPaise:packs ? pricing?.data.netPaise ?? null : 0,
    stock:packs ? availability(p,packs) : null})
}

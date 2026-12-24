import { details, facets, search } from './catalogue.ts'
import { estimate, type Plan } from './consumption.ts'
import { enquiryErrors, validateEnquiry } from './enquiry.ts'
import { availability, convert, parsePacks, price, tiers } from './pricing.ts'
import { quantityField, type Edit } from './quantityField.ts'
import { calculateQuotation, isZone, type Line, type Zone } from './quotation.ts'
import { draft, memoryStorage, restore, type StorageAdapter } from './storage.ts'
import { fail, success, type Failure } from './types.ts'

type Persistence = 'saved'|'memory'|'invalid'|'conflict'|'unavailable'
export function createService(storage?:StorageAdapter) {
  const adapter = storage ?? memoryStorage()
  let raw:string|null = null
  let persistence:Persistence = storage ? 'saved' : 'memory'
  try { raw = adapter.read() } catch { persistence = 'unavailable' }
  const restored = restore(raw)
  if (!restored) persistence = 'invalid'
  let current = restored ?? draft()
  const listeners = new Set<()=>void>()
  const snapshot = () => Object.freeze({draft:current,revision:current.revision,persistence})
  let state = snapshot()
  function publish() {
    state = snapshot()
    listeners.forEach(listener=>listener())
  }
  function refuse(error:Failure) {
    return {...error,revision:current.revision,changed:false}
  }
  function commit(expected:number,lines:readonly Line[],zone:Zone|null) {
    if (expected !== current.revision)
      return refuse(fail('STALE_REVISION','Review the latest draft before editing.'))
    if (persistence === 'conflict')
      return refuse(fail('STALE_REVISION','Saved draft changed. Reload before editing.'))
    const checked = calculateQuotation(lines,zone)
    if (!checked.ok) return refuse(checked)
    const next = draft(expected,zone,checked.data.lines)
    if (JSON.stringify(next) === JSON.stringify(current))
      return {...success(current),revision:expected,changed:false}
    if (!Number.isSafeInteger(expected+1))
      return refuse(fail('REVISION_LIMIT','Cannot increment this draft revision.'))
    const updated = draft(expected+1,zone,next.lines)
    // Never overwrite corrupt, unreadable or externally changed storage.
    if (persistence === 'saved') {
      try {
        if (adapter.read() !== raw) {
          persistence = 'conflict'
          publish()
          return refuse(fail('STALE_REVISION','Saved draft changed. Reload before editing.'))
        }
        const serialized = JSON.stringify(updated)
        adapter.write(serialized)
        raw = serialized
      } catch {
        persistence = 'unavailable'
      }
    }
    current = updated
    publish()
    return {...success(current),revision:current.revision,changed:true}
  }
  return {
    getSnapshot:()=>state,
    subscribe(listener:()=>void) {
      listeners.add(listener)
      return ()=>{listeners.delete(listener)}
    },
    search,facets,details,calculateQuotation,tiers,enquiryErrors,
    quantityField(sku:string,mode:'add'|'edit',edit:Edit|null=null) {
      const item = details(sku)
      return item.ok ? success(quantityField(current,sku,mode,edit)) : item
    },
    getQuotation:()=>calculateQuotation(current.lines,current.zoneId),
    convert(sku:string,count:unknown,from:'unit'|'pack'|'case') {
      const item = details(sku)
      return item.ok ? convert(item.data,count,from) : item
    },
    estimateConsumption(sku:string,plan:Plan) {
      const item = details(sku)
      return item.ok ? estimate(item.data,plan) : item
    },
    calculateLinePrice(sku:string,input:unknown) {
      const item = details(sku)
      return item.ok ? price(item.data,input) : item
    },
    checkAvailability(sku:string,input:unknown) {
      const item = details(sku)
      if (!item.ok) return item
      const count = parsePacks(input)
      return count.ok ? success(availability(item.data,count.data)) : count
    },
    add(sku:string,input:unknown,expected:number) {
      const count = parsePacks(input)
      if (!count.ok) return refuse(count)
      return commit(expected,[...current.lines,{sku,quantityPacks:count.data}],current.zoneId)
    },
    update(sku:string,input:unknown,expected:number) {
      const count = parsePacks(input)
      if (!count.ok) return refuse(count)
      if (!current.lines.some(l=>l.sku===sku)) return refuse(fail('LINE_NOT_FOUND','Select an existing line.'))
      return commit(expected,current.lines.map(l=>l.sku===sku ? {sku,quantityPacks:count.data} : l),current.zoneId)
    },
    remove(sku:string,expected:number) {
      const remaining = current.lines.filter(l=>l.sku!==sku)
      if (remaining.length === current.lines.length) return refuse(fail('LINE_NOT_FOUND','Select an existing line.'))
      return commit(expected,remaining,current.zoneId)
    },
    clear(expected:number) { return commit(expected,[],null) },
    setDeliveryZone(zone:unknown,expected:number) {
      if (zone !== null && !isZone(zone)) return refuse(fail('INVALID_ZONE','Choose a listed zone.'))
      return commit(expected,current.lines,zone)
    },
    validateEnquiry:(fields:unknown)=>validateEnquiry(current,fields),
  }
}

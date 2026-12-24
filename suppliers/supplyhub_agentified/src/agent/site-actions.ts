import { count, deliveryTime } from '../counts.ts'
import { shop, price } from '../shop.ts'
import { createService } from '../domain/service.ts'
import { memoryStorage } from '../domain/storage.ts'
import { zones, type Zone } from '../domain/quotation.ts'
import { fail, success } from '../domain/types.ts'
import { stockMessage } from '../workflows.ts'
import { choice, demand, int, object, planFields, quantityPacks, registerCatalogue, sku,
  type Demand, type Registry, type Service } from './actions-shared.ts'

const expectedRevision = int(0,Number.MAX_SAFE_INTEGER)
const line = object({sku,quantityPacks,expectedRevision})
const changes = {
  add_to_quote:['Add packs','Increment an existing line or add a product.',line],
  set_quote_quantity:['Update packs','Replace the committed pack quantity for an existing line.',line],
  remove_quote_line:['Remove product','Explicitly remove one existing line.',object({sku,expectedRevision})],
  set_delivery_zone:['Change delivery zone','Set delivery zone or use unset for pending delivery.',
    object({zoneId:choice(...Object.keys(zones),'unset'),expectedRevision})],
  add_consumption_recommendation:['Add recommendation','Recompute the reviewed consumption estimate with identical inputs and add expectedPacks.',
    object({...planFields,expectedPacks:quantityPacks,expectedRevision},['sku','count','expectedPacks','expectedRevision'])],
} as const
type Change = keyof typeof changes
type Args = Demand & {quantityPacks:number;expectedRevision:number;zoneId:Zone|'unset';expectedPacks:number}
type Item = {origin:string;action:string;arguments:Args}
type Review = {title:string;sentence:string;details:Record<string,string>;exact:string;confirm:string;decline:string}

function quotation(service:Service) {
  const {revision,persistence,draft} = service.getSnapshot()
  const result = service.getQuotation()
  return result.ok ? success({...result.data,revision,persistence,zoneId:draft.zoneId}) : result
}

let readRevision:number|undefined
let approved:string|undefined
let reviewing = false

// Both preview and commit run the same operations. The preview service exists only
// for this call and cannot write to the visitor's storage.
function apply(service:Service,name:Change,args:Args) {
  const {sku,quantityPacks,expectedRevision} = args
  switch (name) {
    case 'add_to_quote': return service.add(sku,quantityPacks,expectedRevision)
    case 'set_quote_quantity': return service.update(sku,quantityPacks,expectedRevision)
    case 'remove_quote_line': return service.remove(sku,expectedRevision)
    case 'set_delivery_zone': return service.setDeliveryZone(args.zoneId==='unset' ? null : args.zoneId,expectedRevision)
    case 'add_consumption_recommendation': {
      const plan = demand(service,args)
      if (!plan.ok) return plan
      if (!plan.data.packs || plan.data.requiresBulkEnquiry || plan.data.packs!==args.expectedPacks)
        return fail('ESTIMATE_MISMATCH','Recalculate demand. The requested packs do not match an eligible recommendation.')
      return service.add(sku,plan.data.packs,expectedRevision)
    }
  }
}

function preflight(name:Change,args:Args) {
  const {draft,revision,persistence} = shop.getSnapshot()
  if (args.expectedRevision!==revision || readRevision!==revision || persistence==='conflict')
    return fail('STALE_REVISION',persistence==='conflict' ? 'Reload the externally changed draft.' : 'Read the current quotation before proposing this change.')
  const copy = createService(memoryStorage(JSON.stringify(draft)))
  const before = quotation(shop)
  if (!before.ok) return before
  const mutation = apply(copy,name,args)
  if (!mutation.ok) return mutation
  if (!mutation.changed) return fail('NO_CHANGE','The draft already has that value.')
  const after = quotation(copy)
  if (!after.ok) return after
  const previous = before.data.lines.find(l=>l.sku===args.sku)
  const next = after.data.lines.find(l=>l.sku===args.sku)
  const amount = (value:number|null)=>value===null ? 'Pending' : price(value)
  const details:Record<string,string> = {}
  if (name!=='set_delivery_zone') {
    const item = shop.details(args.sku)
    if (!item.ok) return item
    details.Product = item.data.name+' · '+args.sku
    details.Packs = (previous?.quantityPacks ?? 0)+' → '+(next?.quantityPacks ?? 0)
    details['Line value'] = amount(previous?.netPaise ?? 0)+' → '+amount(next?.netPaise ?? 0)
    if (next) {
      details.Discount = next.discountBps/100+'%'
      details['Demonstration stock'] = stockMessage(next.stock)
    }
    if (name==='add_consumption_recommendation') {
      const result = demand(shop,args)
      if (!result.ok) return result
      const plan = result.data
      const a = plan.assumptions
      details['Fictional assumptions'] = a.count+' ('+a.basis+'), '+count(a.months,'month')+
        (a.basis.endsWith('Day') ? ', '+count(a.days,'workday')+'/month' : a.monthlyActivity ? ', count per month' : '')+
        ', '+count(a.units,plan.unit)+' per '+a.per+', '+a.safetyPercent+'% safety, '+a.existingUnits+' on hand'
      details['Estimated addition'] = count(plan.packs,'pack')+', surplus: '+count(plan.surplusUnits,plan.unit)
    }
  }
  details.Zone = (before.data.zoneId ?? 'Pending')+' → '+(after.data.zoneId ?? 'Pending')
  details.Merchandise = price(before.data.subtotalPaise)+' → '+price(after.data.subtotalPaise)
  details.Freight = amount(before.data.delivery.feePaise)+' → '+amount(after.data.delivery.feePaise)
  details['Total excl. GST'] = amount(before.data.totalPaise)+' → '+amount(after.data.totalPaise)
  details.Delivery = after.data.delivery.businessDays ? deliveryTime(after.data.delivery.businessDays) :
    after.data.lines.some(l=>!l.stock.fullFulfilmentKnown) ? 'Unknown replenishment' : 'No complete estimate'
  if (persistence!=='saved') details.Storage = 'In memory only. Changes may be lost on reload.'
  return success({details,previousZone:before.data.zoneId,previousPacks:previous?.quantityPacks ?? 0,resultingPacks:next?.quantityPacks ?? 0})
}

// The runtime calls this before execution. Bind a single approval to the exact
// action, inputs and revision. A bare execute() or a bundled form cannot mutate.
export async function reviewActions(items:Item[],origin:string,prompt:(content:Review)=>Promise<boolean>) {
  if (reviewing) throw Error('Finish the pending review first.')
  approved = undefined
  const item = items[0]
  if (items.length!==1 || !item || item.origin!==origin || !Object.hasOwn(changes,item.action))
    throw Error('Only a single local quotation change can be reviewed.')
  const name = item.action as Change
  const preview = preflight(name,item.arguments)
  if (!preview.ok) throw Error(preview.reason)
  const label = changes[name][0]
  const exact = JSON.stringify([name,item.arguments])
  reviewing = true
  try {
    const confirmed = await prompt({title:label+'?',confirm:label,decline:'Keep current draft',
      sentence:'Only your local quotation changes. All amounts exclude GST. No order is placed.',
      exact,details:preview.data.details})
    if (confirmed===true) approved = exact
    return confirmed===true
  } finally {
    reviewing = false
  }
}

function executeChange(name:Change,args:Args) {
  const token = approved
  approved = undefined
  const refusal = (error:ReturnType<typeof fail>)=>({...error,revision:shop.getSnapshot().revision,changed:false})
  if (token!==JSON.stringify([name,args])) return refusal(fail('CONFIRMATION_REQUIRED','Review this exact change first.'))
  const preview = preflight(name,args)
  if (!preview.ok) return refusal(preview)
  const result = apply(shop,name,args)
  if (!result.ok) return refusal(result)
  readRevision = undefined
  const summary = quotation(shop)
  if (!summary.ok) throw Error('Recheck the draft before making further changes.')
  const {previousPacks,resultingPacks,previousZone} = preview.data
  const estimate = name==='add_consumption_recommendation' ? demand(shop,args) : null
  return {ok:true,changed:result.changed,revision:result.revision,quotationSummary:summary.data,
    ...(name==='set_delivery_zone' ? {previousZone,zoneId:summary.data.zoneId,
      delivery:summary.data.delivery,totalPaise:summary.data.totalPaise} : {sku:args.sku,previousPacks,resultingPacks}),
    ...(name==='remove_quote_line' ? {removedSku:args.sku,removedPacks:previousPacks} : {}),
    ...(estimate?.ok ? {recommendedPacks:estimate.data.packs,assumptions:estimate.data.assumptions} : {})}
}

export function registerActions(actions:Registry) {
  registerCatalogue(actions,shop)
  actions.register({name:'get_quotation',effect:'read',availability:'local-only',inputSchema:object({}),
    description:'Read committed local lines, stock, zone, persistence, totals and revision before each mutation. No contact details.',
    execute:()=>{
      const result = quotation(shop)
      readRevision = result.ok ? result.data.revision : undefined
      return result
    }})
  for (const name of Object.keys(changes) as Change[]) {
    const [,description,inputSchema] = changes[name]
    actions.register<Args>({name,inputSchema,effect:'irreversible',availability:'local-only',
      description:description+' Read the saved quotation first. Requires a separate visitor confirmation.',
      execute:args=>executeChange(name,args)})
  }
}

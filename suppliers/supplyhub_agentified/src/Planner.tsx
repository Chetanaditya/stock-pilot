import { count, plural, units } from './counts.ts'
import { useState, useSyncExternalStore } from 'react'
import type { Product } from './domain/types.ts'
import { contents, price, shop } from './shop.ts'
import { bases, parseWhole, stockMessage } from './workflows.ts'

const products = shop.search({sort:'name'})
export function Planner({openQuote}:{openQuote:()=>void}) {
  const [sku,setSku] = useState('SH-PP-001')
  const product = shop.details(sku)
  return <section className="workflow">
    <h2 id="title">Consumption planner</h2>
    <p>Adjust these fictional planning assumptions for your workplace. Estimates use demonstration stock, not verified inventory. All prices exclude GST.</p>
    <label>Product<select value={sku} onChange={e=>setSku(e.target.value)}>
      {products.map(p=><option key={p.sku} value={p.sku}>{p.name} · {p.sku}</option>)}
    </select></label>
    {product.ok && <Scenario key={sku} p={product.data} openQuote={openQuote}/>}
  </section>
}

function Scenario({p,openQuote}:{p:Product;openQuote:()=>void}) {
  const {revision} = useSyncExternalStore(shop.subscribe,shop.getSnapshot)
  const {basis} = p.profile
  const daily = basis==='employeeDay' || basis==='binDay'
  const [countLabel,event] = bases[basis]
  const [input,setInput] = useState({
    count:'50',months:'1',days:'22',units:String(p.profile.units),per:String(p.profile.per),
    safetyPercent:'10',existingUnits:'0',
  })
  const [notice,setNotice] = useState('')
  function field(key:keyof typeof input,label:string) {
    return <label>{label}<input inputMode="numeric" value={input[key]}
      onChange={e=>{setNotice('');setInput({...input,[key]:e.target.value})}}/></label>
  }
  const result = shop.estimateConsumption(p.sku,{
    count:parseWhole(input.count),months:parseWhole(input.months),days:parseWhole(input.days),
    units:parseWhole(input.units),per:parseWhole(input.per),safetyPercent:parseWhole(input.safetyPercent),
    existingUnits:parseWhole(input.existingUnits),monthlyActivity:!daily && basis!=='employeeMonth',
  })
  const plan = result.ok ? result.data : null
  const addition = plan?.packs && !plan.requiresBulkEnquiry ?
    shop.quantityField(p.sku,'add',{text:String(plan.packs),revision}) : null
  const fieldState = addition?.ok ? addition.data : null
  const projected = fieldState?.projectedPacks
  const combined = projected ? shop.calculateLinePrice(p.sku,projected) : null
  const combinedStock = projected ? shop.checkAvailability(p.sku,projected) : null
  return <>
    <p className="fine">{contents(p)} per pack · {count(p.packsPerCase,'pack')} per case. Enter whole numbers. Use 0% safety for exact demand.</p>
    <div className="fields">
      {field('count',countLabel+' (1–100,000)')}
      {field('months','Months (1–12)')}
      {daily && field('days','Working days / month (1–31)')}
      {field('units','Usage in '+plural(p.unit)+' (1–10,000)')}
      {field('per','Per how many '+event+' (1–10,000)')}
      {field('safetyPercent','Safety stock % (0–100)')}
      {field('existingUnits','Usable stock in '+plural(p.unit)+' (0–1 billion)')}
    </div>
    {!result.ok && <p role="alert" className="error">{result.reason}</p>}
    {plan && <div className="estimate" aria-live="polite">
      <h3>{count(plan.packs,'pack')} recommended</h3>
      <p>{count(plan.cases,'full case')} + {count(plan.loosePacks,'loose pack')}</p>
      <p>Base demand {units(plan.baseDemand.numerator/plan.baseDemand.denominator)} · With safety {units(plan.bufferedUnits)} · After stock {units(plan.netUnits)} · Pack surplus {count(plan.surplusUnits,p.unit)}</p>
      {plan.requiresBulkEnquiry ? <p>Above the 999-pack quotation limit. Request a separate bulk estimate. No automatic price is available.</p> :
        plan.pricing ? <p>Estimated merchandise <strong>{price(plan.pricing.netPaise)} excl. GST</strong> · {plan.pricing.discountBps/100}% off, saving {price(plan.pricing.discountPaise)}</p>
        : <p>Existing inventory covers demand. No purchase needed.</p>}
      {plan.stock && <p>{stockMessage(plan.stock)}</p>}
      {!!fieldState?.committed && <p>Already in quotation: {count(fieldState.committed,'pack')}.
        {combined?.ok && combinedStock?.ok && <> Adding this recommendation makes {count(combined.data.quantityPacks,'pack')} at {price(combined.data.netPaise)} excl. GST. {stockMessage(combinedStock.data)}</>}</p>}
      {fieldState?.error && <p className="error">{fieldState.error}</p>}
    </div>}
    <div className="flowActions">
      {plan && projected && <button className="primary" onClick={()=>{
        if (!window.confirm('Add '+count(plan.packs,'pack')+' of '+p.name+'? The resulting quotation line will contain '+count(projected,'pack')+'.')) return
        const action = shop.add(p.sku,plan.packs,revision)
        setNotice(action.ok ? 'Added '+count(plan.packs,'pack')+' to the quotation.' : action.reason)
      }}>Add recommendation</button>}
      <button className="clear" onClick={openQuote}>View quotation</button>
    </div>
    <p role="status">{notice}</p>
  </>
}

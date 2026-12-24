import { count, deliveryTime } from './counts.ts'
import { useRef, useState, useSyncExternalStore } from 'react'
import { zones, type Zone } from './domain/quotation.ts'
import type { Edit } from './domain/quantityField.ts'
import { price, shop } from './shop.ts'
import { focusAfterRemoval, stockMessage } from './workflows.ts'

const zoneNames:Record<Zone,string> = {local:'Local metro',regional:'Regional',national:'National'}
const contactFields = [
  ['name','Contact name'],['organization','Organization'],['email','Business email'],
  ['phone','Phone (optional)'],['notes','Notes (optional)'],
] as const

function Enquiry({summary,blocked,revision}:{summary:string;blocked:string;revision:number}) {
  const [errors,setErrors] = useState<Record<string,string>>({})
  const [result,setResult] = useState<{text:string;revision:number}>()
  return <details className="enquiry">
    <summary>Corporate enquiry</summary>
    <p>{summary}</p>
    <p className="fine">Local demonstration only. Contact details are discarded when you close the quotation. Nothing is sent.</p>
    <form autoComplete="off" noValidate onSubmit={event=>{
      event.preventDefault()
      if (blocked) return
      const form = event.currentTarget
      const fields = Object.fromEntries(new FormData(form))
      const issues = shop.enquiryErrors(fields)
      setErrors(issues)
      const first = Object.keys(issues)[0]
      if (first) {
        form.querySelector<HTMLElement>('[name="'+first+'"]')?.focus()
        return
      }
      const validation = shop.validateEnquiry(fields)
      setResult({revision,text:validation.ok ? validation.data.message : validation.reason})
    }}>
      <div className="fields">{contactFields.map(([name,label])=>{
        const props = {name,'aria-invalid':!!errors[name],'aria-describedby':'error-'+name,
          onChange:()=>{
            setResult(undefined)
            setErrors(previous=>({...previous,[name]:''}))
          }}
        return <label key={name}>{label}
          {name==='notes' ? <textarea {...props} rows={3}/> :
            <input {...props} required={name!=='phone'} type={name==='email'?'email':name==='phone'?'tel':'text'}/>}
          <span className="error" id={'error-'+name}>{errors[name]}</span>
        </label>
      })}</div>
      <button disabled={!!blocked} className="primary">Validate locally</button>
      <p role="status">{blocked || (result?.revision===revision && result.text)}</p>
    </form>
  </details>
}

export function Quote() {
  const {draft,revision,persistence} = useSyncExternalStore(shop.subscribe,shop.getSnapshot)
  const [edits,setEdits] = useState<Record<string,Edit>>({})
  const [message,setMessage] = useState('')
  const title = useRef<HTMLHeadingElement>(null)
  const quote = shop.getQuotation()
  if (!quote.ok) return <p role="alert">{quote.reason}</p>
  const {lines,delivery,subtotalPaise,grossPaise,discountPaise,totalPaise} = quote.data
  const total = totalPaise===null ? 'Pending delivery zone' : price(totalPaise)
  const dirty = lines.some(l=>edits[l.sku])
  const blocked = dirty ? 'Update or reset pending quantity edits first.' :
    !draft.zoneId ? 'Select a delivery zone first.' :
    persistence==='conflict' ? 'Reload the changed draft first.' : ''
  function reset(sku:string) {
    setEdits(previous=>{
      const next = {...previous}
      delete next[sku]
      return next
    })
  }
  function focus(sku?:string) {
    requestAnimationFrame(()=> {
      const target = sku ? document.getElementById('qty-'+sku) : null
      const destination = target ?? title.current
      destination?.focus()
    })
  }
  return <section className="workflow">
    <h2 id="title" ref={title} tabIndex={-1}>Your quotation</h2>
    <p className="fine">Draft revision {revision} · All amounts exclude GST. Demonstration stock is not reserved.</p>
    <p role="status">{message}</p>
    {!lines.length ? <p>No supplies added yet. Choose packs from the catalogue or consumption planner.</p> : <>
      {lines.map(line=>{
        const {sku} = line
        const item = shop.details(sku)
        const edit = edits[sku] ?? null
        const field = shop.quantityField(sku,'edit',edit)
        if (!item.ok || !field.ok) return null
        const {text,error,conflict,projectedPacks} = field.data
        const preview = edit && projectedPacks ? shop.calculateLinePrice(sku,projectedPacks) : null
        return <article className="lineItem" key={sku}>
          <div><h3>{item.data.name}</h3><small>{sku} · {count(line.quantityPacks,'pack')} · {line.discountBps/100}% off</small></div>
          <strong>{price(line.netPaise)}</strong>
          <p className="fine">{stockMessage(line.stock)}</p>
          <form onSubmit={event=>{
            event.preventDefault()
            if (!edit || error) return
            const action = shop.update(sku,text,edit.revision)
            if (action.ok) {reset(sku);focus(sku)}
            setMessage(action.ok ? 'Saved '+sku+' at '+count(Number(text),'pack')+'.' : action.reason)
          }}>
            <label>Packs<input id={'qty-'+sku} aria-label={'Packs of '+item.data.name} inputMode="numeric"
              value={text} aria-invalid={!!error} aria-describedby={'hint-'+sku} readOnly={conflict}
              onChange={e=>{
                setMessage('')
                setEdits({...edits,[sku]:{text:e.target.value,revision:edit?.revision ?? revision}})
              }}/></label>
            <button className="primary" disabled={!edit || !!error}>Update</button>
            {edit && <button type="button" className="clear" onClick={()=>{reset(sku);focus(sku)}}>Reset</button>}
            <button type="button" className="clear error" disabled={conflict} aria-label={'Remove '+item.data.name}
              onClick={()=>{
                const action = shop.remove(sku,revision)
                if (action.ok) {reset(sku);focus(focusAfterRemoval(lines,sku))}
                setMessage(action.ok ? item.data.name+' removed.' : action.reason)
              }}>Remove</button>
          </form>
          <div role="status" id={'hint-'+sku} className={error?'error':'fine'}>
            {error || (preview?.ok && 'Preview: '+price(preview.data.netPaise)+' excl. GST. Update to apply.')}
          </div>
        </article>
      })}
      <button className="clear error" onClick={()=>{
        if (!window.confirm('Remove all quotation lines and reset the delivery zone?')) return
        const action = shop.clear(revision)
        if (action.ok) {setEdits({});focus()}
        setMessage(action.ok ? 'Quotation cleared.' : action.reason)
      }}>Clear quotation</button>
      <div className="delivery">
        <div><h3>Complete delivery</h3>
          <label>Delivery zone<select value={draft.zoneId ?? ''} onChange={e=>{
            const action = shop.setDeliveryZone(e.target.value || null,revision)
            setMessage(action.ok ? '' : action.reason)
          }}>
            <option value="">Choose zone</option>
            {(Object.keys(zones) as Zone[]).map(id=><option key={id} value={id}>{zoneNames[id]}</option>)}
          </select></label>
          {draft.zoneId && <p className="fine">{price(zones[draft.zoneId].fee)} delivery, free from {price(zones[draft.zoneId].freeAt)} after discounts, excl. GST.</p>}
          <p role="status">{delivery.businessDays ? deliveryTime(delivery.businessDays)+' including replenishment.' :
            lines.some(l=>!l.stock.fullFulfilmentKnown) ? 'Complete delivery unknown. Replenishment is unconfirmed.' : 'Select a zone for a delivery estimate.'}</p>
        </div>
        <dl aria-live="polite">
          <div><dt>Products</dt><dd>{price(grossPaise)}</dd></div>
          <div><dt>Discount</dt><dd>−{price(discountPaise)}</dd></div>
          <div><dt>Subtotal</dt><dd>{price(subtotalPaise)}</dd></div>
          <div><dt>Delivery</dt><dd>{delivery.feePaise===null?'Pending':price(delivery.feePaise)}</dd></div>
          <div><dt>Total excl. GST</dt><dd>{total}</dd></div>
        </dl>
      </div>
      <Enquiry revision={revision} blocked={blocked} summary={count(lines.length,'product line')+' · '+(draft.zoneId ? zoneNames[draft.zoneId] : 'Zone pending')+' · '+total+' excl. GST'}/>
    </>}
  </section>
}

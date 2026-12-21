import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { techSourceService as service } from '../service.ts'
import type { Product } from '../domain/types.ts'
import { parseQuantityInput, quantityError } from '../domain/validation.ts'
import { availabilityFor } from '../domain/availability.ts'
import { priceLine } from '../domain/pricing.ts'
import { zones } from '../data/delivery.ts'
import { fieldLabel, money, productsBySku, specValue, stock } from '../presentation.ts'
import { Equipment } from './Equipment.tsx'

export function Modal({ title, close, children }: { title: string; close(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const dialog = ref.current!
    const trigger = document.activeElement
    dialog.showModal()
    return () => { dialog.close(); if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus() }
  }, [])
  return <dialog ref={ref} aria-labelledby={heading} onCancel={close}>
    <header className="ts-modal-head"><h2 id={heading}>{title}</h2><button aria-label="Close dialog" onClick={close}>×</button></header>
    <div className="ts-modal-body">{children}</div></dialog>
}

function fulfilment(a: ReturnType<typeof availabilityFor>) {
  if (!a.remaining) return a.now + ' units available now.'
  return a.now + ' available now · ' + a.remaining + ' on backorder. ' +
    (a.replenishmentDays === null ? 'Replenishment date unknown.' : 'Replenishment in ' + a.replenishmentDays + ' days.')
}

function Quantity({ product, existing, edit = false }: { product: Product; existing: number; edit?: boolean }) {
  const { terms, sku } = product
  const [raw, setRaw] = useState(String(edit ? existing : terms.minimum))
  const [notice, setNotice] = useState('')
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const quantity = parseQuantityInput(raw)
  const remove = edit && quantity === 0
  const total = (edit ? 0 : existing) + (quantity ?? 0)
  const error = quantity === null ? 'Enter a plain unsigned whole number.' : remove ? null :
    quantityError(terms, quantity) ?? quantityError(terms, total)
  const preview = !error && !remove ? priceLine(product, total) : null
  function update(value: string) { setRaw(value); setNotice('') }
  return <form noValidate onSubmit={event => {
    event.preventDefault()
    const result = edit ? service.setLineQuantity(sku, raw) : service.addLine(sku, raw)
    if (!result.ok) { setNotice(result.reason); input.current?.focus(); return }
    setNotice(edit ? 'Quotation updated.' : product.model + ' added to quotation.')
  }}>
    <label htmlFor={id}>{edit ? 'Line quantity' : 'Units to add'}</label>
    <small id={id+'-hint'}>Pack of {terms.pack} · Min {terms.minimum} · Max {terms.maximum}{!edit && existing > 0 && ' · Already quoted: ' + existing}</small>
    <div className="ts-actions"><div className="ts-stepper">
      <button type="button" aria-label={'Decrease ' + product.model + ' quantity'} disabled={quantity === null || quantity <= (edit ? 0 : terms.minimum)} onClick={()=>update(String((quantity ?? 0)-terms.pack))}>−</button>
      <input ref={input} id={id} inputMode="numeric" value={raw} aria-invalid={!!error} aria-describedby={id+'-hint '+id+'-error'} onChange={e=>update(e.target.value)}/>
      <button type="button" aria-label={'Increase ' + product.model + ' quantity'} disabled={quantity === null || total+terms.pack>terms.maximum} onClick={()=>update(String((quantity ?? 0)+terms.pack))}>+</button>
    </div><button className="ts-primary">{edit ? remove ? 'Remove line' : 'Update line' : 'Add to quotation'}</button></div>
    <div className="ts-error" id={id+'-error'} aria-live="polite">{error}</div>
    {preview && <p className="ts-preview">{edit ? 'Line at this quantity' : 'Line after adding'} · {total} units · {money(preview.netPaise)} excl. GST · {preview.discountBps/100}% volume discount<br/>{fulfilment(availabilityFor(product,total))}</p>}
    <div role="status">{notice}</div>
  </form>
}

export function ProductDetail({ p, existing }: { p: Product; existing: number }) {
  return <><div className="ts-detail-art"><Equipment product={p}/></div><p className="ts-code">{p.sku} · {p.manufacturerPartNumber}</p>
    <p>{p.brand} · {p.warranty.months}-month {p.warranty.coverage} warranty</p>
    <dl className="ts-specs">{Object.entries(p.specs).map(([k,v])=><div key={k}><dt>{fieldLabel(k)}</dt><dd>{specValue(p.category,k,v)}</dd></div>)}</dl>
    <h3>{money(p.terms.unitPaise)} <small>/ unit excl. GST</small></h3><p>{stock(p)}</p><Quantity product={p} existing={existing}/></>
}

export function Quotation({ state }: { state: ReturnType<typeof service.getSnapshot> }) {
  const { draft, quote } = state
  const [clear, setClear] = useState(false)
  const [notice, setNotice] = useState('')
  return <><p>Demonstration quotation · INR excluding GST</p>
    {!quote.lines.length && <p>Your quotation is empty. Choose a product in the catalogue to add units.</p>}
    {quote.lines.map(line=>{
      const p = productsBySku.get(line.sku)!
      return <section className="ts-line" key={line.sku}><div className="ts-between"><h3>{p.name}</h3><button onClick={()=>{service.setLineQuantity(p.sku,0); setNotice(p.model+' removed.')}}>Remove<span className="ts-sr"> {p.model}</span></button></div>
        <small>{p.sku} · {line.quantity} units · {money(line.netPaise)} after {line.discountBps/100}% discount</small>
        <p>{fulfilment(line.availability)}</p><Quantity product={p} existing={line.quantity} edit/></section>
    })}
    <label>Delivery zone<select value={draft.zoneId ?? ''} onChange={e=>service.setDeliveryZone(e.target.value)}><option value="" disabled>Select zone</option>{zones.map(z=><option key={z.id}>{z.id}</option>)}</select></label>
    <dl className="ts-totals">{[['List price',money(quote.listPaise)],['Volume savings',money(quote.discountPaise)],['Subtotal',money(quote.subtotalPaise)],['Delivery',quote.deliveryPaise===null?'Select a zone':money(quote.deliveryPaise)],['Total excl. GST',quote.totalExGstPaise===null?'Awaiting zone':money(quote.totalExGstPaise)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {!!quote.lines.length && <p>Full-order delivery · {quote.deliveryDays !== null ? quote.deliveryDays+' calendar days' : draft.zoneId ? 'Replenishment estimate unavailable' : 'Select a delivery zone'}</p>}
    {(draft.lines.length>0 || draft.zoneId) && (clear ? <div className="ts-actions">Clear all lines and delivery zone? <button onClick={()=>{service.clearDraft();setClear(false);setNotice('Quotation cleared.')}}>Confirm clear</button><button onClick={()=>setClear(false)}>Cancel</button></div> : <button onClick={()=>setClear(true)}>Clear quotation</button>)}<div role="status">{notice}</div>
  </>
}

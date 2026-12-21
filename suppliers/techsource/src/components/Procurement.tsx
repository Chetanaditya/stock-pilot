import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { techSourceService as service } from '../service.ts'
import type { Product } from '../domain/types.ts'
import { focusTargetAfterRemoval, resolveQuantityField } from '../domain/quantityField.ts'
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
    <header className="ts-modal-head"><h2 id={heading}>{title}</h2><button data-ts-close aria-label="Close dialog" onClick={close}>×</button></header>
    <div className="ts-modal-body">{children}</div></dialog>
}

function fulfilment(a: ReturnType<typeof availabilityFor>) {
  if (!a.remaining) return a.now + ' units available now.'
  return a.now + ' available now · ' + a.remaining + ' on backorder. ' +
    (a.replenishmentDays === null ? 'Replenishment date unknown.' : 'Replenishment in ' + a.replenishmentDays + ' days.')
}

function Quantity({ product, existing, edit = false, onRemoved }: { product: Product; existing: number; edit?: boolean; onRemoved?: () => void }) {
  const { terms, sku } = product
  // Transient edit text only; null means idle, so the field binds to committed
  // state and external updates cannot be overwritten by a stale value (TS-001).
  const [text, setText] = useState<string | null>(null)
  const [base, setBase] = useState(existing)
  const [notice, setNotice] = useState('')
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [prevExisting, setPrevExisting] = useState(existing)
  if (existing !== prevExisting) {
    setPrevExisting(existing)
    if (text === null) setBase(existing)
  }
  const { display, quantity, conflict, atLimit, remaining, error, remove, projectedTotal, previewValid } =
    resolveQuantityField({ terms, mode: edit ? 'edit' : 'add', committed: existing, base, text })
  const preview = previewValid && !conflict && !atLimit ? priceLine(product, projectedTotal) : null
  function update(value: string) { if (text === null) setBase(existing); setText(value); setNotice('') }
  function discard() { setText(null); setNotice('') }
  return <form noValidate onSubmit={event => {
    event.preventDefault()
    if (conflict) { input.current?.focus(); return }
    const result = edit ? service.setLineQuantity(sku, display) : service.addLine(sku, display)
    if (!result.ok) { setNotice(result.reason); input.current?.focus(); return }
    if (edit && remove) { onRemoved?.(); return }
    if (edit) setNotice('Quotation updated.')
    else {
      const total = existing + (quantity ?? 0)
      setNotice(product.model + ' added to quotation. ' + total + ' units quoted · ' +
        Math.max(0, terms.maximum - total) + ' remaining.')
    }
    setText(null)
  }}>
    <label htmlFor={id}>{edit ? 'Line quantity' : 'Units to add'}</label>
    <small id={id+'-hint'}>Pack of {terms.pack} · Min {terms.minimum} · Max {terms.maximum}{!edit && existing > 0 && ' · Already quoted: ' + existing + ' · Remaining: ' + remaining}{!edit && atLimit && ' · Maximum reached'}</small>
    <div className="ts-actions"><div className="ts-stepper">
      <button type="button" aria-label={'Decrease ' + product.model + ' quantity'} disabled={quantity === null || atLimit || quantity <= (edit ? 0 : terms.minimum)} onClick={()=>update(String((quantity ?? 0)-terms.pack))}>−</button>
      <input ref={input} id={id} inputMode="numeric" disabled={atLimit} value={display} aria-invalid={!!error} aria-describedby={id+'-hint '+id+'-error'+(conflict ? ' '+id+'-conflict' : '')} onChange={e=>update(e.target.value)}/>
      <button type="button" aria-label={'Increase ' + product.model + ' quantity'} disabled={quantity === null || atLimit || projectedTotal+terms.pack>terms.maximum} onClick={()=>update(String((quantity ?? 0)+terms.pack))}>+</button>
    </div><button className="ts-primary" disabled={atLimit || conflict}>{edit ? remove ? 'Remove line' : 'Update line' : atLimit ? 'Maximum reached' : 'Add to quotation'}</button></div>
    <div className="ts-error" id={id+'-error'} aria-live="polite">{error}</div>
    {conflict && <div className="ts-error" id={id+'-conflict'} role="alert">Quantity changed from {base} to {existing} while editing. <button type="button" onClick={discard}>Use latest quantity ({existing})</button></div>}
    {preview && <p className="ts-preview">{edit ? 'Line at this quantity' : 'Line after adding'} · {projectedTotal} units · {money(preview.netPaise)} excl. GST · {preview.discountBps/100}% volume discount<br/>{fulfilment(availabilityFor(product,projectedTotal))}</p>}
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
  // Removing a line unmounts the focused control; restore focus to a surviving
  // dialog control once the removal has rendered (TS-003).
  const pendingFocus = useRef<number | 'close' | null>(null)
  useEffect(() => {
    const pending = pendingFocus.current
    if (pending === null) return
    pendingFocus.current = null
    const dialog = document.querySelector('dialog[open]')
    if (!dialog) return
    const index = pending === 'close' ? null : focusTargetAfterRemoval(quote.lines.length, pending)
    const target = index !== null
      ? dialog.querySelector<HTMLElement>(`[data-remove-sku="${quote.lines[index]!.sku}"]`)
      : null
    ;(target ?? dialog.querySelector<HTMLElement>('[data-ts-close]'))?.focus()
  }, [quote.lines])
  return <><p>Demonstration quotation · INR excluding GST</p>
    {!quote.lines.length && <p>Your quotation is empty. Choose a product in the catalogue to add units.</p>}
    {quote.lines.map((line, index)=>{
      const p = productsBySku.get(line.sku)!
      return <section className="ts-line" key={line.sku}><div className="ts-between"><h3>{p.name}</h3><button data-remove-sku={p.sku} onClick={()=>{pendingFocus.current=index; service.setLineQuantity(p.sku,0); setNotice(p.model+' removed.')}}>Remove<span className="ts-sr"> {p.model}</span></button></div>
        <small>{p.sku} · {line.quantity} units · {money(line.netPaise)} after {line.discountBps/100}% discount</small>
        <p>{fulfilment(line.availability)}</p><Quantity product={p} existing={line.quantity} edit onRemoved={()=>{pendingFocus.current=index; setNotice(p.model+' removed.')}}/></section>
    })}
    <label>Delivery zone<select value={draft.zoneId ?? ''} onChange={e=>service.setDeliveryZone(e.target.value)}><option value="" disabled>Select zone</option>{zones.map(z=><option key={z.id}>{z.id}</option>)}</select></label>
    <dl className="ts-totals">{[['List price',money(quote.listPaise)],['Volume savings',money(quote.discountPaise)],['Subtotal',money(quote.subtotalPaise)],['Delivery',quote.deliveryPaise===null?'Select a zone':money(quote.deliveryPaise)],['Total excl. GST',quote.totalExGstPaise===null?'Awaiting zone':money(quote.totalExGstPaise)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {!!quote.lines.length && <p>Full-order delivery · {quote.deliveryDays !== null ? quote.deliveryDays+' calendar days' : draft.zoneId ? 'Replenishment estimate unavailable' : 'Select a delivery zone'}</p>}
    {(draft.lines.length>0 || draft.zoneId) && (clear ? <div className="ts-actions">Clear all lines and delivery zone? <button onClick={()=>{pendingFocus.current='close'; service.clearDraft();setClear(false);setNotice('Quotation cleared.')}}>Confirm clear</button><button onClick={()=>setClear(false)}>Cancel</button></div> : <button onClick={()=>setClear(true)}>Clear quotation</button>)}<div role="status">{notice}</div>
  </>
}

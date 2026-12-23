import { useId, useState, useSyncExternalStore } from 'react'
import { contents, label, price, shop } from './shop.ts'
import type { Product } from './domain/types.ts'
import type { Edit } from './domain/quantityField.ts'

export function Photo({p}:{p:Product}) {
  return <img className="photo" src={'/images/'+p.sku+'.webp'} width="418" height="418"
    loading="lazy" alt={p.name+' — representative sample'}/>
}

export function Buy({p}:{p:Product}) {
  const {revision} = useSyncExternalStore(shop.subscribe,shop.getSnapshot)
  const [edit,setEdit] = useState<Edit|null>(null)
  const [notice,setNotice] = useState<{revision:number;text:string}|null>(null)
  const id = useId()
  const field = shop.quantityField(p.sku,'add',edit)
  if (!field.ok) return <p>{field.reason}</p>
  const {text,committed,projectedPacks,error,atLimit,conflict} = field.data
  const stock = shop.checkAvailability(p.sku,projectedPacks ?? (committed || 1))
  const projected = projectedPacks ? shop.calculateLinePrice(p.sku,projectedPacks) : null
  const current = projected?.ok ? projected.data : null
  const next = shop.tiers(p).find(b=>b.packs > (projectedPacks ?? committed))
  const change = (value:string) => {
    setNotice(null)
    setEdit({text:value,revision:edit?.revision ?? revision})
  }
  const message = notice?.revision===revision && !error ? notice.text : ''
  return <form className="buy" onSubmit={event=>{
    event.preventDefault()
    if (error) return
    const result = shop.add(p.sku,text,edit?.revision ?? revision)
    if (result.ok) setEdit(null)
    setNotice({revision:result.revision,text:result.ok ? 'Added to quotation.' : result.reason})
  }}>
    <div className="pack">{contents(p)} / pack · {p.packsPerCase} packs / case</div>
    <p className="price"><strong>{price(p.packPaise)}</strong> / pack <small>excl. GST</small></p>
    <div className="fine">{price(p.packPaise/p.unitsPerPack,true)} per {p.unit} · base rate</div>
    {stock.ok && <div className="stock">
      <span className={stock.data.shortfallPacks ? 'short' : ''}>{stock.data.availablePacks} packs in stock</span>
      {stock.data.shortfallPacks>0 && <div>{stock.data.shortfallPacks} short of {stock.data.requestedPacks} · {
        stock.data.replenishmentDays===null ? 'Full replenishment unknown' :
        'Restock in '+stock.data.replenishmentDays+' business days'}</div>}
    </div>}
    <div className="tier">
      {current && current.discountBps>0 ? current.discountBps/100+'% off · '+price(current.netPaise)+' for '+current.quantityPacks+' packs'
        : next ? 'Save '+next.discountBps/100+'% from '+next.packs+' packs' : 'Maximum tier reached'}
    </div>
    <div className="actions">
      <div className="step">
        <button type="button" aria-label={'Decrease packs of '+p.name} disabled={!!error || text==='1'}
          onClick={()=>change(String(Number(text)-1))}>−</button>
        <input inputMode="numeric" value={text} onChange={e=>change(e.target.value)}
          aria-label={'Packs of '+p.name+' to add'} aria-describedby={id} aria-invalid={!!error}
          disabled={atLimit || conflict}/>
        <button type="button" aria-label={'Increase packs of '+p.name} disabled={!!error || Number(text)>=field.data.remaining}
          onClick={()=>change(String(Number(text)+1))}>+</button>
      </div>
      {conflict ? <button className="primary" type="button" onClick={()=>setEdit(null)}>Reset input</button>
        : <button className="primary" disabled={!!error}>Add to quote</button>}
    </div>
    <div id={id} role="status" className={error ? 'feedback error' : 'feedback'}>
      {error || message} {committed>0 && committed+' packs in quote'}
    </div>
  </form>
}

export function Detail({p}:{p:Product}) {
  return <div className="detail">
    <div><Photo p={p}/><p className="fine">Sample image. See listed pack contents for quantities.</p></div>
    <div><div className="sku">{p.sku}</div><h2 id="title">{p.name}</h2>
      <Buy p={p}/>
      <h3>Product specifications</h3>
      <dl>{Object.entries(p.specs).filter(([key])=>key!=='packSize').map(([key,v])=>
        <div key={key}><dt>{label(key)}</dt><dd>{v}</dd></div>)}</dl>
      <h3>Volume pricing · excl. GST</h3>
      <table><thead><tr><th>From</th><th>Discount</th><th>Per pack</th></tr></thead>
        <tbody>{shop.tiers(p).map(b=>{
          const rate = shop.calculateLinePrice(p.sku,b.packs)
          return <tr key={b.packs}><td>{b.packs} {b.packs===1?'pack':'packs'}</td>
            <td>{b.discountBps/100}%</td><td>{rate.ok && price(rate.data.netPaise/b.packs,true)}</td></tr>
        })}</tbody></table>
      <p className="fine">Whole packs only, up to 999 per SKU. Discounts apply to the entire line, including loose packs. A draft does not reserve stock.
        {' '}{p.replenishmentDays===null ? 'Restock timing unknown.' : 'Shortages replenish in '+p.replenishmentDays+' business days.'}</p>
    </div>
  </div>
}

export function Quote() {
  const q = shop.getQuotation()
  return <div className="summary"><h2 id="title">Your quotation</h2>
    {!q.ok ? <p>{q.reason}</p> : !q.data.lines.length ? <p>No supplies added yet. Choose packs from the catalogue to start a draft.</p> :
      <><ul>{q.data.lines.map(line=>{
        const product = shop.details(line.sku)
        return <li key={line.sku}><span>{product.ok && product.data.name}<small>{line.quantityPacks} packs · {line.discountBps/100}% off</small></span>
          <strong>{price(line.netPaise)}</strong></li>
      })}</ul>
      <p>Bulk savings · {price(q.data.discountPaise)}</p>
      <h3>Subtotal · {price(q.data.subtotalPaise)} excl. GST</h3>
      <p className="fine">Merchandise only. Draft quantities do not reserve stock or place an order.</p></>}
  </div>
}

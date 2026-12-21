import { useRef, useState } from 'react'
import { catalogue } from '../data/catalog.ts'
import { categories, type CategoryId } from '../data/categories.ts'
import { compareProducts } from '../domain/search.ts'
import { checkCompatibility } from '../domain/compatibility.ts'
import { categoryNames, fieldLabel, money, productsBySku, stock } from '../presentation.ts'
import type { Product, Sku } from '../domain/types.ts'

function Picker({ label, items, value, change }: { label: string; items: readonly Product[]; value: Sku; change(v: Sku): void }) {
  return <label>{label}<select value={value} onChange={e=>change(e.target.value as Sku)}>{items.map(p=><option key={p.sku} value={p.sku}>{p.model} · {p.sku}</option>)}</select></label>
}
export function BuyingTools({ compare }: { compare: boolean }) {
  const [category,setCategory] = useState<CategoryId>('laptops')
  const [first,setFirst] = useState<Sku>('TS-LAP-001')
  const [second,setSecond] = useState<Sku>(compare?'TS-LAP-002':'TS-MEM-001')
  const choices = compare ? catalogue.filter(p=>p.category===category) : catalogue
  const a = productsBySku.get(first)!, b = productsBySku.get(second)!
  const match = checkCompatibility(a,b)
  const rows = compare && first!==second ? compareProducts([a,b]).rows : []
  return <>{compare && <label>Category<select value={category} onChange={e=>{
    const next = e.target.value as CategoryId
    const pair = catalogue.filter(p=>p.category===next)
    setCategory(next);setFirst(pair[0]!.sku);setSecond(pair[1]!.sku)
  }}>{categories.map(c=><option key={c} value={c}>{categoryNames[c]}</option>)}</select></label>}
  <div className="ts-pair"><Picker label="First product" items={choices} value={first} change={setFirst}/><Picker label="Second product" items={choices} value={second} change={setSecond}/></div>
  <div aria-live="polite">{first===second ? <p className="ts-error">Choose two distinct products.</p> : compare ?
    <table><caption>Configuration comparison</caption><thead><tr><th>Attribute</th><th>{a.model}</th><th>{b.model}</th></tr></thead>
    <tbody>{rows.map(r=><tr key={r.key}><th scope="row">{fieldLabel(r.key)}</th>{r.values.map((v,i)=><td key={i}>{v} {r.unit}</td>)}</tr>)}
    <tr><th scope="row">Unit price</th><td>{money(a.terms.unitPaise)}</td><td>{money(b.terms.unitPaise)}</td></tr><tr><th scope="row">Availability</th><td>{stock(a)}</td><td>{stock(b)}</td></tr></tbody></table> :
    <section className="ts-result"><h3>{match.status}</h3><p>{match.reason}</p></section>}</div></>
}

export function Enquiry() {
  const [errors,setErrors] = useState<Record<string,string>>({})
  const [done,setDone] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  if (done) return <div role="status"><h3>Demo enquiry complete</h3><p>Your details stayed in this dialog. No message was sent or stored.</p><button onClick={()=>setDone(false)}>Start another enquiry</button></div>
  return <form ref={form} noValidate onSubmit={e=>{
    e.preventDefault()
    const issues: Record<string,string> = {}
    for (const field of e.currentTarget.elements) {
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) continue
      if (!field.value.trim()) issues[field.name]='Complete this field.'
      else if (!field.validity.valid) issues[field.name]='Enter a valid email address.'
    }
    setErrors(issues)
    const invalid = form.current?.elements.namedItem(Object.keys(issues)[0] ?? '')
    if (invalid instanceof HTMLElement) invalid.focus()
    else setDone(true)
  }}><p>Describe your business requirements. This demonstration keeps contact details in the open form only.</p>
  {['Organisation','Work email','Requirements'].map((name,i)=>{
    const attrs = {name, id:'enquiry-'+i, required:true,'aria-invalid':!!errors[name],'aria-describedby':'enquiry-error-'+i}
    return <div key={name}><label htmlFor={attrs.id}>{name}</label>{i===2?<textarea {...attrs} rows={4}/>:<input {...attrs} type={i===1?'email':'text'}/>}<small className="ts-error" id={'enquiry-error-'+i} aria-live="polite">{errors[name]}</small></div>
  })}<button className="ts-primary">Submit demo enquiry</button></form>
}

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import './shop.css'
import { Buy, Detail, Photo } from './Products.tsx'
import { Planner } from './Planner.tsx'
import { Quote } from './Quote.tsx'
import './procurement.css'
import './assistant.css'
import { groups, label, names, shop } from './shop.ts'
import type { Product, Category } from './domain/types.ts'

type Sort = NonNullable<Parameters<typeof shop.search>[0]>['sort']
const paths = {
  box:'M3 7 12 2l9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5v4',
  search:'M17 17l5 5 M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0',
  quote:'M5 2h10l4 4v16H5z M14 2v5h5 M9 11h6 M9 15h6',
  arrow:'M3 12h17m-6-6 6 6-6 6',close:'M5 5l14 14M19 5 5 19',
}
function Icon({name}:{name:keyof typeof paths}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" aria-hidden="true"><path d={paths[name]}/></svg>
}

export function App() {
  const state = useSyncExternalStore(shop.subscribe,shop.getSnapshot)
  const [category,setCategory] = useState<Category>()
  const [query,setQuery] = useState('')
  const [filters,setFilters] = useState<Record<string,string>>({})
  const [budget,setBudget] = useState('')
  const [availability,setAvailability] = useState('')
  const [sort,setSort] = useState<Sort>('sku')
  const [panel,setPanel] = useState<Product|'planner'|'quote'>()
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLElement|null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(()=>{
    const modal = dialog.current
    if (!panel || !modal) return
    if (!modal.open) modal.showModal()
    modal.scrollTop = 0
    modal.querySelector<HTMLButtonElement>('.dialogTop button')?.focus()
  },[panel])

  function show(trigger:HTMLElement,p:Product|'planner'|'quote'='quote') {
    opener.current = trigger
    setPanel(p)
  }
  function clear(group?:Category) {
    setQuery('')
    setCategory(group)
    setFilters({})
    setBudget('')
    setAvailability('')
    setSort('sku')
  }
  function browse(group?:Category) {
    clear(group)
    heading.current?.focus()
  }
  const results = shop.search({query,...(category ? {category}:{}),filters,sort:sort ?? 'sku',
    ...(availability ? {availability:availability as 'stock'|'back'|'unknown'} : {}),
    ...(budget==='low' ? {maxPackPaise:24999} : budget==='mid' ?
      {minPackPaise:25000,maxPackPaise:50000} : budget==='high' ? {minPackPaise:50001} : {})})

  return <>
    <a className="skip" href="#catalogue">Skip to catalogue</a>
    <header id="home">
      <div className="wrap top">
        <a href="#home" className="brand" onClick={()=>clear()}><Icon name="box"/>SupplyHub</a>
        <form role="search" onSubmit={e=>{e.preventDefault();heading.current?.focus()}}>
          <input aria-label="Search supplies" type="search" placeholder="Search products, SKUs or specifications"
            value={query} onChange={e=>setQuery(e.target.value)}/>
          <button aria-label="Search catalogue"><Icon name="search"/></button>
        </form>
        <button className="plannerLink" onClick={e=>show(e.currentTarget,'planner')}>Consumption planner</button>
        <button className="primary quote" onClick={e=>show(e.currentTarget)}><Icon name="quote"/>Quotation
          <span>{state.draft.lines.length}</span></button>
      </div>
      <nav aria-label="Main navigation"><div className="wrap">
        {groups.map(k=><a key={k} href="#catalogue" onClick={()=>browse(k)}>{names[k]}</a>)}
        <a className="ask" href="#assistant" onClick={e=>{
          if (e.button!==0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
          window.setTimeout(()=>{
            const input = document.querySelector<HTMLInputElement>('#agent-app #ns-input')
            if (!input) return
            const rect = input.getBoundingClientRect()
            input.focus({preventScroll:rect.top>=0 && rect.bottom<=window.innerHeight})
          },0)
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true">
            <path d="M3 4h18v14H9l-6 4zM7 9h10M7 13h6"/>
          </svg>Ask SupplyHub
        </a>
      </div></nav>
    </header>
    {state.persistence!=='saved' && <p role="status" className="wrap error">Draft storage is {state.persistence}. Changes cannot be saved. Review your draft before reloading.</p>}
    <main className="wrap">
      {!query && !category && <>
        <section className="hero">
          <div><div className="kicker">Office supplies · Wholesale</div>
            <h1>Everyday essentials.<br/><em>Planned better.</em></h1>
            <p>Buy by the pack or case, with automatic volume discounts across your office supplies.</p>
            <a className="primary" href="#catalogue" onClick={()=>browse()}>Browse supplies <Icon name="arrow"/></a>
          </div>
          <img src="/images/hero.webp" alt="Paper, green binders, pencils and packing supplies on a sunlit desk"/>
        </section>
        <section className="departments"><h2>Shop by category</h2>
          <div>{groups.map(k=><a key={k} href="#catalogue" onClick={()=>browse(k)}>
            <img width="115" height="115" src={'/images/'+k+'.webp'} alt=""/>{names[k]}</a>)}</div>
        </section>
      </>}
      <section className="catalogue" aria-labelledby="catalogue">
        <div className="bar">
          <h2 id="catalogue" tabIndex={-1} ref={heading}>{category ? names[category] : 'All supplies'}</h2>
          <span role="status">{results.length} {results.length===1?'product':'products'}</span>
          <label>Sort by <select value={sort} onChange={e=>setSort(e.target.value as Sort)}>
            <option value="sku">SKU</option><option value="name">Name</option>
            <option value="priceAsc">Price: low to high</option><option value="priceDesc">Price: high to low</option>
            <option value="stock">Most in stock</option></select></label>
        </div>
        <div className="filters">
          <select aria-label="Category" value={category ?? ''} onChange={e=>{
            setCategory(e.target.value as Category || undefined);setFilters({})
          }}><option value="">All categories</option>{groups.map(k=><option key={k} value={k}>{names[k]}</option>)}</select>
          <select aria-label="Pack price excluding GST" value={budget} onChange={e=>setBudget(e.target.value)}>
            <option value="">Pack price</option><option value="low">Under ₹250</option>
            <option value="mid">₹250 – ₹500</option><option value="high">Over ₹500</option></select>
          <select aria-label="Availability" value={availability} onChange={e=>setAvailability(e.target.value)}>
            <option value="">Availability</option><option value="stock">In stock</option>
            <option value="back">Backorder</option><option value="unknown">Unavailable</option></select>
          {category && Object.entries(shop.facets(category)).map(([key,values])=>
            <select key={key} aria-label={label(key)} value={filters[key] ?? ''} onChange={e=>{
              const next = {...filters}
              if (e.target.value) next[key]=e.target.value
              else delete next[key]
              setFilters(next)
            }}><option value="">{label(key)}</option>{values.map(v=><option key={v}>{v}</option>)}</select>)}
          <button className="clear" onClick={()=>browse()}>Clear filters</button>
        </div>
        <p className="fine">All prices exclude GST. Stock is illustrative. Images show samples, not exact pack counts.</p>
        {!results.length && <div className="empty"><h3>No matching supplies</h3>
          <p>Try a shorter name, check the SKU or remove some filters.</p>
          <button className="primary" onClick={()=>browse()}>Show all supplies</button></div>}
        <div className="grid">{results.map(p=><article key={p.sku}>
          <button className="open" aria-label={'View details for '+p.name} onClick={e=>show(e.currentTarget,p)}>
            <Photo p={p}/><span className="sku">{p.sku}</span><strong>{p.name}</strong>
          </button>
          <Buy p={p}/>
          <button className="more" onClick={e=>show(e.currentTarget,p)}>Details & bulk pricing <Icon name="arrow"/></button>
        </article>)}</div>
      </section>
      <footer>SupplyHub · Demonstration storefront <a href="#home">Back to top ↑</a></footer>
    </main>
    <dialog ref={dialog} aria-labelledby="title" onClose={()=>{
      setPanel(undefined)
      opener.current?.focus({preventScroll:true})
    }}>
      <div className="dialogTop"><button aria-label="Close dialog" onClick={()=>dialog.current?.close()}><Icon name="close"/></button></div>
      {panel && state.persistence!=='saved' && <p className="error" role="alert">
        {state.persistence==='conflict' ? 'Saved draft changed. Reload before editing.' :
          'Storage '+state.persistence+'. Changes are temporary and will be lost on reload.'}</p>}
      {panel==='planner' ? <Planner openQuote={()=>setPanel('quote')}/> :
        panel==='quote' ? <Quote/> : panel && <Detail key={panel.sku} p={panel}/>}
    </dialog>
  </>
}

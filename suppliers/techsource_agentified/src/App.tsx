import { useState, useSyncExternalStore } from 'react'
import { Brand } from './components/Brand.tsx'
import { Equipment } from './components/Equipment.tsx'
import { BuyingTools, Enquiry } from './components/BuyingTools.tsx'
import { Modal, ProductDetail, Quotation } from './components/Procurement.tsx'
import { techSourceService as service } from './service.ts'
import { catalogue } from './data/catalog.ts'
import { categories, type CategoryId } from './data/categories.ts'
import { fields, type Product } from './domain/types.ts'
import { searchProducts } from './domain/search.ts'
import { categoryNames, featuredCatalogue, fieldLabel, money, specValue, stock } from './presentation.ts'

const tools = { compare:'Compare products', compatibility:'Check compatibility', enquiry:'Corporate enquiry', quotation:'My quotation' }
type Panel = keyof typeof tools | Product | null
const featured = catalogue[0]!

export function App() {
  const state = useSyncExternalStore(service.subscribe,service.getSnapshot)
  const [panel,setPanel] = useState<Panel>(null)
  const [query,setQuery] = useState('')
  const [category,setCategory] = useState<CategoryId | ''>('')
  const [specs,setSpecs] = useState<Record<string,string | number>>({})
  const [inStock,setInStock] = useState(false)
  const [sort,setSort] = useState('featured')
  const [filters,setFilters] = useState(false)
  const results = searchProducts(featuredCatalogue,category ? {category,query,inStockOnly:inStock,specs} : {query,inStockOnly:inStock})
  if (sort==='price-up') results.sort((a,b)=>a.terms.unitPaise-b.terms.unitPaise)
  if (sort==='price-down') results.sort((a,b)=>b.terms.unitPaise-a.terms.unitPaise)
  if (sort==='name') results.sort((a,b)=>a.model.localeCompare(b.model))
  function choose(c: CategoryId|'') { setCategory(c); setSpecs({}) }
  function reset() {choose('');setInStock(false);setQuery('');setSort('featured')}
  return <div className="ts-shell"><a className="ts-skip" href="#catalogue">Skip to catalogue</a>
    <header className="ts-header"><div className="ts-wrap ts-bar"><a href="#top" aria-label="TechSource home"><Brand/></a>
      <nav aria-label="Main navigation"><a href="#catalogue">Catalogue</a><button onClick={()=>setPanel('compare')}>Compare</button><button onClick={()=>setPanel('compatibility')}>Compatibility</button><button onClick={()=>setPanel('enquiry')}>Corporate enquiry</button>
        <a className="ts-nav-assistant" href="#assistant" onClick={event => {
          if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
          // Let the native fragment jump finish before focusing the mounted chat.
          window.setTimeout(() => {
            const input = document.querySelector<HTMLInputElement>('#ns-input')
            if (!input) return
            const rect = input.getBoundingClientRect()
            input.focus({ preventScroll: rect.top >= 0 && rect.bottom <= window.innerHeight })
          }, 0)
        }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d="M6 3h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H9l-6 4V6a3 3 0 0 1 3-3Z" />
          </svg>
          Ask TechSource
        </a>
      </nav>
      <button className="ts-quote-button" onClick={()=>setPanel('quotation')}>My quotation <b>{state.draft.lines.length}</b></button>
    </div></header>
    <main id="top"><section className="ts-hero"><div className="ts-wrap ts-hero-grid"><div>
      <p className="ts-eyebrow">Business electronics / Demonstration</p><h1>Equipment catalogue<span>.</span></h1>
      <p>Source business IT, compare configurations and build a volume quotation.</p>
      <label className="ts-search"><span aria-hidden="true">⌕</span><input type="search" aria-label="Search catalogue by model, SKU or specification" placeholder="Search by model, SKU or specification" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')document.getElementById('catalogue')?.focus()}}/><a href="#catalogue" aria-label="View search results">→</a></label>
    </div><div className="ts-hero-art" aria-hidden="true"><Equipment product={featured}/><span>AIR14-A / BUSINESS LAPTOP</span></div></div></section>
    <div className="ts-wrap ts-catalogue" id="catalogue" tabIndex={-1}>
      <button className="ts-filter-toggle" aria-expanded={filters} aria-controls="ts-filters" onClick={()=>setFilters(!filters)}>Categories &amp; filters {filters?'−':'+'}</button>
      <aside id="ts-filters" className={filters?'ts-open':''}><h2>Categories</h2><div className="ts-category-list">{(['',...categories] as const).map(c=>
        <button key={c} aria-pressed={category===c} onClick={()=>choose(c)}>{c?categoryNames[c]:'All equipment'}<span>{c?catalogue.filter(p=>p.category===c).length:catalogue.length}</span></button>)}</div>
        <h3>Availability</h3><label className="ts-check"><input type="checkbox" checked={inStock} onChange={e=>setInStock(e.target.checked)}/> In stock only</label>
        {category && <><h3>Technical filters</h3>{Object.keys(fields[category]).map(k=>{
          const options = [...new Set(catalogue.filter(p=>p.category===category).map(p=>(p.specs as Record<string,string|number>)[k]!))]
          return <label key={k}>{fieldLabel(k)}<select value={specs[k]??''} onChange={e=>{
            const next={...specs};const selected=options.find(v=>String(v)===e.target.value)
            if(selected===undefined) delete next[k];else next[k]=selected
            setSpecs(next)
          }}><option value="">Any</option>{options.map(v=><option key={v} value={v}>{specValue(category,k,v)}</option>)}</select></label>
        })}</>}
      </aside>
      <section className="ts-list"><div className="ts-between ts-list-head"><div><h2>{category?categoryNames[category]:'All equipment'}</h2><small role="status">{results.length} products{query && ' matching “'+query+'”'}</small></div>
      <label className="ts-sort">Sort by<select value={sort} onChange={e=>setSort(e.target.value)}><option value="featured">Featured</option><option value="price-up">Price: low to high</option><option value="price-down">Price: high to low</option><option value="name">Model: A to Z</option></select></label></div>
      {(category||query||inStock) && <button className="ts-reset" onClick={reset}>Reset filters and search</button>}
      {!results.length && <p>No equipment matches these criteria. Try clearing a filter or searching by SKU.</p>}
      <div className="ts-cards">{results.map(p=><article key={p.sku} className="ts-card"><div className="ts-art"><small>{p.sku}</small><Equipment product={p}/></div><div className="ts-card-body">
        <p className="ts-eyebrow">{categoryNames[p.category]}</p><h3>{p.model}</h3>
        <p className="ts-card-spec">{Object.entries(p.specs).slice(0,3).map(([k,v])=>specValue(p.category,k,v)).join(' · ')}</p>
        <p className={'ts-stock '+(!p.inventory.onHand?'ts-backorder':'')}>{stock(p)}</p><div className="ts-between ts-card-foot"><div><strong>{money(p.terms.unitPaise)}</strong><small>/ unit excl. GST</small></div><button aria-label={'View details for '+p.model} onClick={()=>setPanel(p)}>Details ↗</button></div>
      </div></article>)}</div></section>
    </div></main><footer className="ts-wrap"><Brand/><p>Demonstration catalogue · Fictional products, prices and stock.</p><button onClick={()=>setPanel('enquiry')}>Corporate enquiry</button></footer>
    {panel && <Modal title={typeof panel==='object'?panel.name:tools[panel]} close={()=>setPanel(null)}>
      {typeof panel==='object'?<ProductDetail p={panel} existing={state.draft.lines.find(l=>l.sku===panel.sku)?.quantity??0}/>:
      panel==='quotation'?<Quotation state={state}/>:panel==='enquiry'?<Enquiry/>:<BuyingTools compare={panel==='compare'}/>}
    </Modal>}
  </div>
}

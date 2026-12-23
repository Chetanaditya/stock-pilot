import { useSyncExternalStore } from 'react'

import { createService } from './domain/service.ts'
import { browserStorage } from './domain/storage.ts'
import { categories } from './domain/types.ts'

function start() {
  try { return createService(browserStorage(window.localStorage)) }
  catch { return createService() }
}
const service = start()

export function App() {
  const state = useSyncExternalStore(service.subscribe,service.getSnapshot)
  return <main style={{maxWidth:'46rem',margin:'4rem auto',padding:'1rem',color:'#14532d',fontFamily:'system-ui'}}>
    <h1>SupplyHub</h1>
    <p>Office consumables Â· Demonstration catalogue Â· All prices exclude GST</p>
    <p>{service.search().length} products across {Object.keys(categories).length} categories.</p>
    <p>Quotation lines: {state.draft.lines.length} Â· Revision {state.revision}</p>
    {state.persistence !== 'saved' && <p role="status">Draft storage: {state.persistence}. Changes cannot be saved to this browser.</p>}
    <p>Stock figures are illustrative. No orders or enquiries are transmitted.</p>
  </main>
}

import { useSyncExternalStore } from 'react'
import { Brand } from './components/Brand.tsx'
import { techSourceService } from './service.ts'

export function App() {
  const { draft } = useSyncExternalStore(techSourceService.subscribe, techSourceService.getSnapshot)
  return (
    <div className="ts-shell">
      <header className="ts-header"><Brand /></header>
      <main className="ts-main">
        <p className="ts-label">Development preview</p>
        <h1>Business electronics and IT equipment procurement</h1>
        <p>The catalogue is in preparation. Ordering is unavailable.</p>
        <p role="status">Quotation lines: {draft.lines.length}</p>
      </main>
    </div>
  )
}

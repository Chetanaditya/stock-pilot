import type { DraftLine, DraftStorage, QuoteDraft, Sku, TechSourceService, TechSourceState } from './types.ts'

export interface DraftPolicy {
  acceptsLine(sku: Sku, quantity: number): boolean
  acceptsZone(zoneId: string): boolean
}

function restore(raw: unknown, policy: DraftPolicy): QuoteDraft {
  const lines: DraftLine[] = []
  const seen = new Set<Sku>()
  let zoneId: string | null = null
  if (raw && typeof raw === 'object') {
    if ('zoneId' in raw && typeof raw.zoneId === 'string' && policy.acceptsZone(raw.zoneId)) {
      zoneId = raw.zoneId
    }
    if ('lines' in raw && Array.isArray(raw.lines)) {
      for (const line of raw.lines as unknown[]) {
        if (!line || typeof line !== 'object' || !('sku' in line) || !('quantity' in line)) continue
        const { sku, quantity } = line
        if (typeof sku !== 'string' || !/^TS-[A-Z0-9]+-[A-Z0-9]+$/.test(sku)) continue
        if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 1) continue
        const id = sku as Sku
        if (seen.has(id) || !policy.acceptsLine(id, quantity)) continue
        seen.add(id)
        lines.push(Object.freeze({ sku: id, quantity }))
      }
    }
  }
  return Object.freeze({ lines: Object.freeze(lines), zoneId })
}

export function createTechSourceService(storage: DraftStorage, policy: DraftPolicy): TechSourceService {
  const listeners = new Set<() => void>()
  let state: TechSourceState = Object.freeze({ revision: 0, draft: restore(storage.read(), policy) })
  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    clearDraft() {
      storage.clear()
      if (state.draft.lines.length === 0 && state.draft.zoneId === null) return
      state = Object.freeze({ revision: state.revision + 1, draft: restore(null, policy) })
      for (const listener of listeners) listener()
    },
  }
}

import { catalogue } from '../data/catalog.ts'
import { findZone } from '../data/delivery.ts'
import { calculateQuote } from './quotation.ts'
import { parseQuantityInput, quantityError, validateCatalogue } from './validation.ts'
import type { Product } from './types.ts'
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

function createDraftStore(storage: DraftStorage, policy: DraftPolicy) {
  const listeners = new Set<() => void>()
  let state: TechSourceState = Object.freeze({ revision: 0, draft: restore(storage.read(), policy) })
  function publish(draft: QuoteDraft) {
    state = Object.freeze({ revision: state.revision + 1, draft })
    for (const listener of listeners) listener()
  }
  const service: TechSourceService = {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    clearDraft() {
      storage.clear()
      if (state.draft.lines.length || state.draft.zoneId !== null) publish(restore(null, policy))
    },
  }
  function commit(lines: readonly DraftLine[], zoneId: string | null) {
    const draft = Object.freeze({ lines: Object.freeze(lines), zoneId })
    storage.write(draft)
    publish(draft)
  }
  return { service, commit }
}

// A policy-only draft reader for isolated consumers without a priced catalogue.
export function createTechSourceService(storage: DraftStorage, policy: DraftPolicy): TechSourceService {
  return createDraftStore(storage, policy).service
}

export type OperationResult = { ok: true } | { ok: false; reason: string }
const success = Object.freeze({ ok: true } as const)
const refuse = (reason: string): OperationResult => ({ ok: false, reason })

export function createProcurementService(storage: DraftStorage, items: readonly Product[] = catalogue) {
  validateCatalogue(items)
  const products = new Map(items.map(p => [p.sku, p]))
  const { service, commit } = createDraftStore(storage, {
    acceptsZone: id => !!findZone(id),
    acceptsLine(sku, quantity) {
      const product = products.get(sku)
      return !!product && quantityError(product.terms, quantity) === null
    },
  })

  const snapshot = (state: TechSourceState) => Object.freeze({
    ...state, quote: calculateQuote(state.draft, products),
  })
  let cached = snapshot(service.getSnapshot())
  function getSnapshot() {
    const state = service.getSnapshot()
    if (state.revision !== cached.revision) cached = snapshot(state)
    return cached
  }

  function change(sku: Sku, input: unknown, mode: 'add' | 'set'): OperationResult {
    const product = products.get(sku)
    if (!product) return refuse('Unknown SKU.')
    const quantity = parseQuantityInput(input)
    if (quantity === null) return refuse('Enter a plain unsigned whole number.')
    const { lines, zoneId } = service.getSnapshot().draft
    const existing = lines.find(line => line.sku === sku)
    if (mode === 'set' && !existing) return refuse('Line not found.')
    if (mode === 'set' && quantity === 0) {
      commit(lines.filter(line => line.sku !== sku), zoneId)
      return success
    }
    const next = mode === 'add' ? (existing?.quantity ?? 0) + quantity : quantity
    const error = quantityError(product.terms, quantity) ?? quantityError(product.terms, next)
    if (error) return refuse(error)
    if (existing?.quantity === next) return success
    const updated = Object.freeze({ sku, quantity: next })
    commit(existing ? lines.map(line => line === existing ? updated : line) : [...lines, updated], zoneId)
    return success
  }

  return {
    ...service, getSnapshot,
    addLine: (sku: Sku, quantity: unknown) => change(sku, quantity, 'add'),
    setLineQuantity: (sku: Sku, quantity: unknown) => change(sku, quantity, 'set'),
    setDeliveryZone(zoneId: string): OperationResult {
      if (!findZone(zoneId)) return refuse('Unknown delivery zone.')
      const draft = service.getSnapshot().draft
      if (zoneId !== draft.zoneId) commit(draft.lines, zoneId)
      return success
    },
    calculateQuote: (draft: QuoteDraft) => calculateQuote(draft, products),
  }
}
